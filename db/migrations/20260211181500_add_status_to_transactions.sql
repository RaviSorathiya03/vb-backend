-- migrate:up
ALTER TABLE transactions 
  ADD COLUMN status VARCHAR(20) CHECK (status IN ('accept', 'reject')) DEFAULT 'accept';

-- migrate:down
ALTER TABLE transactions DROP COLUMN status;
