import {
  type FeedFixture,
  isPlaceholderCrest,
  parseTeamSide,
  type PublishedClub,
  type PublishedCompetitionFile,
} from '@zmnatz/usa-club-rugby-data';
import { type CapitalFixture, ladderSnapshotKey, type StandingsSnapshot } from '../../src/api/capital';
import type { LeadersSeason } from '../../src/api/leaders';

/** Crest URLs already on the site, kept for a team the published data has none for. */
export interface SavedCrests {
  /** By team name, from the saved fixtures. */
  teams: Record<string, string>;
  /** By club name. */
  clubs: Record<string, string>;
}

const isReal = (crest: string | undefined): crest is string => !!crest && !isPlaceholderCrest(crest);

const clubOf = (teamName: string) => parseTeamSide(teamName)?.clubName;

/** The ids of the competitions a club has a fixture in. */
export function competitionsOf(
  clubName: string,
  fixtures: (Pick<FeedFixture, 'compId'> & Record<'homeTeam' | 'awayTeam', { name: string }>)[]
): Set<string> {
  return new Set(
    fixtures
      .filter(({ homeTeam, awayTeam }) => clubOf(homeTeam.name) === clubName || clubOf(awayTeam.name) === clubName)
      .map(({ compId }) => compId)
  );
}

/** Each season's scoring leaders by competition, as published. A competition with no played
 *  game is left out. */
export function leadersFrom(
  competitions: Pick<PublishedCompetitionFile, 'id' | 'season' | 'leaders'>[],
  seasons: string[]
): LeadersSeason[] {
  return seasons.map((season) => ({
    season,
    divisions: Object.fromEntries(
      competitions
        .filter((competition) => competition.season === season && competition.leaders.games > 0)
        .map(({ id, leaders }) => [id, leaders])
    ),
  }));
}

/** The standings snapshot, and each club's crest, from the published competitions
 *  (newest season first, so a team's latest crest wins). A published fixture has no crests,
 *  so they come from the ladders, then the club, then what the site already had. */
export function standingsFrom(
  competitions: PublishedCompetitionFile[],
  publishedClubs: Pick<PublishedClub, 'name' | 'crest'>[],
  saved: SavedCrests,
  now = new Date()
): { snapshot: StandingsSnapshot; clubCrests: Record<string, string> } {
  const ladderCrests = new Map<string, string>();
  const placeholders = new Map<string, string>();
  for (const { ladder } of competitions) {
    for (const team of ladder?.ladderPools.flatMap((pool) => pool.teams) ?? []) {
      const crests = isReal(team.crest) ? ladderCrests : placeholders;
      if (team.crest && !crests.has(team.name)) crests.set(team.name, team.crest);
    }
  }

  const clubs = new Map<string, string>();
  const addClub = (name: string | undefined, crest: string | undefined) => {
    if (name && isReal(crest) && !clubs.has(name)) clubs.set(name, crest);
  };
  const teamNames = new Set(
    competitions.flatMap(({ fixtures }) => fixtures.flatMap(({ homeTeam, awayTeam }) => [homeTeam.name, awayTeam.name]))
  );
  const playing = new Set([...teamNames].map(clubOf));
  for (const [team, crest] of ladderCrests) addClub(clubOf(team), crest);
  for (const club of publishedClubs) if (playing.has(club.name)) addClub(club.name, club.crest);
  for (const [name, crest] of Object.entries(saved.clubs)) addClub(name, crest);

  const crestOf = (team: string) => {
    const savedCrest = saved.teams[team];
    return (
      ladderCrests.get(team) ??
      clubs.get(clubOf(team) ?? '') ??
      (isReal(savedCrest) ? savedCrest : (placeholders.get(team) ?? savedCrest ?? ''))
    );
  };

  const fixtures: CapitalFixture[] = competitions.flatMap((competition) =>
    competition.fixtures.map((fixture) => ({
      ...fixture,
      homeTeam: { ...fixture.homeTeam, crest: crestOf(fixture.homeTeam.name) },
      awayTeam: { ...fixture.awayTeam, crest: crestOf(fixture.awayTeam.name) },
    }))
  );
  const ladders = Object.fromEntries(
    competitions.flatMap(({ id, season, ladder }) => (ladder ? [[ladderSnapshotKey(id, season), ladder]] : []))
  );
  return {
    snapshot: { generatedAt: now.toISOString(), fixtures, ladders },
    clubCrests: Object.fromEntries([...clubs].sort(([a], [b]) => a.localeCompare(b))),
  };
}
