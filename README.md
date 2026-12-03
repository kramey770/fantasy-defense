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

The league application requires a Neon Auth instance and a PostgreSQL database:

```text
DATABASE_URL=postgresql://...
NEON_AUTH_BASE_URL=https://your-neon-auth-instance.neon.tech
NEON_AUTH_COOKIE_SECRET=<random secret of at least 32 characters>
SPORTSDATAIO_API_KEY=<your SportsDataIO NFL API key>
```

Apply the league migrations before starting the application:

```sh
psql "$DATABASE_URL" -f db/migrations/0001_league_core.sql
psql "$DATABASE_URL" -f db/migrations/0002_team_branding.sql
```

When running `pnpm dev` without those credentials, the app opens in a local preview mode so you can work on the UI and try the demo draft. Preview changes are held only in browser memory and do not support real accounts, invitations, or shared leagues. The setup gate remains enabled in production; configure Neon before deploying the account-backed league experience.

Neon Auth provides account sessions. League creation, membership, drafting, roster changes, invitations, and matchup results are stored in PostgreSQL. Invite links expire after seven days and remain usable only while the league has open spots. Weekly drafts are snake drafts; each team receives 14 picks, then the commissioner advances to the next week. Prior picks, rosters, matchup scores, and standings remain in the database.

Player projections are estimates based on the last three available weekly IDP scores, falling back to season points per game. Final matchup results are finalized by the commissioner after the NFL data feed reports that the fantasy week is complete. Player bios, weekly defensive stats, and schedules come from SportsDataIO's NFL API. Set `SPORTSDATAIO_API_KEY` in `.env.local` for local development and in your hosting provider's server-side environment settings; the key is sent only from the server and is not exposed to the browser. Confirm that your SportsDataIO subscription includes NFL API access before testing: SportsDataIO's API documentation currently says its free trial only provides UEFA Champions League access, so NFL API calls may be rejected for trial keys. This app does not currently have a live or licensed projection feed.

Commissioners can customize scoring for the tracked individual defensive statistics in League Manager. The scoring values are stored with the league and applied when weekly results are finalized; player list projections remain estimates using the app's standard IDP scoring weights.

Managers can edit their team name, manager name, defensive formation, and primary/secondary colors from My Team. Team colors are saved per league team and used throughout the team, draft, matchup, and standings views.

The default defensive fantasy scoring system is V1.1: solo tackle 1.25, assisted tackle 0.75, tackle for loss +1.5, missed tackle -0.5; sack 4, QB hit 1.5, hurry 1, knockdown 1.5, batted pass 1.5; interception 5, forced fumble 3, fumble recovery 3; pass defended 2.5, defensive target 0, completion allowed -0.25; defensive touchdown 6, interception-return touchdown +6, safety 5; special-teams tackle 0.75, assisted tackle 0.5, blocked kick/punt 3, forced fumble 3, recovery 2; interception-return yards 0.1 per yard and interception return 0.5. Blitzes, combined tackles, sack yards, and tackle-for-loss yards score 0.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [v0 Documentation](https://v0.app/docs) - learn about v0 and how to use it.
