-- migrate:up

-- Add password and application_open columns to parties table
ALTER TABLE public.parties
    ADD COLUMN password varchar(255),
    ADD COLUMN application_open boolean DEFAULT false;

-- Delete existing party_numbers rows since we're restructuring the table
DELETE FROM public.party_numbers;

-- Remove the old index
DROP INDEX IF EXISTS idx_party_numbers_party_mobile_number;

-- Remove party_mobile_number and add party_id, store_id, password to party_numbers table
ALTER TABLE public.party_numbers
    DROP COLUMN party_mobile_number,
    ADD COLUMN party_id uuid NOT NULL,
    ADD COLUMN store_id uuid NOT NULL,
    ADD COLUMN password varchar(255);

-- Add foreign key constraints
ALTER TABLE public.party_numbers
    ADD CONSTRAINT fk_party_numbers_party_id FOREIGN KEY (party_id) REFERENCES public.parties(id),
    ADD CONSTRAINT fk_party_numbers_store_id FOREIGN KEY (store_id) REFERENCES public.stores(id);

-- Add indexes for the new foreign keys
CREATE INDEX idx_party_numbers_party_id ON public.party_numbers(party_id);
CREATE INDEX idx_party_numbers_store_id ON public.party_numbers(store_id);

-- Add unique constraint on (party_id, number, store_id)
ALTER TABLE public.party_numbers
    ADD CONSTRAINT uq_party_numbers_party_number_store UNIQUE (party_id, number, store_id);

-- migrate:down

-- Remove unique constraint
ALTER TABLE public.party_numbers
    DROP CONSTRAINT IF EXISTS uq_party_numbers_party_number_store;

-- Remove indexes
DROP INDEX IF EXISTS idx_party_numbers_store_id;
DROP INDEX IF EXISTS idx_party_numbers_party_id;

-- Remove foreign key constraints
ALTER TABLE public.party_numbers
    DROP CONSTRAINT IF EXISTS fk_party_numbers_store_id,
    DROP CONSTRAINT IF EXISTS fk_party_numbers_party_id;

-- Revert party_numbers changes
ALTER TABLE public.party_numbers
    DROP COLUMN password,
    DROP COLUMN store_id,
    DROP COLUMN party_id,
    ADD COLUMN party_mobile_number varchar(255) NOT NULL;

CREATE INDEX idx_party_numbers_party_mobile_number ON public.party_numbers(party_mobile_number);

-- Revert parties changes
ALTER TABLE public.parties
    DROP COLUMN application_open,
    DROP COLUMN password;
