-- migrate:up

-- Drop foreign key constraint on transactions.created_by
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS fk_transactions_created_by;

-- migrate:down

-- Re-add foreign key constraint (referencing users)
-- Note: This might fail if there are values in created_by that are not in users (e.g. party_ids)
ALTER TABLE transactions ADD CONSTRAINT fk_transactions_created_by FOREIGN KEY (created_by) REFERENCES users(id);
