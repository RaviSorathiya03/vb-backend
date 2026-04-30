-- migrate:up
ALTER TABLE inventories ADD COLUMN booked NUMERIC DEFAULT 0;

-- migrate:down
ALTER TABLE inventories DROP COLUMN booked;
