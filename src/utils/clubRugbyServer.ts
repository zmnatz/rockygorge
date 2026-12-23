import { createPublishedClient } from '@zmnatz/usa-club-rugby-data';
import { type ClubSiteSeason, createClubSite } from '@zmnatz/usa-club-rugby-data/club';
import type { StandingsSeason, StandingsSnapshotIndex } from '@/api/capital';
import type { Score } from '@/components/Scores/types';
import { eligibilityClubUrl } from '@/utils/eligibilitySite';

// The standings, scoring leaders and player histories, read from the data the USA Club Rugby
// eligibility site publishes each night (docs/adr/019-no-nightly-snapshots.md). Server code
// only: that site doesn't allow other sites' browsers to read it, and the files are large.

const CLUB_KEY = 'rocky-gorge';

export const club = createClubSite({ club: CLUB_KEY });

// The published competitions, for each team's club key on the eligibility site. The club
// entry point doesn't pass that key on, and a team's name doesn't give it reliably
// ("NOVA Men D1" is `nova`), so the season's competition files are read for it. Each read
// times out after 15 seconds, as the club entry point's do, so a slow site leaves the
// links off rather than holding the page up.
const published = createPublishedClient({
  fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15_000) }),
});

/** How long a page made from the published data is kept before it is made again. If that
 *  fails, the one already made stays. */
export const REVALIDATE_SECONDS = 60 * 60;

/** Each team in one season's competitions Rocky Gorge plays in, by name, to its page on the
 *  eligibility site. Teams with no club there (a side the eligibility rules don't cover)
 *  have none. Empty when the published data can't be read, so the page still renders. */
async function readEligibilityClubs(seasonName: string): Promise<Record<string, string>> {
  try {
    const summary = (await published.competitions()).find(({ season }) => season === seasonName);
    if (!summary) {
      return {};
    }
    const files = await Promise.all(
      summary.competitions
        .filter(({ clubs }) => clubs?.includes(CLUB_KEY))
        .map(({ id }) => published.competition(id))
    );
    const urls: Record<string, string> = {};
    for (const file of files) {
      if (!file) {
        continue;
      }
      for (const [team, key] of Object.entries(file.clubs)) {
        urls[team] = eligibilityClubUrl(key, file);
      }
    }
    return urls;
  } catch (error) {
    console.warn('Club eligibility links unavailable:', (error as Error).message);
    return {};
  }
}

/** Which seasons the standings page has, and one of them: the one named, or the default.
 *  `season` is undefined for a name it doesn't have. */
export async function readStandings(name?: string): Promise<{ index: StandingsSnapshotIndex; season?: StandingsSeason }> {
  const { generatedAt, defaultSeason, seasons } = await club.standings();
  const found: ClubSiteSeason | undefined = seasons.find(({ season }) => season === (name ?? defaultSeason));
  const season: StandingsSeason | undefined = found
    ? { ...found, eligibilityClubs: await readEligibilityClubs(found.season) }
    : undefined;
  return {
    index: { generatedAt, defaultSeason, seasons: seasons.map(({ season }) => season) },
    season,
  };
}

/** Rocky Gorge's own fixtures and results in every season, for a page's first paint: the
 *  browser then reads the live ones. Empty when the published data can't be read. */
export async function readClubScores(): Promise<Score[]> {
  try {
    return (await club.fixtures()).map(({ homeTeam, awayTeam, round: _round, ...fixture }) => ({
      ...fixture,
      homeTeam: { id: '', teamId: '', ...homeTeam },
      awayTeam: { id: '', teamId: '', ...awayTeam },
    }));
  } catch (error) {
    console.warn('Club scores unavailable:', (error as Error).message);
    return [];
  }
}
