-- migrate:up


alter table stores
add column whatsapp_id uuid;

-- migrate:down

