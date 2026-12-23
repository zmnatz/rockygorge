# Pages read the published club rugby data; nothing is stored here

**Supersedes ADRs [013](013-match-archive-and-batched-requests.md) and [017](017-nightly-data-without-commits.md), and the snapshots in [016](016-player-pages-on-request.md) and [018](018-standings-from-the-published-data.md).**

A nightly GitHub Action used to pull matches and scores from the CMS, commit them (`public/data`, `public/crests`, `.cache/matches`) and so trigger a build. The USA Club Rugby eligibility site already publishes the same data each night, so this was a second copy with its own job, archive and formats.

`src/utils/clubRugbyServer.ts` now reads that site's files when a page is made.

Decisions, so they are not "fixed" later:

- **On the server only.** The published files can't be read from another site's browser pages (no CORS header), and a player's history needs every match in the region, about 41 MB in 141 files. `/api/standings` gives the browser the parts of the standings that aren't in the page.
- **Pages are made again at most hourly** (`revalidate`). If the published data can't be read then, the page already made stays. A page nobody has opened since the last deploy has nothing to fall back on, so it fails until the data is back.
- **Rocky Gorge's players' pages are made by the build**, so nobody waits for them and they are there if the published data isn't. Anyone else's is made when it is first opened, which took 15 seconds on a server that had read nothing yet, and well under a second after that.
- **A build needs the published data**, because it makes `/standings` and those player pages. If it can't be read the build fails and the last deploy stays.
- **The home and Gameday pages don't fail.** They start with no scores and the browser reads the live ones.
- **Player pages cover the region, found by competition name** (`REGION`), plus every competition Rocky Gorge plays in. The published data doesn't say which union runs a competition, and a player's games in D4 and 7s belong on their page. A new competition with an unusual name needs adding there.
- **Coaches have no pages, and coached games aren't on a player's page.** The published data has no id for a coach. This removed 161 pages.
- **The CMS is still read for what can't wait a night:** the scores ticker, Gameday and match pages, all from the browser.
- **Crests are the CMS's own images**, resized by Netlify's image CDN on its deploys (`crestSrc`). `netlify.toml` lists the one address it may read.
