const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list store accounts

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const db = await Database.getConnection();

  try {
    const storeAccounts = await db.queryAll(`
      SELECT *
      FROM accounts
      WHERE store_id = $1
      ORDER BY created_at ASC;
    `, [store_id]);
    res.status(200).json(storeAccounts);
  } finally {
    db.release();
  }

};
