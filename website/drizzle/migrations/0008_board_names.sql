CREATE TABLE IF NOT EXISTS public.board_names (
  provider text NOT NULL,
  token text NOT NULL,
  name text,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, token)
);
CREATE INDEX IF NOT EXISTS board_names_token_idx ON public.board_names (token);
GRANT SELECT ON public.board_names TO authenticated;
GRANT ALL ON public.board_names TO service_role;
ALTER TABLE public.board_names ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can read board names" ON public.board_names FOR SELECT TO authenticated USING (true);
COMMENT ON TABLE public.board_names IS 'Employer name as the career board itself gives it, cached per board. Written by server functions only.';