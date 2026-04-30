-- migrate:up
ALTER TABLE inventories ADD COLUMN max_quantity numeric(12,2);

-- migrate:down
ALTER TABLE inventories DROP COLUMN max_quantity;
