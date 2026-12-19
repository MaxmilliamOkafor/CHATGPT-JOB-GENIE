-- The search index kept a 4 MB backlog of new words; the save that filled it had to merge
-- all of it at once, which took longer than the 8-second limit and was cancelled, so the
-- backlog never emptied and saves kept timing out. A small backlog is merged in a fraction of a second.
ALTER INDEX public.job_pool_search_tsv_idx SET (gin_pending_list_limit = 256);