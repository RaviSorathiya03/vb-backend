const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    product_conversion_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { product_conversion_id } = req.params;

  const productConversion = await db.queryOne(`
    SELECT
      pc.*,
      json_build_object(
        'id', p.id,
        'name', p.name,
        'price', p.price,
        'purchase_price', p.purchase_price
      ) as product,

      json_build_object(
        'id', u.id,
        'name', u.name
      ) as created_by,

      json_build_object(
        'id', u2.id,
        'name', u2.name
      ) as updated_by
    FROM product_conversions pc
    left join products p on p.id = pc.product_id
    left join users u on u.id = pc.created_by
    left join users u2 on u2.id = pc.updated_by
    WHERE pc.id = $1
  `, [product_conversion_id]);

  if (!productConversion) next(new ServerError('NOT_FOUND', 'Product conversion not found'));

  req.user.permissionCheck(productConversion.store_id, 'productConversion.read');

  const productConversionItems = await db.queryAll(`
    SELECT
      pci.*,
      json_build_object(
        'id', p.id,
        'name', p.name,
        'price', p.price,
        'purchase_price', p.purchase_price
      ) as product
    FROM product_conversion_items pci
    left join products p on p.id = pci.product_id
    WHERE pci.product_conversion_id = $1
  `, [product_conversion_id]);

  res.status(200).json({ ...productConversion, items: productConversionItems });
};
