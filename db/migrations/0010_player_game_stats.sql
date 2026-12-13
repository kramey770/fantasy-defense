CREATE TABLE IF NOT EXISTS player_game_stats (
  sportsdata_player_id text NOT NULL,
  season integer NOT NULL,
  season_type text NOT NULL DEFAULT 'REG' CHECK (season_type = 'REG'),
  game_id text NOT NULL,
  week integer NOT NULL CHECK (week BETWEEN 1 AND 18),
  game_date date,
  opponent text,
  played boolean NOT NULL DEFAULT true,
  provider_updated_at text,
  stats jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_game_stats_identity_uidx UNIQUE (sportsdata_player_id, season, season_type, game_id)
);

CREATE INDEX IF NOT EXISTS player_game_stats_player_season_week_idx
  ON player_game_stats (sportsdata_player_id, season, week);

CREATE TABLE IF NOT EXISTS player_stats_week_syncs (
  season integer NOT NULL,
  season_type text NOT NULL DEFAULT 'REG' CHECK (season_type = 'REG'),
  week integer NOT NULL CHECK (week BETWEEN 1 AND 18),
  record_count integer NOT NULL DEFAULT 0,
  line_count integer NOT NULL DEFAULT 0,
  synced_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_stats_week_sync_identity_uidx UNIQUE (season, season_type, week)
);

REVOKE ALL PRIVILEGES ON TABLE
  public.player_game_stats,
  public.player_stats_week_syncs
FROM anon, authenticated, PUBLIC;
