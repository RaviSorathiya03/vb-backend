const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// get store account

exports.validationSchema = {
  params: Joi.object({
    account_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { account_id } = req.params;
  const db = await Database.getConnection();

  try {
    const account = await db.queryOne(`
      SELECT *
      FROM accounts
      WHERE id = $1
    `, [account_id]);

    if (!account) throw new ServerError('NOT_FOUND', 'Store account not found');

    req.user.permissionCheck(account.store_id, 'store.account');

    res.status(200).json(account);
  } finally {
    db.release();
  }
};
