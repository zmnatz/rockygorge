import type { LadderPool, LadderTeam } from '@zmnatz/usa-club-rugby-data';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { teamHref } from '@/api/capital';
import { StandingsTable } from '@/components/Scoreboard';

it('links each team to itself selected in the same season and division', () => {
  const team = (id: string, name: string) => ({ id, name, crest: '', matchesPlayed: 0 }) as LadderTeam;
  const pool: LadderPool = { id: 'p', poolName: 'p', teams: [team('1', 'Rocky Gorge MD1'), team('2', 'Smith & Co MD1')] };
  const html = renderToStaticMarkup(
    <StandingsTable
      pool={pool}
      fixtures={[]}
      selectedTeamNames={['Rocky Gorge MD1']}
      teamHref={(name) => teamHref({ season: '2026/2027', comp: 'c1', team: name })}
    />
  );
  expect(html).toContain('href="/standings?season=2026%2F2027&amp;comp=c1&amp;team=Smith+%26+Co+MD1"');
  expect(html.match(/aria-current="true"[^>]*>([^<]*)/)?.[1]).toBe('Rocky Gorge MD1');
});
