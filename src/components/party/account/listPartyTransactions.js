const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');

// List Party Transactions

exports.validationSchema = {
  params: Joi.object({
    party_id: Schema.uuid().required(),
  }),

  query: Joi.object({
    limit: Schema.pagination.limit(),
    offset: Schema.pagination.offset(),
    type: Joi.string().valid('credit', 'debit').optional(),
    category: Joi.string().valid(
      'party_payment',
      'sale',
      'purchase',
      'sale_return',
      'purchase_return',
      'stock_send',
      'stock_receive'
    ).optional(),
    from: Joi.date().iso().optional(),
    to: Joi.date().iso().optional(),
    store_id: Joi.string().uuid().optional(),
    source: Joi.string().valid('web', 'mobile').optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { party_id } = req.params;
  const { limit, offset, type, category, from, to, store_id, source } = req.customQuery;

  const db = await Database.getConnection();


  try {
    const party = await db.queryOne(
      'SELECT store_id FROM parties WHERE id = $1',
      [party_id]
    );
    if (!party) throw new ServerError('NOT_FOUND', 'Party not found');

    req.user.permissionCheck(party.store_id, 'party.read');

    const pm = Database.parameter();
    pm.i(party_id);

    let whereClause = 'TRUE ';
    if (type) whereClause += ` AND ptwcb.type = ${pm.i(type)}`;
    if (category) whereClause += ` AND ptwcb.category = ${pm.i(category)}`;
    if (from) whereClause += ` AND ptwcb.date >= ${pm.i(from.toISOString())}`;
    if (to) whereClause += ` AND ptwcb.date <= ${pm.i(to.toISOString())}`;
    if (source) whereClause += ` AND ptwcb."from" = ${pm.i(source)}`;

    const transactions = await db.queryAll(`
      WITH
        party_transactions AS (
          SELECT
            id,
            'party_payment' as _type,
            account_id,
            serial_number,
            type,
            category,
            date,
            amount,
            description,
            created_at,
            created_by,
            associated_party_id as party_id,
            NULL as "from",
            NULL as status
          FROM account_transactions
          WHERE associated_party_id = $1 
            AND category = 'party_payment'
          ${store_id ? `AND account_id IN (
              SELECT id FROM accounts WHERE store_id = ${pm.i(store_id)}
          )` : ''}

          UNION ALL

          SELECT
            id,
            'transaction' as _type,
            null as account_id,
            serial_number,
            (
              CASE
                WHEN type = 'sale' THEN 'debit'
                WHEN type = 'purchase' THEN 'credit'
                WHEN type = 'sale_return' THEN 'credit'
                WHEN type = 'purchase_return' THEN 'debit'
                WHEN type = 'stock_send' THEN 'debit'
                WHEN type = 'stock_receive' THEN 'credit'
              END
            ) as type,
            type as category,
            date,
            total as amount,
            remark as description,
            created_at,
            created_by,
            party_id,
            NULL as "from",
            NULL as status
          FROM transactions
          WHERE party_id = $1 
            AND type IN (
              'sale',
              'purchase',
              'sale_return',
              'purchase_return',
              'stock_send',
              'stock_receive'
            )
          ${store_id ? `AND store_id = ${pm.i(store_id)}` : ''}
        ),

        party_transactions_with_closing_balance AS (
          SELECT
            pt.id,
            pt._type,
            pt.account_id,
            pt.serial_number,
            pt.type,
            pt.category,
            pt.date,
            pt.amount,
            pt.description,
            pt.created_at,
            pt.created_by,
            pt."from",
            pt.status,
            (p.opening_balance + SUM(
              CASE
                WHEN pt.type = 'credit' THEN pt.amount
                WHEN pt.type = 'debit' THEN -pt.amount
              END
            ) OVER (ORDER BY pt.date ASC, pt.id DESC)) as closing_balance
          FROM party_transactions pt
          LEFT JOIN parties p ON p.id = pt.party_id
          ORDER BY pt.date DESC, pt.id DESC
        )

      SELECT
        ptwcb.*,
        json_build_object(
          'id', a.id,
          'name', a.name
        ) as account
      FROM party_transactions_with_closing_balance ptwcb
      LEFT JOIN accounts a 
        ON a.id = ptwcb.account_id 
        AND ptwcb._type = 'party_payment'
      WHERE ${whereClause}
      ORDER BY date DESC, created_at DESC
      LIMIT ${pm.i(limit)} OFFSET ${pm.i(offset)}
    `, pm.values);

    res.status(200).json(transactions);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};