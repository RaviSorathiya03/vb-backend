const Joi = require('joi');
const Schema = require('@/config/validationSchema');

const getStoreMonthlyMetaSqlStmt = `
WITH
total_customers as (
  SELECT
    COUNT(*)::integer as total_customers,
    COALESCE(SUM(balance), 0) as total_customer_balance
  FROM parties
  WHERE
    store_id = $1 AND
    type = 'customer' AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
total_suppliers as (
  SELECT
    COUNT(*)::integer as total_suppliers,
    COALESCE(SUM(balance), 0) as total_supplier_balance
  FROM parties
  WHERE
    store_id = $1 AND
    type = 'supplier' AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
total_store_clients as (
  SELECT
    COUNT(*)::integer as total_store_clients,
    COALESCE(SUM(balance), 0) as total_store_client_balance
  FROM parties
  WHERE
    store_id = $1 AND
    type = 'store' AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
total_accounts as (
  SELECT
    COUNT(*)::integer as total_accounts,
    COALESCE(SUM(balance), 0) as total_account_balance
  FROM accounts
  WHERE
    store_id = $1 AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
total_employees as (
  SELECT
    COUNT(*)::integer as total_employees,
    COALESCE(SUM(balance), 0) as total_employee_balance
  FROM employees
  WHERE
    store_id = $1 AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
total_sale as (
  SELECT
    COUNT(*)::integer as total_sale_transactions,
    COALESCE(SUM(total), 0) as total_sale_amount
  FROM transactions
  WHERE
    store_id = $1 AND
    transactions.type = 'sale' AND
    transactions.sale_bill = true AND
    EXTRACT(MONTH FROM date) = $2 AND
    EXTRACT(YEAR FROM date) = $3
),
total_purchase as (
  SELECT
    COUNT(*)::integer as total_purchase_transactions,
    COALESCE(SUM(total), 0) as total_purchase_amount
  FROM transactions
  WHERE
    store_id = $1 AND
    transactions.type = 'purchase' AND
    EXTRACT(MONTH FROM date) = $2 AND
    EXTRACT(YEAR FROM date) = $3
),
total_stock_transfers as (
  SELECT
    COUNT(*)::integer as total_stock_transfers,
    COUNT(*) FILTER (WHERE status = 'pending')::integer as pending_stock_transfers
  FROM stock_transfers
  WHERE
    (sender_store_id = $1 OR receiver_store_id = $1) AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
total_reminders as (
  SELECT COUNT(*)::integer as total_reminders
  FROM reminders
  WHERE
    store_id = $1 AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
total_notes as (
  SELECT COUNT(*)::integer as total_notes
  FROM notes
  WHERE
    store_id = $1 AND
    EXTRACT(MONTH FROM created_at) = $2 AND
    EXTRACT(YEAR FROM created_at) = $3
),
account_transactions as (
  SELECT
    COALESCE(SUM(amount) FILTER (WHERE at.type = 'credit'), 0) as total_credit,
    COALESCE(SUM(amount) FILTER (WHERE at.type = 'debit'), 0) as total_debit,
    COUNT(*) FILTER (WHERE at.type = 'credit')::integer as total_credit_transactions,
    COUNT(*) FILTER (WHERE at.type = 'debit')::integer as total_debit_transactions
  FROM account_transactions at
  JOIN accounts a ON a.id = at.account_id
  WHERE
    a.store_id = $1 AND
    EXTRACT(MONTH FROM at.date) = $2 AND
    EXTRACT(YEAR FROM at.date) = $3
),
total_profit_by_item as (
  SELECT
    COALESCE(SUM(ti.total - p.purchase_price * ti.quantity), 0) as total_profit_by_item
  FROM transactions t
  JOIN transaction_items ti ON ti.transaction_id = t.id
  LEFT JOIN products p ON p.id = ti.product_id
  WHERE t.type = 'sale' AND t.sale_bill = true AND t.store_id = $1
  AND EXTRACT(MONTH FROM t.date) = $2 AND EXTRACT(YEAR FROM t.date) = $3
),
total_discount as (
  SELECT
    COALESCE(SUM(cash_discount + ((sub_total - cash_discount) * discount / 100)), 0) as total_cash_discount
  FROM transactions
  WHERE store_id = $1 AND type = 'sale' AND sale_bill = true
  AND EXTRACT(MONTH FROM date) = $2 AND EXTRACT(YEAR FROM date) = $3
)

SELECT
  *,
  total_credit - total_debit as net_cash_flow
FROM
  total_customers,
  total_suppliers,
  total_store_clients,
  total_accounts,
  total_employees,
  total_sale,
  total_purchase,
  total_stock_transfers,
  total_reminders,
  total_notes,
  account_transactions,
  total_profit_by_item,
  total_discount;
`;

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    month: Schema.month().required(),
    year: Schema.year().required(),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;
  const { month, year } = req.customQuery;

  const metaData = await db.queryOne(getStoreMonthlyMetaSqlStmt, [store_id, month + 1, year]);

  metaData.total_profit = metaData.total_profit_by_item - metaData.total_cash_discount;

  res.status(200).json(metaData);
};
