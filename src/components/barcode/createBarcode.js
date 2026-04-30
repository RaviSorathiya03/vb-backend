const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// create barcode

exports.validationSchema = {
  body: Joi.object({
    product_id: Schema.uuid().required(),
    quantity: Joi.number().greater(0).required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { product_id, quantity } = req.body;

  const db = await Database.getConnection();

  try {
    const barcode = await db.queryOne(`
      INSERT INTO barcodes (product_id, quantity, created_by, updated_by)
      VALUES ($1, $2, $3, $4)
      RETURNING *
      `, [product_id, quantity, req.user.id, req.user.id]);

    res.status(200).json(barcode);
  } finally {
    db.release();
  }
};
