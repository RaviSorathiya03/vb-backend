const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');
const ServerError = require('@/utils/serverError');

// list store account transaction

exports.validationSchema = {
  params: Joi.object({
    account_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    category: Joi.string().valid('party_payment', 'store_payment', 'expense', 'other'),
    limit: Schema.pagination.limit(),
    offset: Schema.pagination.offset(),
  }),
};

exports.controller = async (req, res, next) => {
  const { account_id } = req.params;
  const { category, limit, offset } = req.customQuery;
  const db = await Database.getConnection();

  try {

    const account = await db.queryOne('SELECT store_id FROM accounts WHERE id = $1', [account_id]);

    if (!account) throw new ServerError('NOT_FOUND', 'Account not found');

    req.user.permissionCheck(account.store_id, 'store.account');

    const transactions = await db.queryAll(`

      WITH account_transactions_with_closing_balance AS (
        SELECT
          at.*,
          a.opening_balance,
          (a.opening_balance + SUM(CASE WHEN at.type = 'credit' THEN at.amount ELSE -at.amount END) OVER (ORDER BY at.date ASC, at.id DESC)) as closing_balance
        FROM account_transactions at
        LEFT JOIN accounts a ON a.id = at.account_id
        WHERE at.account_id = $1
        ORDER BY date DESC, at.id DESC
      )

      SELECT
        at.*,

        CASE WHEN p.id IS NULL THEN NULL ELSE
          json_build_object(
            'id', p.id,
            'name', p.name,
            'phone_number', p.phone_number,
            'type', p.type
          )
        END as associated_party,

        CASE WHEN s.id IS NULL THEN NULL ELSE
          json_build_object(
            'id', s.id,
            'name', s.name
          )
        END as associated_store,

        CASE WHEN at.created_by IS NULL THEN NULL ELSE
          json_build_object(
            'id', u.id,
            'name', u.name,
            'phone_number', u.phone_number
          )
        END as created_by

      FROM account_transactions_with_closing_balance at
      LEFT JOIN parties p ON p.id = at.associated_party_id
      LEFT JOIN stores s ON s.id = p.associated_store_id AND p.type = 'store'
      LEFT JOIN users u ON at.created_by = u.id
      WHERE ($2::varchar IS NULL OR at.category = $2)
      ORDER BY date DESC, at.id DESC
      LIMIT $3 OFFSET $4
    `, [account_id, category, limit, offset]);

    res.status(200).json(transactions);

  } finally {
    db.release();
  }
};
