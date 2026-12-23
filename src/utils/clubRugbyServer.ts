import { type ClubSiteSeason, createClubSite } from '@zmnatz/usa-club-rugby-data/club';
import type { StandingsSnapshotIndex } from '@/api/capital';
import type { Score } from '@/components/Scores/types';

// The standings, scoring leaders and player histories, read from the data the USA Club Rugby
// eligibility site publishes each night (docs/adr/019-no-nightly-snapshots.md). Server code
// only: that site doesn't allow other sites' browsers to read it, and the files are large.

export const club = createClubSite({ club: 'rocky-gorge' });

/** How long a page made from the published data is kept before it is made again. If that
 *  fails, the one already made stays. */
export const REVALIDATE_SECONDS = 60 * 60;

/** Which seasons the standings page has, and one of them: the one named, or the default.
 *  `season` is undefined for a name it doesn't have. */
export async function readStandings(name?: string): Promise<{ index: StandingsSnapshotIndex; season?: ClubSiteSeason }> {
  const { generatedAt, defaultSeason, seasons } = await club.standings();
  return {
    index: { generatedAt, defaultSeason, seasons: seasons.map(({ season }) => season) },
    season: seasons.find(({ season }) => season === (name ?? defaultSeason)),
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
