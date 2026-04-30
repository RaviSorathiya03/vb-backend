const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  params: Joi.object({
    product_schema_id: Schema.uuid().required(),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
  const { product_schema_id } = req.params;

  req.user.generalPermissionCheck('product.schema.delete');

  try {
    await db.query('BEGIN');

    await db.query(`
      delete from product_schema_items where product_schema_id = $1
    `, [product_schema_id]);

    await db.query(`
      delete from product_schemas where id = $1
    `, [product_schema_id]);

    await db.query('COMMIT');

    res.status(204).end();

  } catch (e) {
    await db.query('ROLLBACK');
    throw e;
  }

};
