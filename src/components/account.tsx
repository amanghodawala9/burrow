import { useState, type ReactNode } from 'react'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { Bell, Bookmark, Check, CheckCheck, ExternalLink as ExternalIcon, Inbox, Mail, MoreHorizontal, Pencil, ShieldOff, UserRound } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { StandaloneComment, TextEditor } from '@/components/comments'
import { ActionDialog, PostCard } from '@/components/posts'
import { PostLink } from '@/components/post-navigation'
import { PostsFeed, useFeedSort } from '@/components/posts-feed'
import { ProfileEditor } from '@/components/manage-account'
import { Avatar, EmptyState, ErrorState, ExternalLink, FeedSkeleton, Markdown, MoreButton, NativeSelect } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useApp } from '@/lib/app-state'
import { personPath, postPath } from '@/lib/routes'
import type { MessageView, Notification, Person } from '@/lib/types'
import { age, cn, compact, hostname, safeUrl } from '@/lib/utils'

function AccountGate({ title, children }: { title: string; children: ReactNode }) {
  const { session, setModal } = useApp()
  return session ? children : <EmptyState title={title} action={<Button onClick={() => setModal({ name: 'login' })}>Sign in</Button>}>Sign in with an account on your Lemmy instance.</EmptyState>
}

function PageHeading({ icon: Icon, title, description }: { icon: typeof Bell; title: string; description: string }) {
  return <div className="page-heading"><span className="page-icon"><Icon /></span><div><h1>{title}</h1><p>{description}</p></div></div>
}

export function SavedPage() {
  const [selected, setSelected] = useState<'Posts' | 'Comments'>('Posts')
  return <>
    <PageHeading icon={Bookmark} title="Saved" description="Posts and comments you’ve bookmarked." />
    <AccountGate title="Your saved items">
      <div className="feed-toolbar"><div className="feed-tabs" aria-label="Saved item type">
        {(['Posts', 'Comments'] as const).map(item => <button key={item} type="button" className={cn(selected === item && 'selected')} aria-pressed={selected === item} onClick={() => setSelected(item)}>{item}</button>)}
      </div></div>
      {selected === 'Posts' ? <PostsFeed sort="New" saved /> : <SavedComments />}
    </AccountGate>
  </>
}

function SavedComments() {
  const { client, scope, commentUpdates, preferences } = useApp()
  const query = useInfiniteQuery({
    queryKey: [...scope, 'saved-comments'],
    queryFn: ({ signal, pageParam }) => client.savedComments(pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => last.comments.length >= 20 ? pages.length + 1 : undefined,
  })
  if (query.isPending) return <FeedSkeleton />
  if (query.isError && !query.data) return <ErrorState error={query.error} retry={() => void query.refetch()} />
  const items = [...new Map(query.data?.pages.flatMap(page => page.comments).map(view => [view.comment.id, view])).values()].filter(view => (commentUpdates[view.comment.id] ?? view).saved !== false && (preferences.showNsfw || !view.post.nsfw && !view.community.nsfw))
  return <>
    {items.length ? <div className="feed-stack">{items.map(view => <StandaloneComment key={view.comment.id} view={view} />)}</div> : <EmptyState title="No saved comments">Bookmark a comment to find it here later.</EmptyState>}
    {query.hasNextPage && <MoreButton loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} />}
  </>
}

function MessageDialog({ recipient, onClose }: { recipient: Person; onClose: () => void }) {
  const { client, notify, cache, scope } = useApp()
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent>
      <DialogHeader><DialogTitle>Message {recipient.display_name || recipient.name}</DialogTitle><DialogDescription>Send a private message through Lemmy.</DialogDescription></DialogHeader>
      <TextEditor label="Write a message" submitLabel="Send message" cancel={onClose} submit={async content => {
        await client.sendMessage(recipient.id, content)
        void cache.invalidateQueries({ queryKey: [...scope, 'inbox'] })
        notify('Message sent.')
        onClose()
      }} />
    </DialogContent>
  </Dialog>
}

export function ProfilePage() {
  const { name = '' } = useParams()
  const { origin, client, scope, preferences, site, cache, person: account, requireAccount, notify } = useApp()
  const [sort, setSort] = useFeedSort('New')
  const [tab, setTab] = useState<'Posts' | 'Comments'>('Posts')
  const [message, setMessage] = useState(false)
  const [confirmBlock, setConfirmBlock] = useState(false)
  const [editing, setEditing] = useState(false)
  const [blockOverride, setBlockOverride] = useState<boolean>()
  const query = useInfiniteQuery({
    queryKey: [...scope, 'profile', name, sort],
    queryFn: ({ signal, pageParam }) => client.profile(name, sort, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => last.posts.length >= 20 || last.comments.length >= 20 ? pages.length + 1 : undefined,
  })
  if (query.isPending) return <FeedSkeleton />
  if (query.isError && !query.data) return <ErrorState error={query.error} retry={() => void query.refetch()} />
  const data = query.data!.pages[0]
  const { person, counts } = data.person_view
  const posts = [...new Map(query.data!.pages.flatMap(page => page.posts).map(view => [view.post.id, view])).values()].filter(view => preferences.showNsfw || !view.post.nsfw && !view.community.nsfw)
  const comments = [...new Map(query.data!.pages.flatMap(page => page.comments).map(view => [view.comment.id, view])).values()].filter(view => preferences.showNsfw || !view.post.nsfw && !view.community.nsfw)
  const canonical = person.actor_id ?? person.ap_id
  const blocked = blockOverride ?? Boolean(site.data?.my_user?.person_blocks?.some(item => item.target.id === person.id))
  const banner = preferences.showImages ? safeUrl(person.banner) : undefined
  return <>
    <Card className="community-header profile-header">
      <div className="community-banner">{banner && <img src={banner} alt="" />}</div>
      <div className="community-header-inner">
        <Avatar url={person.avatar} name={person.name} className="community-avatar" />
        <div className="community-header-actions">
          {person.id === account?.id && <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit profile</Button>}
          {person.id !== account?.id && !person.deleted && !blocked && <Button variant="outline" onClick={() => { if (requireAccount()) setMessage(true) }}><Mail /> Message</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="Profile options"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {safeUrl(canonical) && <DropdownMenuItem asChild><ExternalLink href={canonical}><ExternalIcon /> Open original profile</ExternalLink></DropdownMenuItem>}
              {person.id !== account?.id && <DropdownMenuItem onSelect={() => { if (requireAccount()) setConfirmBlock(true) }}><ShieldOff /> {blocked ? 'Unblock user' : 'Block user'}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <h1>{person.display_name || person.name}</h1>
        <p className="community-handle"><UserRound size={15} /> @{person.name}@{hostname(canonical) || hostname(origin)}</p>
        <div className="community-meta">{compact(counts?.post_count)} posts <span>·</span> {compact(counts?.comment_count)} comments {person.bot_account && <span>· Bot</span>}</div>
        {person.bio && !blocked && <div className="profile-bio"><Markdown value={person.bio} showImages={preferences.showImages} /></div>}
      </div>
    </Card>
    <div className="feed-toolbar discovery-toolbar">
      <div className="feed-tabs" aria-label="Profile activity type">{(['Posts', 'Comments'] as const).map(item => <button type="button" key={item} aria-pressed={tab === item} className={cn(tab === item && 'selected')} onClick={() => setTab(item)}>{item}</button>)}</div>
      <NativeSelect label="Sort profile activity" value={sort} onChange={setSort} options={[[ 'New', 'Newest' ], [ 'TopAll', 'Top' ]]} />
    </div>
    {blocked ? <EmptyState title="User blocked">You can unblock this user from the profile options.</EmptyState> : <>
      {tab === 'Posts' && (posts.length ? <div className="feed-stack">{posts.map(view => <PostCard key={view.post.id} view={view} />)}</div> : <EmptyState title="No posts yet" />)}
      {tab === 'Comments' && (comments.length ? <div className="feed-stack">{comments.map(view => <StandaloneComment key={view.comment.id} view={view} />)}</div> : <EmptyState title="No comments yet" />)}
      {query.hasNextPage && <MoreButton loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} />}
    </>}
    {message && <MessageDialog recipient={person} onClose={() => setMessage(false)} />}
    {editing && <ProfileEditor person={person} onClose={() => setEditing(false)} />}
    {confirmBlock && <ActionDialog open onOpenChange={setConfirmBlock} title={blocked ? 'Unblock this user?' : 'Block this user?'} description={blocked ? 'Their activity can appear in your Lemmy feeds again.' : 'Their activity will be hidden from your Lemmy feeds.'} submitLabel={blocked ? 'Unblock' : 'Block'} onSubmit={async () => {
      const result = await client.blockUser(person.id, !blocked)
      setBlockOverride(result.blocked)
      void cache.invalidateQueries({ queryKey: scope })
      notify(result.blocked ? 'User blocked.' : 'User unblocked.')
    }} />}
  </>
}

type InboxTab = 'Replies' | 'Mentions' | 'Messages'
export function InboxPage() {
  return <>
    <PageHeading icon={Inbox} title="Inbox" description="Replies, mentions, and private messages." />
    <AccountGate title="Your Lemmy inbox"><InboxContent /></AccountGate>
  </>
}

function InboxContent() {
  const { client, scope, cache, notify, fail } = useApp()
  const [tab, setTab] = useState<InboxTab>('Replies')
  const [unread, setUnread] = useState(false)
  const [recipient, setRecipient] = useState<Person>()
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: [...scope, 'inbox'] })
    void cache.invalidateQueries({ queryKey: [...scope, 'unread'] })
  }
  const query = useInfiniteQuery({
    queryKey: [...scope, 'inbox', tab, unread],
    queryFn: async ({ signal, pageParam }): Promise<(Notification | MessageView)[]> => {
      if (tab === 'Replies') return (await client.replies(unread, pageParam, signal)).replies
      if (tab === 'Mentions') return (await client.mentions(unread, pageParam, signal)).mentions
      return (await client.messages(unread, pageParam, signal)).private_messages
    },
    initialPageParam: 1,
    getNextPageParam: (last, pages) => last.length >= 20 ? pages.length + 1 : undefined,
  })
  const allRead = useMutation({ mutationFn: () => client.readAll(), onSuccess: () => { refresh(); notify('Inbox marked as read.') }, onError: fail })
  const entries = query.data?.pages.flat() ?? []
  return <>
    <div className="feed-toolbar inbox-toolbar">
      <div className="feed-tabs" aria-label="Inbox type">{(['Replies', 'Mentions', 'Messages'] as const).map(value => <button type="button" key={value} aria-pressed={value === tab} className={cn(value === tab && 'selected')} onClick={() => setTab(value)}>{value}</button>)}</div>
      <Button size="sm" variant="outline" disabled={allRead.isPending} onClick={() => allRead.mutate()}><CheckCheck /> Mark all read</Button>
    </div>
    <label className="check-field inbox-unread"><input type="checkbox" checked={unread} onChange={event => setUnread(event.target.checked)} /> Unread only</label>
    {query.isPending && <FeedSkeleton />}
    {query.isError && !query.data && <ErrorState error={query.error} retry={() => void query.refetch()} />}
    {query.isSuccess && (entries.length ? <div className="feed-stack">{entries.map(entry => {
      if ('private_message' in entry) return <Message key={'m' + entry.private_message.id} view={entry} refresh={refresh} reply={setRecipient} />
      return <InboxNotification key={'n' + (entry.comment_reply?.id ?? entry.person_mention?.id ?? entry.comment.id)} view={entry} refresh={refresh} />
    })}</div> : <EmptyState title={'No ' + (unread ? 'unread ' : '') + tab.toLowerCase()}>You’re all caught up.</EmptyState>)}
    {query.hasNextPage && <MoreButton loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()} />}
    {recipient && <MessageDialog recipient={recipient} onClose={() => setRecipient(undefined)} />}
  </>
}

function InboxNotification({ view, refresh }: { view: Notification; refresh: () => void }) {
  const { client, fail, preferences } = useApp()
  const item = view.comment_reply ?? view.person_mention
  const kind = view.comment_reply ? 'reply' : 'mention'
  const mutation = useMutation({ mutationFn: () => item ? client.readNotification(kind, item.id, !item.read) : Promise.resolve(), onSuccess: refresh, onError: fail })
  return <div className={cn('inbox-item', item && !item.read && 'unread-item')}>
    {item && <Button variant="ghost" size="icon" className="read-control" disabled={mutation.isPending} aria-label={item.read ? 'Mark unread' : 'Mark read'} title={item.read ? 'Mark unread' : 'Mark read'} onClick={() => mutation.mutate()}><Check /></Button>}
    {!preferences.showNsfw && (view.post.nsfw || view.community.nsfw)
      ? <Card className="hidden-notification"><span>Sensitive {kind}</span><PostLink to={postPath(view.comment.post_id, view.comment.id)}>Open discussion</PostLink></Card>
      : <StandaloneComment view={view} />}
  </div>
}

function Message({ view, refresh, reply }: { view: MessageView; refresh: () => void; reply: (recipient: Person) => void }) {
  const { client, fail, displayActor, person } = useApp()
  const item = view.private_message
  const outgoing = item.creator_id === person?.id || view.creator.id === person?.id
  const counterpart = outgoing ? view.recipient : view.creator
  const mutation = useMutation({ mutationFn: () => client.readNotification('message', item.id, !item.read), onSuccess: refresh, onError: fail })
  return <Card className={cn('message-card', !outgoing && !item.read && 'unread-item')}>
    <div className="message-header">
      <Link to={personPath(displayActor(counterpart))}><Avatar url={counterpart.avatar} name={counterpart.name} /><strong>{outgoing ? 'To ' : ''}{counterpart.display_name || counterpart.name}</strong></Link>
      <time dateTime={item.published}>{age(item.published)}</time>
      {!outgoing && <Button variant="ghost" size="icon" disabled={mutation.isPending} aria-label={item.read ? 'Mark unread' : 'Mark read'} title={item.read ? 'Mark unread' : 'Mark read'} onClick={() => mutation.mutate()}><Check /></Button>}
    </div>
    <Markdown value={item.content} showImages={false} />
    <Button variant="ghost" size="sm" onClick={() => reply(counterpart)}><Mail /> Reply</Button>
  </Card>
}
