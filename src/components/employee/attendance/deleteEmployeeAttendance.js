const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    employee_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    date: Joi.date().iso().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { employee_id } = req.params;
  const { date } = req.body;

  const attendance = await db.queryOne(`
    SELECT
      ea.*,
      e.store_id
    FROM employee_attendance ea
    JOIN employees e ON ea.employee_id = e.id
    WHERE ea.employee_id = $1 AND ea.date = $2
  `, [employee_id, date]);

  if (!attendance) throw new ServerError('NOT_FOUND', 'Attendance not found for the given date');

  req.user.permissionCheck(attendance.store_id, 'employee.update');

  try {
    await db.query('BEGIN');

    await db.query('DELETE FROM employee_attendance WHERE employee_id = $1 AND date = $2', [attendance.employee_id, attendance.date]);

    await db.query(`
      UPDATE employees SET
        balance = balance - $1
      WHERE id = $2
    `, [attendance.day_salary, attendance.employee_id]);

    await db.query('COMMIT');

    res.status(200).json(attendance);
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
};
