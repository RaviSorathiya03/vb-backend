-- migrate:up


create table if not exists product_images (
  id uuid not null default gen_random_uuid(),
  product_id uuid not null,
  image text not null unique,
  is_primary boolean not null default false,
  constraint pk_product_images primary key (id),
  constraint fk_product_images_product_id foreign key (product_id) references products (id)
);

-- migrate:down


drop table if exists product_images;