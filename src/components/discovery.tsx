import { useState, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { Bell, BellOff, Check, Compass, ExternalLink as ExternalIcon, Flag, Globe2, LoaderCircle, MoreHorizontal, Plus, Search, UsersRound } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ActionDialog, PostCard } from '@/components/posts'
import { PostLink } from '@/components/post-navigation'
import { FeedControls, PostsFeed, useFeedSort } from '@/components/posts-feed'
import { StandaloneComment } from '@/components/comments'
import { CommunityEditor } from '@/components/manage-account'
import { Avatar, EmptyState, ErrorState, ExternalLink, FeedSkeleton, Markdown, MoreButton, NativeSelect } from '@/components/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useApp } from '@/lib/app-state'
import { communityPath, personPath, postPath, searchPath } from '@/lib/routes'
import type { CommunityView, FeedType, PostSort, SearchResponse, SearchType } from '@/lib/types'
import { cn, compact, hostname, safeUrl } from '@/lib/utils'

function FollowButton({ view, small = false }: { view: CommunityView; small?: boolean }) {
  const { client, scope, requireAccount, notify, fail, cache, displayActor } = useApp()
  const community = view.community
  const [override, setOverride] = useState<CommunityView>()
  const current = override ?? view
  const followed = current.subscribed === 'Subscribed'
  const pending = current.subscribed === 'Pending' || current.subscribed === 'ApprovalRequired'
  const mutation = useMutation({
    mutationFn: () => client.follow(community.id, !followed && !pending),
    onSuccess: result => {
      setOverride(result.community_view)
      cache.setQueryData([...scope, 'community', displayActor(community)], result)
      void cache.invalidateQueries({ queryKey: scope })
      notify(result.community_view.subscribed === 'Subscribed' ? 'Community followed.' : result.community_view.subscribed === 'Pending' || result.community_view.subscribed === 'ApprovalRequired' ? 'Follow request sent.' : 'Community unfollowed.')
    },
    onError: fail,
  })
  return <Button size={small ? 'sm' : 'default'} variant={followed || pending ? 'outline' : 'default'} onClick={() => { if (requireAccount()) mutation.mutate() }} disabled={mutation.isPending} aria-pressed={followed || pending}>
    {mutation.isPending ? <LoaderCircle className="animate-spin" /> : followed ? <Check /> : pending ? <BellOff /> : <Bell />}
    {followed ? 'Following' : pending ? 'Pending' : 'Follow'}
  </Button>
}

function CommunityCard({ view }: { view: CommunityView }) {
  const { displayActor, origin } = useApp()
  const { community, counts } = view
  const name = displayActor(community)
  return <Card className="community-list-card">
    <div className="community-list-main">
      <Link to={communityPath(name)} className="community-list-name">
        <Avatar url={community.nsfw ? undefined : community.icon} name={community.name} /><span><strong>{community.title || community.name}</strong><small>!{community.name}@{hostname(community.actor_id ?? community.ap_id) || hostname(origin)}</small></span>
      </Link>
      <FollowButton view={view} small />
    </div>
    {community.description && <div className="community-description"><Markdown value={community.description.slice(0, 320)} showImages={false} excerpt /></div>}
    <div className="community-meta"><UsersRound size={15} /> {compact(counts?.subscribers)} subscribers {community.nsfw && <Badge variant="outline">NSFW</Badge>}</div>
  </Card>
}

export function CommunitiesPage() {
  const { client, scope, session, site, preferences, requireAccount } = useApp()
  const [filter, setFilter] = useState<FeedType>('All')
  const [sort, setSort] = useState<PostSort>('TopWeek')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()
  const query = useInfiniteQuery({
    queryKey: [...scope, 'communities', filter, sort, preferences.showNsfw],
    queryFn: ({ signal, pageParam }) => client.communities(filter, sort, pageParam, preferences.showNsfw, signal),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => last.communities.length >= 24 ? pages.length + 1 : undefined,
  })
  const communities = [...new Map(query.data?.pages.flatMap(page => page.communities).map(view => [view.community.id, view])).values()].filter(view => preferences.showNsfw || !view.community.nsfw)

  return <>
    <div className="page-heading with-heading-action"><span className="page-icon"><Compass /></span><div><h1>Communities</h1><p>Find and follow communities across the fediverse.</p></div>
      {(!site.data?.site_view.local_site?.community_creation_admin_only || site.data?.my_user?.local_user_view.local_user?.admin) && <Button size="sm" variant="outline" onClick={() => { if (requireAccount()) setCreating(true) }}><Plus /> Create community</Button>}
    </div>
    <form className="page-search" onSubmit={event => { event.preventDefault(); if (search.trim()) navigate(searchPath(search.trim(), 'Communities')) }}>
      <Search size={18} /><Input aria-label="Search communities" placeholder="Search communities…" value={search} onChange={event => setSearch(event.target.value)} /><Button>Search</Button>
    </form>
    <div className="feed-toolbar discovery-toolbar">
      <div className="feed-tabs" aria-label="Community sources">
        {(['All', 'Local', ...(session ? ['Subscribed'] : [])] as FeedType[]).map(value => <button key={value} type="button" aria-pressed={filter === value} className={cn(filter === value && 'selected')} onClick={() => setFilter(value)}>{value}</button>)}
      </div>
      <NativeSelect label="Sort communities" value={sort} onChange={value => setSort(value as PostSort)} options={[[ 'TopWeek', 'Active this week' ], [ 'TopDay', 'Active today' ], [ 'TopAll', 'Most subscribers' ], [ 'New', 'Newest' ]]} />
    </div>
    {query.isPending && <FeedSkeleton />}
    {query.isError && <ErrorState error={query.error} retry={() => void query.refetch()} />}
    {query.isSuccess && (communities.length ? <div className="feed-stack">{communities.map(view => <CommunityCard view={view} key={view.community.id} />)}</div> : <EmptyState title="No communities found">Try another sort or source.</EmptyState>)}
    {query.hasNextPage && <MoreButton loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} />}
    {creating && <CommunityEditor onClose={() => setCreating(false)} />}
  </>
}

export function CommunityPage() {
  const { name = '' } = useParams()
  const { client, scope, preferences, compose, requireAccount, cache, notify } = useApp()
  const [sort, setSort] = useFeedSort('Hot')
  const [confirmBlock, setConfirmBlock] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const query = useQuery({ queryKey: [...scope, 'community', name], queryFn: ({ signal }) => client.community(name, signal) })
  if (query.isPending) return <FeedSkeleton />
  if (query.isError) return <ErrorState error={query.error} retry={() => void query.refetch()} />
  const { community_view: view, moderators } = query.data
  const { community, counts } = view
  if ((community.removed || community.deleted)) return <EmptyState title="Community unavailable">This community has been removed or deleted.</EmptyState>
  if (community.nsfw && !preferences.showNsfw) return <EmptyState title="Sensitive community">Enable NSFW communities in Settings to view this community.</EmptyState>
  const banner = preferences.showImages && !community.nsfw ? safeUrl(community.banner) : undefined
  const canonical = community.actor_id ?? community.ap_id

  return <>
    <Card className="community-header">
      <div className="community-banner">{banner && <img src={banner} alt="" />}</div>
      <div className="community-header-inner">
        <Avatar url={community.nsfw ? undefined : community.icon} name={community.name} className="community-avatar" />
        <div className="community-header-actions">
          <FollowButton view={view} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="icon" variant="outline" aria-label="Community options"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {safeUrl(canonical) && <DropdownMenuItem asChild><ExternalLink href={canonical}><ExternalIcon /> Open original community</ExternalLink></DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => { if (requireAccount()) setConfirmBlock(true) }}><Flag /> {view.blocked ? 'Unblock community' : 'Block community'}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <h1>{community.title || community.name}</h1>
        <p className="community-handle"><Globe2 size={15} /> !{community.name}@{hostname(canonical) || hostname(client.origin)}</p>
        <div className="community-meta"><UsersRound size={16} /> {compact(counts?.subscribers)} subscribers <span>·</span> {compact(counts?.posts)} posts {community.nsfw && <Badge variant="outline">NSFW</Badge>}</div>
        {(community.description || moderators?.length) && <Button size="sm" variant="ghost" className="about-toggle" aria-expanded={showAbout} onClick={() => setShowAbout(!showAbout)}>{showAbout ? 'Hide community info' : 'About this community'}</Button>}
        {showAbout && <div className="community-about">
          {community.description && <Markdown value={community.description} showImages={preferences.showImages && !community.nsfw} />}
          {moderators?.length ? <p>Moderators {moderators.map(({ moderator }) => <Link key={moderator.id} to={personPath(moderator.local ? moderator.name : moderator.name + '@' + hostname(moderator.actor_id ?? moderator.ap_id))}>u/{moderator.name}</Link>)}</p> : null}
        </div>}
      </div>
    </Card>
    <div className="feed-heading"><h2>Posts</h2>{!view.blocked && <Button variant="outline" onClick={() => compose(name)}><Plus /> Create post</Button>}</div>
    <div className="feed-toolbar community-toolbar"><FeedControls sort={sort} setSort={setSort} /></div>
    {view.blocked ? <EmptyState title="Community blocked">Unblock this community from its options to see posts again.</EmptyState> : <PostsFeed sort={sort} communityId={community.id} />}
    {confirmBlock && <ActionDialog open onOpenChange={setConfirmBlock} title={view.blocked ? 'Unblock community?' : 'Block community?'} description={view.blocked ? 'Posts from this community can appear in your feeds again.' : 'Posts from this community will be hidden from your Lemmy feeds.'} submitLabel={view.blocked ? 'Unblock' : 'Block'} onSubmit={async () => {
      const result = await client.blockCommunity(community.id, !view.blocked)
      cache.setQueryData([...scope, 'community', name], result)
      void cache.invalidateQueries({ queryKey: scope })
      notify(view.blocked ? 'Community unblocked.' : 'Community blocked.')
    }} />}
  </>
}

const searchTypes: ReadonlyArray<readonly [SearchType, keyof SearchResponse, string]> = [['Posts', 'posts', 'Posts'], ['Communities', 'communities', 'Communities'], ['Comments', 'comments', 'Comments'], ['Users', 'users', 'People']]

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const term = params.get('q')?.trim() ?? ''
  const [type, key] = searchTypes.find(([id]) => id === params.get('type')) ?? searchTypes[0]
  return <SearchContent key={term} term={term} type={type} resultKey={key} changeType={next => {
    setParams(previous => { const p = new URLSearchParams(previous); p.set('type', next); return p })
  }} />
}

function SearchContent({ term, type, resultKey, changeType }: { term: string; type: SearchType; resultKey: keyof SearchResponse; changeType: (value: SearchType) => void }) {
  const { client, scope, displayActor, preferences } = useApp()
  const [input, setInput] = useState(term)
  const [sort, setSort] = useFeedSort('TopAll')
  const navigate = useNavigate()
  const isAddress = /^(?:https?:\/\/|[!@][^\s]+@)/i.test(term)
  const query = useInfiniteQuery({
    queryKey: [...scope, 'search', term, type, sort],
    queryFn: ({ signal, pageParam }) => client.search(term, type, sort, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => last[resultKey].length >= 20 ? pages.length + 1 : undefined,
    enabled: Boolean(term),
  })
  const resolved = useQuery({
    queryKey: [...scope, 'resolve', term],
    queryFn: ({ signal }) => client.resolve(term, signal),
    enabled: Boolean(term && isAddress),
  })
  const found = resolved.data
  const destination = found?.post && (preferences.showNsfw || !found.post.post.nsfw && !found.post.community.nsfw) ? postPath(found.post.post.id)
    : found?.comment && (preferences.showNsfw || !found.comment.post.nsfw && !found.comment.community.nsfw) ? postPath(found.comment.comment.post_id, found.comment.comment.id)
    : found?.community && (preferences.showNsfw || !found.community.community.nsfw) ? communityPath(displayActor(found.community.community))
    : found?.person ? personPath(displayActor(found.person.person)) : undefined
  function submit(event: FormEvent) {
    event.preventDefault()
    if (input.trim()) navigate(searchPath(input.trim(), type))
  }
  let results: React.ReactNode[] = []
  const data = query.data?.pages ?? []
  if (type === 'Posts') results = [...new Map(data.flatMap(page => page.posts).map(view => [view.post.id, view])).values()].filter(view => preferences.showNsfw || !view.post.nsfw && !view.community.nsfw).map(view => <PostCard key={view.post.id} view={view} />)
  if (type === 'Comments') results = [...new Map(data.flatMap(page => page.comments).map(view => [view.comment.id, view])).values()].filter(view => preferences.showNsfw || !view.post.nsfw && !view.community.nsfw).map(view => <StandaloneComment key={view.comment.id} view={view} />)
  if (type === 'Communities') results = [...new Map(data.flatMap(page => page.communities).map(view => [view.community.id, view])).values()].filter(view => preferences.showNsfw || !view.community.nsfw).map(view => <CommunityCard key={view.community.id} view={view} />)
  if (type === 'Users') results = [...new Map(data.flatMap(page => page.users).map(view => [view.person.id, view.person])).values()].map(person => <Card className="person-search-card" key={person.id}>
    <Link to={personPath(displayActor(person))}><Avatar url={person.avatar} name={person.name} /><span><strong>{person.display_name || person.name}</strong><small>u/{displayActor(person)}</small></span></Link>
  </Card>)
  return <>
    <div className="page-heading"><span className="page-icon"><Search /></span><div><h1>Search</h1><p>Find posts, communities, discussions, and people.</p></div></div>
    <form className="page-search" onSubmit={submit}><Search size={18} /><Input aria-label="Search query" autoFocus={!term} value={input} onChange={event => setInput(event.target.value)} placeholder="Search the fediverse…" /><Button>Search</Button></form>
    <div className="feed-toolbar search-toolbar">
      <div className="feed-tabs" aria-label="Search category">{searchTypes.map(([id, , label]) => <button type="button" key={id} aria-pressed={type === id} className={cn(type === id && 'selected')} onClick={() => changeType(id)}>{label}</button>)}</div>
      <NativeSelect label="Sort search results" value={sort} onChange={setSort} options={[[ 'TopAll', 'Top results' ], [ 'New', 'Newest' ], [ 'Active', 'Active' ]]} />
    </div>
    {destination && <Card className="resolve-card"><Globe2 size={18} /><div><strong>Federated result found</strong><small>{term}</small></div><Button size="sm" asChild>
      {destination.startsWith('/post/') ? <PostLink to={destination}>Open result</PostLink> : <Link to={destination}>Open result</Link>}
    </Button></Card>}
    {!term && <EmptyState title="What are you looking for?">Enter a keyword, a federated handle, or the URL of a Lemmy post.</EmptyState>}
    {term && query.isPending && <FeedSkeleton />}
    {term && query.isError && <ErrorState error={query.error} retry={() => void query.refetch()} />}
    {term && query.isSuccess && (results.length ? <div className="feed-stack">{results}</div> : !destination && <EmptyState title="No results">Try a different keyword or search category.</EmptyState>)}
    {query.hasNextPage && <MoreButton loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} />}
  </>
}
