import type { CompLadder, FeedFixture } from '@zmnatz/usa-club-rugby-data';
import { seasonFile } from '@zmnatz/usa-club-rugby-data';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

export interface CapitalTeam {
  name: string;
  score: string;
  crest: string;
}

/** A published fixture with each team's crest (scripts/lib/published-standings.ts). */
export interface CapitalFixture extends Omit<FeedFixture, 'homeTeam' | 'awayTeam'> {
  homeTeam: CapitalTeam;
  awayTeam: CapitalTeam;
}

// The build writes the snapshot split by season so the page only downloads
// what it shows: public/data/standings/index.json lists the seasons, and
// each season lives in its own file.
const SNAPSHOT_DIR = '/data/standings';

async function fetchSnapshotFile<T>(file: string): Promise<T | null> {
  try {
    const res = await fetch(`${SNAPSHOT_DIR}/${file}`);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    // Treated like a missing file; the page says the fixtures failed to load.
    return null;
  }
}

/** A fixture on the standings page, in any season, by its id. */
export async function findSavedFixture(matchId: string): Promise<CapitalFixture | undefined> {
  const index = await fetchSnapshotFile<StandingsSnapshotIndex>('index.json');
  for (const season of index?.seasons ?? []) {
    const snapshot = await fetchSnapshotFile<SeasonSnapshot>(seasonFile(season));
    const found = snapshot?.fixtures?.find((fixture) => fixture.id === matchId);
    if (found) {
      return found;
    }
  }
  return undefined;
}

// Loads the snapshot for one season (the wanted one, else the index's
// default). Pass null to hold off until the wanted season is known (e.g.
// before the router is ready).
//
// `initial` is the index and the default season's file, read in the page's getStaticProps,
// so a visit with no `?season=` shows the standings without a request; any other season is
// fetched from /data/standings.
export interface InitialStandings {
  index: StandingsSnapshotIndex;
  season: SeasonSnapshot;
}

export function useStandingsSnapshot(
  wantedSeason: string | null | undefined,
  initial?: InitialStandings | null
) {
  const indexQuery = useQuery({
    queryKey: ['standings-snapshot', 'index'],
    queryFn: () => fetchSnapshotFile<StandingsSnapshotIndex>('index.json'),
    initialData: initial?.index,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const index = indexQuery.data ?? null;
  const season =
    index && wantedSeason !== null
      ? wantedSeason && index.seasons.includes(wantedSeason)
        ? wantedSeason
        : index.defaultSeason
      : '';
  const seasonQuery = useQuery({
    queryKey: ['standings-snapshot', season],
    queryFn: () => fetchSnapshotFile<SeasonSnapshot>(seasonFile(season)),
    initialData: initial && season === initial.season.season ? initial.season : undefined,
    enabled: !!season,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const data = seasonQuery.data;
  const snapshot = useMemo<StandingsSnapshot | undefined>(
    () =>
      index && data
        ? { generatedAt: index.generatedAt, fixtures: data.fixtures, ladders: data.ladders }
        : undefined,
    [index, data]
  );
  return {
    index,
    snapshot,
    // Still pending while waiting to learn the wanted season, so callers
    // don't treat "not requested yet" as "no snapshot".
    isPending:
      indexQuery.isPending || (!!index && (wantedSeason === null || seasonQuery.isPending)),
  };
}

export interface StandingsSnapshotIndex {
  generatedAt: string;
  defaultSeason: string;
  seasons: string[];
}

export interface SeasonSnapshot {
  season: string;
  fixtures: CapitalFixture[];
  ladders: Record<string, CompLadder>;
}

export function splitStandingsSnapshot(snapshot: StandingsSnapshot): {
  index: StandingsSnapshotIndex;
  seasons: Record<string, SeasonSnapshot>;
} {
  const seasonNames = seasonsOf(snapshot.fixtures);
  const seasons: Record<string, SeasonSnapshot> = {};
  for (const season of seasonNames) {
    seasons[season] = { season, fixtures: [], ladders: {} };
  }
  for (const fixture of snapshot.fixtures) {
    seasons[fixture.season]?.fixtures.push(fixture);
  }
  // The CMS returns tied fixtures in varying order, which would look like a change.
  for (const season of Object.values(seasons)) {
    season.fixtures.sort(
      (a, b) =>
        new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime() || a.id.localeCompare(b.id)
    );
  }
  for (const [key, ladder] of Object.entries(snapshot.ladders).sort(([a], [b]) => a.localeCompare(b))) {
    const season = key.slice(key.indexOf('|') + 1);
    if (seasons[season]) {
      seasons[season].ladders[key] = ladder;
    }
  }
  return {
    index: {
      generatedAt: snapshot.generatedAt,
      defaultSeason: defaultSeason(snapshot.fixtures),
      seasons: seasonNames,
    },
    seasons,
  };
}

export interface FixtureFilters {
  season: string;
  compId: string;
  team: string | string[];
}

// The CMS mints a new team id (and sometimes a new name: "D3" became "MD3")
// every season, so teams are grouped into stable cross-season identities by
// club, division number and side. Deliberately conservative: different base
// names ("Washington" vs "Washington Renegades") never merge.
export interface TeamIdentity {
  key: string;
  display: string;
  names: string[];
}

const DIV_TOKEN_PATTERN = /\s+(1st\s+XV|2nd\s+XV|U\d+|MD\d+|WD\d+|D\d+)$/i;
const GENDER_WORD_PATTERN = /\s+(men|women)$/i;

export function parseTeamIdentity(
  teamName: string,
  compName: string
): { key: string; display: string } {
  let rest = (teamName || '').trim();
  let div = '';
  let gender: 'M' | 'W' | null = null;

  const divMatch = rest.match(DIV_TOKEN_PATTERN);
  if (divMatch) {
    const token = divMatch[1].toUpperCase().replace(/\s+/g, ' ');
    if (token === '1ST XV') {
      div = 'D1';
    } else if (token === '2ND XV') {
      div = 'D2';
    } else {
      div = token;
    }
    if (token.startsWith('M')) {
      gender = 'M';
    } else if (token.startsWith('W')) {
      gender = 'W';
    }
    rest = rest.slice(0, divMatch.index).trim();
  }

  const genderMatch = rest.match(GENDER_WORD_PATTERN);
  if (genderMatch) {
    gender ??= genderMatch[1].toUpperCase().startsWith('W') ? 'W' : 'M';
    rest = rest.slice(0, genderMatch.index).trim();
  }

  if (!gender) {
    gender = /women/i.test(compName || '') ? 'W' : 'M';
  }

  const base = rest || teamName.trim();
  const divNumber = (div.match(/\d+/) || [])[0] ?? '';
  const canonicalDiv = div.startsWith('U') ? div : `D${divNumber}`;
  const display =
    canonicalDiv === 'D'
      ? base
      : `${base} ${div.startsWith('U') ? div : `${gender}D${divNumber}`}`;
  return { key: `${base.toLowerCase()}|${canonicalDiv}|${gender}`, display };
}

export function teamIdentities(
  fixtures: CapitalFixture[],
  season: string,
  compId: string
): TeamIdentity[] {
  const grouped = new Map<string, { display: string; names: Set<string> }>();
  for (const fixture of fixtures) {
    if (
      (season === ALL || fixture.season === season) &&
      (compId === ALL || fixture.compId === compId)
    ) {
      for (const side of [fixture.homeTeam, fixture.awayTeam]) {
        if (!side?.name) {
          continue;
        }
        const { key, display } = parseTeamIdentity(side.name, fixture.compName);
        let entry = grouped.get(key);
        if (!entry) {
          entry = { display, names: new Set() };
          grouped.set(key, entry);
        }
        entry.names.add(side.name);
      }
    }
  }
  return [...grouped.entries()]
    .map(([key, entry]) => ({ key, display: entry.display, names: [...entry.names].sort() }))
    .sort((a, b) => compareCompNames(a.display, b.display));
}

// Resolves a team filter value (canonical display name or a season-specific
// name, so old ?team= links keep working) to its identity.
export function findTeamIdentity(
  identities: TeamIdentity[],
  value: string
): TeamIdentity | undefined {
  return identities.find(
    (identity) => identity.display === value || identity.names.includes(value)
  );
}

export const ALL = 'All';

const SEVENS_PATTERN = /\b7s\b|7's|sevens/i;

// Sevens tournaments (e.g. "MAC 7s - S'kill 7's") are a different game and
// stay off the league board entirely.
export function isSevensComp(compName: string): boolean {
  return SEVENS_PATTERN.test(compName || '');
}

const ONE_OFF_PATTERN = /\bcrossovers?\b|\bextra\b/i;

// One-off competitions -- crossovers (e.g. "Capital Women D2-D1 Crossovers")
// and extras (e.g. "Capital Men Extra Competition") -- have no standing of
// their own. Championship rounds (playoffs, semifinals, nationals) stay.
export function isOneOffComp(compName: string): boolean {
  return ONE_OFF_PATTERN.test(compName || '');
}

// Competitions that belong on the league board: not sevens, not one-offs.
export function isLeagueComp(compName: string): boolean {
  return !isSevensComp(compName) && !isOneOffComp(compName);
}

// Division prestige rank from the comp name: D1 -> 1, D2 -> 2, ... comps
// without a division number (e.g. tournaments) sort last.
export function divisionRank(compName: string): number {
  const match = (compName || '').match(/D(\d+)/i);
  return match ? parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

// D1 first working down, alphabetical within a division.
export function compareCompNames(a: string, b: string): number {
  return divisionRank(a) - divisionRank(b) || a.localeCompare(b);
}

export function seasonsOf(fixtures: CapitalFixture[]): string[] {
  return [...new Set(fixtures.map((fixture) => fixture.season))]
    .filter(Boolean)
    .sort()
    .reverse();
}

export interface CompOption {
  compId: string;
  compName: string;
}

export function compsOf(fixtures: CapitalFixture[], season: string): CompOption[] {
  const seen = new Map<string, string>();
  for (const fixture of fixtures) {
    if (
      (season === ALL || fixture.season === season) &&
      fixture.compId &&
      isLeagueComp(fixture.compName)
    ) {
      if (!seen.has(fixture.compId)) {
        seen.set(fixture.compId, fixture.compName);
      }
    }
  }
  return [...seen.entries()]
    .map(([compId, compName]) => ({ compId, compName }))
    .sort((a, b) => compareCompNames(a.compName, b.compName));
}

export function filterFixtures(
  fixtures: CapitalFixture[],
  filters: FixtureFilters
): CapitalFixture[] {
  const teams = Array.isArray(filters.team) ? filters.team : [filters.team];
  return fixtures.filter(
    (fixture) =>
      (filters.season === ALL || fixture.season === filters.season) &&
      (filters.compId === ALL || fixture.compId === filters.compId) &&
      (teams.includes(ALL) ||
        teams.includes(fixture.homeTeam?.name) ||
        teams.includes(fixture.awayTeam?.name))
  );
}

// A played game with a score. Scores on games dated in the future (e.g.
// forfeits keyed in ahead of the scheduled date) are ignored, so those games
// stay fixtures until their date comes round.
export function isResult(fixture: CapitalFixture, now: number = Date.now()): boolean {
  const kickoff = new Date(fixture.dateTime).getTime();
  if (kickoff > now) {
    return false;
  }
  return (
    fixture.homeTeam?.score !== undefined &&
    fixture.homeTeam?.score !== '' &&
    fixture.awayTeam?.score !== undefined &&
    fixture.awayTeam?.score !== ''
  );
}

export function resultsOf(
  fixtures: CapitalFixture[],
  now: number = Date.now()
): CapitalFixture[] {
  return fixtures
    .filter((fixture) => isResult(fixture, now))
    .sort(
      (a, b) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime()
    );
}

export function upcomingOf(
  fixtures: CapitalFixture[],
  now: number = Date.now()
): CapitalFixture[] {
  return fixtures
    .filter((fixture) => !isResult(fixture, now))
    .sort(
      (a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime()
    );
}

// Newest season that has at least one result, so the standings tab lands on
// a table with data instead of an unplayed future season.
export function defaultSeason(fixtures: CapitalFixture[]): string {
  const seasons = seasonsOf(fixtures);
  for (const season of seasons) {
    if (fixtures.some((fixture) => fixture.season === season && isResult(fixture))) {
      return season;
    }
  }
  return seasons[0] ?? '';
}

// Groups fixtures by calendar day, then by division within each day.
// Date order follows the incoming order (resultsOf = newest first,
// upcomingOf = soonest first); divisions sort alphabetically.
export interface FixtureDivisionGroup {
  compName: string;
  fixtures: CapitalFixture[];
}

export interface FixtureDateGroup {
  dateKey: string;
  label: string;
  divisions: FixtureDivisionGroup[];
}

function dateKeyOf(dateTime: string): string {
  const date = new Date(dateTime);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function groupFixturesByDate(fixtures: CapitalFixture[]): FixtureDateGroup[] {
  const days = new Map<string, CapitalFixture[]>();
  for (const fixture of fixtures) {
    const key = dateKeyOf(fixture.dateTime);
    const day = days.get(key);
    if (day) {
      day.push(fixture);
    } else {
      days.set(key, [fixture]);
    }
  }
  return [...days.entries()].map(([dateKey, day]) => {
    const label = new Date(day[0].dateTime).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    const divisions = new Map<string, CapitalFixture[]>();
    for (const fixture of day) {
      const compName = fixture.compName || 'Other';
      const division = divisions.get(compName);
      if (division) {
        division.push(fixture);
      } else {
        divisions.set(compName, [fixture]);
      }
    }
    return {
      dateKey,
      label,
      divisions: [...divisions.entries()]
        .map(([compName, items]) => ({ compName, fixtures: items }))
        .sort((a, b) => compareCompNames(a.compName, b.compName)),
    };
  });
}

export function ladderSnapshotKey(compId: string, season: string): string {
  return `${compId}|${season}`;
}

// Everything /standings shows: the league's fixtures and every ladder, by
// ladderSnapshotKey. A competition with no published table has none.
export interface StandingsSnapshot {
  generatedAt: string;
  fixtures: CapitalFixture[];
  ladders: Record<string, CompLadder>;
}
