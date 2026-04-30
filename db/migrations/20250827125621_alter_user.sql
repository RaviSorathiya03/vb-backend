-- migrate:up
ALTER TABLE users
ADD COLUMN IF NOT EXISTS email VARCHAR(50) ;
update users set email= phone_number || '@gmail.com';
ALTER TABLE users
ALTER COLUMN email SET NOT NULL;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'uk_users_email'
          AND conrelid = 'users'::regclass
    ) THEN
        ALTER TABLE users
        ADD CONSTRAINT uk_users_email UNIQUE (email);
    END IF;
END$$;
-- migrate:down
ALTER TABLE users
DROP CONSTRAINT uk_users_email,
DROP COLUMN email;
