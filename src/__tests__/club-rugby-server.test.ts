import type { ClubSiteFixture } from '@zmnatz/usa-club-rugby-data/club';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readClubScores, readStandings } from '@/utils/clubRugbyServer';

const site = vi.hoisted(() => ({ standings: vi.fn(), fixtures: vi.fn(), leaders: vi.fn() }));
vi.mock('@zmnatz/usa-club-rugby-data/club', () => ({ createClubSite: () => site }));

const { default: handler } = await import('@/../pages/api/standings');

const fixture = (id: string): ClubSiteFixture => ({
  id,
  compId: 'league',
  compName: 'MAC Men D1',
  season: '2026/2027',
  dateTime: '2026-10-10T17:00:00Z',
  round: 'Round 1',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: 'Rocky Gorge MD1', score: '10', crest: 'rg.png' },
  awayTeam: { name: 'Norfolk MD1', score: '5', crest: '' },
});
const now = { season: '2026/2027', fixtures: [fixture('d1')], ladders: {} };
const past = { season: '2025/2026', fixtures: [fixture('n1')], ladders: {} };

beforeEach(() => {
  site.standings.mockResolvedValue({ generatedAt: 'then', defaultSeason: past.season, seasons: [now, past] });
  site.leaders.mockResolvedValue({ league: { games: 1 } });
  site.fixtures.mockResolvedValue([fixture('d1')]);
});

describe('readStandings', () => {
  it('has the list of seasons with the default one, or the one asked for', async () => {
    const index = { generatedAt: 'then', defaultSeason: '2025/2026', seasons: ['2026/2027', '2025/2026'] };
    expect(await readStandings()).toEqual({ index, season: past });
    expect(await readStandings('2026/2027')).toEqual({ index, season: now });
    expect(await readStandings('1999/2000')).toEqual({ index, season: undefined });
  });
});

describe('readClubScores', () => {
  it("gives Rocky Gorge's games in the form the scores ticker reads", async () => {
    const [score] = await readClubScores();
    expect(score).toMatchObject({ id: 'd1', compId: 'league', homeTeam: { id: '', teamId: '', name: 'Rocky Gorge MD1', crest: 'rg.png' } });
    expect(score).not.toHaveProperty('round');
  });

  it("is empty when the published data can't be read, so the page still renders", async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    site.fixtures.mockRejectedValue(new Error('down'));
    expect(await readClubScores()).toEqual([]);
  });
});

describe('/api/standings', () => {
  const get = async (query: Record<string, string>) => {
    const answer = { status: 0, body: undefined as unknown, cache: '' };
    const res = {
      setHeader: (_name: string, value: string) => {
        answer.cache = value;
      },
      status: (code: number) => {
        answer.status = code;
        return res;
      },
      json: (body: unknown) => {
        answer.body = body;
      },
    };
    await handler({ query } as never, res as never);
    return answer;
  };

  it('has a season, its leaders, or one fixture from any season', async () => {
    expect(await get({ season: '2026/2027' })).toMatchObject({ status: 200, body: now });
    expect(await get({ season: '2026/2027', leaders: '' })).toMatchObject({ status: 200, body: { league: { games: 1 } } });
    expect(await get({ match: 'n1' })).toMatchObject({ status: 200, body: { id: 'n1' } });
  });

  it('is not found for a season or match it does not have, and briefly cached', async () => {
    for (const query of [{ season: '1999/2000' }, { season: 'x', leaders: '' }, { match: 'x' }, {}] as Record<string, string>[]) {
      expect(await get(query)).toMatchObject({ status: 404, cache: 'public, s-maxage=60' });
    }
  });

  it("is an error, never cached, when the published data can't be read", async () => {
    site.standings.mockRejectedValue(new Error('down'));
    expect(await get({ season: '2026/2027' })).toMatchObject({ status: 502, cache: '' });
  });
});
