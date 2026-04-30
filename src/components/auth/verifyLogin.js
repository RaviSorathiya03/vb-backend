const Joi = require('joi');
const bcrypt = require('bcryptjs');
const Database = require('@/service/database');
const jwt = require('@/utils/jwtToken');
const ServerError = require('@/utils/serverError');

// verify login

exports.validationSchema = {
  body: Joi.object({
    token: Joi.string().required(),
    code: Joi.string().length(6).required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { code, token } = req.body;

  const payload = jwt.decode(token);

  if (!payload) throw new ServerError('INVALID_DATA', 'Invalid token');
  if (payload.type !== 'otp_verification') throw new ServerError('INVALID_DATA', 'Invalid token type');

  const { user_id } = payload.data;

  const db = await Database.getConnection();

  try {
    const tokenData = await db.queryOne('SELECT * FROM tokens WHERE token = $1 AND expires_at > NOW()', [token]);

    if (!tokenData) throw new ServerError('INVALID_DATA', 'Invalid token');
    if (tokenData.meta.retry_count >= 3) throw new ServerError('ERROR', 'you have exceeded the maximum number of attempts');

    const isValidCode = await bcrypt.compare(code, tokenData.code);

    if (!isValidCode) {
      await db.query('UPDATE tokens SET meta = $1 WHERE token = $2', [{ retry_count: tokenData.meta.retry_count + 1 }, token]);
      throw new ServerError('INVALID_DATA', `Invalid code, now you have ${3 - tokenData.meta.retry_count - 1} attempts left`);
    }

    const user = await db.queryOne('SELECT * FROM users WHERE id = $1', [user_id]);

    if (!user) throw new ServerError('NOT_FOUND', 'User not found');

    const expiryInMilliseconds = 3600000 * 24;
    const currentDate = new Date();
    const expiryDate = new Date(currentDate.getTime() + expiryInMilliseconds);

    if (!user.is_root_user) {
      const session = await db.queryOne(`
          INSERT INTO sessions (user_id, ip_address, user_agent, expires_at, permissions)
          VALUES ($1, $2, $3, $4,
            (
              SELECT array_agg(
                jsonb_build_object('store_id', store_id, 'permissions', permissions)
              )
              FROM user_permissions
              WHERE user_id = $1
            )
          ) RETURNING *
        `, [user.id, req.ip, req.headers['user-agent'], expiryDate.toISOString()]);
      const authToken = jwt.encode(
        {
          type: 'auth',
          data: {
            session_id: session.id,
            user_id: user.id,
            is_root_user: user.is_root_user,
          },
        },
        { expiresIn: expiryInMilliseconds },
      );

      return res.status(200).json({
        token_type: 'access',
        token: authToken,
        user: {
          id: user.id,
          name: user.name,
          is_root_user: user.is_root_user,
        } });
    }

    const session = await db.queryOne(`
        INSERT INTO sessions (user_id, ip_address, user_agent, expires_at)
        VALUES ($1, $2, $3, $4) RETURNING *
      `, [user.id, req.ip, req.headers['user-agent'], expiryDate.toISOString()]);
    const authToken = jwt.encode(
      {
        type: 'auth',
        data: {
          session_id: session.id,
          user_id: user.id,
          is_root_user: user.is_root_user,
        },
      },
      { expiresIn: expiryInMilliseconds },
    );

    return res.status(200).json({
      token_type: 'access',
      token: authToken,
      user: {
        id: user.id,
        name: user.name,
        is_root_user: user.is_root_user,
      } });

  } catch (error) {
    return next(error);
  } finally {
    db.release();
  }
};
