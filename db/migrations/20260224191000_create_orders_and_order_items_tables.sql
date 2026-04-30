-- migrate:up
CREATE TABLE IF NOT EXISTS public.orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_number character varying(50) NOT NULL,
    user_id uuid,
    store_id uuid NOT NULL,
    party_id uuid,
    type character varying(100) DEFAULT 'sale'::character varying NOT NULL,
    status character varying(20) DEFAULT 'processing'::character varying NOT NULL,
    subtotal numeric(12,2) DEFAULT 0 NOT NULL,
    cash_discount numeric(12,2) DEFAULT 0 NOT NULL,
    discount numeric(5,2) DEFAULT 0 NOT NULL,
    tax numeric(5,2) DEFAULT 0 NOT NULL,
    total_amount numeric(12,2) DEFAULT 0 NOT NULL,
    additional_charges jsonb[] DEFAULT '{}'::jsonb[] NOT NULL,
    remark text,
    payment_method character varying(50) DEFAULT 'cash'::character varying NOT NULL,
    sale_bill boolean DEFAULT false NOT NULL,
    date timestamp with time zone DEFAULT now() NOT NULL,
    "from" character varying(20) DEFAULT 'web'::character varying NOT NULL,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_number character varying(50);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS store_id uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS party_id uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS type character varying(100) DEFAULT 'sale'::character varying;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status character varying(20) DEFAULT 'processing'::character varying;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal numeric(12,2) DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cash_discount numeric(12,2) DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS discount numeric(5,2) DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS tax numeric(5,2) DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total_amount numeric(12,2) DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS additional_charges jsonb[] DEFAULT '{}'::jsonb[];
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS remark text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method character varying(50) DEFAULT 'cash'::character varying;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS sale_bill boolean DEFAULT false;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS date timestamp with time zone DEFAULT now();
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS "from" character varying(20) DEFAULT 'web'::character varying;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_by uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT now();
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT now();

ALTER TABLE public.orders ALTER COLUMN status SET DEFAULT 'processing'::character varying;
ALTER TABLE public.orders ALTER COLUMN subtotal SET DEFAULT 0;
ALTER TABLE public.orders ALTER COLUMN cash_discount SET DEFAULT 0;
ALTER TABLE public.orders ALTER COLUMN discount SET DEFAULT 0;
ALTER TABLE public.orders ALTER COLUMN tax SET DEFAULT 0;
ALTER TABLE public.orders ALTER COLUMN total_amount SET DEFAULT 0;
ALTER TABLE public.orders ALTER COLUMN additional_charges SET DEFAULT '{}'::jsonb[];
ALTER TABLE public.orders ALTER COLUMN payment_method SET DEFAULT 'cash'::character varying;
ALTER TABLE public.orders ALTER COLUMN sale_bill SET DEFAULT false;
ALTER TABLE public.orders ALTER COLUMN date SET DEFAULT now();
ALTER TABLE public.orders ALTER COLUMN "from" SET DEFAULT 'web'::character varying;
ALTER TABLE public.orders ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.orders ALTER COLUMN updated_at SET DEFAULT now();

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK (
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

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_from_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_from_check CHECK (
    ("from")::text = ANY (
        ARRAY[
            'mobile'::character varying,
            'web'::character varying
        ]::text[]
    )
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_pkey' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_pkey PRIMARY KEY (id);
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_order_number_key' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_order_number_key UNIQUE (order_number);
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_store_id_fkey' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_store_id_fkey
            FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_user_id_fkey' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_party_id_fkey' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_party_id_fkey
            FOREIGN KEY (party_id) REFERENCES public.parties(id);
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_created_by_fkey' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_created_by_fkey
            FOREIGN KEY (created_by) REFERENCES public.users(id);
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'orders_updated_by_fkey' AND conrelid = 'public.orders'::regclass
    ) THEN
        ALTER TABLE ONLY public.orders
            ADD CONSTRAINT orders_updated_by_fkey
            FOREIGN KEY (updated_by) REFERENCES public.users(id);
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    product_id uuid NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    price numeric(12,2) DEFAULT 0 NOT NULL,
    discount numeric(5,2) DEFAULT 0 NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    remark text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS order_id uuid;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_id uuid;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS quantity numeric(12,2) DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS price numeric(12,2) DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS discount numeric(5,2) DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS total numeric(12,2) DEFAULT 0;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS remark text;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS created_at timestamp with time zone DEFAULT now();
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT now();

ALTER TABLE public.order_items ALTER COLUMN quantity TYPE numeric(12,2) USING quantity::numeric;
ALTER TABLE public.order_items ALTER COLUMN price TYPE numeric(12,2) USING price::numeric;
ALTER TABLE public.order_items ALTER COLUMN discount TYPE numeric(5,2) USING discount::numeric;
ALTER TABLE public.order_items ALTER COLUMN total TYPE numeric(12,2) USING total::numeric;

ALTER TABLE public.order_items ALTER COLUMN quantity SET DEFAULT 0;
ALTER TABLE public.order_items ALTER COLUMN price SET DEFAULT 0;
ALTER TABLE public.order_items ALTER COLUMN discount SET DEFAULT 0;
ALTER TABLE public.order_items ALTER COLUMN total SET DEFAULT 0;
ALTER TABLE public.order_items ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.order_items ALTER COLUMN updated_at SET DEFAULT now();

UPDATE public.order_items
SET total = COALESCE(total, (price * quantity) - ((price * quantity * COALESCE(discount, 0)) / 100));

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'order_items_pkey' AND conrelid = 'public.order_items'::regclass
    ) THEN
        ALTER TABLE ONLY public.order_items
            ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'order_items_order_id_fkey' AND conrelid = 'public.order_items'::regclass
    ) THEN
        ALTER TABLE ONLY public.order_items
            ADD CONSTRAINT order_items_order_id_fkey
            FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
    END IF;
END
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'order_items_product_id_fkey' AND conrelid = 'public.order_items'::regclass
    ) THEN
        ALTER TABLE ONLY public.order_items
            ADD CONSTRAINT order_items_product_id_fkey
            FOREIGN KEY (product_id) REFERENCES public.products(id);
    END IF;
END
$$;

-- migrate:down
DROP TABLE IF EXISTS public.order_items;
DROP TABLE IF EXISTS public.orders;
