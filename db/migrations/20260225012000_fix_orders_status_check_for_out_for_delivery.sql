-- migrate:up
UPDATE public.orders
SET status = 'out_for_delivery'
WHERE status IN ('shipped', 'out for delivery');

UPDATE public.orders
SET status = 'processing'
WHERE status = 'pending';

ALTER TABLE IF EXISTS public.orders
  DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE IF EXISTS public.orders
  ADD CONSTRAINT orders_status_check CHECK (
    (status)::text = ANY (
      ARRAY[
        'accept'::character varying,
        'reject'::character varying,
        'processing'::character varying,
        'out_for_delivery'::character varying,
        'delivered'::character varying,
        'cancelled'::character varying
      ]::text[]
    )
  );

-- migrate:down
UPDATE public.orders
SET status = 'shipped'
WHERE status = 'out_for_delivery';

ALTER TABLE IF EXISTS public.orders
  DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE IF EXISTS public.orders
  ADD CONSTRAINT orders_status_check CHECK (
    (status)::text = ANY (
      ARRAY[
        'accept'::character varying,
        'reject'::character varying,
        'processing'::character varying,
        'shipped'::character varying,
        'delivered'::character varying,
        'cancelled'::character varying
      ]::text[]
    )
  );
