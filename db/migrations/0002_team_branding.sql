ALTER TABLE league_members
  ADD COLUMN IF NOT EXISTS primary_color text NOT NULL DEFAULT '#1769ff',
  ADD COLUMN IF NOT EXISTS secondary_color text NOT NULL DEFAULT '#ffd43b';
