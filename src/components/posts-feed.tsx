import { useEffect } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { ArrowDownWideNarrow, Globe2, LayoutGrid, List, Plus } from 'lucide-react'
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorState, FeedSkeleton, MoreButton, NativeSelect } from '@/components/shared'
import { PostCard } from '@/components/posts'
import { Button } from '@/components/ui/button'
import { WelcomeCard } from '@/components/welcome-card'
import { useApp } from '@/lib/app-state'
import { getPostSourcePosition } from '@/lib/post-scroll'
import type { FeedType, PostSort } from '@/lib/types'
import { cn, hostname } from '@/lib/utils'

export const postSorts: ReadonlyArray<readonly [PostSort, string]> = [
  ['Active', 'Active'], ['Hot', 'Hot'], ['New', 'New'], ['TopDay', 'Top today'], ['TopWeek', 'Top this week'],
  ['TopMonth', 'Top this month'], ['TopAll', 'Top of all time'], ['MostComments', 'Most comments'],
  ['NewComments', 'New comments'], ['Scaled', 'Scaled'],
]

export function useFeedSort(fallback: PostSort = 'Active') {
  const [params, setParams] = useSearchParams()
  const sort = postSorts.find(([id]) => id === params.get('sort'))?.[0] ?? fallback
  function setSort(value: string) {
    setParams(old => {
      const next = new URLSearchParams(old)
      if (value === fallback) next.delete('sort')
      else next.set('sort', value)
      return next
    }, { replace: true })
  }
  return [sort, setSort] as const
}

export function FeedControls({ sort, setSort }: { sort: PostSort; setSort: (value: string) => void }) {
  const { preferences, updatePreferences } = useApp()
  return <div className="feed-options">
    <div className="sort-control"><ArrowDownWideNarrow size={16} aria-hidden /><NativeSelect label="Sort posts" value={sort} onChange={setSort} options={postSorts} /></div>
    <div className="view-toggle" role="group" aria-label="Feed layout">
      <Button size="icon" variant="ghost" aria-label="Card view" title="Card view" aria-pressed={preferences.layout === 'card'} onClick={() => updatePreferences({ layout: 'card' })}><LayoutGrid /></Button>
      <Button size="icon" variant="ghost" aria-label="Compact view" title="Compact view" aria-pressed={preferences.layout === 'compact'} onClick={() => updatePreferences({ layout: 'compact' })}><List /></Button>
    </div>
  </div>
}

type Pagination = { page?: number; page_cursor?: string }
export function PostsFeed({ feed = 'All', sort, communityId, saved }: { feed?: FeedType; sort: PostSort; communityId?: number; saved?: boolean }) {
  const { client, scope, preferences, postUpdates } = useApp()
  const location = useLocation()
  const returning = useNavigationType() === 'POP' ? getPostSourcePosition(location) : undefined
  const query = useInfiniteQuery({
    queryKey: [...scope, saved ? 'saved' : 'posts', feed, sort, communityId, preferences.showNsfw],
    queryFn: ({ signal, pageParam }) => client.posts({
      type_: feed, sort, community_id: communityId, saved_only: saved, show_nsfw: preferences.showNsfw, ...pageParam,
    }, signal),
    initialPageParam: { page: 1 } as Pagination,
    refetchOnMount: returning ? false : undefined,
    getNextPageParam: (last, pages, previous) => {
      if (last.next_page) return { page_cursor: last.next_page }
      if (last.next_page === undefined && !previous.page_cursor && last.posts.length === 16) return { page: pages.length + 1 }
      return undefined
    },
  })
  const loadedPages = query.data?.pages.length ?? 0
  const recoveringPages = Boolean(returning && loadedPages < returning.pages && query.hasNextPage && !query.isFetchNextPageError)
  const { fetchNextPage, isFetching } = query
  useEffect(() => {
    if (recoveringPages && !isFetching) void fetchNextPage()
  }, [fetchNextPage, isFetching, recoveringPages])
  if (query.isPending) return <FeedSkeleton />
  if (query.isError && !query.data) return <ErrorState error={query.error} retry={() => void query.refetch()} />
  const seen = new Set<number>()
  const posts = query.data?.pages.flatMap(page => page.posts).filter(view => {
    if (seen.has(view.post.id)) return false
    seen.add(view.post.id)
    const current = postUpdates[view.post.id] ?? view
    return (preferences.showNsfw || !current.post.nsfw && !current.community.nsfw)
      && (!saved || current.saved !== false)
      && (!current.post.deleted || saved)
  }) ?? []

  return <div data-feed-pages={loadedPages} aria-busy={recoveringPages || undefined}>
    {posts.length ? <div className="feed-stack">{posts.map(view => <PostCard key={view.post.id} view={view} />)}</div> : <EmptyState title={saved ? 'No saved posts' : 'No posts to show'} action={feed === 'Subscribed' && !saved ? <Button asChild><Link to="/communities">Find communities</Link></Button> : undefined}>
      {saved ? 'Save posts you want to come back to.' : feed === 'Subscribed' ? 'Follow communities to build your feed.' : 'Check another sort or try again later.'}
    </EmptyState>}
    {query.isFetchNextPageError && <ErrorState error={query.error} />}
    {query.hasNextPage && <MoreButton loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} />}
  </div>
}

const feeds = [
  { value: 'All', label: 'All posts' },
  { value: 'Local', label: 'Local' },
  { value: 'Subscribed', label: 'Subscribed' },
] as const

export function HomePage({ subscriptions = false }: { subscriptions?: boolean }) {
  const { origin, session, setModal, compose } = useApp()
  const [search, setSearch] = useSearchParams()
  const [sort, setSort] = useFeedSort()
  const feed = subscriptions ? 'Subscribed' : feeds.find(item => item.value === search.get('feed'))?.value ?? 'All'
  return <>
    <div className="feed-page-heading">
      <div>
        <h1>{subscriptions ? 'Subscriptions' : 'Home feed'}</h1>
        <p>{feed === 'Subscribed' ? 'Posts from communities you follow.' : feed === 'Local' ? 'Posts from ' + hostname(origin) + '.' : 'Posts from across the fediverse.'}</p>
      </div>
      <Button variant="outline" className="inline-create" aria-label="Create post" onClick={() => compose()}><Plus /> Post</Button>
      <button type="button" className="feed-instance" aria-label={'Change browsing instance, currently ' + hostname(origin)} onClick={() => setModal({ name: 'settings' })}><Globe2 size={16} />{hostname(origin)}</button>
    </div>
    <div className={cn('feed-toolbar', 'home-toolbar', subscriptions && 'subscriptions-toolbar')}>
      {!subscriptions ? <div className="feed-tabs" role="group" aria-label="Feed source">
        {feeds.map(({ value, label }) => <button key={value} type="button" aria-pressed={value === feed} className={cn(value === feed && 'selected')} onClick={() => {
          setSearch(old => {
            const next = new URLSearchParams(old)
            if (value === 'All') next.delete('feed')
            else next.set('feed', value)
            return next
          })
        }}>{label}</button>)}
      </div> : <Button variant="outline" asChild><Link to="/communities">Browse communities</Link></Button>}
      <FeedControls sort={sort} setSort={setSort} />
    </div>
    {feed === 'Subscribed' && !session
      ? <EmptyState title="Your subscribed feed" action={<Button onClick={() => setModal({ name: 'login' })}>Sign in</Button>}>Sign in to see posts from the communities you follow.</EmptyState>
      : <PostsFeed feed={feed} sort={sort} />}
    {!subscriptions && <WelcomeCard className="welcome-mobile" />}
  </>
}
