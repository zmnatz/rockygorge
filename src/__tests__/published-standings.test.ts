import type { FeedFixture, LadderTeam, PublishedCompetitionFile } from '@zmnatz/usa-club-rugby-data';
import { describe, expect, it } from 'vitest';
import { ladderSnapshotKey } from '@/api/capital';
import { competitionsOf, leadersFrom, standingsFrom } from '../../scripts/lib/published-standings';

const crest = (id: number) => `https://cdn.example/ru/team/${id}.png`;
const PLACEHOLDER = 'https://cdn.example/NonVideo/badge.png';
const NONE = { teams: {}, clubs: {} };

function competition(
  id: string,
  season: string,
  teams: [string, string],
  ladderCrests?: Record<string, string>
): PublishedCompetitionFile {
  const fixture: FeedFixture = {
    id: `${id}-1`,
    compId: id,
    compName: 'Capital Men D3',
    season,
    dateTime: '2026-10-10T17:00:00Z',
    round: '1',
    status: 'Result',
    sourceType: '2',
    homeTeam: { name: teams[0], score: '10' },
    awayTeam: { name: teams[1], score: '5' },
  };
  const rows = Object.entries(ladderCrests ?? {}).map(([name, url]) => ({ name, crest: url }) as LadderTeam);
  return {
    id,
    name: 'Capital Men D3',
    season,
    slug: season,
    current: true,
    ladder: ladderCrests ? { id, hasPools: false, ladderPools: [{ id: 'p', poolName: 'pool-default', teams: rows }] } : null,
    fixtures: [fixture],
    clubs: {},
    leaders: { games: 0, gamesWithScoring: 0, unattributed: 0, players: [] },
  };
}

const crests = ({ snapshot }: ReturnType<typeof standingsFrom>) =>
  snapshot.fixtures.map(({ homeTeam, awayTeam }) => [homeTeam.crest, awayTeam.crest]);

describe('standingsFrom', () => {
  it('keys ladders by competition and season, leaving out a competition with no table', () => {
    const { snapshot } = standingsFrom(
      [competition('a', '2026/2027', ['Raleigh MD3', 'Norfolk MD3'], {}), competition('b', '2026/2027', ['X MD3', 'Y MD3'])],
      [],
      NONE
    );
    expect(Object.keys(snapshot.ladders)).toEqual([ladderSnapshotKey('a', '2026/2027')]);
    expect(snapshot.fixtures).toHaveLength(2);
  });

  it("takes a team's crest from its ladder, newest season first", () => {
    const result = standingsFrom(
      [
        competition('new', '2026/2027', ['Raleigh MD3', 'Norfolk MD3'], { 'Raleigh MD3': crest(2) }),
        competition('old', '2025/2026', ['Raleigh MD3', 'Norfolk MD3'], { 'Raleigh MD3': crest(1), 'Norfolk MD3': crest(3) }),
      ],
      [],
      NONE
    );
    expect(crests(result)).toEqual([
      [crest(2), crest(3)],
      [crest(2), crest(3)],
    ]);
    expect(result.clubCrests).toEqual({ Norfolk: crest(3), Raleigh: crest(2) });
  });

  it("falls back to the club's crest, then to what the site already had", () => {
    const result = standingsFrom(
      [competition('a', '2026/2027', ['Raleigh MD3', 'Boise United MD2'], { 'Raleigh MD3': PLACEHOLDER })],
      [
        { name: 'Raleigh', crest: crest(1) },
        { name: 'Elsewhere', crest: crest(9) },
      ],
      { teams: {}, clubs: { 'Boise United': crest(4) } }
    );
    expect(crests(result)).toEqual([[crest(1), crest(4)]]);
    // A club that isn't in these competitions isn't carried into the bundle.
    expect(result.clubCrests).toEqual({ 'Boise United': crest(4), Raleigh: crest(1) });
  });

  it('keeps the placeholder for a team with no real crest, so it shows initials', () => {
    const result = standingsFrom(
      [competition('a', '2026/2027', ['Raleigh MD3', 'Norfolk MD3'], { 'Raleigh MD3': PLACEHOLDER })],
      [],
      { teams: { 'Norfolk MD3': PLACEHOLDER }, clubs: {} }
    );
    expect(crests(result)).toEqual([[PLACEHOLDER, PLACEHOLDER]]);
  });
});

describe('competitionsOf', () => {
  it("finds a club's competitions through any of its sides, home or away", () => {
    const fixtures = [
      competition('d1', '2026/2027', ['Rocky Gorge MD1', 'Norfolk MD1']),
      competition('d3', '2025/2026', ['Norfolk MD3', 'Rocky Gorge D3']),
      competition('d4', '2026/2027', ['Norfolk MD4', 'Raleigh MD4']),
    ].flatMap((item) => item.fixtures);
    expect([...competitionsOf('Rocky Gorge', fixtures)]).toEqual(['d1', 'd3']);
  });
});

describe('leadersFrom', () => {
  it('gives every season a file, with only the competitions that have played', () => {
    const played = { ...competition('a', '2026/2027', ['X MD3', 'Y MD3']) };
    played.leaders = { games: 1, gamesWithScoring: 0, unattributed: 0, players: [] };
    const unplayed = competition('b', '2026/2027', ['X MD1', 'Y MD1']);

    expect(leadersFrom([played, unplayed], ['2026/2027', '2025/2026'])).toEqual([
      { season: '2026/2027', divisions: { a: played.leaders } },
      { season: '2025/2026', divisions: {} },
    ]);
  });
});
