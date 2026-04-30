-- migrate:up
ALTER TABLE IF EXISTS transactions
  ADD COLUMN IF NOT EXISTS "from" VARCHAR(20) CHECK ("from" IN ('mobile', 'web')) DEFAULT 'web';

ALTER TABLE IF EXISTS orders
  ADD COLUMN IF NOT EXISTS "from" VARCHAR(20) CHECK ("from" IN ('mobile', 'web')) DEFAULT 'web';

-- migrate:down
ALTER TABLE IF EXISTS transactions DROP COLUMN IF EXISTS "from";

ALTER TABLE IF EXISTS orders DROP COLUMN IF EXISTS "from";
