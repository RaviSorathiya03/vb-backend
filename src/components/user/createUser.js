const Joi = require("joi");
const bcrypt = require("bcryptjs");
const Schema = require("@/config/validationSchema");
const Database = require("@/service/database");
const { email } = require("@/config/var");

exports.validationSchema = {
  body: Joi.object({
    name: Schema.name().required(),
    phone_number: Schema.phoneNumber().required(),
    password: Schema.password().required(),
    email: Schema.email().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { name, phone_number, email, password } = req.body;

  const db = await Database.getConnection();

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await db.queryOne(
      `
        INSERT INTO users (name, phone_number,email, password)
        VALUES ($1, $2, $3, $4) RETURNING *
      `,
      [name, phone_number, email, hashedPassword]
    );

    delete user.password;

    res.status(200).json(user);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
