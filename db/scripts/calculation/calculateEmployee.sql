UPDATE employees e
SET balance = e.opening_balance + COALESCE((
    SELECT SUM(
        CASE
          WHEN type = 'credit' THEN amount
          WHEN type = 'debit' THEN -amount
        END
    )
    FROM account_transactions at
    WHERE at.associated_employee_id = e.id
), 0);
