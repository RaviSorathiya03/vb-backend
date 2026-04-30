-- migrate:up

-- Drop the old check constraint
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_priority_check;

-- Convert the priority column from varchar to text array
-- Existing single values like 'a' become '{a}', and 'all' becomes '{a,b,c}'
ALTER TABLE public.products
  ALTER COLUMN priority DROP DEFAULT;

ALTER TABLE public.products
  ALTER COLUMN priority TYPE text[]
  USING CASE
    WHEN priority = 'all' THEN ARRAY['a','b','c']::text[]
    WHEN priority IS NULL THEN ARRAY['a','b','c']::text[]
    ELSE ARRAY[priority]::text[]
  END;

ALTER TABLE public.products
  ALTER COLUMN priority SET DEFAULT ARRAY['a','b','c']::text[];

-- migrate:down

ALTER TABLE public.products
  ALTER COLUMN priority DROP DEFAULT;

ALTER TABLE public.products
  ALTER COLUMN priority TYPE character varying(10)
  USING CASE
    WHEN priority = ARRAY['a','b','c']::text[] THEN 'all'
    WHEN array_length(priority, 1) = 1 THEN priority[1]
    ELSE 'all'
  END;

ALTER TABLE public.products
  ALTER COLUMN priority SET DEFAULT 'all';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'products_priority_check' AND conrelid = 'public.products'::regclass
    ) THEN
        ALTER TABLE ONLY public.products
            ADD CONSTRAINT products_priority_check CHECK (priority = ANY (ARRAY['a'::text, 'b'::text, 'c'::text, 'all'::text]::text[]));
    END IF;
END
$$;
