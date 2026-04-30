const Joi = require('joi');
const Database = require('@/service/database');
const jwt = require('@/utils/jwtToken');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  params: Joi.object({
    session_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {

  const { session_id } = req.params;

  const token = req.headers.authorization;
  if (!token) throw new ServerError('INVALID_DATA', 'Token is required');

  const payload = jwt.decode(token);
  if (!payload || payload.type !== 'session_logout') throw new ServerError('INVALID_DATA', 'Invalid token');

  const db = await Database.getConnection();

  try {

    const session = await db.queryOne('SELECT * FROM sessions WHERE id = $1 AND user_id = $2', [session_id, payload.data.user_id]);
    if (!session) throw new ServerError('INVALID_DATA', 'Session not found');

    await db.query('UPDATE sessions SET is_deleted = TRUE WHERE id = $1', [session_id]);

    res.status(204).send();

  } catch (error) {
    next(error);
  } finally {
    db.release();
  }

};
