import { describe, expect, it } from 'vitest';
import { eligibilityClubUrl, eligibilityPlayerUrl } from '@/utils/eligibilitySite';

describe('eligibilityPlayerUrl', () => {
  it("links to the player's page on the eligibility site", () => {
    expect(eligibilityPlayerUrl('f5JqeT4vzmH2nxtnR')).toBe(
      'https://usa-club-rugby-eligibility.netlify.app/player/f5JqeT4vzmH2nxtnR/'
    );
  });

  it('encodes the id', () => {
    expect(eligibilityPlayerUrl('a/b c')).toBe('https://usa-club-rugby-eligibility.netlify.app/player/a%2Fb%20c/');
  });
});

describe('eligibilityClubUrl', () => {
  it("links to the club's page in the current season", () => {
    expect(eligibilityClubUrl('rocky-gorge', { current: true, slug: '2026-27' })).toBe(
      'https://usa-club-rugby-eligibility.netlify.app/club/rocky-gorge/'
    );
  });

  it("links to the club's page in a Locked Season", () => {
    expect(eligibilityClubUrl('belmont-shore', { current: false, slug: '2024-25' })).toBe(
      'https://usa-club-rugby-eligibility.netlify.app/season/2024-25/belmont-shore/'
    );
  });

  it('encodes the key and slug', () => {
    expect(eligibilityClubUrl('a/b c', { current: false, slug: 'x y' })).toBe(
      'https://usa-club-rugby-eligibility.netlify.app/season/x%20y/a%2Fb%20c/'
    );
  });
});
