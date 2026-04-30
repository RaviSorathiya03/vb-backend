


update parties p
set balance = opening_balance + (
    select
    COALESCE(sum(
      case when t.type in ('sale', 'purchase_return', 'stock_send') then -t.total else t.total end
    ), 0)
    from transactions t
    where t.party_id = p.id
    and t.type in ('sale', 'purchase', 'purchase_return', 'sale_return','stock_send','stock_receive')
) + (
  select
  COALESCE(sum(
    case when at.type = 'debit' then -at.amount else at.amount end
  ), 0)
  from account_transactions at
  where at.associated_party_id = p.id
  and at.category = 'party_payment'
);