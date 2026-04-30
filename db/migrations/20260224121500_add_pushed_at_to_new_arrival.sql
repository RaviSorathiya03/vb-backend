-- migrate:up
ALTER TABLE new_arrival ADD COLUMN pushed_at timestamptz;

-- migrate:down
ALTER TABLE new_arrival DROP COLUMN pushed_at;
