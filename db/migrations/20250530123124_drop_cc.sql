-- migrate:up


alter table inventories
drop constraint if exists cc_inventories_stock;



-- migrate:down

