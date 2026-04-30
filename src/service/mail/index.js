const Transport = require('./transport');
const Vars = require('../../config/var');
const Logger = require('../logger');

exports.send = async (to, subject, html) => {
  try {
    const result = await Transport.sendMail({ from: Vars.email.id, to, subject, html });
    return result;
  } catch (error) {
    Logger.error('Error sending email:', { stack: error.stack, message: error.message, to, subject });
    throw error;
  }
};
