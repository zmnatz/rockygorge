import { useQuery } from '@tanstack/react-query';
import { fetchLeaders } from '@/api/capital';

// One season's scoring leaders by competition id. Nothing loads until `enabled` (the Leaders
// tab is open), and a season that can't be read has no data.
export function useLeadersSeason(season: string, enabled: boolean) {
  const query = useQuery({
    queryKey: ['leaders', season],
    queryFn: () => fetchLeaders(season),
    staleTime: Number.POSITIVE_INFINITY,
    enabled: enabled && !!season,
  });
  return { data: query.data ?? null, isPending: enabled && !!season && query.isPending };
}
