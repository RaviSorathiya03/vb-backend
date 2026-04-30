const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// get barcode

exports.validationSchema = {
  params: Joi.object({
    code: Schema.barcode().required(),
  }),
  query: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { code } = req.params;
  const { store_id } = req.customQuery;

  const db = await Database.getConnection();

  try {
    const barcode = await db.queryOne(`
      SELECT
        bc.*,
        json_build_object(
          'id', p.id,
          'name', p.name,
          'purchase_price', p.purchase_price,
          'price', p.price,
          'code', p.code,
          'stock', COALESCE(i.stock, 0),
          'min_stock', COALESCE(i.min_stock, 0),
          'location', i.location
        ) as product
      FROM barcodes bc
      LEFT JOIN products p ON p.id = bc.product_id
      LEFT JOIN inventories i ON i.product_id = p.id AND i.store_id = $2
      WHERE bc.code = $1
    `, [code, store_id]);

    if (!barcode) throw new ServerError('NOT_FOUND', 'Barcode not found');

    req.user.permissionCheck(store_id, 'inventory.read');

    res.status(200).json(barcode);

  } finally {
    db.release();
  }
};
