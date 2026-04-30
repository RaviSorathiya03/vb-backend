const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');

exports.validationSchema = {
  params: Joi.object({
    party_id: Schema.uuid().required(),
  }),

  query: Joi.object({
    type: Joi.string().valid('credit', 'debit').optional(),
    category: Joi.string()
      .valid(
        'party_payment',
        'sale',
        'purchase',
        'sale_return',
        'purchase_return',
        'stock_send',
        'stock_receive'
      )
      .optional(),
    from: Joi.date().iso().optional(),
    to: Joi.date().iso().optional(),
    store_id: Joi.string().uuid().optional(),
    source: Joi.string().valid('web', 'mobile').optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { party_id } = req.params;
  const { type, category, from, to, store_id } = req.customQuery;

  const db = await Database.getConnection();

  try {
    const party = await db.queryOne(
      'SELECT store_id, opening_balance FROM parties WHERE id = $1',
      [party_id]
    );

    if (!party) throw new ServerError('NOT_FOUND', 'Party not found');

    req.user.permissionCheck(party.store_id, 'party.read');

    const pm = Database.parameter();
    pm.i(party_id);

    let whereClause = 'TRUE';

    if (type) whereClause += ` AND ptwcb.type = ${pm.i(type)}`;
    if (category) whereClause += ` AND ptwcb.category = ${pm.i(category)}`;
    if (from) whereClause += ` AND ptwcb.date >= ${pm.i(from)}::date`;
    if (to) whereClause += ` AND ptwcb.date <= ${pm.i(to)}::date`;

    const transactions = await db.queryAll(
      `
      WITH party_transactions AS (

        SELECT
          at.id,
          'party_payment' as _type,
          at.account_id,
          at.serial_number,
          at.type,
          at.category,
          at.date,
          at.amount,
          at.description,
          at.created_at,
          at.created_by,
          at.associated_party_id as party_id,
          NULL as "from",
          NULL as status
        FROM account_transactions at
        WHERE at.associated_party_id = $1
          AND at.category = 'party_payment'
          ${store_id
        ? `AND at.account_id IN (
                SELECT id FROM accounts WHERE store_id = ${pm.i(store_id)}
              )`
        : ''
      }

        UNION ALL

        SELECT
          t.id,
          'transaction' as _type,
          NULL as account_id,
          t.serial_number,
          (
            CASE
              WHEN t.type = 'sale' THEN 'debit'
              WHEN t.type = 'purchase' THEN 'credit'
              WHEN t.type = 'sale_return' THEN 'credit'
              WHEN t.type = 'purchase_return' THEN 'debit'
              WHEN t.type = 'stock_send' THEN 'debit'
              WHEN t.type = 'stock_receive' THEN 'credit'
            END
          ) as type,
          t.type as category,
          t.date,
          t.total as amount,
          t.remark as description,
          t.created_at,
          t.created_by,
          t.party_id,
          NULL as "from",
          NULL as status
        FROM transactions t
        WHERE t.party_id = $1
          AND t.type IN (
            'sale',
            'purchase',
            'sale_return',
            'purchase_return',
            'stock_send',
            'stock_receive'
          )
          ${store_id
        ? `AND t.store_id = ${pm.i(store_id)}`
        : ''
      }
      ),

      party_transactions_with_closing_balance AS (
        SELECT
          pt.*,
          (
            ${pm.i(party.opening_balance)} +
            SUM(
              CASE
                WHEN pt.type = 'credit' THEN pt.amount
                WHEN pt.type = 'debit' THEN -pt.amount
              END
            ) OVER (
              ORDER BY pt.date ASC, pt.created_at ASC
            )
          ) as closing_balance
        FROM party_transactions pt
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
      ORDER BY ptwcb.date DESC, ptwcb.created_at DESC
      `,
      pm.values
    );

    res.status(200).json(transactions);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};