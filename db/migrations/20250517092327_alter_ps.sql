-- migrate:up

alter table product_schemas
drop column store_id;

-- migrate:down

