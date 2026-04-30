const Joi = require('joi');
const Schema = require('@/config/validationSchema');

// list employees

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;

  req.user.permissionCheck(store_id, 'employee.read');

  const employees = await db.queryAll(`
    SELECT * FROM employees WHERE store_id = $1
    ORDER BY name ASC
  `, [store_id]);

  res.status(200).json(employees);
};
