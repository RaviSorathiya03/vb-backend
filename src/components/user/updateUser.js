const Joi = require("joi");
const bcrypt = require("bcryptjs");
const Schema = require("@/config/validationSchema");
const Database = require("@/service/database");
const ServerError = require("@/utils/serverError");

// update user

exports.validationSchema = {
  params: Joi.object({
    user_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    name: Schema.name().required(),
    phone_number: Schema.phoneNumber().required(),
    password: Schema.password(),
    email: Schema.email().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { user_id } = req.params;
  const { name, phone_number, password, email } = req.body;
  const db = await Database.getConnection();

  try {
    const hashedPassword = password ? await bcrypt.hash(password, 10) : null;

    const user = await db.namedQueryOne(
      `
      UPDATE users SET
        name = $name,
        phone_number = $phone_number,
        email = $email,
        ${hashedPassword ? "password = $password," : ""}
        updated_at = NOW()
      WHERE id = $user_id
      RETURNING id
    `,
      {
        name,
        phone_number,
        email,
        password: hashedPassword,
        user_id,
      }
    );

    if (!user) throw new ServerError("NOT_FOUND", "User not found");

    res.status(204).end();
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
