-- migrate:up
ALTER TABLE public.orders
    ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS party_id uuid;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS shipping_address text;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'orders_party_id_fkey'
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_party_id_fkey
            FOREIGN KEY (party_id) REFERENCES public.parties(id) ON DELETE CASCADE;
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'orders_owner_check'
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_owner_check
            CHECK (user_id IS NOT NULL OR party_id IS NOT NULL);
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_orders_party_id ON public.orders (party_id);
CREATE INDEX IF NOT EXISTS idx_orders_store_created_at ON public.orders (store_id, created_at DESC);

-- migrate:down
DROP INDEX IF EXISTS idx_orders_store_created_at;
DROP INDEX IF EXISTS idx_orders_party_id;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_owner_check;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_party_id_fkey;

ALTER TABLE public.orders DROP COLUMN IF EXISTS shipping_address;
ALTER TABLE public.orders DROP COLUMN IF EXISTS party_id;

ALTER TABLE public.orders
    ALTER COLUMN user_id SET NOT NULL;
