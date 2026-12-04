-- League data is accessed through server-side Drizzle, not the Supabase Data API.
-- Revoke PUBLIC too so inherited table grants cannot bypass these role revocations.
REVOKE ALL PRIVILEGES ON TABLE
  public.famous_mock_league_state,
  public.leagues,
  public.league_members,
  public.league_invites,
  public.league_draft_picks,
  public.league_roster_entries,
  public.league_matchups
FROM anon, authenticated, PUBLIC;
