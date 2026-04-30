const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// get employee

exports.validationSchema = {
  params: Joi.object({
    employee_id: Schema.uuid().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { employee_id } = req.params;

  const employee = await db.queryOne(`
    SELECT * FROM employees WHERE id = $1
  `, [employee_id]);

  if (!employee) throw new ServerError('NOT_FOUND', 'Employee not found');
  req.user.permissionCheck(employee.store_id, 'employee.read');

  res.status(200).json(employee);
};
