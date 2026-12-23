# Standings, leaders and match pages come from the USA Club Rugby packages

**The committed snapshot, its nightly job and the match archive described here are gone: see [ADR 019](019-no-nightly-snapshots.md).** The choice of components still stands.

**Supersedes "the components package goes" in [ADR 015](015-eligibility-on-its-own-site.md) and the build-time scoring leaders in [ADR 016](016-player-pages-on-request.md).**

The eligibility site publishes every USA Club Rugby competition each night: fixtures, results, tables and scoring leaders. `@zmnatz/usa-club-rugby-data` reads them, and `@zmnatz/usa-club-rugby-components` shows them. This site had its own copy of most of that: a CMS client, the feed merging, the ladder pulls, the leaders calculation and the club crest lookup.

Decisions, so they are not "fixed" later:

- **Only the competitions Rocky Gorge plays in.** The page used to cover the whole Capital union, which needed the CMS to say which competitions those are. The club's own are found from the published fixtures, in every season.
- **The standings job reads the published data, and makes no CMS requests.** Fixtures, tables, leaders and crests come from the published files and are still committed as a snapshot, so a build and the pages depend on neither the CMS nor the eligibility site.
- **It runs at 08:00 UTC**, two hours after the eligibility site's nightly job. At the same hour it would read the day before's data.
- **The match archive stays.** The published matches drop coaches' ids, and 161 player pages are for people who only ever coached.
- **Player pages still cover the whole archive**, which has every Capital competition up to December 2026. Matches in the others are kept but no longer downloaded, so nothing already on a player's page is lost, but new games in a competition Rocky Gorge isn't in don't appear. A player page's match links name the competition, because the standings may not have it.
- **The live reads stay on the CMS**: the scores ticker, Gameday and the match pages need today's score. The match page asks for `isLive`, which the package's own match query doesn't, to decide how often to read again.
- **The match centre and the leaders table are the components package's.** Its provider (`ClubRugbyLinks`) goes around each use, not the app, because it adds print styles that hide buttons and form fields.
- **The standings table and the fixture lists stay here.** The package's table has no win percentage, streak or highlight for Rocky Gorge and the chosen team. Its fixture list has no kickoff times, doesn't group by division, and splits days by UTC, so an evening game would show under the next day.
- **The match centre's times are UTC**, which the package does so a static page reads the same in every browser. The visitor's own kickoff time is under the score.
