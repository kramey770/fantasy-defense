CREATE TABLE IF NOT EXISTS leagues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  commissioner_id text NOT NULL,
  season integer NOT NULL,
  current_week integer NOT NULL DEFAULT 1 CHECK (current_week BETWEEN 1 AND 18),
  team_limit integer NOT NULL DEFAULT 10 CHECK (team_limit BETWEEN 2 AND 16),
  roster_limit integer NOT NULL DEFAULT 14 CHECK (roster_limit BETWEEN 11 AND 24),
  formation text NOT NULL DEFAULT '4-3' CHECK (formation IN ('3-4', '4-4', '4-3')),
  draft_status text NOT NULL DEFAULT 'scheduled' CHECK (draft_status IN ('scheduled', 'active', 'complete')),
  next_draft_at timestamptz NOT NULL,
  scoring jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS league_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  display_name text NOT NULL,
  team_name text NOT NULL,
  primary_color text NOT NULL DEFAULT '#1769ff',
  secondary_color text NOT NULL DEFAULT '#ffd43b',
  role text NOT NULL DEFAULT 'manager' CHECK (role IN ('commissioner', 'manager')),
  formation text NOT NULL DEFAULT '4-3' CHECK (formation IN ('3-4', '4-4', '4-3')),
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  ties integer NOT NULL DEFAULT 0,
  points_for double precision NOT NULL DEFAULT 0,
  points_against double precision NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS league_members_league_user_uidx ON league_members (league_id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS league_members_league_team_uidx ON league_members (league_id, team_name);

CREATE TABLE IF NOT EXISTS league_invites (
  token_hash text PRIMARY KEY,
  league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  created_by text NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  uses integer NOT NULL DEFAULT 0 CHECK (uses >= 0),
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS league_draft_picks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
  week integer NOT NULL CHECK (week BETWEEN 1 AND 18),
  pick_number integer NOT NULL CHECK (pick_number > 0),
  round integer NOT NULL CHECK (round > 0),
  player_id text NOT NULL,
  player jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS league_draft_picks_order_uidx ON league_draft_picks (league_id, week, pick_number);
CREATE UNIQUE INDEX IF NOT EXISTS league_draft_picks_player_uidx ON league_draft_picks (league_id, week, player_id);

CREATE TABLE IF NOT EXISTS league_roster_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
  week integer NOT NULL CHECK (week BETWEEN 1 AND 18),
  player_id text NOT NULL,
  slot text,
  player jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS league_roster_player_uidx ON league_roster_entries (league_id, week, player_id);
CREATE UNIQUE INDEX IF NOT EXISTS league_roster_starter_slot_uidx ON league_roster_entries (league_id, week, member_id, slot) WHERE slot IS NOT NULL;

CREATE TABLE IF NOT EXISTS league_matchups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  week integer NOT NULL CHECK (week BETWEEN 1 AND 18),
  home_member_id uuid NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
  away_member_id uuid NOT NULL REFERENCES league_members(id) ON DELETE CASCADE,
  home_points double precision NOT NULL DEFAULT 0,
  away_points double precision NOT NULL DEFAULT 0,
  is_final boolean NOT NULL DEFAULT false,
  CHECK (home_member_id <> away_member_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS league_matchups_week_pairing_uidx ON league_matchups (league_id, week, home_member_id, away_member_id);
