-- migrate:up
ALTER TABLE employees
ADD COLUMN IF NOT EXISTS opening_balance numeric(12,2) DEFAULT 0 NOT NULL;

-- migrate:down
ALTER TABLE employees
DROP COLUMN opening_balance;

