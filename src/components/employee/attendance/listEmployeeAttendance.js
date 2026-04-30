const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');

exports.validationSchema = {
  params: Joi.object({
    employee_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    from: Joi.date().iso().required(),
    to: Joi.date().iso().min(Joi.ref('from')).required(),
    limit: Schema.pagination.limit(),
    offset: Schema.pagination.offset(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { employee_id } = req.params;
  const { from, to, limit, offset } = req.query;

  const pm = Database.parameter();
  let whereClause = `employee_id = ${pm.i(employee_id)}`;

  if (from) whereClause += ` AND date >= ${pm.i(from)}`;
  if (to) whereClause += ` AND date <= ${pm.i(to)}`;

  const attendance = await db.queryAll(`
    SELECT * FROM employee_attendance
    WHERE ${whereClause}
    ORDER BY date DESC
    LIMIT ${pm.i(limit)}
    OFFSET ${pm.i(offset)}
  `, pm.values);

  res.status(200).json(attendance);
};
