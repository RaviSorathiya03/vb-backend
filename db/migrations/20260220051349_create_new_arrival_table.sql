-- migrate:up
CREATE TABLE public.new_arrival (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    product_id uuid NOT NULL,
    priority_type character(1) NOT NULL,
    title text NOT NULL,
    body text,
    visible_from timestamp with time zone NOT NULL,
    visible_upto timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    transaction_id uuid,
    CONSTRAINT new_arrival_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
    CONSTRAINT new_arrival_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES public.transactions(id),
    CONSTRAINT cc_new_arrival_priority_type CHECK ((priority_type = ANY (ARRAY['a'::bpchar, 'b'::bpchar, 'c'::bpchar])))
);

-- migrate:down
DROP TABLE IF EXISTS public.new_arrival;
