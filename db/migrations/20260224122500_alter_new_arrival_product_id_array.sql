-- migrate:up
ALTER TABLE new_arrival DROP CONSTRAINT new_arrival_product_id_fkey;
ALTER TABLE new_arrival RENAME COLUMN product_id TO product_ids;
ALTER TABLE new_arrival ALTER COLUMN product_ids TYPE uuid[] USING ARRAY[product_ids];
-- migrate:down
ALTER TABLE new_arrival ALTER COLUMN product_ids TYPE uuid USING product_ids[1];
ALTER TABLE new_arrival RENAME COLUMN product_ids TO product_id;
ALTER TABLE new_arrival ADD CONSTRAINT new_arrival_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id);
