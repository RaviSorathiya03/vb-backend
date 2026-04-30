const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');
const { PutObjectCommand } = require('@aws-sdk/client-s3');
const Logger = require('../../service/logger');
const { database } = require('../../config/var');
// Using shared S3 client configured with AWS credentials from environment variables
// (AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET_NAME)
const { s3 } = require('../../service/aws/config');
const Constants = require('../../config/constant');
const Vars = require('../../config/var');
const MailService = require('../../service/mail');

const execAsync = promisify(exec);

/**
 * Find the correct pg_dump executable path
 * Tries Postgres.app first (for macOS), then falls back to system pg_dump
 * @returns {Promise<string>} Path to pg_dump executable
 */
async function findPgDumpPath() {
  // Common Postgres.app paths (check for version 17, 16, 15, 14)
  // Order matters: check newer versions first
  const postgresAppPaths = [
    '/Applications/Postgres.app/Contents/Versions/17/bin/pg_dump',
    '/Applications/Postgres.app/Contents/Versions/16/bin/pg_dump',
    '/Applications/Postgres.app/Contents/Versions/15/bin/pg_dump',
    '/Applications/Postgres.app/Contents/Versions/14/bin/pg_dump',
  ];

  // Check if Postgres.app pg_dump exists and return the first one found
  const foundPgDumpPath = postgresAppPaths.find((pgDumpPath) => fs.existsSync(pgDumpPath));
  if (foundPgDumpPath) {
    Logger.info(`Using pg_dump from Postgres.app: ${foundPgDumpPath}`);
    return foundPgDumpPath;
  }

  // Fall back to system pg_dump
  try {
    const { stdout } = await execAsync('which pg_dump');
    const systemPgDump = stdout.trim();
    if (systemPgDump) {
      Logger.info(`Using system pg_dump from: ${systemPgDump}`);
      return systemPgDump;
    }
  } catch (error) {
    Logger.warn('Could not find system pg_dump, using default');
  }

  // Default fallback
  Logger.warn('Using default pg_dump (may cause version mismatch issues)');
  return 'pg_dump';
}

/**
 * Clean up problematic lines from dump file that cause restore errors
 * Removes non-standard commands like \unrestrict that aren't recognized by psql
 * These commands are often added by PostgreSQL extensions or encryption features
 * @param {string} filePath - Path to the dump file
 */
async function cleanupDumpFile(filePath) {
  try {
    Logger.info('Cleaning up dump file to remove problematic lines...');

    // Read the dump file
    let content = fs.readFileSync(filePath, 'utf8');
    const originalSize = content.length;

    // Remove lines starting with \unrestrict (non-standard command that causes restore errors)
    // This command is often added by encryption extensions or custom PostgreSQL features
    const lines = content.split('\n');
    const cleanedLines = lines.filter((line) => {
      const trimmedLine = line.trim();
      // Remove \unrestrict commands (these are not standard PostgreSQL commands)
      return !trimmedLine.startsWith('\\unrestrict');
    });

    content = cleanedLines.join('\n');
    const newSize = content.length;

    // Write the cleaned content back
    fs.writeFileSync(filePath, content, 'utf8');

    const removedBytes = originalSize - newSize;
    if (removedBytes > 0) {
      Logger.info(
        `Cleaned up dump file: removed ${(removedBytes / 1024).toFixed(2)} KB of problematic lines (\\unrestrict commands)`,
      );
    } else {
      Logger.info('No problematic lines found in dump file');
    }
  } catch (error) {
    Logger.warn(`Failed to clean up dump file: ${error.message}`);
    // Don't throw error - continue even if cleanup fails
  }
}

/**
 * Create a PostgreSQL database dump
 * Uses database configuration from environment variables:
 * - DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
 * @returns {Promise<string>} Path to the dump file
 */
async function createDatabaseDump() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
  const time = new Date().toISOString().replace(/[:.]/g, '-').split('T')[1].split('.')[0];
  const dumpFileName = `db_dump_${timestamp}_${time}.sql`;
  const dumpFilePath = path.join(Constants.tmpStoragePath, dumpFileName);

  // Ensure tmp directory exists
  if (!fs.existsSync(Constants.tmpStoragePath)) {
    fs.mkdirSync(Constants.tmpStoragePath, { recursive: true });
  }

  // Find the correct pg_dump executable
  const pgDumpPath = await findPgDumpPath();

  // Validate database configuration
  if (!database.host) {
    throw new Error('DB_HOST is not set in environment variables');
  }
  if (!database.database) {
    throw new Error('DB_NAME is not set in environment variables');
  }
  if (!database.user) {
    throw new Error('DB_USER is not set in environment variables');
  }

  // Log database connection details (without password)
  const passwordSet = database.password && database.password.trim() !== '';
  Logger.info(
    'Backing up database from environment variables: '
    + `Host: ${database.host}, Port: ${database.port}, `
    + `User: ${database.user}, Database: ${database.database}, `
    + `Password: ${passwordSet ? '***' : 'NOT SET (will try without password)'}`,
  );

  // Set PGPASSWORD environment variable for pg_dump
  // If password is empty, don't set PGPASSWORD (PostgreSQL might use trust/auth methods)
  const env = {
    ...process.env,
  };

  // Only set PGPASSWORD if password is provided
  if (passwordSet) {
    env.PGPASSWORD = database.password;
  } else {
    // Remove PGPASSWORD if it exists, to allow other auth methods
    delete env.PGPASSWORD;
  }

  // Build pg_dump command using database config from environment variables
  const pgDumpCommand = [
    pgDumpPath,
    '--no-owner',
    '--no-privileges',
    `-h ${database.host}`,
    `-p ${database.port}`,
    `-U ${database.user}`,
    `-d ${database.database}`,
    `-f ${dumpFilePath}`,
  ].join(' ');

  Logger.info(`Creating database dump: ${dumpFileName}`);

  try {
    const { stderr } = await execAsync(pgDumpCommand, { env });

    if (stderr && !stderr.includes('WARNING')) {
      Logger.warn(`pg_dump warnings: ${stderr}`);
    }

    if (!fs.existsSync(dumpFilePath)) {
      throw new Error('Database dump file was not created');
    }

    // Clean up problematic lines that cause restore errors
    // Remove \unrestrict commands (non-standard commands from extensions/encryption features)
    await cleanupDumpFile(dumpFilePath);

    const stats = fs.statSync(dumpFilePath);
    Logger.info(`Database dump created successfully: ${dumpFileName} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);

    return dumpFilePath;
  } catch (error) {
    Logger.error(`Failed to create database dump: ${error.message}`);
    throw error;
  }
}

/**
 * Upload file to S3 in backup folder
 * Note: S3 folders are created automatically when files are uploaded with folder prefixes
 * @param {string} filePath - Path to the file to upload
 * @returns {Promise<Object>} Upload response with S3 key and URL
 */
async function uploadToS3(filePath) {
  const fileName = path.basename(filePath);
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  // Create S3 key in backup folder: backup/YYYY/MM/DD/filename
  // The 'backup' folder will be created automatically in S3 when this file is uploaded
  const s3Key = `VB-Brothers-DB-Backup/${year}/${month}/${day}/${fileName}`;
  const bucketName = Vars.aws.bucket;

  Logger.info(`Uploading to S3 bucket: ${bucketName}`);
  Logger.info(`S3 key (backup folder path): ${s3Key}`);

  try {
    const fileContent = fs.readFileSync(filePath);
    const contentType = fileName.endsWith('.gz') ? 'application/gzip' : 'application/sql';

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
      Body: fileContent,
      ContentType: contentType,
      ServerSideEncryption: 'AES256', // Optional: Enable server-side encryption
    });

    await s3.send(command);

    // The backup folder structure is automatically created in S3
    Logger.info(`Backup folder structure created/verified in S3: backup/${year}/${month}/${day}/`);

    const url = `https://${bucketName}.s3.${Vars.aws.region}.amazonaws.com/${s3Key}`;
    const stats = fs.statSync(filePath);

    Logger.info(
      `File uploaded successfully to S3 bucket '${bucketName}' in backup folder: ${s3Key} `
      + `(${(stats.size / 1024 / 1024).toFixed(2)} MB)`,
    );

    return {
      key: s3Key,
      url,
      fileName,
      size: stats.size,
      bucket: bucketName,
    };
  } catch (error) {
    Logger.error(`Failed to upload file to S3 bucket '${bucketName}': ${error.message}`);
    throw error;
  }
}

/**
 * Clean up local files
 * @param {string[]} filePaths - Array of file paths to delete
 */
function cleanupFiles(filePaths) {
  filePaths.forEach((filePath) => {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        Logger.info(`Cleaned up local file: ${path.basename(filePath)}`);
      }
    } catch (error) {
      Logger.warn(`Failed to delete file ${filePath}: ${error.message}`);
    }
  });
}

/**
 * Send email notification after successful backup upload
 * @param {Object} uploadResult - Result object from S3 upload containing key, url, fileName, size
 * @param {Date} backupDate - Date and time when backup was completed
 */
async function sendBackupNotificationEmail(uploadResult, backupDate) {
  try {
    // Use emailId as recipient (can be configured via BACKUP_NOTIFICATION_EMAIL env var if needed)
    const recipientEmail = process.env.BACKUP_NOTIFICATION_EMAIL || Vars.email.id;

    // Format backup date and time
    const formattedDate = backupDate.toLocaleString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
    });

    // Format file size
    const fileSizeMB = (uploadResult.size / 1024 / 1024).toFixed(2);

    // Create email subject
    const subject = `Vora Brothers Database Backup Completed Successfully - ${formattedDate}`;

    // Create email HTML content
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body {
              font-family: Arial, sans-serif;
              line-height: 1.6;
              color: #333;
              max-width: 600px;
              margin: 0 auto;
              padding: 20px;
            }
            .header {
              background-color: #4CAF50;
              color: white;
              padding: 20px;
              text-align: center;
              border-radius: 5px 5px 0 0;
            }
            .content {
              background-color: #f9f9f9;
              padding: 20px;
              border: 1px solid #ddd;
              border-top: none;
              border-radius: 0 0 5px 5px;
            }
            .info-row {
              margin: 10px 0;
              padding: 8px;
              background-color: white;
              border-left: 3px solid #4CAF50;
              padding-left: 15px;
            }
            .label {
              font-weight: bold;
              color: #555;
            }
            .value {
              color: #333;
              margin-top: 5px;
            }
            .footer {
              margin-top: 20px;
              padding-top: 20px;
              border-top: 1px solid #ddd;
              font-size: 12px;
              color: #777;
              text-align: center;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>✓ Vora Brothers Database Backup Completed Successfully</h2>
          </div>
          <div class="content">
            <p>This is a confirmation that your Vora Brothers database backup has been completed and uploaded to S3 storage successfully.</p>
            
            <div class="info-row">
              <div class="label">Backup Date & Time:</div>
              <div class="value">${formattedDate}</div>
            </div>
            
            <div class="info-row">
              <div class="label">File Name:</div>
              <div class="value">${uploadResult.fileName}</div>
            </div>
            
            <div class="info-row">
              <div class="label">File Size:</div>
              <div class="value">${fileSizeMB} MB</div>
            </div>
            
            <div class="info-row">
              <div class="label">S3 Location:</div>
              <div class="value">${uploadResult.key}</div>
            </div>
            
            <div class="info-row">
              <div class="label">S3 URL:</div>
              <div class="value"><a href="${uploadResult.url}" target="_blank">${uploadResult.url}</a></div>
            </div>
            
            <div class="footer">
              <p>This is an automated notification from the Vora Brothers Database Backup Service.</p>
            </div>
          </div>
        </body>
      </html>
    `;

    // Send email
    await MailService.send(recipientEmail, subject, html);
    Logger.info(`Backup notification email sent successfully to ${recipientEmail}`);
  } catch (error) {
    // Log error but don't throw - email failure should not affect backup process
    Logger.error(`Failed to send backup notification email: ${error.message}`);
    Logger.error(error.stack);
  }
}

/**
 * Main function to perform database backup
 * Creates dump, uploads to S3 (without compression), and cleans up local files
 */
async function performDatabaseBackup() {
  let dumpFilePath = null;

  try {
    Logger.info('Starting database backup process...');

    // Step 1: Create database dump
    dumpFilePath = await createDatabaseDump();

    // Step 2: Upload to S3 (without compression)
    const uploadResult = await uploadToS3(dumpFilePath);

    // Step 3: Clean up local files
    cleanupFiles([dumpFilePath]);

    Logger.info(
      'Database backup completed successfully. '
      + `S3 Location: ${uploadResult.key} `
      + `(${(uploadResult.size / 1024 / 1024).toFixed(2)} MB)`,
    );

    // Step 4: Send email notification (only after successful backup and upload)
    const backupCompletionDate = new Date();
    await sendBackupNotificationEmail(uploadResult, backupCompletionDate);

    return {
      success: true,
      s3Key: uploadResult.key,
      s3Url: uploadResult.url,
      fileName: uploadResult.fileName,
      size: uploadResult.size,
    };
  } catch (error) {
    Logger.error(`Database backup failed: ${error.message}`);
    Logger.error(error.stack);

    // Clean up files even on error
    const filesToCleanup = [dumpFilePath].filter(Boolean);
    cleanupFiles(filesToCleanup);

    return {
      success: false,
      error: error.message,
    };
  }
}

module.exports = performDatabaseBackup;
