const cron = require('node-cron');
const Logger = require('../service/logger');
const performDatabaseBackup = require('./jobs/databaseBackup');
const updatePendingAmounts = require('./jobs/updatePendingAmounts');

// ┌────────────── second (optional)
// │ ┌──────────── minute
// │ │ ┌────────── hour
// │ │ │ ┌──────── day of month
// │ │ │ │ ┌────── month
// │ │ │ │ │ ┌──── day of week
// │ │ │ │ │ │
// │ │ │ │ │ │
// * * * * * *

exports.databaseBackupCron = cron.schedule(
  '0 8,12,16 * * *', // 3 times daily at 8am, 12pm, and 4pm
  async () => {
    Logger.info('Starting scheduled database backup...');
    await performDatabaseBackup();
    Logger.info('Scheduled database backup completed');
  },
  {
    scheduled: false,
    timezone: 'Asia/Kolkata',
  },
);

exports.updatePendingAmountsCron = cron.schedule(
  '*/30 * * * * *', // every 30 seconds
  async () => {
    await updatePendingAmounts();
  },
  {
    scheduled: false,
    timezone: 'Asia/Kolkata',
  }
);
