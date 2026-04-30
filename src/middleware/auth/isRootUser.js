const ServerError = require('../../utils/serverError');

const isRootUser = (req, res, next) => {
  if (!req.user || !req.user.is_root_user) throw new ServerError('UNAUTHORIZED');
  next();
};

module.exports = isRootUser;
