const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    product_schema_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { product_schema_id } = req.params;

  const schema = await db.queryOne(`
    SELECT
      ps.*,
      json_build_object(
        'id', pro.id,
        'code', pro.code,
        'name', pro.name,
        'price', pro.price,
        'purchase_price', pro.purchase_price
      ) as product,

      CASE WHEN ps.created_by IS NULL THEN NULL ELSE
        json_build_object(
          'id', u.id,
          'name', u.name,
          'phone_number', u.phone_number
        )
      END as created_by,

      CASE WHEN ps.updated_by IS NULL THEN NULL ELSE
        json_build_object(
          'id', u2.id,
          'name', u2.name,
          'phone_number', u2.phone_number
        )
      END as updated_by
    FROM product_schemas ps
    LEFT JOIN products pro ON ps.product_id = pro.id
    LEFT JOIN users u ON ps.created_by = u.id
    LEFT JOIN users u2 ON ps.updated_by = u2.id
    WHERE ps.id = $1
  `, [product_schema_id]);

  if (!schema) {
    throw new ServerError('Product schema not found', 404);
  }

  const items = await db.queryAll(`
    SELECT
      psi.*,
      json_build_object(
        'id', pro.id,
        'code', pro.code,
        'name', pro.name,
        'price', pro.price,
        'purchase_price', pro.purchase_price
      ) as product
    FROM product_schema_items psi
    LEFT JOIN products pro ON psi.product_id = pro.id WHERE psi.product_schema_id = $1
    ORDER BY pro.name ASC
  `, [product_schema_id]);

  res.status(200).json({
    ...schema,
    items,
  });
};
