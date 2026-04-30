const Joi = require("joi");
const Database = require("@/service/database");
const Schema = require("@/config/validationSchema");
const ServerError = require("@/utils/serverError");

// list users

exports.validationSchema = {
  params: Joi.object({
    user_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { user_id } = req.params;
  const db = await Database.getConnection();

  try {
    const userQuery = db.queryOne(
      `
        SELECT id, name, phone_number,email
        FROM users WHERE id = $1
        `,
      [user_id]
    );

    const permissionQuery = db.queryAll(
      `
        SELECT store_id, permissions
        FROM user_permissions WHERE user_id = $1
        `,
      [user_id]
    );

    const [user, permissions] = await Promise.all([userQuery, permissionQuery]);

    if (!user) throw new ServerError("NOT_FOUND", "User not found");

    res.status(200).json({ ...user, permissions });
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
