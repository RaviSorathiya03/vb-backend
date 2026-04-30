/**
 * Get the top products by all-time sales
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {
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
      LEFT JOIN transactions t ON t.id = ti.transaction_id
      GROUP BY p.id, p.name
      ORDER BY net_quantity_sold DESC
      LIMIT 10;
    `);

    res.status(200).json(topProducts);
  } catch (error) {
    next(error);
  }
};
