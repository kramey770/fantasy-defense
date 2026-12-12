ALTER TABLE public.league_members
  ALTER COLUMN primary_color SET DEFAULT '#041e42',
  ALTER COLUMN secondary_color SET DEFAULT '#b7cbdc';

ALTER TABLE public.league_member_customizations
  ALTER COLUMN primary_color SET DEFAULT '#041e42',
  ALTER COLUMN secondary_color SET DEFAULT '#b7cbdc',
  ALTER COLUMN accent_color SET DEFAULT '#0a2a53';
