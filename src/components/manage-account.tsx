import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useApp } from '@/lib/app-state'
import { communityPath } from '@/lib/routes'
import type { Person } from '@/lib/types'
import { safeUrl } from '@/lib/utils'

function ManageDialog({ title, description, action, children, submit, onClose }: {
  title: string; description: string; action: string; children: ReactNode; submit: () => Promise<void>; onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <DialogContent>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <form className="dialog-form" onSubmit={async event => {
        event.preventDefault()
        setBusy(true)
        setError('')
        try { await submit(); onClose() }
        catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save your changes.') }
        finally { setBusy(false) }
      }}>
        {children}
        {error && <p className="form-error" role="alert">{error}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{action}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function CommunityEditor({ onClose }: { onClose: () => void }) {
  const { client, scope, cache, notify, displayActor } = useApp()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [nsfw, setNsfw] = useState(false)
  const [restricted, setRestricted] = useState(false)
  return <ManageDialog title="Create a community" description="Start a new community on your Lemmy instance." action="Create community" onClose={onClose} submit={async () => {
    if (!title.trim()) throw new Error('Enter a display name.')
    const result = await client.createCommunity({ name, title: title.trim(), description: description.trim() || undefined, nsfw, posting_restricted_to_mods: restricted })
    void cache.invalidateQueries({ queryKey: scope })
    notify('Community created.')
    navigate(communityPath(displayActor(result.community_view.community)))
  }}>
    <label className="form-field"><span>Community handle</span><Input value={name} autoCapitalize="none" spellCheck={false} onChange={event => setName(event.target.value)} minLength={3} maxLength={50} pattern="[a-z0-9_]+" required /><small>Use lowercase letters, numbers, and underscores.</small></label>
    <label className="form-field"><span>Display name</span><Input value={title} onChange={event => setTitle(event.target.value)} maxLength={100} required /></label>
    <label className="form-field"><span>Description</span><Textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={10000} rows={4} /></label>
    <label className="check-field"><input type="checkbox" checked={nsfw} onChange={event => setNsfw(event.target.checked)} /> Mark this community as NSFW</label>
    <label className="check-field"><input type="checkbox" checked={restricted} onChange={event => setRestricted(event.target.checked)} /> Only moderators can create posts</label>
  </ManageDialog>
}

export function ProfileEditor({ person, onClose }: { person: Person; onClose: () => void }) {
  const { client, scope, cache, notify } = useApp()
  const [displayName, setName] = useState(person.display_name ?? '')
  const [bio, setBio] = useState(person.bio ?? '')
  const [avatar, setAvatar] = useState(person.avatar ?? '')
  const [banner, setBanner] = useState(person.banner ?? '')
  const [bot, setBot] = useState(Boolean(person.bot_account))
  return <ManageDialog title="Edit profile" description="Update how your account appears on Lemmy." action="Save profile" onClose={onClose} submit={async () => {
    if ([avatar, banner].some(url => url.trim() && !safeUrl(url))) throw new Error('Use an HTTP or HTTPS address for profile images.')
    await client.saveProfile({ display_name: displayName.trim(), bio, avatar: avatar.trim(), banner: banner.trim(), bot_account: bot })
    void cache.invalidateQueries({ queryKey: scope })
    notify('Profile updated.')
  }}>
    <label className="form-field"><span>Display name</span><Input value={displayName} onChange={event => setName(event.target.value)} maxLength={50} /></label>
    <label className="form-field"><span>Bio</span><Textarea value={bio} onChange={event => setBio(event.target.value)} maxLength={10000} rows={4} /></label>
    <label className="form-field"><span>Avatar URL</span><Input type="url" value={avatar} onChange={event => setAvatar(event.target.value)} /></label>
    <label className="form-field"><span>Banner URL</span><Input type="url" value={banner} onChange={event => setBanner(event.target.value)} /></label>
    <label className="check-field"><input type="checkbox" checked={bot} onChange={event => setBot(event.target.checked)} /> This account is a bot</label>
  </ManageDialog>
}
