

update accounts
set balance = opening_balance + (
    select sum(
      case
        when type = 'credit' then amount
        when type = 'debit' then -amount
      end
    )
    from account_transactions
    where account_id = accounts.id
)
