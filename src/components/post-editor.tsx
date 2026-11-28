import { useEffect, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ImagePlus, Link2, LoaderCircle, PenLine } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Markdown } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useApp } from '@/lib/app-state'
import { actorName } from '@/lib/lemmy'
import { postPath } from '@/lib/routes'
import type { Community, PostFields, PostView } from '@/lib/types'
import { readLocal, safeUrl, writeLocal } from '@/lib/utils'

const blank = { name: '', body: '', url: '', nsfw: false, alt: '', language: '' }

export function PostEditor({ community, editing, onClose }: { community?: string; editing?: PostView; onClose: () => void }) {
  const { client, scope, origin, person, site, preferences, cache, updatePost, notify } = useApp()
  const navigate = useNavigate()
  const draftKey = 'draft:' + origin + ':' + person?.id
  const [initial] = useState(() => editing ? {
    name: editing.post.name, body: editing.post.body ?? '', url: editing.post.url ?? '', nsfw: Boolean(editing.post.nsfw),
    alt: editing.post.alt_text ?? '', language: editing.post.language_id?.toString() ?? '',
  } : { ...blank, ...readLocal(draftKey, blank) })
  const [draft, setDraft] = useState(initial)
  const [selected, setSelected] = useState<Community | undefined>(editing?.community)
  const [lookup, setLookup] = useState('')
  const [term, setTerm] = useState('')
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const communityDetail = useQuery({
    queryKey: [...scope, 'community', community],
    queryFn: ({ signal }) => client.community(community!, signal),
    enabled: Boolean(community && !editing),
  })
  const suggestions = useQuery({
    queryKey: [...scope, 'composer-search', term],
    queryFn: ({ signal }) => term ? client.search(term, 'Communities', 'TopAll', 1, signal) : client.communities('All', 'Hot', 1, preferences.showNsfw, signal, 6),
    enabled: !selected && !editing,
  })

  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(lookup.trim()), 230)
    return () => window.clearTimeout(timer)
  }, [lookup])

  useEffect(() => {
    if (!communityDetail.data || selected || lookup) return
    setSelected(communityDetail.data.community_view.community)
  }, [communityDetail.data, lookup, selected])

  function change<K extends keyof typeof blank>(key: K, value: typeof blank[K]) {
    setDraft(previous => {
      const next = { ...previous, [key]: value }
      if (!editing) writeLocal(draftKey, next)
      return next
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected || !draft.name.trim()) return
    if (draft.url.trim() && !safeUrl(draft.url.trim())) { setError('Enter a valid HTTP or HTTPS link.'); return }
    setBusy(true)
    setError('')
    const fields: PostFields = {
      name: draft.name.trim(),
      body: editing ? draft.body : draft.body || undefined,
      url: editing ? draft.url.trim() : draft.url.trim() || undefined,
      alt_text: editing ? draft.alt : draft.alt || undefined,
      nsfw: draft.nsfw,
      language_id: draft.language ? Number(draft.language) : undefined,
    }
    try {
      const response = editing ? await client.editPost(editing.post.id, fields) : await client.createPost(selected.id, fields)
      updatePost(response.post_view)
      if (!editing) writeLocal(draftKey, blank)
      void cache.invalidateQueries({ queryKey: scope })
      notify(editing ? 'Post updated.' : 'Post published.')
      onClose()
      if (!editing) navigate(postPath(response.post_view.post.id))
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not publish this post.') }
    finally { setBusy(false) }
  }

  const choices = (suggestions.data?.communities ?? []).filter(({ community: item }) => !item.removed && !item.deleted && (preferences.showNsfw || !item.nsfw)).slice(0, 7)
  const languages = site.data?.all_languages
  return <Dialog open onOpenChange={open => { if (!open && !busy && !uploading) onClose() }}>
    <DialogContent className="editor-dialog">
      <DialogHeader>
        <DialogTitle>{editing ? 'Edit post' : 'Create a post'}</DialogTitle>
        <DialogDescription>{editing ? 'Save your changes to Lemmy.' : 'Share something with a Lemmy community.'}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="dialog-form">
        {!editing && <div className="form-field">
          <span>Community</span>
          {selected ? <div className="selected-community">
            <Avatar url={selected.icon} name={selected.name} /><strong>{selected.title || selected.name}</strong>
            {!community && <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(undefined)}>Change</Button>}
          </div> : <>
            <Input aria-label="Find a community" placeholder="Search communities…" value={lookup} onChange={event => setLookup(event.target.value)} />
            <div className="composer-community-list" aria-label="Choose a community">
              {choices.map(({ community: item }) => <button type="button" key={item.id} onClick={() => setSelected(item)}>
                <Avatar url={item.icon} name={item.name} /><strong>{item.title || item.name}</strong><small>!{actorName(item, origin)}</small>
              </button>)}
              {suggestions.isPending && <p>Looking up communities…</p>}
              {suggestions.isError && <p>{suggestions.error.message}</p>}
              {!suggestions.isPending && !suggestions.isError && choices.length === 0 && <p>No matching communities.</p>}
            </div>
          </>}
        </div>}
        <label className="form-field"><span>Title</span><Input required maxLength={200} value={draft.name} placeholder="Give your post a title" onChange={event => change('name', event.target.value)} /></label>
        <label className="form-field"><span>Link <small>optional</small></span><span className="field-with-icon"><Link2 size={16} /><Input type="url" value={draft.url} placeholder="https://" onChange={event => change('url', event.target.value)} /></span></label>
        <div className="editor-upload">
          <label className="upload-button"><ImagePlus size={16} /> {uploading ? 'Uploading…' : 'Upload image'}
            <input type="file" accept="image/*" disabled={uploading || busy} onChange={async event => {
              const input = event.target
              const file = input.files?.[0]
              if (!file) return
              setUploading(true)
              setError('')
              try { change('url', await client.uploadImage(file)) }
              catch (failure) { setError(failure instanceof Error ? failure.message : 'The upload failed.') }
              finally { setUploading(false); input.value = '' }
            }} />
          </label>
        </div>
        {draft.url && <label className="form-field"><span>Image description <small>optional</small></span><Input value={draft.alt} maxLength={1000} onChange={event => change('alt', event.target.value)} /></label>}
        <div className="form-field">
          <div className="editor-label"><label htmlFor="post-body">Body <small>optional</small></label><Button type="button" variant="ghost" size="sm" onClick={() => setPreview(!preview)}><PenLine />{preview ? 'Edit' : 'Markdown preview'}</Button></div>
          {preview ? <div className="editor-preview">{draft.body ? <Markdown value={draft.body} showImages={false} /> : <p>Nothing to preview.</p>}</div> : <Textarea id="post-body" rows={5} value={draft.body} placeholder="Write something…" maxLength={10000} onChange={event => change('body', event.target.value)} />}
        </div>
        <div className="editor-options">
          <label className="check-field"><input type="checkbox" checked={draft.nsfw} onChange={event => change('nsfw', event.target.checked)} /> Mark as NSFW</label>
          {languages && <label className="form-field language-field"><span>Language</span><select value={draft.language} onChange={event => change('language', event.target.value)}>
            <option value="">Automatic</option>{languages.map(language => <option key={language.id} value={language.id}>{language.name}</option>)}
          </select></label>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy || uploading} onClick={onClose}>Cancel</Button>
          <Button disabled={busy || uploading || !selected || !draft.name.trim()}>{busy && <LoaderCircle className="animate-spin" />}{editing ? 'Save changes' : 'Publish post'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
