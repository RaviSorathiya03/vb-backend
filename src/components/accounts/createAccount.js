const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// create store account

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    name: Schema.name().required(),
    account_number: Joi.string().max(50).allow('').optional(),
    ifsc_code: Joi.string().max(50).allow('').optional(),
    bank: Joi.string().max(255).allow('').optional(),
    branch: Joi.string().max(255).allow('').optional(),
    upi_id: Joi.string().max(255).allow('').optional(),
    holder_name: Joi.string().max(255).allow('').optional(),
    opening_balance: Joi.number().default(0),
    type: Joi.string().valid('saving', 'current').allow('').optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { name, account_number, ifsc_code, bank, branch, upi_id, holder_name, type, opening_balance } = req.body;

  req.user.permissionCheck(store_id, 'store.account');

  const db = await Database.getConnection();

  try {

    const storeAccount = await db.namedQueryOne(`
        INSERT INTO accounts
          (store_id, name, account_number, ifsc_code, bank, branch, upi_id,
          holder_name, type, opening_balance, balance, created_by, updated_by)
        VALUES
          ($store_id, $name, $account_number, $ifsc_code, $bank, $branch, $upi_id,
          $holder_name, $type, $opening_balance, $balance, $created_by, $updated_by)
        RETURNING *;
      `, {
      store_id,
      name,
      account_number,
      ifsc_code,
      bank,
      branch,
      upi_id,
      holder_name,
      type,
      opening_balance,
      balance: opening_balance,
      created_by: req.user.id,
      updated_by: req.user.id,
    });

    return res.status(200).json(storeAccount);

  } finally {
    db.release();
  }
};
