const isRootUser = require('./isRootUser');
const privateRoute = require('./privateRoute');
const validateToken = require('./validateToken');

module.exports = {
  isRootUser,
  validateToken,
  privateRoute,
};
