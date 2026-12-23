import {
  aggregatePlayerHistory,
  createPublishedClient,
  type FeedFixture,
  httpReader,
  isPlaceholderCrest,
  leagueResults,
  type MatchCentreData,
  type MatchDetail,
  parseTeamSide,
  type PublishedClub,
  type PublishedCompetitionFile,
} from '@zmnatz/usa-club-rugby-data';
import {
  type CapitalFixture,
  defaultSeason,
  ladderSnapshotKey,
  type SeasonSnapshot,
  seasonsOf,
  type StandingsSnapshotIndex,
} from '@/api/capital';
import type { LeadersSeason } from '@/api/leaders';
import type { Score } from '@/components/Scores/types';
import type { PlayerSnapshot } from '@/utils/playerHistory';

// The standings, scoring leaders and player histories, read from the data the USA Club Rugby
// eligibility site publishes each night (docs/adr/019-no-nightly-snapshots.md). Server code
// only: that site doesn't allow other sites' browsers to read it, and the files are large.

const CLUB = 'Rocky Gorge';

/** How long a page made from the published data is kept before it is made again. If that
 *  fails, the one already made stays. */
export const REVALIDATE_SECONDS = 60 * 60;

/** How long one server keeps what it has read. */
const MEMORY_MS = 10 * 60 * 1000;
const READ_TIMEOUT_MS = 15 * 1000;

type Client = ReturnType<typeof createPublishedClient>;

let shared: { client: Client; from: number } | undefined;

// The client reads each file once, so pages made close together share their reads.
function sharedClient(): Client {
  if (!shared || Date.now() - shared.from > MEMORY_MS) {
    const read = httpReader({
      fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(READ_TIMEOUT_MS) }),
    });
    shared = { client: createPublishedClient({ read }), from: Date.now() };
  }
  return shared.client;
}

/** `work`, done once per client. A failure isn't kept. */
function oncePerClient<T>(work: (client: Client) => Promise<T>) {
  const done = new WeakMap<Client, Promise<T>>();
  return (client: Client = sharedClient()): Promise<T> => {
    let pending = done.get(client);
    if (!pending) {
      pending = work(client);
      pending.catch(() => done.delete(client));
      done.set(client, pending);
    }
    return pending;
  };
}

const clubOf = (teamName: string) => parseTeamSide(teamName)?.clubName;

const playsIn = ({ homeTeam, awayTeam }: { homeTeam: { name: string }; awayTeam: { name: string } }) =>
  clubOf(homeTeam.name) === CLUB || clubOf(awayTeam.name) === CLUB;

/** The ids of the competitions Rocky Gorge has a fixture in, in any season. */
const clubCompetitionIds = oncePerClient(async (client) => {
  const seasons = await Promise.all([
    client.fixtures(),
    ...(await client.seasons()).map(async ({ slug }) => (await client.season(slug)).fixtures),
  ]);
  return new Set(seasons.flat().filter(playsIn).map(({ compId }) => compId));
});

async function readCompetition(client: Client, id: string): Promise<PublishedCompetitionFile> {
  const competition = await client.competition(id);
  if (!competition) throw new Error(`Competition ${id} has fixtures but no published file`);
  return competition;
}

/** The crest of each team, by name. A published fixture has none, so they come from the
 *  ladders (newest season first), then the team's club. A team with neither keeps the CMS's
 *  placeholder or an empty string, which show as its initials. */
function crestFinder(competitions: PublishedCompetitionFile[], publishedClubs: Pick<PublishedClub, 'name' | 'crest'>[]) {
  const teams = new Map<string, string>();
  const clubs = new Map<string, string>();
  const placeholders = new Map<string, string>();
  const addNew = (crests: Map<string, string>, name: string | undefined, crest: string) => {
    if (name && !crests.has(name)) crests.set(name, crest);
  };
  for (const { ladder } of competitions) {
    for (const { name, crest } of ladder?.ladderPools.flatMap((pool) => pool.teams) ?? []) {
      if (!crest) continue;
      if (isPlaceholderCrest(crest)) {
        addNew(placeholders, name, crest);
      } else {
        addNew(teams, name, crest);
        addNew(clubs, clubOf(name), crest);
      }
    }
  }
  for (const { name, crest } of publishedClubs) if (crest) addNew(clubs, name, crest);
  return (team: string) => teams.get(team) ?? clubs.get(clubOf(team) ?? '') ?? placeholders.get(team) ?? '';
}

export interface League {
  index: StandingsSnapshotIndex;
  seasons: Record<string, SeasonSnapshot>;
  leaders: Record<string, LeadersSeason>;
}

/** Every season of the competitions Rocky Gorge plays in: what the standings page shows. */
export const readLeague = oncePerClient(async (client): Promise<League> => {
  const ids = [...(await clubCompetitionIds(client))];
  const [{ generatedAt, clubs }, ...competitions] = await Promise.all([
    client.index(),
    ...ids.map((id) => readCompetition(client, id)),
  ]);
  competitions.sort((a, b) => b.season.localeCompare(a.season) || a.id.localeCompare(b.id));

  const crestOf = crestFinder(competitions, clubs);
  const fixturesOf = ({ fixtures }: PublishedCompetitionFile): CapitalFixture[] =>
    fixtures.map((fixture) => ({
      ...fixture,
      homeTeam: { ...fixture.homeTeam, crest: crestOf(fixture.homeTeam.name) },
      awayTeam: { ...fixture.awayTeam, crest: crestOf(fixture.awayTeam.name) },
    }));

  const all = competitions.flatMap(fixturesOf);
  const names = seasonsOf(all);
  const bySeason = <T>(make: (season: string, played: PublishedCompetitionFile[]) => T) =>
    Object.fromEntries(names.map((name) => [name, make(name, competitions.filter(({ season }) => season === name))]));
  return {
    index: { generatedAt, defaultSeason: defaultSeason(all), seasons: names },
    seasons: bySeason((season, played) => ({
      season,
      fixtures: played
        .flatMap(fixturesOf)
        .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime() || a.id.localeCompare(b.id)),
      ladders: Object.fromEntries(
        played.flatMap(({ id, ladder }) => (ladder ? [[ladderSnapshotKey(id, season), ladder]] : []))
      ),
    })),
    leaders: bySeason((season, played) => ({
      season,
      divisions: Object.fromEntries(
        played.filter(({ leaders }) => leaders.games > 0).map(({ id, leaders }) => [id, leaders])
      ),
    })),
  };
});

/** Rocky Gorge's own fixtures and results in every season, for a page's first paint: the
 *  browser then reads the live ones. Empty when the published data can't be read. */
export async function readClubScores(client?: Client): Promise<Score[]> {
  try {
    const { seasons } = await readLeague(client);
    return Object.values(seasons)
      .flatMap(({ fixtures }) => fixtures)
      .filter(playsIn)
      .map(({ homeTeam, awayTeam, round: _round, ...fixture }) => ({
        ...fixture,
        homeTeam: { id: '', teamId: '', ...homeTeam },
        awayTeam: { id: '', teamId: '', ...awayTeam },
      }));
  } catch (error) {
    console.warn('Club scores unavailable:', (error as Error).message);
    return [];
  }
}

// Player pages cover more than the standings: Rocky Gorge's players also turn out in D4 and
// 7s, and opponents' pages show their other games. The published data doesn't say which union
// runs a competition, so the region's are found by name.
const REGION = /capital|\bmac\b|atlantic|\basr\b|east coast women|atlanta/i;

// A published match in the form the data package counts a player's games from. A score is
// credited by finding the player's name in the event's text.
function toMatch(
  fixture: Omit<FeedFixture, 'round' | 'status' | 'sourceType'>,
  detail: MatchDetail
): MatchCentreData {
  const team = (side: { name: string; score: string }) => ({ ...side, id: '', teamId: '', crest: '' });
  const players = (list: 'starters' | 'substitutes') =>
    (['home', 'away'] as const).flatMap((side) =>
      detail.sheets[side][list].map(({ id, name, position, shirtNumber }) => ({
        id,
        name,
        position,
        shirtNumber,
        isHome: side === 'home',
      }))
    );
  return {
    fixture: {
      id: fixture.id,
      compId: fixture.compId,
      compName: fixture.compName,
      season: fixture.season,
      dateTime: fixture.dateTime,
      venue: detail.venue,
      homeTeam: team(fixture.homeTeam),
      awayTeam: team(fixture.awayTeam),
    },
    commentary: detail.events.map(({ type, minute, player, on, off }, index) => {
      const swap = [off && `Off: ${off}`, on && `On: ${on}`].filter(Boolean).join(', ');
      return {
        id: `${fixture.id}-${index}`,
        minute: minute ?? '',
        type,
        comment: swap ? `${type} ${swap}` : player ? `${type} - ${player}` : type,
      };
    }),
    players: players('starters'),
    substitutes: players('substitutes'),
    // Published without ids, so a coach has no page.
    coaches: [],
  };
}

const readPlayers = oncePerClient(async (client) => {
  const region = (await client.competitions()).flatMap(({ competitions }) =>
    competitions.filter(({ name }) => REGION.test(name)).map(({ id }) => id)
  );
  const ids = new Set([...region, ...(await clubCompetitionIds(client))]);
  const matches = await Promise.all(
    [...ids].map(async (id) => {
      const [{ fixtures }, details] = await Promise.all([readCompetition(client, id), client.matches(id)]);
      // Leaves out fixtures still to play.
      return leagueResults(fixtures).flatMap((fixture) =>
        Object.hasOwn(details, fixture.id) ? [toMatch(fixture, details[fixture.id])] : []
      );
    })
  );
  const played = matches.flat();
  return {
    histories: aggregatePlayerHistory(played),
    compIds: new Map(played.map(({ fixture }) => [fixture.id, fixture.compId])),
  };
});

/** The ids of everyone who has been on a Rocky Gorge team sheet. */
export async function readClubPlayerIds(client?: Client): Promise<string[]> {
  const { histories } = await readPlayers(client);
  return [...histories].filter(([, { games }]) => games.some((game) => clubOf(game.teamName) === CLUB)).map(([id]) => id);
}

/** A player's games and scores, or null when the published matches don't name them. */
export async function readPlayerHistory(id: string, client?: Client): Promise<PlayerSnapshot | null> {
  const { histories, compIds } = await readPlayers(client);
  const history = histories.get(id);
  return history
    ? {
        ...history,
        compIds: Object.fromEntries(history.games.map(({ fixtureId }) => [fixtureId, compIds.get(fixtureId) ?? ''])),
      }
    : null;
}
