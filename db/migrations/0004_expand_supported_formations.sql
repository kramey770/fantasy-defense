ALTER TABLE public.leagues
  DROP CONSTRAINT IF EXISTS leagues_formation_check,
  ADD CONSTRAINT leagues_formation_check
    CHECK (formation IN ('3-4', '4-4', '4-3', 'nickel', 'dime', 'tampa-2'));

ALTER TABLE public.league_members
  DROP CONSTRAINT IF EXISTS league_members_formation_check,
  ADD CONSTRAINT league_members_formation_check
    CHECK (formation IN ('3-4', '4-4', '4-3', 'nickel', 'dime', 'tampa-2'));
