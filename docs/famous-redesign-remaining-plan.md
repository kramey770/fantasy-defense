# FAMOUS Redesign — Remaining Implementation Handoff

This document carries the approved redesign work forward for a new Copilot session/account. Continue from the repository’s current state; do not assume that a clean checkout or the session-local planning notes are available.

## Status and how to continue

- **Step 1 — Design foundation and app shell: complete.**
- **Step 2 — League Home, Matchups, My Team, and Draft: complete.**
- **Step 3 — Players, player profiles, NFL Teams, and League Settings/LM Tools: not started.**
- **Step 4 — Future-page shells, auth consistency, and full validation: not started.**
- The last implementation validation passed: `npm run build`, `node --test` (54 tests), and `git diff --check`.
- Implement and verify one whole step at a time. Stop at the end of that step before beginning the next.

Before editing, inspect `git status` and the relevant diffs. The worktree has concurrent, uncommitted player-image mapping and team-streak work. Preserve it; do not reset, overwrite, remove, or “clean up” changes unrelated to the requested step.

## Completed implementation context

The completed work is primarily in `app/globals.css`, `app/layout.tsx`, `components/theme-preference.tsx`, and `components/famous-idp-app.tsx`.

- The app now has semantic light/dark theme tokens, a System/Light/Dark preference, pre-paint theme initialization, and the responsive desktop/tablet/mobile navigation foundation.
- The shell exposes 12 destinations and defaults to League Home. League creation/joining/invites remain available through Manage leagues and the no-league onboarding state.
- Authenticated League Home presents current-week matchup data, league summary, standings, and managers. Matchups only shows available weeks and persisted totals; it does not invent historical player-line detail.
- My Team continues to use the existing independent team identity, customization, formation, roster, and player-profile flows.
- Draft board and pick history have a responsive two-column desktop / stacked mobile layout. Draft ordering, permissions, filters, and actions remain on the existing implementation.
- Current opponent selection is restricted to the active league week. Scores are shown only for finalized matchups.
- These changes do not authorize any new backend feature, database behavior, or schema migration.

## Worktree baseline to preserve

The following work was present concurrently and must be treated as existing product work, not as redesign cleanup:

- Sleeper player-image matching/proxy integration: `app/api/players/route.ts`, `app/api/player-images/`, `components/player-photo.tsx`, `lib/player-headshots.ts`, `lib/sleeper-player-images.ts`, `lib/db/sleeper-player-photo-mappings.ts`, `lib/db/schema.ts`, `lib/league/types.ts`, and `db/migrations/0008_sleeper_player_photo_mappings.sql`, plus related tests.
- Finalized-matchup streak logic: `lib/league/team-record.ts` and `lib/league/team-record.test.mjs`.
- Other already-dirty files may belong to concurrent work. Inspect before editing and leave unrelated changes untouched.

Do not delete or alter the photo-mapping migration/tests as a styling shortcut. Preserve SportsDataIO player IDs and photo variants, unique matching constraints, mapping persistence and availability tracking, same-origin proxy routes, response type/size checks, and fallback order.

## Step 3 — Refine Players, player profiles, NFL Teams, and League Settings/LM Tools

**Purpose:** Make IDP research and commissioner configuration easy to scan without reducing available football data.

**Likely files:** `components/famous-idp-app.tsx`, `app/globals.css`, `app/api/players/route.ts`, `components/player-photo.tsx`, the player-image files listed above, `lib/league/scoring.ts`, `lib/defensive-stat-catalog.ts`, and focused tests.

### Players

1. Keep the existing page title and data-source note, then show search and grouped position/team/injury/drafted filters, followed by a clearly labeled **Core Stats** table.
2. Set the default Core Stats columns in this exact order: **Player, Pos, Team, Status, GP, TKL, SACK, TFL, QB HIT, INT, PD, FF, FR, TD, FPTS, PPG, Rank, Matchup**.
3. Keep every currently supported filter and sort key.
4. Add an **All Stats** table mode exposing every existing `STAT_LABELS` / `DefensiveStats` column. Preserve current stat availability and sorting semantics; do not remove or recalculate stats.
5. On wide screens, keep the player identity column sticky and provide a visible horizontal-scroll affordance. A wide All Stats table is intentional.
6. On mobile, show compact player cards containing photo, name, NFL team, eligible position/group, injury state, FPTS, rank, matchup, and an explicit Open profile action. Put existing filters in a labeled filter sheet and preserve search/filter state when a profile opens or closes.

### Player profiles

- Keep the existing **Overview**, **Game Log**, and **Matchup** tabs.
- Show only existing bios, stats, and source/availability notes.
- Do not add news, projections, ownership, or unsupported history sections.
- Preserve player-profile behavior, data errors, image fallback behavior, and current provider disclosures.

### NFL Teams

- Preserve existing schedule and matchup-strength content, bye/week values, and IDP positional values.
- Use a **4-column** team-card grid on desktop, **3 columns** on tablet, and **2 columns** on mobile.

### League Settings and LM Tools

- Organize settings into **General**, **Roster & Lineup**, **Scoring/LM Tools**, and **Commissioner** sections.
- Reuse the current IDP scoring catalog, enabled-stat switches, values, and commissioner-only writes. LM Tools must open the Scoring section rather than create a duplicate settings implementation.
- Unsupported settings are read-only “Not available yet” cards. Do not add fake inputs or writes.
- Keep destructive controls separate and explicitly confirmed.
- No scoring schema change is needed.

### Step 3 preservation and acceptance

Preserve the player API’s error/source disclosures, all defensive stats and sorting, ranks, matchup data, profile functionality, provider/image matching, NFL research, scoring rules, role enforcement, database writes, and finalization semantics.

Verify search and every existing filter/sort; Core Stats and All Stats; narrow and wide layouts; profile tabs; missing-image fallback; provider mapping; unavailable stats; NFL bye/matchup values; commissioner vs manager scoring permissions; and that saved scoring affects result calculation as before. Run focused player-image/player-data tests and the build before declaring Step 3 complete.

## Step 4 — Complete honest future-page shells, auth consistency, and full validation

**Purpose:** Complete navigation while clearly separating available FAMOUS functionality from future capabilities.

**Likely files:** `components/famous-idp-app.tsx`, `app/globals.css`, `components/auth-gate.tsx`, `components/join-league.tsx`, `components/password-reset-form.tsx`, possible small shared future-page components, and focused tests.

1. Give each unsupported view its own title, one-sentence explanatory copy, and shared empty-state panel. Do not show fabricated rows or controls:
   - Activity: **“League activity is not available yet.”**
   - Transactions: **“Transactions and waivers are not available yet.”**
   - Chat: **“League chat is not available yet.”**
   - League History / Playoffs: **“League history and playoff brackets are not available yet.”**
2. Add a League History link to Matchups only when persisted prior-week matchup data is actually available.
3. Keep League Settings General, Roster & Lineup, and Commissioner sections honest for unsupported controls. Only current scoring is interactive.
4. Apply the approved type/color/surface system to auth, join/invite, password-reset, and error/loading pages. Preserve invitation token processing, Supabase callbacks, messages, and all auth behavior.
5. Remove temporary compatibility aliases only after all app and auth styles have moved to semantic tokens. Check for unintended light-only hardcoded surfaces and global theme styles leaking into independently customized team identity.
6. Add focused tests only for genuinely new behavior (for example theme preference, navigation destinations, or page-shell boundaries); do not add tests that merely restate markup/constants.

### Step 4 preservation and acceptance

Do not implement real chat, transactions, activity persistence, historical lineup data, playoff modeling, or any other backend feature without separate approval. Do not add database migrations for these visual/layout changes.

Run `npm run build` and `node --test` (there is no `npm test` script). Check all 12 destinations and selected states; honest unsupported-page messaging; no success-shaped placeholder controls; auth and invitations; and no horizontal page overflow at 320px. Manually verify desktop at 1440px and 1200px, tablet at 768px and 1024px, and mobile at 390px and 320px, in both themes, including keyboard navigation, focus visibility, browser zoom, and touch target sizes.

## Boundaries for the next session

- The approved design and four-step approach are already established; do not restart the Sleeper research phase.
- Sleeper’s authenticated production UI/private source was not accessible. Do not claim to have inspected it or invent its implementation details.
- Retain FAMOUS’s blue/yellow identity and existing functionality; Sleeper is a layout/organization reference, not a branding or feature-copy mandate.
- Preserve separate demo/authenticated behavior, Supabase auth, invite expiry and role restrictions, league CRUD, polling/revalidation, player/scoring data, team customizations, weekly draft rules, and all current tests.
- If implementation appears to require new backend/schema behavior or a product decision outside the approved boundaries, stop and ask rather than inventing functionality.
