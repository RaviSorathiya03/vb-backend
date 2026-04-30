-- migrate:up
CREATE TABLE public.party_numbers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    party_mobile_number varchar(255) NOT NULL,
    number varchar(20) NOT NULL,
    name varchar(255),
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT pk_party_numbers PRIMARY KEY (id)
);

CREATE INDEX idx_party_numbers_party_mobile_number ON public.party_numbers(party_mobile_number);

-- migrate:down
DROP TABLE public.party_numbers;

