import { useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  ArrowDown, ArrowUp, Bookmark, ExternalLink as ExternalIcon, Flag, Link2, LockKeyhole, MessageCircle,
  MoreHorizontal, Pencil, Pin, Play, Share2, Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar, ExternalLink, Markdown, MediaImage } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { useApp } from '@/lib/app-state'
import { actorName } from '@/lib/lemmy'
import { communityPath, personPath, postPath } from '@/lib/routes'
import type { PostView } from '@/lib/types'
import { age, cn, compact, hostname, safeUrl } from '@/lib/utils'
import { PostEditor } from '@/components/post-editor'
import { PostLink } from '@/components/post-navigation'

export function Vote({ score, value, onVote, disabled, downvotes = true }: { score: number; value?: number; onVote: (score: number) => void; disabled?: boolean; downvotes?: boolean }) {
  return <div className={cn('vote-group', value === 1 && 'voted-up', value === -1 && 'voted-down')} role="group" aria-label={score + ' points'}>
    <button type="button" aria-label="Upvote" aria-pressed={value === 1} disabled={disabled} onClick={() => onVote(value === 1 ? 0 : 1)}><ArrowUp /></button>
    <span title={score.toLocaleString() + ' points'}>{compact(score)}</span>
    {downvotes && <button type="button" aria-label="Downvote" aria-pressed={value === -1} disabled={disabled} onClick={() => onVote(value === -1 ? 0 : -1)}><ArrowDown /></button>}
  </div>
}

export async function copyPage(path: string, origin: string) {
  const url = new URL(window.location.href)
  url.searchParams.set('instance', origin)
  url.hash = path
  await navigator.clipboard.writeText(url.href)
}

export function ActionDialog({ open, onOpenChange, title, description, input, submitLabel, onSubmit }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string
  input?: { label: string; maxLength?: number }; submitLabel: string; onSubmit: (value: string) => Promise<void>
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <Dialog open={open} onOpenChange={next => { if (!busy) { if (!next) { setValue(''); setError('') } onOpenChange(next) } }}>
    <DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <form className="dialog-form" onSubmit={async event => {
        event.preventDefault()
        if (input && !value.trim()) return
        setBusy(true)
        setError('')
        try { await onSubmit(value.trim()); setValue(''); onOpenChange(false) }
        catch (failure) { setError(failure instanceof Error ? failure.message : 'The request failed.') }
        finally { setBusy(false) }
      }}>
        {input && <label className="form-field"><span>{input.label}</span><Textarea required value={value} maxLength={input.maxLength} onChange={event => setValue(event.target.value)} rows={4} /></label>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy || Boolean(input && !value.trim())}>{busy ? 'Working…' : submitLabel}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function PostCard({ view, detail = false, children }: { view: PostView; detail?: boolean; children?: ReactNode }) {
  const app = useApp()
  const { origin, client, scope, preferences, postUpdates, updatePost, requireAccount, fail, notify, person, cache } = app
  const current = postUpdates[view.post.id] ?? view
  const { post, creator, community, counts, my_vote, saved } = current
  const commentCount = (detail ? view.counts?.comments : counts?.comments) ?? 0
  const commentLabel = commentCount === 1 ? 'comment' : 'comments'
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'report' | null>(null)
  const [reveal, setReveal] = useState(false)
  const compactMode = preferences.layout === 'compact' && !detail
  const communityName = actorName(community, origin)
  const author = actorName(creator, origin)
  const title = post.removed ? '[Removed post]' : post.deleted ? '[Deleted post]' : post.name
  const path = postPath(post.id)
  const url = post.removed || post.deleted ? undefined : safeUrl(post.url)
  const host = hostname(url)
  const imagePost = Boolean(url && (post.url_content_type?.startsWith('image/') || /\.(?:png|jpe?g|webp|gif|avif)(?:$|[?#])/i.test(url)))
  const videoPost = Boolean(url && (post.url_content_type?.startsWith('video/') || /\.(?:mp4|webm)(?:$|[?#])/i.test(url)))
  const showMedia = preferences.showImages && (!post.nsfw || reveal)
  const thumbnail = showMedia && url ? safeUrl(post.thumbnail_url) : undefined
  const imageFallback = showMedia && imagePost ? url : undefined
  const text = !post.removed && !post.deleted && (!post.nsfw || reveal) ? post.body : undefined
  const linkPreview = Boolean(url && !imagePost && !videoPost)
  const DiscussionLink = detail ? Link : PostLink
  const excerpt = text || (linkPreview && (!post.nsfw || reveal) ? post.embed_description : undefined)
  const mine = person?.id === creator.id
  const mutation = useMutation({
    mutationFn: async (input: { score: number } | { save: boolean }) => 'score' in input
      ? client.votePost(post.id, input.score)
      : client.savePost(post.id, input.save),
    onSuccess: (result, input) => {
      updatePost(result.post_view)
      if ('save' in input) {
        void cache.invalidateQueries({ queryKey: [...scope, 'saved'] })
        notify(input.save ? 'Post saved.' : 'Post removed from saved.')
      }
    },
    onError: fail,
  })

  async function share() {
    try { await copyPage(path, origin); notify('Post link copied.') } catch { fail(new Error('Could not copy the post link.')) }
  }

  const authorLine = <div className="post-author">
    <Avatar url={community.nsfw ? undefined : community.icon} name={community.name} />
    <div className="post-byline">
      <Link to={communityPath(communityName)} className="post-community"><strong>{community.title || community.name}</strong></Link>
      <div className="post-meta">
        <Link to={personPath(author)} className="post-user">u/{creator.name}</Link>
        <span aria-hidden="true">·</span>
        <time dateTime={post.published} title={new Date(post.published).toLocaleString()}>{age(post.published)}</time>
      </div>
    </div>
  </div>

  return <Card className={cn('post-card', detail && 'post-detail', compactMode && 'post-compact')}>
    <article aria-label={title}>
      <div className="post-content">
        <div className="post-top">
          {authorLine}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="post-menu" aria-label="Post options"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void share()}><Link2 /> Copy post link</DropdownMenuItem>
              {safeUrl(post.ap_id) && <DropdownMenuItem asChild><ExternalLink href={post.ap_id}><ExternalIcon /> Open original post</ExternalLink></DropdownMenuItem>}
              {!mine && !post.deleted && !post.removed && <DropdownMenuItem onSelect={() => { if (requireAccount()) setDialog('report') }}><Flag /> Report post</DropdownMenuItem>}
              {mine && !post.removed && <>
                <DropdownMenuSeparator />
                {!post.deleted && <DropdownMenuItem onSelect={() => setDialog('edit')}><Pencil /> Edit post</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => setDialog('delete')}><Trash2 /> {post.deleted ? 'Restore post' : 'Delete post'}</DropdownMenuItem>
              </>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="post-main-row">
          <div className="post-main-text">
            <div className="post-labels">
              {post.featured_community && <Badge variant="secondary"><Pin /> Pinned</Badge>}
              {post.locked && <Badge variant="secondary"><LockKeyhole /> Locked</Badge>}
              {post.nsfw && <Badge variant="outline">NSFW</Badge>}
            </div>
            {detail ? <h1>{title}</h1> : <h2><PostLink to={path}>{title}</PostLink></h2>}
            {url && linkPreview && (!post.nsfw || reveal) && <ExternalLink href={url} className="post-source" title={host}><Link2 size={14} />{host}<ExternalIcon size={12} /></ExternalLink>}
            {detail && text && <Markdown value={text} showImages={preferences.showImages} />}
            {!detail && !compactMode && excerpt && <div className="post-excerpt"><Markdown value={excerpt.slice(0, 650)} showImages={false} excerpt /></div>}
          </div>
          {!detail && (thumbnail || imageFallback || showMedia && videoPost) && <PostLink to={path} className="post-thumbnail" aria-label={'Open ' + title}>
            {(thumbnail || imageFallback) && <MediaImage url={thumbnail} fallbackUrl={imageFallback} alt="" />}
            {videoPost && <span className="thumbnail-play" aria-hidden="true"><Play size={16} fill="currentColor" /></span>}
          </PostLink>}
        </div>
        {post.nsfw && !reveal && <Button className="reveal-button" size="sm" variant="outline" onClick={() => setReveal(true)}>Reveal sensitive content</Button>}
        {detail && imageFallback && <div className="post-image-frame">
          <ExternalLink href={url} aria-label="Open original image"><MediaImage url={url} fallbackUrl={thumbnail} alt={post.alt_text || title} /></ExternalLink>
        </div>}
        {detail && showMedia && videoPost && <video className="post-video" src={url} poster={thumbnail} controls preload="none" />}
        {detail && linkPreview && thumbnail && <ExternalLink href={url} className="detail-link-preview"><MediaImage url={thumbnail} alt="" /><span><strong>{post.embed_title || host}</strong>{post.embed_description && <small>{post.embed_description}</small>}</span><ExternalIcon size={16} /></ExternalLink>}
        {detail && url && !showMedia && (imagePost || videoPost) && (!post.nsfw || reveal) && <ExternalLink href={url} className="post-source"><ExternalIcon size={14} /> Open media on {host}</ExternalLink>}
      </div>
      <div className="post-actions">
        <Vote score={counts?.score ?? 0} value={my_vote} downvotes={app.site.data?.site_view.local_site?.enable_downvotes !== false} disabled={mutation.isPending || post.deleted || post.removed} onVote={score => { if (requireAccount()) mutation.mutate({ score }) }} />
        <Button asChild variant="ghost" size="sm" className="action-button"><DiscussionLink to={path} aria-label={commentCount + ' ' + commentLabel} onClick={detail ? event => { event.preventDefault(); document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' }) } : undefined}><MessageCircle /><span>{compact(commentCount)}<span className="comment-label"> {commentLabel}</span></span></DiscussionLink></Button>
        <Button variant="ghost" size="sm" className={cn('action-button', saved && 'action-saved')} aria-label={saved ? 'Remove saved post' : 'Save post'} aria-pressed={Boolean(saved)} disabled={mutation.isPending} onClick={() => { if (requireAccount()) mutation.mutate({ save: !saved }) }}><Bookmark /><span className="action-text">{saved ? 'Saved' : 'Save'}</span></Button>
        <Button variant="ghost" size="sm" className="action-button" aria-label="Share post" onClick={() => void share()}><Share2 /><span className="action-text">Share</span></Button>
        {children}
      </div>
    </article>
    {dialog === 'edit' && <PostEditor editing={current} onClose={() => setDialog(null)} />}
    {dialog === 'delete' && <ActionDialog open onOpenChange={open => { if (!open) setDialog(null) }} title={post.deleted ? 'Restore this post?' : 'Delete this post?'} description={post.deleted ? 'Your post will appear in the community again.' : 'Your post will be marked as deleted on Lemmy.'} submitLabel={post.deleted ? 'Restore post' : 'Delete post'} onSubmit={async () => {
      const result = await client.deletePost(post.id, !post.deleted)
      updatePost(result.post_view)
      void cache.invalidateQueries({ queryKey: scope })
      notify(post.deleted ? 'Post restored.' : 'Post deleted.')
    }} />}
    {dialog === 'report' && <ActionDialog open onOpenChange={open => { if (!open) setDialog(null) }} title="Report this post" description="Community moderators will review your report." input={{ label: 'Reason', maxLength: 1000 }} submitLabel="Send report" onSubmit={async reason => { await client.reportPost(post.id, reason); notify('Report sent.') }} />}
  </Card>
}
