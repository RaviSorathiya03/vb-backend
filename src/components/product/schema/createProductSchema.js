const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const { updateProductPriceBasedOnSchema } = require('./product.service');

exports.validationSchema = {

  body: Joi.object({
    product_id: Schema.uuid().required(),

    items: Joi.array().items(
      Joi.object({
        product_id: Schema.uuid(),
        quantity: Joi.number().min(0).required(),
        remark: Joi.string().allow('', null).max(500).optional(),
      }),
    ).unique((a, b) => a.product_id === b.product_id).min(1),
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
  const { product_id, items, additional_charges, description } = req.body;
  req.user.generalPermissionCheck('product.schema.create');

  try {
    await db.query('BEGIN');

    const schema = await db.queryOne(`
      INSERT INTO product_schemas (product_id, additional_charges, description, created_by, updated_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [product_id, additional_charges, description, req.user.id, req.user.id]);

    const pm = Database.parameter();

    const insertValueQuery = items.map((itm) => `(${pm.i(schema.id)}, ${pm.i(itm.product_id)}, ${pm.i(itm.quantity)}, ${pm.i(itm.remark)})`);

    await db.query(`
      INSERT INTO product_schema_items (product_schema_id, product_id, quantity, remark)
      VALUES ${insertValueQuery.join(',')}
    `, pm.values);

    await db.query('COMMIT');
    await updateProductPriceBasedOnSchema(db, schema.id);

    res.status(200).json(schema);

  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
};
