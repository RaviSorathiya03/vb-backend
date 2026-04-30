-- migrate:up

-- Add OTP-related columns to tokens table for mobile OTP authentication
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS phone character varying(15);
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS otp_hash text;
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS status character varying(20) DEFAULT 'PENDING';
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS attempts integer DEFAULT 0;
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS max_attempts integer DEFAULT 3;
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS ip_address character varying(255);
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS user_agent text;
ALTER TABLE public.tokens ADD COLUMN IF NOT EXISTS consumed_at timestamp with time zone;

-- Create index on phone for faster lookups
CREATE INDEX IF NOT EXISTS idx_tokens_phone ON public.tokens(phone);

-- migrate:down

DROP INDEX IF EXISTS idx_tokens_phone;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS consumed_at;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS user_agent;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS ip_address;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS max_attempts;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS attempts;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS status;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS otp_hash;
ALTER TABLE public.tokens DROP COLUMN IF EXISTS phone;
