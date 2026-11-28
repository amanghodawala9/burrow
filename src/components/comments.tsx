import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Bookmark, ChevronDown, ChevronRight, ExternalLink as ExternalIcon, Flag, Link2, LoaderCircle, MessageCircle, MoreHorizontal, Pencil, Reply, Trash2 } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { PostLink } from '@/components/post-navigation'
import { ActionDialog, copyPage, Vote } from '@/components/posts'
import { Avatar, EmptyState, ErrorState, ExternalLink, FeedSkeleton, Markdown, NativeSelect } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { useApp } from '@/lib/app-state'
import { communityPath, personPath, postPath } from '@/lib/routes'
import type { CommentSort, CommentView, PostView } from '@/lib/types'
import { age, cn } from '@/lib/utils'

const commentSorts: ReadonlyArray<readonly [CommentSort, string]> = [['Hot', 'Hot'], ['Top', 'Top'], ['New', 'New'], ['Old', 'Old'], ['Controversial', 'Controversial']]

type CommentNode = { view: CommentView; children: CommentNode[] }
function commentTree(comments: CommentView[]) {
  const nodes = new Map<number, CommentNode>()
  const roots: CommentNode[] = []
  for (const view of comments) if (!nodes.has(view.comment.id)) nodes.set(view.comment.id, { view, children: [] })
  for (const node of nodes.values()) {
    const parts = node.view.comment.path?.split('.') ?? []
    const parent = nodes.get(Number(parts.at(-2)))
    if (parent && parent !== node && parent.view.comment.path.split('.').length < parts.length) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

export function TextEditor({ label, placeholder, submitLabel, initial = '', cancel, submit }: {
  label: string; placeholder?: string; submitLabel: string; initial?: string; cancel?: () => void; submit: (value: string) => Promise<void>
}) {
  const [value, setValue] = useState(initial)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!value.trim()) return
    setBusy(true)
    setError('')
    try { await submit(value.trim()); setValue(''); setPreview(false) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not send your text.') }
    finally { setBusy(false) }
  }

  return <form className="text-editor" onSubmit={save}>
    {preview
      ? <div className="editor-preview">{value.trim() ? <Markdown value={value} showImages={false} /> : <p>Nothing to preview.</p>}</div>
      : <Textarea aria-label={label} placeholder={placeholder ?? label} value={value} onChange={event => setValue(event.target.value)} maxLength={10000} rows={3} required />}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="text-editor-actions">
      <Button size="sm" variant="ghost" type="button" disabled={busy} onClick={() => setPreview(!preview)}>{preview ? 'Edit' : 'Preview'}</Button>
      <span />
      {cancel && <Button size="sm" variant="ghost" type="button" disabled={busy} onClick={cancel}>Cancel</Button>}
      <Button size="sm" disabled={busy || !value.trim()}>{busy && <LoaderCircle className="animate-spin" />}{submitLabel}</Button>
    </div>
  </form>
}

function CommentItem({ view, children, canReply, onReply, standalone = false, hasBranch = false, loadBranch, loadingBranch }: {
  view: CommentView; children?: React.ReactNode; canReply?: boolean; onReply?: (view: CommentView) => void
  standalone?: boolean; hasBranch?: boolean; loadBranch?: () => void; loadingBranch?: boolean
}) {
  const { client, scope, cache, origin, person, site, preferences, requireAccount, commentUpdates, updateComment, displayActor, notify, fail } = useApp()
  const current = commentUpdates[view.comment.id] ?? view
  const { comment, creator, counts, my_vote, saved } = current
  const [collapsed, setCollapsed] = useState(false)
  const [active, setActive] = useState<'reply' | 'edit' | 'delete' | 'report' | null>(null)
  const mine = person?.id === creator.id
  const path = postPath(comment.post_id, comment.id)
  const usable = !comment.removed && !comment.deleted
  const mutation = useMutation({
    mutationFn: (input: { score: number } | { save: boolean }) => 'score' in input ? client.voteComment(comment.id, input.score) : client.saveComment(comment.id, input.save),
    onSuccess: (result, input) => {
      updateComment(result.comment_view)
      if ('save' in input) {
        void cache.invalidateQueries({ queryKey: [...scope, 'saved-comments'] })
        notify(input.save ? 'Comment saved.' : 'Comment removed from saved.')
      }
    },
    onError: fail,
  })
  const author = displayActor(creator)

  return <article className={cn('comment-item', standalone && 'standalone-comment')} id={'comment-' + comment.id}>
    {standalone && <div className="comment-context"><Link to={communityPath(displayActor(current.community))}>{current.community.title}</Link><span>·</span><PostLink to={path}>{current.post.name}</PostLink></div>}
    <header className="comment-header">
      {!standalone && <button className="collapse-comment" type="button" aria-label={collapsed ? 'Expand comment' : 'Collapse comment'} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</button>}
      <Link className="comment-author" to={personPath(author)}><Avatar url={creator.avatar} name={creator.name} /><strong>{creator.display_name || creator.name}</strong></Link>
      {creator.bot_account && <small>Bot</small>}
      <span aria-hidden="true">·</span><time dateTime={comment.published}>{age(comment.published)}</time>
      {comment.updated && <span className="comment-edited">· edited</span>}
    </header>
    {!collapsed && <>
      <div className="comment-content">
        {usable ? <Markdown value={comment.content} showImages={preferences.showImages} /> : <p className="muted">{comment.removed ? '[Removed]' : '[Deleted]'}</p>}
        <div className="comment-actions">
          <Vote score={counts?.score ?? 0} value={my_vote} downvotes={site.data?.site_view.local_site?.enable_downvotes !== false} disabled={mutation.isPending || !usable} onVote={score => { if (requireAccount()) mutation.mutate({ score }) }} />
          {canReply && usable && <Button variant="ghost" size="sm" className="action-button" onClick={() => { if (requireAccount()) setActive(active === 'reply' ? null : 'reply') }}><Reply /> Reply</Button>}
          {standalone && <Button asChild variant="ghost" size="sm" className="action-button"><PostLink to={path}><MessageCircle /> Open thread</PostLink></Button>}
          <Button variant="ghost" size="icon" className={cn('comment-icon', saved && 'action-saved')} disabled={mutation.isPending} aria-label={saved ? 'Remove saved comment' : 'Save comment'} aria-pressed={Boolean(saved)} onClick={() => { if (requireAccount()) mutation.mutate({ save: !saved }) }}><Bookmark /></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="comment-icon" aria-label="Comment options"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={async () => { try { await copyPage(path, origin); notify('Comment link copied.') } catch { fail(new Error('Could not copy the comment link.')) } }}><Link2 /> Copy comment link</DropdownMenuItem>
              {comment.ap_id && <DropdownMenuItem asChild><ExternalLink href={comment.ap_id || origin + '/comment/' + comment.id}><ExternalIcon /> Open original comment</ExternalLink></DropdownMenuItem>}
              {mine && !comment.removed ? <>
                <DropdownMenuSeparator />
                {usable && <DropdownMenuItem onSelect={() => setActive('edit')}><Pencil /> Edit comment</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => setActive('delete')}><Trash2 /> {comment.deleted ? 'Restore comment' : 'Delete comment'}</DropdownMenuItem>
              </> : usable && <DropdownMenuItem onSelect={() => { if (requireAccount()) setActive('report') }}><Flag /> Report comment</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {active === 'reply' && <TextEditor label="Write a reply" submitLabel="Reply" cancel={() => setActive(null)} submit={async value => {
          const result = await client.createComment(comment.post_id, value, comment.id)
          onReply?.(result.comment_view)
          setActive(null)
          notify('Reply posted.')
        }} />}
        {active === 'edit' && <TextEditor label="Edit your comment" submitLabel="Save changes" initial={comment.content} cancel={() => setActive(null)} submit={async value => {
          const result = await client.editComment(comment.id, value)
          updateComment(result.comment_view)
          setActive(null)
          notify('Comment updated.')
        }} />}
        {hasBranch && <Button variant="ghost" size="sm" className="branch-button" onClick={loadBranch} disabled={loadingBranch}>{loadingBranch && <LoaderCircle className="animate-spin" />} Load more replies</Button>}
      </div>
      {children && <div className="comment-children">{children}</div>}
    </>}
    {active === 'delete' && <ActionDialog open onOpenChange={open => { if (!open) setActive(null) }} title={comment.deleted ? 'Restore this comment?' : 'Delete this comment?'} description={comment.deleted ? 'Your comment will appear in the discussion again.' : 'Your comment will be marked as deleted on Lemmy.'} submitLabel={comment.deleted ? 'Restore comment' : 'Delete comment'} onSubmit={async () => {
      const result = await client.deleteComment(comment.id, !comment.deleted)
      updateComment(result.comment_view)
      notify(comment.deleted ? 'Comment restored.' : 'Comment deleted.')
    }} />}
    {active === 'report' && <ActionDialog open onOpenChange={open => { if (!open) setActive(null) }} title="Report this comment" description="Community moderators will review your report." input={{ label: 'Reason', maxLength: 1000 }} submitLabel="Send report" onSubmit={async reason => { await client.reportComment(comment.id, reason); notify('Report sent.') }} />}
  </article>
}

export function StandaloneComment({ view }: { view: CommentView }) {
  return <Card className="standalone-card"><CommentItem view={view} standalone /></Card>
}

export function CommentThread({ view }: { view: PostView }) {
  const { client, scope, session, setModal, notify, fail, cache } = useApp()
  const { state } = useLocation()
  const [params, setParams] = useSearchParams()
  const selectedId = Number(params.get('comment')) || undefined
  const [sort, setSort] = useState<CommentSort>('Hot')
  const [extra, setExtra] = useState<CommentView[]>([])
  const [branchRequests, setBranchRequests] = useState<number[]>([])
  const [loadedBranches, setLoadedBranches] = useState<number[]>([])
  const [loadingAll, setLoadingAll] = useState(false)
  const [allLoaded, setAllLoaded] = useState(false)
  const [flatPage, setFlatPage] = useState(1)
  const postId = view.post.id
  const canReply = !view.post.locked && !view.post.deleted && !view.post.removed
  const query = useQuery({
    queryKey: [...scope, 'comments', postId, sort, selectedId],
    queryFn: ({ signal }) => client.comments(postId, sort, signal, selectedId),
  })
  const roots = useMemo(() => commentTree([...extra, ...query.data?.comments ?? []]), [extra, query.data])

  useEffect(() => {
    if (!selectedId || !query.data) return
    const timer = window.setTimeout(() => document.getElementById('comment-' + selectedId)?.scrollIntoView({ block: 'center' }), 120)
    return () => window.clearTimeout(timer)
  }, [selectedId, query.data])

  async function loadAll() {
    setLoadingAll(true)
    try {
      const response = await client.commentsUnthreaded(postId, sort, flatPage)
      setExtra(old => [...old, ...response.comments])
      setFlatPage(flatPage + 1)
      setAllLoaded(response.comments.length < 50)
    } catch (failure) { fail(failure) }
    finally { setLoadingAll(false) }
  }

  function added(result: CommentView) {
    setExtra(old => [result, ...old])
    void cache.invalidateQueries({ queryKey: [...scope, 'post', postId] })
  }

  async function loadBranch(id: number) {
    setBranchRequests(old => [...old, id])
    try {
      const result = await client.comments(postId, sort, undefined, id)
      setExtra(old => [...old, ...result.comments])
      setLoadedBranches(old => [...old, id])
    } catch (failure) { fail(failure) }
    finally { setBranchRequests(old => old.filter(item => item !== id)) }
  }

  function render(node: CommentNode, depth = 0): React.ReactNode {
    const id = node.view.comment.id
    const haveMore = !loadedBranches.includes(id) && (node.view.counts?.child_count ?? 0) > 0 && node.children.length === 0
    return <CommentItem key={id} view={node.view} onReply={added} canReply={canReply} hasBranch={haveMore} loadingBranch={branchRequests.includes(id)} loadBranch={() => void loadBranch(id)}>
      {node.children.length > 0 && <div className={depth >= 5 ? 'flat-comments' : undefined}>{node.children.map(child => render(child, depth + 1))}</div>}
    </CommentItem>
  }

  return <section id="comments" className="comment-thread">
    <div className="section-heading"><h2>Discussion <small>{view.counts?.comments ?? 0}</small></h2><NativeSelect label="Sort comments" value={sort} disabled={loadingAll || branchRequests.length > 0} onChange={value => { setSort(value as CommentSort); setExtra([]); setLoadedBranches([]); setAllLoaded(false); setFlatPage(1) }} options={commentSorts} /></div>
    {canReply ? session ? <Card className="comment-composer">
      <TextEditor label="Add a comment" submitLabel="Comment" submit={async value => { const result = await client.createComment(postId, value); added(result.comment_view); notify('Comment posted.') }} />
    </Card> : <div className="comment-signin"><MessageCircle size={19} /><span>Join the discussion.</span><Button size="sm" onClick={() => setModal({ name: 'login' })}>Sign in</Button></div> : <p className="muted">This discussion is closed.</p>}
    {selectedId && <Button variant="outline" size="sm" onClick={() => {
      setExtra([])
      setAllLoaded(false)
      setFlatPage(1)
      setParams(old => { const next = new URLSearchParams(old); next.delete('comment'); return next }, { replace: true, state })
    }}>View all comments</Button>}
    {query.isPending && <FeedSkeleton />}
    {query.isError && <ErrorState error={query.error} retry={() => void query.refetch()} />}
    {query.isSuccess && (roots.length ? <Card className="comments-card">{roots.map(node => render(node))}</Card> : <EmptyState title="No comments yet">Start the conversation with the first comment.</EmptyState>)}
    {query.isSuccess && !selectedId && !allLoaded && (view.counts?.comments ?? 0) > (query.data?.comments.length ?? 0) && <div className="load-more"><Button variant="outline" disabled={loadingAll} onClick={() => void loadAll()}>{loadingAll ? 'Loading…' : 'Load more comments'}</Button></div>}
  </section>
}
