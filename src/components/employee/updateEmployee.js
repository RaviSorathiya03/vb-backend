const Joi = require("joi");
const Schema = require("@/config/validationSchema");
const ServerError = require("@/utils/serverError");
// update employee

exports.validationSchema = {
  params: Joi.object({
    employee_id: Schema.uuid().required(),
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
  const { employee_id } = req.params;
  const {
    name,
    phone_number,
    address,
    job_title,
    daily_salary,
    opening_balance,
  } = req.body;

  const existingEmployee = await db.queryOne(
    `
    SELECT * FROM employees WHERE id = $1
  `,
    [employee_id]
  );

  if (!existingEmployee)
    throw new ServerError("NOT_FOUND", "Employee not found");

  req.user.permissionCheck(existingEmployee.store_id, "employee.update");

  const employee = await db.queryOne(
    `--sql
    UPDATE employees
    SET
      name = $2,
      phone_number = $3,
      address = $4,
      job_title = $5,
      daily_salary = $6,
      opening_balance = $7,
      updated_by = $8
    WHERE id = $1
    RETURNING *
  `,
    [
      employee_id,
      name,
      phone_number,
      address,
      job_title,
      daily_salary,
      opening_balance,
      req.user.id,
    ]
  );

  res.status(200).json(employee);
};
