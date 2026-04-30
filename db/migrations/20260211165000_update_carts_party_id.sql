-- migrate:up

-- Add party_id to carts table
ALTER TABLE carts ADD COLUMN party_id UUID;

-- Add foreign key constraint
ALTER TABLE carts ADD CONSTRAINT fk_carts_parties FOREIGN KEY (party_id) REFERENCES parties(id);

-- Make user_id nullable
ALTER TABLE carts ALTER COLUMN user_id DROP NOT NULL;

-- Add check constraint ensuring either user_id or party_id is present
ALTER TABLE carts ADD CONSTRAINT carts_user_or_party_check CHECK (
    (user_id IS NOT NULL AND party_id IS NULL) OR 
    (user_id IS NULL AND party_id IS NOT NULL)
);

-- Updatte existing carts? 
-- since we assume new carts will be created for parties.
-- We leave them as is.

-- migrate:down

ALTER TABLE carts DROP CONSTRAINT carts_user_or_party_check;
ALTER TABLE carts ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE carts DROP CONSTRAINT fk_carts_parties;
ALTER TABLE carts DROP COLUMN party_id;
