const Joi = require('joi');
const Schema = require('@/config/validationSchema');

const getTopPartiesSqlStmt = `--sql
  SELECT
    p.id,
    p.name,
    p.phone_number,
    p.address,
    COUNT(DISTINCT t.id)::integer as total_transactions,
    COALESCE(SUM(t.total), 0) as total_amount
  FROM parties p
  LEFT JOIN transactions t ON t.party_id = p.id AND t.type = 'sale' AND t.sale_bill = true
  WHERE
    t.store_id = $1
    AND ($2::timestamp is null OR t.date >= $2)
    AND ($3::timestamp is null OR t.date <= $3)
  GROUP BY p.id, p.name, p.phone_number, p.address
  ORDER BY total_amount DESC
  LIMIT $4;
`;

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    start_date: Joi.date(),
    end_date: Joi.date(),
    limit: Joi.number().integer().min(1).max(100)
      .default(10),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;
  const { start_date, end_date, limit = 10 } = req.query;

  const metaData = await db.queryAll(getTopPartiesSqlStmt, [
    store_id,
    start_date || null,
    end_date || null,
    limit,
  ]);

  res.status(200).json(metaData);
};
