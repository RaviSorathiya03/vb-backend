const env = require('./env');

module.exports = {
  env: env.env,
  port: env.port,
  jwtSecret: env.jwtSecret,
  // masterKey: env.masterKey,

  database: {
    host: env.dbHost,
    port: env.dbPort,
    user: env.dbUser,
    password: env.dbPassword,
    database: env.dbDatabase,
  },

  loggerOptions: {
    env: env.env,
    consoleLogLevel: env.consoleLogLevel,
    fileLogLevel: env.fileLogLevel,
    appName: env.serviceName,
  },

  whatsapp: {
    service: env.whatsappService,
  },

  chrome: {
    executablePath: env.chromeExecutablePath,
  },
  aws: {
    region: env.awsRegion,
    accessKeyId: env.awsAccessKeyId,
    secretAccessKey: env.awsSecretAccessKey,
    bucket: env.awsBucketName,
  },

  email: {
    id: env.email,
    password: env.emailPassword,
    smtpHost: env.smtpHost,
    smtpPort: env.smtpPort,
  },

  sms: {
    apiUrl: env.smsCountryApiUrl,
    username: env.smsCountryUsername,
    password: env.smsCountryPassword,
    senderId: env.smsSenderId,
    otpTemplate: env.smsOtpTemplate,
  },
};
