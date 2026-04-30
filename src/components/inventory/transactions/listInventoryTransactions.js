const Joi = require('joi');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

// list inventory transactions

exports.validationSchema = {
  query: Joi.object({
    store_id: Schema.uuid().required(),
    product_id: Schema.uuid().required(),
    _type: Joi.string().valid('manual', 'transaction').optional(),
    limit: Schema.pagination.limit(),
    offset: Schema.pagination.offset(),
    type: Joi.string().valid('in', 'out').optional(),
    category: Joi.string().valid('manual', 'sale', 'purchase', 'purchase_return', 'sale_return', 'stock_send', 'stock_receive', 'conversion').optional(),
    from: Joi.date().iso().optional(),
    to: Joi.date().iso().optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { store_id, product_id } = req.query;
  const { limit, offset, type, from, to, _type, category } = req.customQuery;

  const db = await Database.getConnection();

  try {
    const pm = Database.parameter();
    pm.i(store_id);
    pm.i(product_id);

    let whereClause = 'TRUE';
    if (_type) whereClause += ` AND _type = ${pm.i(_type)}`;
    if (type) whereClause += ` AND type = ${pm.i(type)}`;
    if (category) whereClause += ` AND category = ${pm.i(category)}`;
    if (from) whereClause += ` AND date >= ${pm.i(from.toISOString())}`;
    if (to) whereClause += ` AND date <= ${pm.i(to.toISOString())}`;

    const inventoryTransactions = await db.queryAll(`
      WITH
        direct_inventory_transactions AS (
          SELECT
            id,
            'manual' as _type,
            type,
            'manual' as category,
            quantity,
            created_at as date,
            created_by,
            remark as description,
            store_id,
            product_id
          FROM inventory_transactions
          WHERE store_id = $1 AND product_id = $2
        ),
        transaction_inventory_transactions AS (
          SELECT
            t.id,
            'transaction' as _type,
            CASE
              WHEN t.type = 'sale' OR t.type = 'purchase_return' OR t.type = 'stock_send' THEN 'out'
              WHEN t.type = 'purchase' OR t.type = 'sale_return' OR t.type = 'stock_receive' THEN 'in'
            END as type,
            t.type as category,
            ti.quantity,
            t.date,
            t.created_by,
            t.remark as description,
            t.store_id,
            ti.product_id
          FROM transactions t
          JOIN transaction_items ti ON ti.transaction_id = t.id
          WHERE t.store_id = $1 AND ti.product_id = $2 AND t.type IN ('sale', 'purchase_return', 'stock_send', 'purchase', 'sale_return', 'stock_receive')
        ),
        product_create_conversions AS (
          SELECT
            pc.id as id,
            'product_conversion' as _type,
            'in' as type,
            'conversion' as category,
            pc.quantity,
            pc.created_at as date,
            pc.created_by,
            pc.remark as description,
            pc.store_id,
            pc.product_id
          FROM product_conversions pc
          WHERE pc.store_id = $1 AND pc.product_id = $2
        ),
        product_delete_conversions AS (
          SELECT
            pc.id,
            'product_conversion' as _type,
            'out' as type,
            'conversion' as category,
            (pci.quantity * pc.quantity) as quantity,
            pc.created_at as date,
            pc.created_by,
            pc.remark as description,
            pc.store_id,
            pci.product_id
          FROM product_conversion_items pci
          LEFT JOIN product_conversions pc ON pc.id = pci.product_conversion_id
          WHERE pc.store_id = $1 AND pci.product_id = $2
        ),
        combined_transactions AS (
          SELECT * FROM direct_inventory_transactions
          UNION ALL
          SELECT * FROM transaction_inventory_transactions
          UNION ALL
          SELECT * FROM product_create_conversions
          UNION ALL
          SELECT * FROM product_delete_conversions
        ),
        transactions_with_stock AS (
          SELECT
            *,
            CASE
              WHEN type = 'in' THEN quantity
              WHEN type = 'out' THEN -quantity
            END as stock_change
          FROM combined_transactions
        ),
        transactions_with_closing_stock AS (
          SELECT
            *,
            SUM(stock_change) OVER (
              ORDER BY date ASC, id ASC
            ) as closing_stock
          FROM transactions_with_stock
        )
      SELECT
        twcs.*,

        CASE WHEN twcs.created_by IS NULL THEN NULL ELSE
          json_build_object(
            'id', u.id,
            'name', u.name,
            'phone_number', u.phone_number
          )
        END as created_by

      FROM transactions_with_closing_stock twcs
      LEFT JOIN users u ON twcs.created_by = u.id
      WHERE ${whereClause}
      ORDER BY date DESC, id DESC
      LIMIT ${pm.i(limit)} OFFSET ${pm.i(offset)}
    `, pm.values);

    if (inventoryTransactions.length > 0) req.user.permissionCheck(inventoryTransactions[0].store_id, 'inventory.read');

    res.status(200).json(inventoryTransactions);

  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
