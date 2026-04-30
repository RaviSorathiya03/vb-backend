const Joi = require('joi');
const Schema = require('@/config/validationSchema');

const getCategorySalesSqlStmt = `--sql
  SELECT
    pc.id as category_id,
    pc.name as category_name,
    COALESCE(SUM(ti.quantity), 0) as total_quantity_sold,
    COALESCE(SUM(ti.total), 0) as total_amount
  FROM product_categories pc
  LEFT JOIN products p ON p.category_id = pc.id
  LEFT JOIN transaction_items ti ON ti.product_id = p.id
  LEFT JOIN transactions t ON t.id = ti.transaction_id AND t.type = 'sale' AND t.sale_bill = true
  WHERE
    t.store_id = $1
    AND ($2::timestamp is null OR t.date >= $2)
    AND ($3::timestamp is null OR t.date <= $3)
  GROUP BY pc.id, pc.name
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

  const metaData = await db.queryAll(getCategorySalesSqlStmt, [
    store_id,
    start_date || null,
    end_date || null,
    limit,
  ]);

  res.status(200).json(metaData);
};
