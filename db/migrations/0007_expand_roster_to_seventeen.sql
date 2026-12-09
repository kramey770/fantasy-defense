ALTER TABLE public.leagues
  ALTER COLUMN roster_limit SET DEFAULT 17;

UPDATE public.leagues
SET roster_limit = 17,
    updated_at = now()
WHERE roster_limit = 14;
