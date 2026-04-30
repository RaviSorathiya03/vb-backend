-- migrate:up
ALTER TABLE transactions DROP COLUMN status;
ALTER TABLE IF EXISTS transactions DROP COLUMN IF EXISTS "from";
ALTER TABLE IF EXISTS transactions DROP COLUMN IF EXISTS "sale_bill";

-- migrate:down
ALTER TABLE transactions 
  ADD COLUMN status VARCHAR(20) CHECK (status IN ('accept', 'reject')) DEFAULT 'accept';
ALTER TABLE IF EXISTS transactions
  ADD COLUMN IF NOT EXISTS "from" VARCHAR(20) CHECK ("from" IN ('mobile', 'web')) DEFAULT 'web';
ALTER TABLE IF EXISTS transactions
  ADD COLUMN IF NOT EXISTS "sale_bill" BOOLEAN DEFAULT FALSE;