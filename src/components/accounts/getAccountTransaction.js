const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// get account transaction

exports.validationSchema = {
  params: Joi.object({
    account_transaction_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next) => {
  const { account_transaction_id } = req.params;
  const db = await Database.getConnection();

  try {
    const accountTransaction = await db.queryOne(`
      SELECT
        at.*,
        a.store_id as store_id,

        CASE WHEN p.id IS NULL THEN NULL ELSE
          json_build_object(
            'id', p.id,
            'name', p.name,
            'phone_number', p.phone_number,
            'balance', p.balance,
            'type', p.type
          )
        END as associated_party,

        CASE WHEN s.id IS NULL THEN NULL ELSE
          json_build_object(
            'id', s.id,
            'name', s.name
          )
        END as associated_store,

        CASE WHEN u.id IS NULL THEN NULL ELSE
          json_build_object(
            'id', u.id,
            'name', u.name
          )
        END as created_by

      FROM account_transactions at
      LEFT JOIN accounts a ON a.id = at.account_id
      LEFT JOIN parties p ON p.id = at.associated_party_id
      LEFT JOIN stores s ON s.id = p.associated_store_id AND p.type = 'store'
      LEFT JOIN users u ON u.id = at.created_by
      WHERE at.id = $1
    `, [account_transaction_id]);

    if (!accountTransaction) throw new ServerError('NOT_FOUND', 'Account transaction not found');

    req.user.permissionCheck(accountTransaction.store_id, 'store.account');

    res.status(200).json(accountTransaction);

  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
