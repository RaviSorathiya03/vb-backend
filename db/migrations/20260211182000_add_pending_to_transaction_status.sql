-- migrate:up
ALTER TABLE transactions DROP CONSTRAINT transactions_status_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (status IN ('accept', 'reject', 'pending'));
ALTER TABLE transactions ALTER COLUMN status SET DEFAULT 'pending';

-- migrate:down
ALTER TABLE transactions DROP CONSTRAINT transactions_status_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (status IN ('accept', 'reject'));
ALTER TABLE transactions ALTER COLUMN status SET DEFAULT 'accept';
