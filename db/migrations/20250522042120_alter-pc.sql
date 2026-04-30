-- migrate:up


alter table product_conversions
drop column additional_charges;

alter table product_conversions
add column additional_charges  jsonb[] DEFAULT '{}'::jsonb[];

-- migrate:down

