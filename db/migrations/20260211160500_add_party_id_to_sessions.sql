-- migrate:up
ALTER TABLE sessions ADD COLUMN party_id uuid REFERENCES parties(id);
ALTER TABLE sessions ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE sessions ADD CONSTRAINT sessions_user_or_party_check CHECK (user_id IS NOT NULL OR party_id IS NOT NULL);

-- migrate:down
ALTER TABLE sessions DROP CONSTRAINT sessions_user_or_party_check;
-- We cannot easily restore user_id NOT NULL if there are records with null user_id, 
-- but for rollback from immediate up, it should be fine if no such data was created.
DELETE FROM sessions WHERE user_id IS NULL; 
ALTER TABLE sessions ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE sessions DROP COLUMN party_id;
