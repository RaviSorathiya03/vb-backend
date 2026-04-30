const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list barcodes

exports.validationSchema = {
  query: Joi.object({
    product_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { product_id } = req.customQuery;

  const db = await Database.getConnection();

  try {
    const barcodes = await db.queryAll(`
      SELECT * FROM barcodes WHERE product_id = $1
    `, [product_id]);

    res.status(200).json(barcodes);
  } finally {
    db.release();
  }
};
