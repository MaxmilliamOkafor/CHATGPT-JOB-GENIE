ALTER TYPE public.application_status ADD VALUE IF NOT EXISTS 'needs_you';
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS needs_you_reason text;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS needs_you_at timestamptz;