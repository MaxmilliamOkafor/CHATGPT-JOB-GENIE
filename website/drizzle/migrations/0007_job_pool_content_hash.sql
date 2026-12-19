-- The job import stores a fingerprint of what the employer's feed says about a
-- vacancy, so a later run can skip a vacancy that has not changed instead of
-- rewriting its description and search index.
ALTER TABLE public.job_pool ADD COLUMN IF NOT EXISTS content_hash text;