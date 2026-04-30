const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// update store account

exports.validationSchema = {
  params: Joi.object({
    account_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    name: Schema.name().required(),
    account_number: Joi.string().max(50).allow('').optional(),
    ifsc_code: Joi.string().max(50).allow('').optional(),
    bank: Joi.string().max(255).allow('').optional(),
    branch: Joi.string().max(255).allow('').optional(),
    upi_id: Joi.string().max(255).allow('').optional(),
    holder_name: Joi.string().max(255).allow('').optional(),
    opening_balance: Joi.number().required(),
    type: Joi.string().valid('saving', 'current').allow('').optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { account_id } = req.params;
  const { name, account_number, ifsc_code, bank, branch, upi_id, holder_name, type, opening_balance } = req.body;

  const db = await Database.getConnection();

  try {

    const account = await db.namedQueryOne(`
      UPDATE accounts
      SET
        name = $name,
        account_number = $account_number,
        ifsc_code = $ifsc_code,
        bank = $bank,
        branch = $branch,
        upi_id = $upi_id,
        holder_name = $holder_name,
        type = $type,
        updated_by = $updated_by,
        updated_at = NOW(),
        opening_balance = $opening_balance,
        balance = (balance - opening_balance + $opening_balance)
      WHERE id = $account_id
      RETURNING *;
      `, {
      name,
      account_number,
      ifsc_code,
      bank,
      branch,
      upi_id,
      holder_name,
      type,
      account_id,
      updated_by: req.user.id,
      opening_balance,
    });

    if (!account) throw new ServerError('NOT_FOUND', 'account not found');
    req.user.permissionCheck(account.store_id, 'store.account');

    res.status(204).end();
  } finally {
    db.release();
  }
};
