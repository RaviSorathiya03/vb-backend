const Token = require('../../utils/jwtToken');
const ServerError = require('@/utils/serverError');

const validateToken = (req, res, next) => {
  const token = req.headers.authorization || req.cookies.token;
  if (!token) throw new ServerError('UNAUTHORIZED', 'token is required');

  const payload = Token.decode(token);

  if (!payload) throw new ServerError('UNAUTHORIZED', 'invalid token');
  if (!payload.type || payload.type !== 'auth') throw new ServerError('UNAUTHORIZED', 'invalid token');

  req.token = payload.data;

  return next();
};

module.exports = validateToken;
