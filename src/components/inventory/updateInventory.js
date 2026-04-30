const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// update inventories

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),

  body: Joi.object({
    product_id: Schema.uuid().required(),
    location: Joi.string().max(100).allow('').required(),
    min_stock: Joi.number().min(0).required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { product_id, location, min_stock } = req.body;

  req.user.permissionCheck(store_id, 'inventory.update');

  const db = await Database.getConnection();

  try {

    await db.query(`
      INSERT INTO inventories (store_id, product_id, location, min_stock)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (store_id, product_id) DO UPDATE
      SET location = $3, min_stock = $4
    `, [store_id, product_id, location, min_stock]);

    res.status(204).end();
  } finally {
    db.release();
  }
};
