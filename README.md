# Rocky Gorge Rugby

The official website for [Rocky Gorge Rugby Football Club](https://rockygorgerugby.com) — a premier men's rugby club based in Columbia, Maryland. The club competes in Division I and Division III men's rugby and is a 2012 & 2014 Division II National Champion and 2025 Division III Atlantic Super Regional Champion.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](https://www.contributor-covenant.org/version/2/1/code_of_conduct.html)

This project is [MIT licensed](LICENSE) and governed by our [Code of Conduct](CODE_OF_CONDUCT.md).

## Features

- **Online Store** — Purchase banquet tickets, golf outing packages, donations, player dues, gear, and sponsorships via PayPal
- **Standings, Scores & Player Histories** — League tables, fixtures, scoring leaders and per-player game histories for every competition Rocky Gorge plays in, read from the USA Club Rugby published data (see below)
- **Gameday & Match Centre** — Live scores and the detailed match view (score, lineups, events) for match day
- **Gauntlet Challenge** — Fitness leaderboard for the rowing/erg challenge with player submissions
- **Calendar** — Live Google Calendar integration showing training, matches, and events
- **Admin Panel** — Data-driven CRUD interface for managing store items, events, links, forms, calendar filters, link mappings, and the homepage via GitHub PRs, plus a PayPal transactions report
- **Content Pages** — Club contacts, Hall of Fame inductees, and embedded Google Forms

## Built on the USA Club Rugby Packages

The rugby parts of this site — fixtures, tables, scoring leaders, player histories, crests, and the match centre — are not implemented here. They come from two npm packages published from the [USA Club Rugby eligibility](https://github.com/zmnatz/usa-club-rugby-eligibility) monorepo, on a shared version (`^0.9.1` today):

| Package | What this site uses it for |
|---|---|
| [`@zmnatz/usa-club-rugby-data`](https://www.npmjs.com/package/@zmnatz/usa-club-rugby-data) | Reading the published data and the live CMS. Its `/club` entry point (`createClubSite({ club: 'rocky-gorge' })`) gives this club's website everything the standings, leaders and player pages need; its main entry point gives the CMS client, types and helpers (crests, CSV, sorting, scoring). |
| [`@zmnatz/usa-club-rugby-components`](https://www.npmjs.com/package/@zmnatz/usa-club-rugby-components) | The Material UI screens: the match centre (`MatchCenter`) and the scoring-leaders table (`CompetitionLeaders`), plus the `EligibilityLinksProvider` that routes their links (see `ClubRugbyLinks`). |

What the data package's club entry point provides, and where it is used:

- `standings()` — every season of the competitions Rocky Gorge plays in: fixtures, tables and crests. Served to the browser by `/api/standings`; the default season is built into the page.
- `leaders(season)` — scoring leaders by competition, for the Leaders tab.
- `fixtures()` — the club's own games, for the home page scores ticker's first paint.
- `playerIds()` / `player(id)` — everyone who has been on a Rocky Gorge team sheet, and any player's full recorded history (any club, any competition). The club's own player pages are made at build time; anyone else's is made on first request and cached.
- `fetchLiveMatch(fixture)` — the one browser-side read: a single match straight from the CMS, including whether it is live, for the scores ticker, Gameday and match pages.

The components package is wrapped per use by `ClubRugbyLinks` (`src/components/ClubRugbyLinks.tsx`), which supplies Next's `Link`, this site's link routes (players stay here; clubs and methodology go to the eligibility site), and small style overrides for this site's theme — including a workaround for a sideways-scroll bug in components 0.9.1.

What deliberately stays here, because the packages don't do it (see [ADR 018](docs/adr/018-standings-from-the-published-data.md)): the standings table (win percentage, streaks, the Rocky Gorge highlight), the fixture lists (kickoff times, division groups, local days), and the Gameday, scores and player-page presentation.

### How the rugby data flows

1. The [USA Club Rugby eligibility site](https://usa-club-rugby-eligibility.netlify.app) pulls every competition from the Rugby Xplorer CMS each night and publishes it as JSON files, with each team's club key, crests, tables, leaders and match team sheets.
2. This site's server reads those files when a page is made, through `createClubSite` (`src/utils/clubRugbyServer.ts`). It is server-only — the files are large and the eligibility site doesn't allow other sites' browsers to read them — so `/api/standings` hands the browser the parts that aren't in the page. Pages are re-made at most hourly; if the published data can't be read, the page already made stays.
3. Anything that can't wait a night still reads the CMS live from the browser: today's scores, Gameday and the match centre, via the data package's `fetchLiveMatch`.
4. Nothing rugby is stored in this repo. There is no nightly snapshot job, committed data or match archive ([ADR 019](docs/adr/019-no-nightly-snapshots.md)) — the trade-off is that a build needs the eligibility site reachable, and fails (leaving the last deploy live) if it isn't. The home and Gameday pages don't fail: they start empty and fill in from the live reads.

The selected team's summary on `/standings` also links to its eligibility report on the eligibility site. The club entry point doesn't return club keys, so the server reads each competition file's team-to-club-key map directly (via the data package's published client) and attaches a link per team; teams the eligibility rules don't cover have none.

### Updating the packages

The two packages are developed and released together upstream (one version; the maintainer approves each npm release), and Dependabot here proposes them together — grouped as `usa-club-rugby`, weekly, for Bun (`.github/dependabot.yml`). To take an update: review the grouped PR, run the tests and a build, and check `/standings`, a player page, `/game` and `/gameday` on the deploy preview, since a build reads the live published data. Treat the pair as one update: a change to the published data's shape or a package export is a breaking change upstream and arrives as a new minor version.

## Tech Stack

| Category | Technology |
|---|---|
| Framework | Next.js (Pages Router) |
| Language | TypeScript |
| UI | Material UI (MUI) + Emotion |
| Rugby data & screens | `@zmnatz/usa-club-rugby-data`, `@zmnatz/usa-club-rugby-components` |
| Content | MDX |
| Data | YAML files (via `yaml-loader` + Turbopack) |
| Data Fetching | TanStack Query |
| Payments | PayPal (`@paypal/react-paypal-js`) |
| Deployment | Netlify, on its Next.js runtime |
| Testing | Vitest |
| Linting | Biome |

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) 1.3.14 (pinned via `packageManager` in `package.json`)
- Network access to the eligibility site's published data: `bun run dev` and `bun run build` both read it (the standings page and the club's player pages are made from it)

### Install and Run

```bash
bun install
bun run dev
```

The development server starts at [http://localhost:3000](http://localhost:3000).

### Build

```bash
bun run build
bun run start
```

Builds to `.next/`, which Netlify's Next.js runtime serves; `next start` serves it locally.

### Other Commands

```bash
bun run lint        # Lint the codebase (Biome)
bun run typecheck   # Type-check (tsc --noEmit)
bun run test        # Run tests (Vitest)
bun run netlify     # Start Netlify dev server (with serverless functions)
```

CI runs lint, tests and typecheck, and screenshots PRs at desktop and phone widths. For a PR that changes UI, list the pages to capture in a `## Screenshots` section of the PR description (see `.github/pull_request_template.md`).

## Environment Variables

All secrets are **Netlify environment variables**; there is no local `.env` requirement.

- `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` — the PayPal REST app credentials used by the
  `admin-transactions` Netlify function (the PayPal Transaction Search API). They never leave the server.
- `GOOGLE_CALENDAR_API_KEY` — read on the server by `src/utils/calendarServer.ts` for the club
  calendar. Without it, the calendar reads return nothing.

## Project Structure

```
pages/                  # Route definitions (mix of .tsx and .mdx), plus api/ routes
content/                # YAML site data (events, calendar, store, forms, links, gauntlet, stats)
config/                 # YAML application configuration (admin, link_mappings)
src/
  api/                  # Browser-side reads (standings, leaders, scores, calendar, admin)
  components/           # Shared UI components (AdminPage, CalendarCard, Paypal, Scores, etc.),
                        #   plus ClubRugbyLinks (the components package's wrapper) and Scoreboard/
  types/                # TypeScript type definitions
  utils/                # Helpers (theme, stats, markdown, analytics, etc.);
                        #   clubRugbyServer.ts is the server-only rugby data setup
  __tests__/            # Test files
netlify/functions/      # Serverless functions for admin CRUD, gauntlet submissions, and the PayPal transactions report
docs/                   # ADRs and agent documentation (CONTEXT.md, AGENTS.md)
```

## How It Works

Content is stored in YAML files under `content/` and `config/` and imported as ES modules at build time. This gives human-readable, version-controlled data without a CMS.

The admin panel lets staff edit data through the web UI. Changes are submitted via Netlify serverless functions, which use the GitHub API to open a pull request — ensuring all content goes through code review before merging.

Rugby content is the exception: it is never edited or stored here. It is read at page-making time from the eligibility site's published files (older seasons) and from the CMS live (today's matches), through the USA Club Rugby packages described above.
