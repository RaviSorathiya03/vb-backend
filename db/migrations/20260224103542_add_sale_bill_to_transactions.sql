-- migrate:up

ALTER TABLE public.transactions
ADD COLUMN sale_bill boolean DEFAULT true NOT NULL;

-- migrate:down

ALTER TABLE public.transactions
DROP COLUMN sale_bill;
