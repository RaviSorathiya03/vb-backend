const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  query: Joi.object({
    store_id: Schema.uuid().required(),
    date: Joi.date().iso().default(new Date()).required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { store_id, date } = req.customQuery;

  req.user.permissionCheck(store_id, 'employee.update');

  const attendance = await db.queryAll(`
    SELECT
      e.*,
      CASE
        WHEN ea.date IS NOT NULL THEN
          json_build_object(
            'date', ea.date,
            'day_count', ea.day_count,
            'day_salary', ea.day_salary,
            'remark', ea.remark
          )
        ELSE null
      END as attendance
    FROM employees e
    LEFT JOIN employee_attendance ea ON e.id = ea.employee_id AND ea.date = $1
    WHERE e.store_id = $2
  `, [date, store_id]);

  res.status(200).json(attendance);
};
