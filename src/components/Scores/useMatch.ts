import { useQuery } from '@tanstack/react-query';
import { fetchLiveMatch, type LiveMatch, type LiveMatchFixture } from '@zmnatz/usa-club-rugby-data/club';
import { centrePollInterval } from '@/utils/gameday';
import { findSavedFixture } from '@/api/capital';
import { fetchLiveScores } from '@/api/scores';

export type Match = LiveMatch;

// Callers that already hold the fixture (e.g. the Gameday page) pass it. Without it, the
// fixture is looked up by its id.
export function useMatch(matchId: string | undefined, known?: LiveMatchFixture) {
  return useQuery({
    queryKey: ['match', matchId],
    queryFn: async () => {
      if (!matchId) {
        throw new Error('Missing match id');
      }
      return fetchMatchData(matchId, known);
    },
    enabled: !!matchId,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    // Minutely while the Match is live or near kickoff, calm otherwise.
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) {
        return false;
      }
      return centrePollInterval({
        isLive: data.fixture.isLive,
        dateTime: data.fixture.dateTime,
      });
    },
  });
}

async function fetchMatchData(matchId: string, known?: LiveMatchFixture): Promise<Match> {
  const match = await fetchLiveMatch(known ?? (await lookUp(matchId)));
  if (!match) {
    throw new Error('Failed to load match data');
  }
  return match;
}

async function lookUp(matchId: string): Promise<LiveMatchFixture> {
  // The published data has every fixture the standings page links to, in every season. A Rocky
  // Gorge game added since last night is in the club's live feed.
  const fixture =
    (await findSavedFixture(matchId)) ??
    (await fetchLiveScores()).find((score) => score.id === matchId);

  if (!fixture?.compId || !fixture.season) {
    throw new Error('Failed to load match data');
  }
  const { id, compId, season, sourceType } = fixture;
  return { id, compId, season, sourceType };
}
