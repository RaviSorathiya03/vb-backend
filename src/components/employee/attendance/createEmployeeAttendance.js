const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    employee_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    date: Joi.date().iso().required(),
    day_count: Joi.number().min(0).max(1).required(),
    day_salary: Joi.number().min(0).required(),
    remark: Joi.string().max(1000).allow('', null).optional(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { employee_id } = req.params;
  const { date, day_count, day_salary, remark } = req.body;

  const employee = await db.queryOne('SELECT * FROM employees WHERE id = $1', [employee_id]);
  if (!employee) throw new ServerError('NOT_FOUND', 'Employee not found');
  req.user.permissionCheck(employee.store_id, 'employee.update');

  try {
    await db.query('BEGIN');

    const attendance = await db.query(`
      INSERT INTO employee_attendance (employee_id, date, day_count, day_salary, remark, created_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [employee_id, date, day_count, day_salary, remark, req.user.id]);

    await db.query(`
      UPDATE employees SET
        balance = balance + $1
      WHERE id = $2
    `, [day_salary, employee_id]);

    await db.query('COMMIT');

    res.status(200).json(attendance);
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }

};
