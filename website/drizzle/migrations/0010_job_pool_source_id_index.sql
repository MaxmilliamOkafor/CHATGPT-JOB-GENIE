-- The import reads each board's saved vacancies by source_id in id order. Without this
-- index that read walked the whole table for every board, six at a time, and timed out.
CREATE INDEX IF NOT EXISTS job_pool_source_id_id_idx ON public.job_pool (source_id, id);