-- migrate:up
ALTER TABLE transactions DROP CONSTRAINT transactions_status_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (status IN ('accept', 'reject', 'pending', 'out_for_delivery', 'delivered', 'cancelled'));

-- migrate:down
ALTER TABLE transactions DROP CONSTRAINT transactions_status_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_status_check CHECK (status IN ('accept', 'reject', 'pending', 'out_for_delivery', 'delivered'));
