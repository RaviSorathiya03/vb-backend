-- migrate:up

ALTER TABLE public.parties
ADD COLUMN priority_type character(1);

-- Backfill existing rows (required before NOT NULL)
UPDATE public.parties
SET priority_type = 'a'
WHERE priority_type IS NULL;

-- Restrict allowed values to a, b, c
ALTER TABLE public.parties
ADD CONSTRAINT cc_parties_priority_type
CHECK (priority_type IN ('a', 'b', 'c'));

-- Make it mandatory
ALTER TABLE public.parties
ALTER COLUMN priority_type SET NOT NULL;



-- migrate:down

ALTER TABLE public.parties
DROP CONSTRAINT IF EXISTS cc_parties_priority_type;

ALTER TABLE public.parties
DROP COLUMN IF EXISTS priority_type;
