const Joi = require('joi');
const Schema = require('@/config/validationSchema');

// list store account transaction

exports.validationSchema = {
  query: Joi.object({
    account_id: Schema.uuid(),
    store_id: Schema.uuid().required(),
    category: Joi.string().valid('party_payment', 'store_payment', 'expense', 'other'),
    from: Joi.date().iso(),
    to: Joi.date().iso(),
    limit: Schema.pagination.limit(),
    offset: Schema.pagination.offset(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id, account_id, category, from, to, limit, offset } = req.customQuery;

  req.user.permissionCheck(store_id, 'store.account');

  let whereClause = ' WHERE a.store_id = $store_id ';
  if (account_id) whereClause += ' AND at.account_id = $account_id ';
  if (category) whereClause += ' AND at.category = $category ';
  if (from) whereClause += ' AND at.date >= $from ';
  if (to) whereClause += ' AND at.date <= $to ';

  const transactions = await db.namedQueryAll(`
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
        END as created_by,

        json_build_object(
          'id', a.id,
          'name', a.name,
          'balance', a.balance,
          'type', a.type
        ) as account

      FROM account_transactions at
      LEFT JOIN accounts a ON a.id = at.account_id
      LEFT JOIN parties p ON p.id = at.associated_party_id
      LEFT JOIN stores s ON s.id = p.associated_store_id AND p.type = 'store'
      LEFT JOIN users u ON at.created_by = u.id
      ${whereClause}
      ORDER BY date DESC, at.id DESC
      LIMIT $limit OFFSET $offset
    `, { store_id, account_id, category, from, to, limit, offset });

  res.status(200).json(transactions);

};
