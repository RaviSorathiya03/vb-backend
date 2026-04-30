-- migrate:up
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS transaction_id uuid;

-- Try to link existing records based on order_number and transaction serial_number
UPDATE public.orders o
SET transaction_id = t.id
FROM public.transactions t
WHERE o.order_number = t.serial_number::text
AND t.type = 'sale'
AND o.store_id = t.store_id
AND o.transaction_id IS NULL;

-- Add foreign key constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_transaction_id_fkey' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_transaction_id_fkey
            FOREIGN KEY (transaction_id) REFERENCES public.transactions(id) ON DELETE SET NULL;
    END IF;
END
$$;

-- Add unique constraint to ensure one-to-one relation
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_transaction_id_unique' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_transaction_id_unique UNIQUE (transaction_id);
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_orders_transaction_id ON public.orders (transaction_id);

-- migrate:down
DROP INDEX IF EXISTS idx_orders_transaction_id;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_transaction_id_unique;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_transaction_id_fkey;
ALTER TABLE public.orders DROP COLUMN IF EXISTS transaction_id;
