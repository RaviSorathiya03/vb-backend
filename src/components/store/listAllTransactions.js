const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');

// List All Transactions

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),

  query: Joi.object({
    limit: Schema.pagination.limit(),
    serial_number: Joi.number().integer().greater(0).optional(),
    offset: Schema.pagination.offset(),
    type: Joi.string().valid('credit', 'debit').optional(),
    _type: Joi.string().valid('account_transaction', 'transaction').optional(),
    category: Joi.string().valid(
      'party_payment',
      'sale',
      'purchase',
      'sale_return',
      'purchase_return',
      'expense',
      'other',
      'store_payment',
      'stock_send',
      'stock_receive',
    ).optional(),
    from: Joi.date().iso().optional(),
    to: Joi.date().iso().optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { limit, offset, type, category, from, to, serial_number, _type } = req.customQuery;

  const db = await Database.getConnection();

  try {

    req.user.permissionCheck(store_id, 'store.account');

    const pm = Database.parameter();
    pm.i(store_id);

    let acWhereClause = ' ';
    let trWhereClause = ' ';

    if (_type) {
      if (_type === 'transaction') acWhereClause += ' AND FALSE';
      if (_type === 'account_transaction') trWhereClause += ' AND FALSE';
    }

    if (serial_number) {
      acWhereClause += ` AND at.serial_number = ${pm.i(serial_number)}`;
      trWhereClause += ` AND serial_number = ${pm.i(serial_number)}`;
    }

    if (type) {
      acWhereClause += ` AND at.type = ${pm.i(type)}`;
      trWhereClause += `
              AND CASE
                WHEN type = 'sale' OR type = 'stock_send' OR type = 'purchase_return' THEN 'credit'
                WHEN type = 'purchase' OR type = 'stock_receive' OR type = 'sale_return' THEN 'debit'
              END = ${pm.i(type)}`;
    }

    if (category) {
      acWhereClause += ` AND at.category = ${pm.i(category)}`;
      trWhereClause += ` AND type = ${pm.i(category)}`;
    }

    if (from) {
      acWhereClause += ` AND at.date >= ${pm.i(from.toISOString())}`;
      trWhereClause += ` AND date >= ${pm.i(from.toISOString())}`;
    }
    if (to) {
      acWhereClause += ` AND at.date <= ${pm.i(to.toISOString())}`;
      trWhereClause += ` AND date <= ${pm.i(to.toISOString())}`;
    }

    const transactions = await db.queryAll(`

      WITH
        all_transactions AS (
          SELECT
            at.id,
            'account_transaction' as _type,
            at.account_id,
            at.serial_number,
            at.type,
            at.category,
            at.date,
            at.amount,
            at.description,
            at.created_at,
            at.created_by,
            at.associated_party_id
          FROM account_transactions at
          LEFT JOIN accounts a ON a.id = at.account_id
          WHERE a.store_id = $1 ${acWhereClause}
          UNION ALL
          SELECT
            id,
            'transaction' as _type,
            null as account_id,
            serial_number,
            (
              CASE
                WHEN type = 'sale' OR type = 'stock_send' OR type = 'purchase_return' THEN 'credit'
                WHEN type = 'purchase' OR type = 'stock_receive' OR type = 'sale_return' THEN 'debit'
              END
            ) as type,
            type as category,
            date,
            total as amount,
            remark as description,
            created_at,
            created_by,
            party_id as associated_party_id
          FROM transactions
          WHERE store_id = $1 ${trWhereClause}
        )

      SELECT
        at.*,
        CASE WHEN at.account_id IS NOT NULL THEN json_build_object(
          'id', a.id,
          'name', a.name
        ) ELSE NULL END as account
      FROM all_transactions at
      LEFT JOIN accounts a ON a.id = at.account_id
      ORDER BY date DESC, id DESC
      LIMIT ${pm.i(limit)} OFFSET ${pm.i(offset)}
    `, pm.values);

    res.status(200).json(transactions);
  } finally {
    db.release();
  }
};
