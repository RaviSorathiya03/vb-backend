const nodemailer = require('nodemailer');
const Var = require('../../config/var');
const Logger = require('../logger');

const transport = nodemailer.createTransport({
  host: Var.email.smtpHost,
  port: Var.email.smtpPort,
  secure: false, // true for 465, false for other ports
  auth: {
    user: Var.email.id,
    pass: Var.email.password,
  },
  pool: true, // Use connection pooling
  maxConnections: 5, // Maximum number of connections in the pool
  maxMessages: 100, // Maximum number of messages to send per connection
  rateDelta: 1000, // Time window for rate limiting
  rateLimit: 5, // Maximum number of messages per rateDelta
  connectionTimeout: 60000, // Connection timeout in milliseconds (60 seconds)
  greetingTimeout: 30000, // Greeting timeout in milliseconds (30 seconds)
  socketTimeout: 60000, // Socket timeout in milliseconds (60 seconds)
  // Don't throw errors on connection close
  ignoreTLS: false,
  requireTLS: false,
});

// Handle transport errors
transport.on('error', (error) => {
  Logger.error('Transport error:', { stack: error.stack, message: error.message });
});

module.exports = transport;
