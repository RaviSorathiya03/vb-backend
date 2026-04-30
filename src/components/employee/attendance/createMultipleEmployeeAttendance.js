const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  body: Joi.object({
    employee_ids: Joi.array().items(Schema.uuid()).unique().min(1)
      .max(100)
      .required(),
    date: Joi.date().iso().required(),
    day_count: Joi.number().min(0).max(1).required(),
    remark: Joi.string().max(1000).allow('', null).optional(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { employee_ids, date, day_count, remark } = req.body;

  try {
    await db.query('BEGIN');

    const attendance = await db.queryAll(`
      INSERT INTO employee_attendance (employee_id, date, day_count, day_salary, remark, created_by)
      SELECT
        id, $2 as date,
        $3 as day_count,
        ($3 * daily_salary) as day_salary,
        $4 as remark,
        $5 as created_by
      FROM employees
      WHERE id = ANY($1::uuid[])
      RETURNING *
    `, [employee_ids, date, day_count, remark, req.user.id]);

    await db.query(`
      UPDATE employees e
      SET
        balance = e.balance + ea.day_salary
      FROM employee_attendance ea
      WHERE
        e.id = ea.employee_id AND
        ea.date = $1
    `, [attendance.map((a) => a.date)]);

    await db.query('COMMIT');

    res.status(200).json(attendance);
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }

};
