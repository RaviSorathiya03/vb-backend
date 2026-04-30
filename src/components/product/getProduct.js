const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// get Products

exports.validationSchema = {
  params: Joi.object({
    product_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { product_id } = req.params;
  const db = await Database.getConnection();

  try {
    const product = await db.queryOne(`
        SELECT
          p.*,
          json_build_object(
            'id', pc.id,
            'name', pc.name
          ) AS category,

          (
            SELECT
              COALESCE(array_agg(
                json_build_object(
                  'stock', COALESCE(i.stock, 0),
                  'booked', COALESCE(i.booked, 0),
                  'min_stock', COALESCE(i.min_stock, 0),
                  'location', i.location,
                  'max_quantity', i.max_quantity,
                  'max_order_quantity_percent', i.max_order_quantity_percent,
                  'store', json_build_object(
                    'id', s.id,
                    'name', s.name,
                    'address', s.address
                  )
                )
              ), '{}') as stores
            FROM stores s
            LEFT JOIN inventories i ON i.store_id = s.id AND i.product_id = p.id
          ) as inventories,

          (
            SELECT COALESCE(array_agg(
              json_build_object(
                'id', pi.id,
                'image', pi.image,
                'is_primary', pi.is_primary
              )
            ), '{}')
            FROM product_images pi
            WHERE pi.product_id = p.id
          ) AS images

        FROM products p
        LEFT JOIN product_categories pc ON p.category_id = pc.id
        WHERE p.id = $1
      `, [product_id]);

    if (!product) throw new ServerError('NOT_FOUND', 'Product not found');

    res.status(200).json(product);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
