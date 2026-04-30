const Joi = require('joi');
const Schema = require('@/config/validationSchema');

const getStoreMetaSqlStmt = `
WITH
total_customers as (
  SELECT
    COUNT(*)::integer as total_customers,
    COALESCE(SUM(balance), 0) as total_customer_balance
  FROM parties
  WHERE store_id = $1 AND type = 'customer'
),
total_suppliers as (
  SELECT
    COUNT(*)::integer as total_suppliers,
    COALESCE(SUM(balance), 0) as total_supplier_balance
  FROM parties
  WHERE store_id = $1 AND type = 'supplier'
),
total_store_clients as (
  SELECT
    COUNT(*)::integer as total_store_clients,
    COALESCE(SUM(balance), 0) as total_store_client_balance
  FROM parties
  WHERE store_id = $1 AND type = 'store'
),
total_products as (
  SELECT COUNT(*)::integer as total_products
  FROM products
),
total_accounts as (
  SELECT
    COUNT(*)::integer as total_accounts,
    COALESCE(SUM(balance), 0) as total_account_balance
  FROM accounts
  WHERE store_id = $1
),
total_stock_value as (
  SELECT
    COALESCE(SUM(i.stock * p.purchase_price), 0) as total_stock_value
  FROM inventories i
  LEFT JOIN products p ON p.id = i.product_id
  WHERE i.store_id = $1
),
total_employees as (
  SELECT
    COUNT(*)::integer as total_employees,
    COALESCE(SUM(balance), 0) as total_employee_balance
  FROM employees
  WHERE store_id = $1
),
total_sale as (
  SELECT
    COUNT(*)::integer as total_sale_transactions,
    COALESCE(SUM(total), 0) as total_sale_amount
  FROM transactions
  WHERE store_id = $1 AND type = 'sale' AND sale_bill = true
),
total_purchase as (
  SELECT
    COUNT(*)::integer as total_purchase_transactions,
    COALESCE(SUM(total), 0) as total_purchase_amount
  FROM transactions
  WHERE store_id = $1 AND type = 'purchase'
),
total_stock_transfers as (
  SELECT
    COUNT(*)::integer as total_stock_transfers,
    COUNT(*) FILTER (WHERE status = 'pending')::integer as pending_stock_transfers
  FROM stock_transfers
  WHERE sender_store_id = $1 OR receiver_store_id = $1
),
total_reminders as (
  SELECT COUNT(*)::integer as total_reminders
  FROM reminders
  WHERE store_id = $1
),
total_notes as (
  SELECT COUNT(*)::integer as total_notes
  FROM notes
  WHERE store_id = $1
),
total_profit_by_item as (
  SELECT
    COALESCE(SUM(ti.total - p.purchase_price * ti.quantity), 0) as total_profit_by_item
  FROM transactions t
  JOIN transaction_items ti ON ti.transaction_id = t.id
  LEFT JOIN products p ON p.id = ti.product_id
  WHERE t.type = 'sale' AND t.sale_bill = true AND t.store_id = $1
),
total_discount as (
  SELECT
    COALESCE(SUM(cash_discount + ((sub_total - cash_discount) * discount / 100)), 0) as total_cash_discount
  FROM transactions
  WHERE store_id = $1 AND type = 'sale' AND sale_bill = true
)

SELECT
  *
FROM
  total_customers,
  total_suppliers,
  total_store_clients,
  total_products,
  total_accounts,
  total_stock_value,
  total_employees,
  total_sale,
  total_purchase,
  total_stock_transfers,
  total_reminders,
  total_notes,
  total_profit_by_item,
  total_discount;
`;

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;

  const metaData = await db.queryOne(getStoreMetaSqlStmt, [store_id]);

  metaData.total_profit = metaData.total_profit_by_item - metaData.total_cash_discount;

  res.status(200).json(metaData);
};
