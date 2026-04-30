-- migrate:up
ALTER TABLE IF EXISTS public.orders
  ADD COLUMN IF NOT EXISTS sale_bill boolean DEFAULT false NOT NULL;

UPDATE public.orders
SET sale_bill = false
WHERE sale_bill IS NULL;

-- migrate:down
ALTER TABLE IF EXISTS public.orders
  DROP COLUMN IF EXISTS sale_bill;
