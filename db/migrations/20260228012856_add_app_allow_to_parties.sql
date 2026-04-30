-- migrate:up
ALTER TABLE parties ADD COLUMN app_allow BOOLEAN DEFAULT true;

-- migrate:down
ALTER TABLE parties DROP COLUMN app_allow;
