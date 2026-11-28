import { useQuery } from '@tanstack/react-query'
import { useApp } from '@/lib/app-state'

export function useTrendingCommunities(enabled = true) {
  const { scope, client, preferences } = useApp()
  return useQuery({
    queryKey: [...scope, 'trending', preferences.showNsfw],
    queryFn: ({ signal }) => client.communities('All', 'TopWeek', 1, preferences.showNsfw, signal, 7),
    staleTime: 120_000,
    enabled,
  })
}
