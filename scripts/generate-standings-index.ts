import fs from 'node:fs';
import path from 'node:path';
import {
  createPublishedClient,
  type PublishedCompetitionFile,
  seasonFile,
} from '@zmnatz/usa-club-rugby-data';
import { type CapitalFixture, splitStandingsSnapshot, type StandingsSnapshotIndex } from '../src/api/capital';
import { readLeagueFixtures } from './lib/league-fixtures';
import { competitionsOf, leadersFrom, type SavedCrests, standingsFrom } from './lib/published-standings';
import { recordRun, skipIfFresh, syncDir, writeFileIfChanged } from './lib/snapshot-freshness';
import { writeSeasonSnapshot } from './lib/write-season-snapshot';

// The standings show only the competitions this club plays in.
const CLUB = 'Rocky Gorge';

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
  const client = createPublishedClient();
  const seasonFixtures = await Promise.all([
    client.fixtures(),
    ...(await client.seasons()).map(async ({ slug }) => (await client.season(slug)).fixtures),
  ]);
  const ids = competitionsOf(CLUB, seasonFixtures.flat());
  // Dropping games already on the site would be silent, so the snapshot stays instead.
  const gone = [...competitionsOf(CLUB, saved)].filter((id) => !ids.has(id));
  if (gone.length > 0) throw new Error(`No longer published: competitions ${gone.join(', ')}`);

  const competitions: PublishedCompetitionFile[] = [];
  for (const id of ids) {
    const competition = await client.competition(id);
    if (!competition) throw new Error(`Competition ${id} has fixtures but no published file`);
    competitions.push(competition);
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
}

generate().catch((err) => {
  // Fails the nightly run, so GitHub reports it; the previous snapshot stays.
  process.exitCode = 1;
  console.warn('Standings unavailable, keeping previous snapshot:', (err as Error).message);
});
