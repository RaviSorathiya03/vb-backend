-- migrate:up


alter table products
drop constraint if exists uk_products_name;

-- migrate:down

