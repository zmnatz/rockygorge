import { useQuery } from '@tanstack/react-query';
import { buildMatchDetail, type FeedFixture, type FixtureItem, type MatchDetail, type MatchPlayer, post } from '@zmnatz/usa-club-rugby-data';
import { centrePollInterval } from '@/utils/gameday';
import { findSavedFixture } from '@/api/capital';
import { fetchLiveScores } from '@/api/scores';

const SCORES_URL = 'https://rugby-au-cms.graphcdn.app';

// The data package's own match query doesn't ask whether a match is live, which sets how
// often it is read again.
const MATCH_CENTRE_QUERY = `query MatchCentreQuery($comp: CompInput) {
  getFixtureItem(comp: $comp) {
    id
    compId
    compName
    dateTime
    round
    venue
    isLive
    status
    homeTeam {
      id
      name
      teamId
      score
      crest
      __typename
    }
    awayTeam {
      id
      name
      teamId
      score
      crest
      __typename
    }
    __typename
  }
  allMatchCommentary(comp: $comp) {
    id
    minute
    type
    comment
    __typename
  }
  allMatchStatsSummary(comp: $comp) {
    id
    lineUp {
      players {
        id
        name
        position
        shirtNumber
        isHome
        __typename
      }
      substitutes {
        id
        name
        position
        shirtNumber
        isHome
        __typename
      }
      coaches {
        id
        name
        position
        shirtNumber
        isHome
        __typename
      }
      __typename
    }
    __typename
  }
}`;

interface MatchCentreResponse {
  getFixtureItem: (FixtureItem & { round?: string | null }) | null;
  allMatchCommentary: { id: string; minute: string; type: string; comment: string }[] | null;
  allMatchStatsSummary: {
    lineUp: Record<'players' | 'substitutes' | 'coaches', MatchPlayer[] | null> | null;
  } | null;
}

export interface Match {
  fixture: FeedFixture & Pick<FixtureItem, 'homeTeam' | 'awayTeam' | 'isLive'>;
  /** Null when there is no lineup and no event yet. */
  detail: MatchDetail | null;
}

export interface MatchCompInput {
  id: string;
  season: string;
  fixture: string;
  sourceType: string;
}

// Callers that already hold the fixture list (e.g. the Gameday page) pass
// compInput to skip the lookup. Omitting it keeps
// the original lookup behaviour for single-match pages.
export function useMatch(matchId: string | undefined, compInput?: MatchCompInput) {
  return useQuery({
    queryKey: ['match', matchId],
    queryFn: async () => {
      if (!matchId) {
        throw new Error('Missing match id');
      }
      return fetchMatchData(matchId, compInput);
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

async function fetchMatchData(matchId: string, compInput?: MatchCompInput): Promise<Match> {
  const comp = compInput ?? (await compFromLookup(matchId));

  const response = await post<{ data: MatchCentreResponse }>(SCORES_URL, {
    operationName: 'MatchCentreQuery',
    variables: { comp },
    query: MATCH_CENTRE_QUERY,
  });

  const { getFixtureItem, allMatchCommentary, allMatchStatsSummary } =
    response.data;

  if (!getFixtureItem) {
    throw new Error('Failed to load match data');
  }

  const lineUp = allMatchStatsSummary?.lineUp;
  const match = {
    fixture: { ...getFixtureItem, season: comp.season },
    commentary: allMatchCommentary ?? [],
    players: lineUp?.players ?? [],
    substitutes: lineUp?.substitutes ?? [],
    coaches: lineUp?.coaches ?? [],
  };
  const recorded = [match.commentary, match.players, match.substitutes, match.coaches].some((list) => list.length > 0);

  return {
    fixture: {
      ...match.fixture,
      round: getFixtureItem.round ?? '',
      status: getFixtureItem.status ?? '',
      sourceType: comp.sourceType,
    },
    detail: recorded ? buildMatchDetail(match) : null,
  };
}

async function compFromLookup(matchId: string): Promise<MatchCompInput> {
  // The published data has every fixture the standings page links to, in every season. A Rocky
  // Gorge game added since last night is in the club's live feed.
  const fixture =
    (await findSavedFixture(matchId)) ??
    (await fetchLiveScores()).find((score) => score.id === matchId);

  if (!fixture?.compId || !fixture.season) {
    throw new Error('Failed to load match data');
  }

  return {
    id: fixture.compId,
    season: fixture.season,
    fixture: fixture.id,
    sourceType: fixture.sourceType ?? '2',
  };
}
