import { renderToStaticMarkup } from 'react-dom/server';
import type { CompetitionLeaders, ScoringLeader } from '@zmnatz/usa-club-rugby-data';
import { describe, expect, it, vi } from 'vitest';
import { ALL } from '@/api/capital';
import { MatchCentre } from '@/components/MatchCentre';
import { LeadersTable } from '@/components/Scoreboard/LeadersTable';
import type { Match } from '@/components/Scores/useMatch';
import { formatStartDate } from '@/utils/calendar';

vi.mock('@/api/weather', () => ({ useMatchWeather: () => ({ data: undefined }) }));

const player = (name: string, team: string, points: number): ScoringLeader => ({
  name,
  team,
  playerId: name.toLowerCase(),
  games: 1,
  tries: 0,
  conversions: 0,
  penaltyGoals: 0,
  dropGoals: 0,
  points,
});

const leaders: CompetitionLeaders = {
  games: 2,
  gamesWithScoring: 2,
  unattributed: 0,
  players: [player('Alpha', 'Rocky Gorge MD3', 20), player('Beta', 'Norfolk MD3', 10)],
};

const table = (teams: string[]) =>
  renderToStaticMarkup(
    <LeadersTable
      leaders={leaders}
      compId="d3"
      season="2026/2027"
      selectedTeamNames={teams}
      fixtures={[]}
      onTeamChange={() => {}}
    />
  );

describe('LeadersTable', () => {
  it('links players to their page and teams to their standings', () => {
    const html = table([ALL]);
    expect(html).toContain('href="/player/alpha"');
    expect(html).toContain('href="/standings?season=2026%2F2027&amp;comp=d3&amp;team=Norfolk+MD3"');
  });

  it("shows only the page's chosen team", () => {
    const html = table(['Norfolk MD3']);
    expect(html).toContain('Beta');
    expect(html).not.toContain('Alpha');
  });

  it('says so when the chosen team has no scorers', () => {
    expect(table(['Raleigh MD3'])).toContain('No scoring leaders for the selected team');
  });
});

describe('MatchCentre', () => {
  const team = (name: string) => ({ id: name, name, teamId: name, score: '', crest: '' });
  const match: Match = {
    fixture: {
      id: 'm1',
      compId: 'd1',
      compName: 'MAC Men D1',
      season: '2026/2027',
      dateTime: '2026-10-10T17:00:00Z',
      round: '1',
      status: 'Fixture',
      sourceType: '2',
      homeTeam: team('Rocky Gorge MD1'),
      awayTeam: team('Norfolk MD1'),
    },
    detail: null,
  };

  it("shows the calendar's kickoff over the feed's, in local time, with the venue", () => {
    const kickoff = '2026-10-10T19:00:00Z';
    const html = renderToStaticMarkup(<MatchCentre match={match} kickoff={kickoff} location="Supplee Lane" />);
    expect(html).toContain(formatStartDate(kickoff));
    expect(html).toContain('7:00 PM UTC');
    expect(html).not.toContain('5:00 PM UTC');
    expect(html).toContain('Map: Supplee Lane');
  });

  it('offers no map without a venue', () => {
    expect(renderToStaticMarkup(<MatchCentre match={match} />)).not.toContain('Map:');
  });
});
