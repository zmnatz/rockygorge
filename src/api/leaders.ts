import { useQuery } from '@tanstack/react-query';
import type { CompetitionLeaders } from '@zmnatz/usa-club-rugby-data';
import { fetchLeaders } from '@/api/capital';

export interface LeadersSeason {
  season: string;
  /** By competition id. */
  divisions: Record<string, CompetitionLeaders>;
}

// One season's scoring leaders. Nothing loads until `enabled` (the Leaders tab is open), and
// a season that can't be read has no data.
export function useLeadersSeason(season: string, enabled: boolean) {
  const query = useQuery({
    queryKey: ['leaders', season],
    queryFn: () => fetchLeaders<LeadersSeason>(season),
    staleTime: Number.POSITIVE_INFINITY,
    enabled: enabled && !!season,
  });
  return { data: query.data ?? null, isPending: enabled && !!season && query.isPending };
}
