const Joi = require("joi");
const Schema = require("@/config/validationSchema");

// create employee

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    name: Schema.name().required(),
    phone_number: Schema.phoneNumber().required(),
    address: Schema.address().allow("", null),
    job_title: Schema.name().allow("", null),
    daily_salary: Joi.number().min(0).required(),
    opening_balance: Joi.number().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;
  const {
    name,
    phone_number,
    address,
    job_title,
    daily_salary,
    opening_balance,
  } = req.body;

  req.user.permissionCheck(store_id, "employee.create");

  const employee = await db.queryOne(
    `--sql
    INSERT INTO employees
      (
        store_id, name, phone_number, address, job_title,
        daily_salary,opening_balance, created_by, updated_by
      )
    VALUES
      (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9
      )
    RETURNING *
  `,
    [
      store_id,
      name,
      phone_number,
      address,
      job_title,
      daily_salary,
      opening_balance,
      req.user.id,
      req.user.id,
    ]
  );

  res.status(200).json(employee);
};
