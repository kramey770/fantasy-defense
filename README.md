# fantasy-defense

This is a [Next.js](https://nextjs.org) project bootstrapped with [v0](https://v0.app).

## Built with v0

This repository is linked to a [v0](https://v0.app) project. You can continue developing by visiting the link below -- start new chats to make changes, and v0 will push commits directly to this repo. Every merge to `main` will automatically deploy.

[Continue working on v0 →](https://v0.app/chat/projects/prj_oD1KvEsa3JgXMgzZm82Hv18T4s3z)

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## League setup

The league application uses Supabase Auth for accounts and Supabase PostgreSQL for persistent league data. Copy `.env.example` to `.env.local` and set:

```text
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
DATABASE_URL=postgresql://...
SPORTSDATAIO_API_KEY=<your SportsDataIO NFL API key>
```

Find the project URL under **Project Settings → API** and the publishable key under **Project Settings → API Keys** in the Supabase dashboard. Use the project URL root for `NEXT_PUBLIC_SUPABASE_URL`, not an API endpoint such as `/rest/v1`. Find the PostgreSQL URI under **Connect** in the dashboard. Use a server-only database URI (the session pooler is suitable for server runtimes); never prefix or otherwise expose it to the browser. The Supabase URL and publishable key are public client configuration, not database credentials.

In **Authentication → URL Configuration**, set the Site URL to the deployed app origin (for example, `https://your-app.vercel.app`). Add `https://your-app.vercel.app/auth/recovery-callback` to Redirect URLs for password recovery. Recovery uses this query-free callback URL because Supabase only honors redirect URLs that match the project's allow-list; a mismatch falls back to the Site URL. Signup and confirmation-resend links use `/auth/callback?next=%2F&emailConfirmation=1`, so allow that exact URL as well, or use a narrowly scoped pattern that matches it. If you customized the recovery email template, its link should use Supabase's confirmation URL (`{{ .ConfirmationURL }}`), not link directly to the Site URL. For a Codespace, also allow its forwarded app URL (for example, `https://<codespace-name>-3000.app.github.dev/**`); Codespace URLs change when a new Codespace is created.

For reliable verification-email delivery, configure a custom SMTP provider under **Authentication → SMTP Settings** and review **Authentication → Logs** for delivery errors or rate limits. A successful signup/resend API response means Supabase accepted the request; it does not guarantee delivery to the inbox.

Apply the schema migrations to a new/empty Supabase project before starting the application:

```sh
psql "$DATABASE_URL" -f db/migrations/0001_league_core.sql
psql "$DATABASE_URL" -f db/migrations/0002_team_branding.sql
psql "$DATABASE_URL" -f db/migrations/0003_famous_mock_league_state.sql
psql "$DATABASE_URL" -f db/migrations/0004_expand_supported_formations.sql
psql "$DATABASE_URL" -f db/migrations/0005_revoke_client_table_access.sql
psql "$DATABASE_URL" -f db/migrations/0006_team_customizations.sql
psql "$DATABASE_URL" -f db/migrations/0007_expand_roster_to_seventeen.sql
psql "$DATABASE_URL" -f db/migrations/0008_sleeper_player_photo_mappings.sql
psql "$DATABASE_URL" -f db/migrations/0009_cowboys_team_color_defaults.sql
psql "$DATABASE_URL" -f db/migrations/0010_player_game_stats.sql
psql "$DATABASE_URL" -f db/migrations/0011_league_chat_messages.sql
```

When running `pnpm dev` without Supabase/database configuration, the app opens in local preview mode so you can work on the UI and try the demo draft. Preview changes are held only in browser memory and do not support real accounts, invitations, or shared leagues. Production continues to show the setup gate until the Supabase credentials and database are configured.

Supabase Auth provides persistent cookie-based sessions. League creation, membership, drafting, roster changes, invitations, and matchup results continue to use Drizzle and are stored in PostgreSQL. Invite links expire after seven days and remain usable only while the league has open spots. Weekly drafts are snake drafts; each team receives 17 picks, then the commissioner advances to the next week. Prior picks, rosters, matchup scores, and standings remain in the database.

### Safely moving data from Neon

The migration does not modify or delete the Neon source. Keep Neon available and retain a full backup until the Supabase cutover has been checked and accepted. Do not point production at the new database until the import, identity mapping, and application checks are complete.

1. Create a new Supabase project and use its PostgreSQL connection URI as `SUPABASE_MIGRATION_DATABASE_URL` for the one-time transfer. Keep the existing Neon URI in `NEON_DATABASE_URL`; do not commit either value or put them in a `NEXT_PUBLIC_*` variable.
2. Save an independent full Neon backup, then create a data-only archive of the FAMOUS tables:

   ```sh
   pg_dump --format=custom "$NEON_DATABASE_URL" --file=neon-full-backup.dump
   pg_dump --format=custom --data-only --schema=public \
     --table=leagues --table=league_members --table=league_invites \
     --table=league_draft_picks --table=league_roster_entries \
     --table=league_matchups \
     "$NEON_DATABASE_URL" --file=famous-data.dump
   ```

   `famous_mock_league_state` has a Drizzle definition but was not present in the checked-in Neon migrations. If it exists in the source database, add `--table=famous_mock_league_state` to the data-only dump; if it does not, the new migration creates the empty table on Supabase.
3. Apply migrations `0001` through `0005` to the new Supabase database. Confirm the FAMOUS tables are empty, then restore the archive without `--clean` or any drop/overwrite option:

   ```sh
   pg_restore --data-only --single-transaction --no-owner --no-acl \
     --exit-on-error --dbname="$SUPABASE_MIGRATION_DATABASE_URL" famous-data.dump
   ```

   The import is one transaction and fails rather than overwriting duplicate records. Use a fresh project or otherwise ensure the destination FAMOUS tables are empty first. Then apply `db/migrations/0006_team_customizations.sql` so the customization table backfills restored colors, `db/migrations/0007_expand_roster_to_seventeen.sql` to upgrade existing leagues, and `db/migrations/0008_sleeper_player_photo_mappings.sql` to enable persistent player-photo mappings.
4. Neon Auth IDs are not Supabase Auth IDs. Create/invite users in Supabase and verify each account's email before associating it with a prior Neon account. Supabase user UUIDs can be read from **Authentication → Users** or, using a privileged database connection, `auth.users`. In one database session, create a temporary old-to-new mapping and populate every referenced user:

   ```sql
   BEGIN;
   CREATE TEMP TABLE famous_auth_identity_map (
     old_user_id text PRIMARY KEY,
     supabase_user_id uuid NOT NULL UNIQUE
   ) ON COMMIT DROP;

   -- Replace with one row per old Neon ID, matched to a verified Supabase account.
   INSERT INTO famous_auth_identity_map (old_user_id, supabase_user_id)
   VALUES ('<old-neon-user-id>', '<supabase-auth-user-uuid>');

   DO $$
   BEGIN
     IF EXISTS (
       SELECT 1
       FROM (
         SELECT user_id AS old_user_id FROM league_members
         UNION SELECT commissioner_id FROM leagues
         UNION SELECT created_by FROM league_invites
       ) referenced_users
       LEFT JOIN famous_auth_identity_map mapped USING (old_user_id)
       WHERE mapped.old_user_id IS NULL
     ) THEN
       RAISE EXCEPTION 'Identity mapping is incomplete; no user IDs were changed';
     END IF;
     IF EXISTS (
       SELECT 1 FROM famous_auth_identity_map m
       LEFT JOIN auth.users u ON u.id = m.supabase_user_id
       WHERE u.id IS NULL
     ) THEN
       RAISE EXCEPTION 'A mapped Supabase user does not exist; no user IDs were changed';
     END IF;
   END $$;

   UPDATE leagues l SET commissioner_id = m.supabase_user_id::text
   FROM famous_auth_identity_map m WHERE l.commissioner_id = m.old_user_id;
   UPDATE league_members l SET user_id = m.supabase_user_id::text
   FROM famous_auth_identity_map m WHERE l.user_id = m.old_user_id;
   UPDATE league_invites l SET created_by = m.supabase_user_id::text
   FROM famous_auth_identity_map m WHERE l.created_by = m.old_user_id;
   COMMIT;
   ```

   Use verified account ownership, not display names, as the basis for identity matching. Do not run with the illustrative row unchanged. If identities cannot be securely matched, leave those records unmapped and resolve them before cutover.
5. Compare source/destination row counts for every imported FAMOUS table, verify commissioner/member/invitation IDs against the identity map, and exercise league creation, joining, invites, draft/roster writes, and matchup finalization against the Supabase project. Then update production `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Retain the Neon database and backup as rollback sources; this application does not issue Neon writes after cutover.

Passwords and active Neon sessions are not transferred by the database data import. Users must sign up or complete Supabase's email confirmation/password recovery before using the migrated FAMOUS records.

Player projections are estimates based on the last three available weekly IDP scores, falling back to season points per game. Final matchup results are finalized by the commissioner after the NFL data feed reports that the fantasy week is complete. Player bios, weekly defensive stats, schedules, and SportsDataIO headshot URLs come from SportsDataIO's NFL API. The public Sleeper NFL directory is matched conservatively by SportsDataIO `PlayerID` ↔ FantasyData ID, corroborated by name, team, and compatible position; otherwise only a unique exact name/team/position match is accepted. Verified Sleeper player IDs are stored in `sleeper_player_photo_mappings`, keyed by SportsDataIO player ID and refreshed when the cached player feed refreshes. Sleeper photos are tried first for mapped players; the UI retries SportsDataIO image variants after a load failure, then shows the existing placeholder. Image bytes are fetched on demand through a same-origin endpoint that corrects the CDN's PNG content type and records availability checks; no image files are stored. The latest live audit matched 1,121 players, verified 1,108 working Sleeper PNGs, and found 13 Sleeper URLs returning 403. The earlier integration only attached 271 Sleeper URLs because non-empty SportsDataIO fields were treated as working; none of the 907 selected SportsDataIO URLs tested returned a successful image response in that audit. These counts can change with provider feeds and CDN availability. Apply migration `0008_sleeper_player_photo_mappings.sql` before deploying this mapping. The crosswalk never replaces SportsDataIO IDs or rewrites existing roster/player records. Set `SPORTSDATAIO_API_KEY` in `.env.local` for local development and in your hosting provider's server-side environment settings; the API key remains server-only. Confirm that your SportsDataIO subscription includes NFL API access before testing: SportsDataIO's API documentation currently says its free trial only provides UEFA Champions League access, so NFL API calls may be rejected for trial keys. This app does not currently have a live or licensed projection feed.

Commissioners can customize scoring for the tracked individual defensive statistics in League Manager. The scoring values are stored with the league and applied when weekly results are finalized; player list projections remain estimates using the app's standard IDP scoring weights.

League Manager groups feed-confirmed stats above unavailable and unverified stats. Availability is based on fields observed in the SportsDataIO endpoints the app currently requests; a supplied zero or scrambled value remains available, while an absent field is not. Supported categories can be included or excluded from that league's scoring, and compact player rows show only its included, available categories. These inclusion flags are stored with the existing scoring values, so older league configurations default to including all currently available categories without changing their point allocations.

Player profiles provide regular-season totals, per-game averages, and dated weekly game logs across seasons that the configured SportsDataIO subscription can access. Successful provider weeks are archived by player, season, and game ID so repeat profile views do not re-fetch history. Apply `db/migrations/0010_player_game_stats.sql` before using the history endpoint. Unavailable and unverified stat categories remain visible but muted; their dashes are distinct from a provider-supplied zero. Numeric provider values are displayed as supplied, including fractional values from test or scrambled feeds. Postseason stats are not included.

Managers can edit their league team name, manager name, and defensive formation from My Team. The team name remains the shared league identity shown to other managers. My Team also supports private team colors, an optional tagline, a team image, and three roster-only featured-player selections. Those visual settings are stored per league membership and affect only that manager's My Team page; they do not change league-wide styles, lineups, or scoring.

Migration `0006_team_customizations.sql` creates the per-membership customization table, backfills existing primary/secondary colors for continuity, and provisions a public `team-images` Supabase Storage bucket with a 5 MB image limit and owner-restricted writes. Apply the migration to Supabase before using persistent customization. No separate dashboard setup is needed when the migration runs successfully. Uploaded images are stored in Supabase Storage; the database stores only the object path. Teams without a custom image receive a stable stock helmet from the built-in library, and managers can choose another library helmet or upload their own image. Migration `0011_league_chat_messages.sql` enables persistent league-home chat; apply it before posting in an authenticated league.

The default defensive fantasy scoring system is V1.1: solo tackle 1.25, assisted tackle 0.75, tackle for loss +1.5, missed tackle -0.5; sack 4, QB hit 1.5, hurry 1, knockdown 1.5, batted pass 1.5; interception 5, forced fumble 3, fumble recovery 3; pass defended 2.5, defensive target 0, completion allowed -0.25; defensive touchdown 6, interception-return touchdown +6, safety 5; special-teams tackle 0.75, assisted tackle 0.5, blocked kick/punt 3, forced fumble 3, recovery 2; interception-return yards 0.1 per yard and interception return 0.5. Blitzes, combined tackles, sack yards, and tackle-for-loss yards score 0.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [v0 Documentation](https://v0.app/docs) - learn about v0 and how to use it.
