// The USA Club Rugby eligibility site, which holds the eligibility report (ADR 015).
// It keys players by the same CMS id as the player pages here.

export const ELIGIBILITY_SITE = 'https://usa-club-rugby-eligibility.netlify.app';

/** The player's page on the eligibility site: this season's verdicts, or their newest
 *  Locked Season. */
export function eligibilityPlayerUrl(playerId: string): string {
  return `${ELIGIBILITY_SITE}/player/${encodeURIComponent(playerId)}/`;
}

/** A club's page on the eligibility site, by the key the published competition files give
 *  each team: the current season's page for a current-season competition, else that
 *  Locked Season's page for the club. */
export function eligibilityClubUrl(key: string, season: { current: boolean; slug: string }): string {
  const path = season.current
    ? `/club/${encodeURIComponent(key)}/`
    : `/season/${encodeURIComponent(season.slug)}/${encodeURIComponent(key)}/`;
  return `${ELIGIBILITY_SITE}${path}`;
}
