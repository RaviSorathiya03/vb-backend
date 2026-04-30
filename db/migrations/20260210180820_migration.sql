-- migrate:up

CREATE TABLE public.product_launches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL,
    launched_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT fk_product_launches_product_id
        FOREIGN KEY (product_id)
        REFERENCES public.products(id)
        ON DELETE CASCADE
);


CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    product_launch_id uuid NOT NULL,
    priority_type character(1) NOT NULL,

    title text NOT NULL,
    body text,

    visible_from timestamptz NOT NULL,
    visible_upto timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),

    -- used by cron / worker to mark delivery
    pushed_at timestamptz,

    CONSTRAINT fk_notifications_product_launch_id
        FOREIGN KEY (product_launch_id)
        REFERENCES public.product_launches(id)
        ON DELETE CASCADE,

    CONSTRAINT cc_notifications_priority_type
        CHECK (priority_type IN ('a','b','c'))
);


-- Index used by cron and UI queries
CREATE INDEX idx_notifications_visibility
ON public.notifications (priority_type, visible_from);



-- migrate:down

DROP INDEX IF EXISTS public.idx_notifications_visibility;

DROP TABLE IF EXISTS public.notifications;

DROP TABLE IF EXISTS public.product_launches;
