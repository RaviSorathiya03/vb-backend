const Joi = require('joi');
const Schema = require('@/config/validationSchema');

exports.validationSchema = {
  params: Joi.object({
    store_id: Schema.uuid().required(),
  }),
  query: Joi.object({
    date: Joi.date().iso().default(new Date()),
  }),
};

exports.controller = async (req, res, next, db) => {
  const { store_id } = req.params;
  const { date } = req.customQuery;

  // Convert UTC date to local date
  const utcDate = new Date(date);
  // Get the local date by converting UTC to local timezone
  const localDate = new Date(
    utcDate.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
  );

  // Create start and end of day in local timezone
  const startOfDay = new Date(localDate);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(localDate);
  endOfDay.setHours(23, 59, 59, 999);

  const sqlQuery = `
    with total_sales as (
      select
        coalesce(count(id), 0)::float as total_count,
        coalesce(sum(total), 0)::float as total_amount
      from transactions t
      where t.store_id = $1 and t.created_at >= $2 and t.created_at < $3 and t.type = 'sale' and t.sale_bill = true
    ),
    total_purchases as (
      select
        coalesce(count(id), 0)::float as total_count,
        coalesce(sum(total), 0)::float as total_amount
      from transactions t
      where t.store_id = $1 and t.created_at >= $2 and t.created_at < $3 and t.type = 'purchase'
    ),
    total_sale_returns as (
      select
        coalesce(count(id), 0)::float as total_count,
        coalesce(sum(total), 0)::float as total_amount
      from transactions t
      where t.store_id = $1 and t.created_at >= $2 and t.created_at < $3 and t.type = 'sale_return'
    ),
    total_purchase_returns as (
      select
        coalesce(count(id), 0)::float as total_count,
        coalesce(sum(total), 0)::float as total_amount
      from transactions t
      where t.store_id = $1 and t.created_at >= $2 and t.created_at < $3 and t.type = 'purchase_return'
    ),
    total_stock_transfers as (
      select
        coalesce(count(id), 0)::float as total_count,
        coalesce(sum(total), 0)::float as total_amount
      from transactions t
      where t.store_id = $1 and t.created_at >= $2 and t.created_at < $3 and t.type = 'stock_transfer'
    ),
    total_stock_received as (
      select
        coalesce(count(id), 0)::float as total_count,
        coalesce(sum(total), 0)::float as total_amount
      from transactions t
      where t.store_id = $1 and t.created_at >= $2 and t.created_at < $3 and t.type = 'stock_received'
    )

    select
      (select total_count from total_sales) as total_sales_count,
      (select total_amount from total_sales) as total_sales_amount,
      (select total_count from total_purchases) as total_purchases_count,
      (select total_amount from total_purchases) as total_purchases_amount,
      (select total_count from total_sale_returns) as total_sale_returns_count,
      (select total_amount from total_sale_returns) as total_sale_returns_amount,
      (select total_count from total_purchase_returns) as total_purchase_returns_count,
      (select total_amount from total_purchase_returns) as total_purchase_returns_amount,
      (select total_count from total_stock_transfers) as total_stock_transfers_count,
      (select total_amount from total_stock_transfers) as total_stock_transfers_amount,
      (select total_count from total_stock_received) as total_stock_received_count,
      (select total_amount from total_stock_received) as total_stock_received_amount
  `;

  const account_with_credit_debit_balance = `
      select
        a.*,
        -- Opening balance: account's initial balance + cumulative balance from beginning up to previous day
        (
          coalesce(a.opening_balance, 0) +
          coalesce(
            (select
              sum(case when at2.type = 'credit' then at2.amount else 0 end) -
              sum(case when at2.type = 'debit' then at2.amount else 0 end)
             from account_transactions at2
             where at2.account_id = a.id
             and at2.date < $2
            ), 0
          )
        )::float as opening_balance,

        -- Day's transactions
        coalesce(
          sum(case when at.type = 'debit' then at.amount else 0 end), 0
        )::float as total_debit_balance,
        coalesce(
          sum(case when at.type = 'credit' then at.amount else 0 end), 0
        )::float as total_credit_balance,

        -- Closing balance: opening + day's transactions
        (
          coalesce(a.opening_balance, 0) +
          coalesce(
            (select
              sum(case when at2.type = 'credit' then at2.amount else 0 end) -
              sum(case when at2.type = 'debit' then at2.amount else 0 end)
             from account_transactions at2
             where at2.account_id = a.id
             and at2.date < $2
            ), 0
          ) +
          coalesce(
            sum(case when at.type = 'credit' then at.amount else 0 end), 0
          ) -
          coalesce(
            sum(case when at.type = 'debit' then at.amount else 0 end), 0
          )
        )::float as closing_balance
      from accounts a
      left join account_transactions at on at.account_id = a.id and at.date >= $2 and at.date < $3
      where a.store_id = $1
      group by a.id
      order by
        case when coalesce(sum(case when at.type = 'debit' then at.amount else 0 end), 0) +
                    coalesce(sum(case when at.type = 'credit' then at.amount else 0 end), 0) > 0
             then 0 else 1 end,
        a.name
      `;

  const dayBook = await db.queryOne(sqlQuery, [store_id, startOfDay, endOfDay]);
  dayBook.account_with_credit_debit_balance = await db.queryAll(
    account_with_credit_debit_balance,
    [store_id, startOfDay, endOfDay],
  );

  res.status(200).json(dayBook);
};
