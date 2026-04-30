-- migrate:up


DROP TRIGGER IF EXISTS handle_store_insert_trigger ON stores;

DROP FUNCTION IF EXISTS handle_store_insert;


alter table products
add column is_raw_product boolean not null default false;


-- migrate:down

