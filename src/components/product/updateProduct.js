const Joi = require('joi');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');

// Update Product

exports.validationSchema = {
  params: Joi.object({
    product_id: Schema.uuid().required(),
  }),

  body: Joi.object({
    code: Schema.product.code().required(),
    category_id: Schema.uuid().required(),
    name: Schema.name().required(),
    purchase_price: Joi.number().min(0).required(),
    price: Joi.number().min(0).required(),
    description: Joi.string().max(1000).allow('').required(),
    is_raw_product: Joi.boolean().default(false),
  }),
};

/**
 *
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */
exports.controller = async (req, res, next, db) => {
  const { product_id } = req.params;
  const { code, name, purchase_price, price, description, category_id, is_raw_product } = req.body;

  req.user.generalPermissionCheck('product.update');

  const existingProduct = await db.queryOne('select * from products where id = $1', [product_id]);

  if (existingProduct.code !== code) {
    const existingProductWithSameCode = await db.queryOne('select * from products where LOWER(code) = LOWER($1)', [code]);
    if (existingProductWithSameCode) throw new ServerError('ALREADY_EXISTS', 'Product with same code already exists');
  }

  const product = await db.namedQueryOne(`
        UPDATE products
        SET
          name = $name,
          category_id = $category_id,
          code = $code,
          purchase_price = $purchase_price,
          price = $price,
          description = $description,
          is_raw_product = $is_raw_product
        WHERE id = $product_id
        RETURNING id;
      `, { code, product_id, category_id, name, purchase_price, price, description, is_raw_product });

  if (!product) throw new ServerError('NOT_FOUND', 'Product not found');

  res.status(204).send();
};
