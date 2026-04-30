-- migrate:up
ALTER TABLE new_arrival ADD COLUMN store_id uuid REFERENCES stores(id);
ALTER TABLE notifications ADD COLUMN store_id uuid REFERENCES stores(id);
ALTER TABLE notifications ADD COLUMN product_id uuid REFERENCES products(id);

-- migrate:down
ALTER TABLE notifications DROP COLUMN product_id;
ALTER TABLE notifications DROP COLUMN store_id;
ALTER TABLE new_arrival DROP COLUMN store_id;
