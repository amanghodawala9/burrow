import { useInfiniteQuery } from '@tanstack/react-query'
import { Flame, Globe2, House, LayoutGrid, List, Plus, UsersRound, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ErrorState, FeedSkeleton, MoreButton, NativeSelect } from '@/components/shared'
import { PostCard } from '@/components/posts'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/app-state'
import type { FeedType, PostSort } from '@/lib/types'
import { cn } from '@/lib/utils'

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
    <div className="sort-control"><Flame size={16} aria-hidden /><NativeSelect label="Sort posts" value={sort} onChange={setSort} options={postSorts} /></div>
    <div className="view-toggle" aria-label="Feed layout">
      <Button size="icon" variant="ghost" aria-label="Card view" title="Card view" aria-pressed={preferences.layout === 'card'} onClick={() => updatePreferences({ layout: 'card' })}><LayoutGrid /></Button>
      <Button size="icon" variant="ghost" aria-label="Compact view" title="Compact view" aria-pressed={preferences.layout === 'compact'} onClick={() => updatePreferences({ layout: 'compact' })}><List /></Button>
    </div>
  </div>
}

type Pagination = { page?: number; page_cursor?: string }
export function PostsFeed({ feed = 'All', sort, communityId, saved }: { feed?: FeedType; sort: PostSort; communityId?: number; saved?: boolean }) {
  const { client, scope, preferences, postUpdates } = useApp()
  const query = useInfiniteQuery({
    queryKey: [...scope, saved ? 'saved' : 'posts', feed, sort, communityId, preferences.showNsfw],
    queryFn: ({ signal, pageParam }) => client.posts({
      type_: feed, sort, community_id: communityId, saved_only: saved, show_nsfw: preferences.showNsfw, ...pageParam,
    }, signal),
    initialPageParam: { page: 1 } as Pagination,
    getNextPageParam: (last, pages, previous) => {
      if (last.next_page) return { page_cursor: last.next_page }
      if (last.next_page === undefined && !previous.page_cursor && last.posts.length === 16) return { page: pages.length + 1 }
      return undefined
    },
  })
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

  return <>
    {posts.length ? <div className="feed-stack">{posts.map(view => <PostCard key={view.post.id} view={view} />)}</div> : <EmptyState title={saved ? 'No saved posts' : 'No posts to show'} action={feed === 'Subscribed' && !saved ? <Button asChild><Link to="/communities">Find communities</Link></Button> : undefined}>
      {saved ? 'Save posts you want to come back to.' : feed === 'Subscribed' ? 'Follow communities to build your feed.' : 'Check another sort or try again later.'}
    </EmptyState>}
    {query.isFetchNextPageError && <ErrorState error={query.error} />}
    {query.hasNextPage && <MoreButton loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} />}
  </>
}

const feeds = [
  { value: 'All', label: 'All', icon: Globe2 },
  { value: 'Local', label: 'Local', icon: House },
  { value: 'Subscribed', label: 'Subscribed', icon: UsersRound },
] as const

export function HomePage({ subscriptions = false }: { subscriptions?: boolean }) {
  const { session, preferences, updatePreferences, setModal, compose } = useApp()
  const [search, setSearch] = useSearchParams()
  const [sort, setSort] = useFeedSort()
  const feed = subscriptions ? 'Subscribed' : feeds.find(item => item.value === search.get('feed'))?.value ?? 'All'
  return <>
    {!subscriptions && preferences.showWelcome && <section className="welcome-card" aria-label="Welcome to Burrow">
      <div className="welcome-copy">
        <div className="welcome-eyebrow"><span /> A LEMMY CLIENT</div>
        <h1>Find your people.</h1>
        <p>Discover communities and join the conversation across the fediverse.</p>
        <Button asChild variant="secondary" className="welcome-button"><Link to="/communities">Explore communities</Link></Button>
      </div>
      <Button variant="ghost" size="icon" className="welcome-close" aria-label="Dismiss welcome banner" onClick={() => updatePreferences({ showWelcome: false })}><X /></Button>
    </section>}
    <div className="feed-heading">
      {subscriptions || !preferences.showWelcome ? <h1>{subscriptions ? 'Subscriptions' : 'Home feed'}</h1> : <h2>Home feed</h2>}
      <Button variant="outline" className="inline-create" onClick={() => compose()}><Plus /> Create post</Button>
    </div>
    <div className="feed-toolbar">
      {!subscriptions ? <div className="feed-tabs" aria-label="Feed source">
        {feeds.map(({ value, label, icon: Icon }) => <button key={value} type="button" aria-pressed={value === feed} className={cn(value === feed && 'selected')} onClick={() => {
          setSearch(old => {
            const next = new URLSearchParams(old)
            if (value === 'All') next.delete('feed')
            else next.set('feed', value)
            return next
          })
        }}><Icon size={16} /> {label}</button>)}
      </div> : <Button variant="outline" asChild><Link to="/communities">Browse communities</Link></Button>}
      <FeedControls sort={sort} setSort={setSort} />
    </div>
    {feed === 'Subscribed' && !session
      ? <EmptyState title="Your subscribed feed" action={<Button onClick={() => setModal({ name: 'login' })}>Sign in</Button>}>Sign in to see posts from the communities you follow.</EmptyState>
      : <PostsFeed feed={feed} sort={sort} />}
  </>
}
