import { useQuery } from '@tanstack/react-query';
import { type CompetitionLeaders, seasonFile } from '@zmnatz/usa-club-rugby-data';

export interface LeadersSeason {
  season: string;
  /** By competition id. */
  divisions: Record<string, CompetitionLeaders>;
}

// One season's scoring leaders, written with the standings
// (scripts/generate-standings-index.ts). Nothing loads until `enabled` (the Leaders tab is
// open), and a season that can't be read has no data.
export function useLeadersSeason(season: string, enabled: boolean) {
  const query = useQuery({
    queryKey: ['leaders-snapshot', season],
    queryFn: async (): Promise<LeadersSeason | null> => {
      try {
        const res = await fetch(`/data/leaders/${seasonFile(season)}`);
        return res.ok ? await res.json() : null;
      } catch {
        return null;
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
    enabled: enabled && !!season,
  });
  return { data: query.data ?? null, isPending: enabled && !!season && query.isPending };
}
