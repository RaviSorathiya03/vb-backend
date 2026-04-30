-- migrate:up
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS priority character varying(10) DEFAULT 'all';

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

-- migrate:down
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_priority_check;
ALTER TABLE public.products DROP COLUMN IF EXISTS priority;
