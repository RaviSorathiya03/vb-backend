/* eslint-disable consistent-return */

// const User = require('../../components/user/user.class');
const ServerError = require('../../utils/serverError');
const Database = require('@/service/database');
const User = require('@/components/user/user.class');
const Token = require('@/utils/jwtToken');
// const vars = require('../config/var');

const privateRoute = async (req, res, next) => {
  const db = await Database.getConnection();

  try {

    const token = req.headers.authorization || req.cookies.token;
    if (!token) throw new ServerError('UNAUTHORIZED', 'token is required');

    const payload = Token.decode(token);

    if (!payload) throw new ServerError('UNAUTHORIZED', 'invalid token');
    if (!payload.type || payload.type !== 'auth') throw new ServerError('UNAUTHORIZED', 'invalid token');

    req.token = payload.data;

    const session = await db.queryOne(`
      SELECT * FROM sessions
      WHERE id = $1 and is_deleted = false and expires_at > NOW()
      `, [req.token.session_id]);

    if (!session) throw new ServerError('UNAUTHORIZED', 'session expired');

    req.user = new User({
      id: session.user_id,
      session_id: session.id,
      is_root_user: req.token.is_root_user,
      permissions: session.permissions,
    });

    next();

  } catch (e) {
    return next(e);
  } finally {
    db.release();
  }
};

module.exports = privateRoute;
