const Joi = require('joi');
const Schema = require('@/config/validationSchema');

const getMonthlyTopProductsSqlStmt = `--sql
  SELECT
    p.id,
    p.name,
    p.code,
    p.price,
    pc.name as category_name,
    COUNT(DISTINCT t.id)::integer as total_transactions,
    COALESCE(SUM(ti.quantity), 0) as total_quantity_sold,
    COALESCE(SUM(ti.total), 0) as total_amount
  FROM products p
  LEFT JOIN product_categories pc ON pc.id = p.category_id
  LEFT JOIN transaction_items ti ON ti.product_id = p.id
  LEFT JOIN transactions t ON t.id = ti.transaction_id AND t.type = 'sale' AND t.sale_bill = true
  WHERE
    t.store_id = $1
    AND EXTRACT(MONTH FROM t.date) = $2
    AND EXTRACT(YEAR FROM t.date) = $3
  GROUP BY p.id, p.name, p.code, p.price, pc.name
  ORDER BY total_amount DESC
  LIMIT $4;
`;

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    month: Schema.month().required(),
    year: Schema.year().required(),
    limit: Joi.number().integer().min(1).max(100)
      .default(10),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;
  const { month, year, limit = 10 } = req.query;

  // Add 1 to month to match SQL EXTRACT (1-based)
  const metaData = await db.queryAll(getMonthlyTopProductsSqlStmt, [
    store_id,
    month + 1,
    year,
    limit,
  ]);

  res.status(200).json(metaData);
};
