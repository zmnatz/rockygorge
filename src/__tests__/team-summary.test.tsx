import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TeamSummary } from '@/components/Scoreboard/TeamSummary';

describe('TeamSummary', () => {
  it('links to the eligibility report when the team has one that season', () => {
    const html = renderToStaticMarkup(
      <TeamSummary
        team="Rocky Gorge MD1"
        results={[]}
        upcoming={[]}
        fixtures={[]}
        eligibilityHref="https://usa-club-rugby-eligibility.netlify.app/club/rocky-gorge/"
      />
    );
    expect(html).toContain(
      'href="https://usa-club-rugby-eligibility.netlify.app/club/rocky-gorge/" target="_blank" rel="noopener noreferrer"'
    );
    expect(html).toContain('Eligibility report');
  });

  it('has no eligibility link when the team has none', () => {
    const html = renderToStaticMarkup(
      <TeamSummary team="Rocky Gorge MD1" results={[]} upcoming={[]} fixtures={[]} />
    );
    expect(html).not.toContain('Eligibility report');
  });
});
