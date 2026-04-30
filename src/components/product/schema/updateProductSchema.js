const Joi = require('joi');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');
const { updateProductPriceBasedOnSchema } = require('./product.service');

exports.validationSchema = {
  params: Joi.object({
    product_schema_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    product_id: Schema.uuid().required(),
    items: Joi.array().items(
      Joi.object({
        product_id: Schema.uuid(),
        quantity: Joi.number().min(0).required(),
        remark: Joi.string().allow('', null).max(500).optional(),
      }),
    ),
    additional_charges: Joi.array().items(
      Joi.object({
        name: Joi.string().required(),
        amount: Joi.number().min(0).required(),
      }),
    ).max(5),
    description: Joi.string().allow('', null).optional(),
  }),
};
/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
  const { product_schema_id } = req.params;
  const { product_id, items, additional_charges, description } = req.body;

  req.user.generalPermissionCheck('product.schema.update');

  const existingSchema = await db.queryOne('SELECT * FROM product_schemas WHERE id = $1', [product_schema_id]);

  if (!existingSchema) throw new ServerError('NOT_FOUND', 'Product schema not found');

  try {
    await db.query('BEGIN');

    await db.query('DELETE FROM product_schema_items WHERE product_schema_id = $1', [product_schema_id]);

    await db.queryOne(`
      UPDATE product_schemas
      SET
        product_id = $2,
        additional_charges = $3,
        description = $4,
        updated_by = $5,
        updated_at = current_timestamp
      WHERE id = $1
      RETURNING *
    `, [product_schema_id, product_id, additional_charges, description, req.user.id]);

    const pm = Database.parameter();

    const insertValueQuery = items.map((itm) => `(${pm.i(product_schema_id)}, ${pm.i(itm.product_id)}, ${pm.i(itm.quantity)}, ${pm.i(itm.remark)})`);

    await db.query(`
      INSERT INTO product_schema_items (product_schema_id, product_id, quantity, remark)
      VALUES ${insertValueQuery.join(',')}
    `, pm.values);

    await updateProductPriceBasedOnSchema(db, product_schema_id);

    await db.query('COMMIT');

    res.status(204).end();

  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
};
