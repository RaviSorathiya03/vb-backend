const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  query: Joi.object({
    month: Schema.month().default(new Date().getMonth()),
    year: Schema.year().default(new Date().getFullYear()),
  }),
};

/**
 * Get the top products by net sales for the current month
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
  const { month, year } = req.customQuery;

  const startDate = new Date(year, month, 1);
  const endDate = new Date(year, month + 1, 0);

  try {
    const topProducts = await db.queryAll(`--sql
      SELECT
        p.id,
        p.name,
        COALESCE(SUM(
          CASE
            WHEN t.type = 'sale' THEN ti.quantity
            WHEN t.type = 'sale_return' THEN -ti.quantity
            ELSE 0
          END
        ), 0) AS net_quantity_sold,
        COALESCE(SUM(
          CASE
            WHEN t.type = 'sale' THEN ti.total
            WHEN t.type = 'sale_return' THEN -ti.total
            ELSE 0
          END
        ), 0) AS net_sales_amount
      FROM products p
      LEFT JOIN transaction_items ti ON ti.product_id = p.id
      LEFT JOIN transactions t ON t.id = ti.transaction_id AND t.date BETWEEN $1 AND $2
      GROUP BY p.id, p.name
      ORDER BY net_quantity_sold DESC
      LIMIT 10;
    `, [startDate, endDate]);

    res.status(200).json(topProducts);
  } catch (error) {
    next(error);
  }
};
