const Joi = require('joi');

const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');

// update user permissions

exports.validationSchema = {
  params: Joi.object({
    user_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    store_id: Schema.uuid().required(),
    permissions: Schema.user.permissions().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { user_id } = req.params;
  const { store_id, permissions } = req.body;
  const db = await Database.getConnection();

  try {

    if (permissions.length === 0) {
      await db.queryOne(`
        DELETE FROM user_permissions WHERE user_id = $1 AND store_id = $2
      `, [user_id, store_id]);
    } else {
      await db.queryOne(`
        INSERT INTO user_permissions (user_id, store_id, permissions)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, store_id) DO UPDATE
        SET permissions = $3
      `, [user_id, store_id, permissions]);
    }

    res.status(204).end();
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
