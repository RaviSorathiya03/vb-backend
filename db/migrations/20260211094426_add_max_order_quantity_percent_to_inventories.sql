-- migrate:up
ALTER TABLE inventories ADD COLUMN max_order_quantity_percent numeric(5,2);

-- migrate:down
ALTER TABLE inventories DROP COLUMN max_order_quantity_percent;
