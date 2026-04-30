const Joi = require('joi');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');
const Schema = require('@/config/validationSchema');

// delete barcode

exports.validationSchema = {
  params: Joi.object({
    code: Schema.barcode().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { code } = req.params;

  req.user.permissionCheck('root');

  const db = await Database.getConnection();

  try {
    const existingBarcode = await db.queryOne(`
      SELECT * FROM barcodes WHERE code = $1
    `, [code]);

    if (!existingBarcode) throw new ServerError('NOT_FOUND', 'Barcode not found');

    await db.query(`
      DELETE FROM barcodes WHERE code = $1
    `, [code]);

    res.status(204).end();
  } finally {
    db.release();
  }
};
