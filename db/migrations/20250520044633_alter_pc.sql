-- migrate:up

alter table product_conversions
drop column description;

alter table product_conversions
add column store_id uuid not null,
add constraint fk_product_conversions_store_id
foreign key (store_id) references stores(id);

-- migrate:down

