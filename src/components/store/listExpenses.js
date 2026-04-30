const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list store expenses

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    search: Joi.string().allow('', null).default(''),
    limit: Schema.pagination.limit(),
    offset: Schema.pagination.offset(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id } = req.params;
  const { limit, offset, search } = req.customQuery;
  req.user.permissionCheck(store_id, 'store.account');
  const db = await Database.getConnection();

  try {

    const expenses = await db.queryAll(`
      SELECT
        at.*,
        json_build_object(
          'id', a.id,
          'name', a.name
        ) as account
      FROM account_transactions at
      LEFT JOIN accounts a ON a.id = at.account_id
      WHERE at.category = 'expense'
      AND a.store_id = $4
      AND (
        at.description ILIKE '%' || $1 || '%'
        OR at.amount::text ILIKE '%' || $1 || '%'
      )
      ORDER BY at.date DESC, at.id DESC
      LIMIT $2 OFFSET $3
    `, [search, limit, offset, store_id]);

    res.status(200).json(expenses);
  } finally {
    db.release();
  }
};
