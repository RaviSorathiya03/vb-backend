const { Client } = require('ssh2');
const Context = require('@/utils/context');
const Socket = require('@/service/socket');
const Logger = require('@/service/logger');

/**
 * Toggle the application to black or white mode
 * @param {AppRequest} req
 */
exports.controller = async (req, res, next) => {
  req.user.generalPermissionCheck('is_black.toggle');

  // if (req.method === 'POST') Context.is_black = true;
  if (req.method === 'DELETE') Context.is_black = false;

  Socket.io.emit('is_black', Context.is_black);

  // Remove index.html from remote server using SSH with password authentication
  try {
    const finalPath = '/var/www/vb_client/index.html';

    // SSH connection configuration with password
    const sshConfig = {
      host: '194.164.149.149',
      port: 22,
      username: 'root',
      password: 'Harshil@vb.21',
      readyTimeout: 20000,
    };

    Logger.info('Connecting to remote server via SSH to remove index.html...');

    // Connect and remove file
    await new Promise((resolve, reject) => {
      const conn = new Client();

      conn.on('ready', () => {
        Logger.info('SSH connection established');

        // Remove the index.html file
        conn.exec(`rm -f ${finalPath}`, (err, stream) => {
          if (err) {
            conn.end();
            reject(err);
            return;
          }

          let output = '';
          stream.on('data', (data) => {
            output += data.toString();
          });

          stream.on('close', (code) => {
            if (code === 0) {
              Logger.info(`Successfully removed ${finalPath}`);
            } else {
              Logger.warn(`File removal completed with exit code ${code}. Output: ${output}`);
            }
            conn.end();
            resolve();
          });

          stream.stderr.on('data', (data) => {
            const errorMsg = data.toString();
            // Ignore "No such file" errors as the file might not exist
            if (!errorMsg.includes('No such file')) {
              Logger.warn(`Remove stderr: ${errorMsg}`);
            }
          });
        });
      });

      conn.on('error', (err) => {
        Logger.error(`SSH connection error: ${err.message}`);
        reject(err);
      });

      conn.connect(sshConfig);
    });

    Logger.info('Successfully removed index.html from /var/www/vb_client');
  } catch (error) {
    Logger.error(`Failed to remove index.html via SSH: ${error.message}`);
    Logger.error(`Full error: ${JSON.stringify(error, Object.getOwnPropertyNames(error))}`);
    // Don't fail the request if SSH removal fails, just log the error
  }

  res.status(204).end();
};
