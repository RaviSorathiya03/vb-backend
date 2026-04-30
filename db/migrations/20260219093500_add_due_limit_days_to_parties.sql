-- migrate:up
ALTER TABLE parties ADD COLUMN due_limit numeric(12,2) DEFAULT 0 NOT NULL;
ALTER TABLE parties ADD COLUMN due_days integer DEFAULT 0 NOT NULL;
ALTER TABLE parties ADD COLUMN pending_amount numeric(12,2) DEFAULT 0 NOT NULL;

-- migrate:down
ALTER TABLE parties DROP COLUMN due_limit;
ALTER TABLE parties DROP COLUMN due_days;
ALTER TABLE parties DROP COLUMN pending_amount;
