CREATE TABLE IF NOT EXISTS public.sleeper_player_photo_mappings (
  sportsdata_player_id text PRIMARY KEY,
  sleeper_player_id text NOT NULL,
  match_method text NOT NULL CHECK (match_method IN ('fantasy_data_id', 'identity')),
  player_name text NOT NULL,
  team text NOT NULL,
  position_group text NOT NULL CHECK (position_group IN ('DL', 'LB', 'DB')),
  image_available boolean,
  image_checked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL PRIVILEGES ON TABLE public.sleeper_player_photo_mappings FROM anon, authenticated, PUBLIC;
