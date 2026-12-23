import {
  createPublishedClient,
  type FeedFixture,
  type LadderTeam,
  type MatchDetail,
  memoryReader,
  type PublishedCompetitionFile,
} from '@zmnatz/usa-club-rugby-data';
import { describe, expect, it, vi } from 'vitest';
import { ladderSnapshotKey } from '@/api/capital';
import { readClubPlayerIds, readClubScores, readLeague, readPlayerHistory } from '@/utils/clubRugbyServer';

const NOW = '2026/2027';
const PAST = '2025/2026';
const crest = (id: number) => `https://cdn.example/ru/team/${id}.png`;

const fixture = (id: string, compId: string, season: string, home: string, away: string, score = '10'): FeedFixture => ({
  id,
  compId,
  compName: compId,
  season,
  dateTime: season === NOW ? '2026-10-10T17:00:00Z' : '2025-10-11T17:00:00Z',
  round: 'Round 1',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: home, score },
  awayTeam: { name: away, score: '5' },
});

const competition = (
  id: string,
  season: string,
  fixtures: FeedFixture[],
  crests?: Record<string, string>
): PublishedCompetitionFile => ({
  id,
  name: id,
  season,
  slug: season,
  current: season === NOW,
  ladder: crests
    ? {
        id,
        hasPools: false,
        ladderPools: [
          { id: 'p', poolName: 'p', teams: Object.entries(crests).map(([name, url]) => ({ name, crest: url }) as LadderTeam) },
        ],
      }
    : null,
  fixtures,
  clubs: {},
  leaders: { games: crests ? 1 : 0, gamesWithScoring: 0, unattributed: 0, players: [] },
});

const starter = (id: string, name: string) => ({ id, name, position: '10', shirtNumber: '10', withheld: false });

const detail = (id: string): MatchDetail => ({
  id,
  dateTime: '2026-10-10T17:00:00Z',
  venue: '',
  sheets: {
    home: { starters: [starter('sam', 'Sam Hooker')], substitutes: [], coaches: [{ ...starter('', 'Pat Coach'), position: '', shirtNumber: '' }] },
    away: { starters: [], substitutes: [starter('alex', 'Alex Bench'), starter('lee', 'Lee Unused')], coaches: [] },
  },
  events: [
    { kind: 'score', type: 'Try', player: 'Sam Hooker', side: 'home', minute: '12' },
    { kind: 'substitution', type: 'Substitution - Tactical', off: 'Kit Starter', on: 'Alex Bench', side: 'away' },
  ],
});

function client(missing: string[] = []) {
  const competitions = [
    competition('MAC Men D1', NOW, [fixture('d1', 'MAC Men D1', NOW, 'Rocky Gorge MD1', 'Norfolk MD1')], {
      'Rocky Gorge MD1': crest(1),
      'Norfolk MD1': 'https://cdn.example/NonVideo/badge.png',
    }),
    competition('Nationals', PAST, [
      fixture('n1', 'Nationals', PAST, 'Raleigh MD3', 'Rocky Gorge MD3'),
      fixture('n2', 'Nationals', PAST, 'Raleigh MD3', 'Boise MD3'),
    ]),
    competition('Capital Men D4', NOW, [
      fixture('d4', 'Capital Men D4', NOW, 'Norfolk MD4', 'Raleigh MD4'),
      fixture('unplayed', 'Capital Men D4', NOW, 'Norfolk MD4', 'Raleigh MD4', ''),
    ]),
    competition('Texas Men D1', NOW, [fixture('tx', 'Texas Men D1', NOW, 'Austin MD1', 'Dallas MD1')]),
  ];
  const files: Record<string, unknown> = {
    'index.json': { generatedAt: '2026-10-11T06:00:00Z', season: NOW, clubs: [{ key: 'raleigh', name: 'Raleigh', crest: crest(3), sides: [] }] },
    'fixtures.json': { fixtures: competitions.filter(({ current }) => current).flatMap(({ fixtures }) => fixtures) },
    'seasons.json': { seasons: [{ season: PAST, slug: '2025-26' }] },
    'seasons/2025-26.json': { fixtures: competitions[1].fixtures },
    'competitions.json': { seasons: [{ competitions: competitions.map(({ id, name }) => ({ id, name })) }] },
  };
  for (const item of competitions) {
    files[`competitions/${item.id}.json`] = item;
    files[`competitions/${item.id}.matches.json`] = {
      matches: Object.fromEntries(item.fixtures.map(({ id }) => [id, detail(id)])),
    };
  }
  for (const file of missing) delete files[file];
  return createPublishedClient({ read: memoryReader(files) });
}

describe('readLeague', () => {
  it('has only the competitions Rocky Gorge plays in, by season, with every game in them', async () => {
    const { index, seasons, leaders } = await readLeague(client());
    expect(index).toEqual({ generatedAt: '2026-10-11T06:00:00Z', defaultSeason: NOW, seasons: [NOW, PAST] });
    expect(seasons[NOW].fixtures.map(({ id }) => id)).toEqual(['d1']);
    expect(seasons[PAST].fixtures.map(({ id }) => id)).toEqual(['n1', 'n2']);
    expect(Object.keys(seasons[NOW].ladders)).toEqual([ladderSnapshotKey('MAC Men D1', NOW)]);
    expect(seasons[PAST].ladders).toEqual({});
    expect(Object.keys(leaders[NOW].divisions)).toEqual(['MAC Men D1']);
    expect(leaders[PAST].divisions).toEqual({});
  });

  it("takes a crest from any season's ladder, through the club, then from the published club", async () => {
    const { seasons } = await readLeague(client());
    const [first, second] = seasons[PAST].fixtures;
    expect([first.homeTeam.crest, first.awayTeam.crest, second.awayTeam.crest]).toEqual([crest(3), crest(1), '']);
    expect(seasons[NOW].fixtures[0].awayTeam.crest).toContain('NonVideo');
  });

  it('fails when a competition has no file, rather than dropping its games', async () => {
    await expect(readLeague(client(['competitions/Nationals.json']))).rejects.toThrow();
  });
});

describe('readClubScores', () => {
  it("has only Rocky Gorge's own games", async () => {
    expect((await readClubScores(client())).map(({ id }) => id)).toEqual(['d1', 'n1']);
  });

  it("is empty when the published data can't be read, so the page still renders", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await readClubScores(client(['fixtures.json']))).toEqual([]);
  });
});

describe('readClubPlayerIds', () => {
  it('has the players on a Rocky Gorge team sheet, and nobody else', async () => {
    const ids = await readClubPlayerIds(client());
    expect(ids).toContain('sam');
    for (const id of ids) {
      const history = await readPlayerHistory(id, client());
      expect(history?.games.some(({ teamName }) => teamName.startsWith('Rocky Gorge'))).toBe(true);
    }
  });
});

describe('readPlayerHistory', () => {
  it("has a player's games and scores in the region, naming each competition", async () => {
    const history = await readPlayerHistory('sam', client());
    expect(history?.compIds).toEqual({ d1: 'MAC Men D1', n1: 'Nationals', n2: 'Nationals', d4: 'Capital Men D4' });
    expect(history?.games.every(({ starter: started, coach }) => started && !coach)).toBe(true);
    expect(history?.scoringEvents.map(({ comment }) => comment)).toEqual(Array(4).fill('Try - Sam Hooker'));
  });

  it('tells a substitute who came on from one who did not', async () => {
    const played = async (id: string) => (await readPlayerHistory(id, client()))?.games.map((game) => game.played);
    expect(await played('alex')).toEqual(Array(4).fill(true));
    expect(await played('lee')).toEqual(Array(4).fill(false));
  });

  it("is null for an id the matches don't name", async () => {
    expect(await readPlayerHistory('nobody', client())).toBeNull();
    expect(await readPlayerHistory('toString', client())).toBeNull();
  });
});
