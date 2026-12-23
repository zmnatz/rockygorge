import fs from 'node:fs';
import path from 'node:path';
import {
  createPublishedClient,
  type FeedSource,
  fetchFeeds,
  type PublishedCompetitionFile,
  seasonFile,
} from '@zmnatz/usa-club-rugby-data';
import { type CapitalFixture, splitStandingsSnapshot, type StandingsSnapshotIndex } from '../src/api/capital';
import { currentSeason, readLeagueFixtures } from './lib/league-fixtures';
import { logRequestStats } from './lib/log-request-stats';
import { leadersFrom, type SavedCrests, standingsFrom } from './lib/published-standings';
import { recordRun, skipIfFresh, syncDir, writeFileIfChanged } from './lib/snapshot-freshness';
import { writeSeasonSnapshot } from './lib/write-season-snapshot';

// The published data covers every club in the country and doesn't say which union runs a
// competition, so these two feeds say which competitions to show: the Capital union's, and
// Rocky Gorge's own for the ones it plays outside the union.
const LEAGUE_FEEDS: FeedSource[] = [
  { id: 90067, type: 'geographical-union' },
  { id: 91273, type: 'club' },
];

function savedCrests(fixtures: CapitalFixture[], clubCrestsFile: string): SavedCrests {
  const teams: Record<string, string> = {};
  for (const { homeTeam, awayTeam } of fixtures) {
    for (const team of [homeTeam, awayTeam]) if (team.crest) teams[team.name] = team.crest;
  }
  const clubs = fs.existsSync(clubCrestsFile) ? JSON.parse(fs.readFileSync(clubCrestsFile, 'utf-8')) : {};
  return { teams, clubs };
}

// Fixtures, results, ladders and scoring leaders come from the USA Club Rugby eligibility site's nightly
// data. On failure the previous snapshot is kept as it is.
async function generate() {
  const dataDir = path.join(process.cwd(), 'public', 'data');
  const outDir = path.join(dataDir, 'standings');
  const leadersDir = path.join(dataDir, 'leaders');
  const clubCrestsFile = path.join(dataDir, 'club-crests.json');
  const hasSaved = fs.existsSync(path.join(outDir, 'index.json'));
  if (hasSaved && fs.existsSync(clubCrestsFile) && fs.existsSync(leadersDir) && skipIfFresh('standings', outDir)) {
    return;
  }
  console.log('Building standings from the published club rugby data...');
  const saved = hasSaved ? readLeagueFixtures() : [];
  const savedIds = new Set(saved.map((fixture) => fixture.compId));
  // Past seasons' competitions are already known, so only the current season is asked for.
  const feeds = await fetchFeeds(LEAGUE_FEEDS, hasSaved ? currentSeason() : '');
  const ids = new Set([...savedIds, ...feeds.flat().map((fixture) => fixture.compId)].filter(Boolean));

  const client = createPublishedClient();
  const competitions: PublishedCompetitionFile[] = [];
  for (const id of ids) {
    const competition = await client.competition(id);
    if (competition) {
      competitions.push(competition);
    } else if (savedIds.has(id)) {
      // Dropping games already on the site would be silent, so the snapshot stays instead.
      throw new Error(`Competition ${id} is no longer published`);
    } else {
      console.warn(`Competition ${id} isn't published yet; leaving it out.`);
    }
  }
  competitions.sort((a, b) => b.season.localeCompare(a.season) || a.id.localeCompare(b.id));

  const { snapshot, clubCrests } = standingsFrom(competitions, await client.clubs(), savedCrests(saved, clubCrestsFile));
  // Split by season so /standings downloads only the seasons it shows.
  const { index, seasons }: { index: StandingsSnapshotIndex; seasons: Record<string, { season: string }> } =
    splitStandingsSnapshot(snapshot);
  const crestsChanged = writeFileIfChanged(clubCrestsFile, `${JSON.stringify(clubCrests, null, 1)}\n`);
  const leadersChanged = syncDir(
    leadersDir,
    Object.fromEntries(
      leadersFrom(competitions, index.seasons).map((season) => [seasonFile(season.season), JSON.stringify(season)])
    )
  );
  const standingsChanged = writeSeasonSnapshot(outDir, index, Object.values(seasons));
  recordRun('standings', standingsChanged || leadersChanged || crestsChanged);
  console.log(
    `Saved ${snapshot.fixtures.length} fixtures and ${Object.keys(snapshot.ladders).length} ladders across ${index.seasons.length} seasons to public/data/standings/`
  );
  logRequestStats('standings');
}

generate().catch((err) => {
  // Fails the nightly run, so GitHub reports it; the previous snapshot stays.
  process.exitCode = 1;
  console.warn('Standings unavailable, keeping previous snapshot:', (err as Error).message);
});
