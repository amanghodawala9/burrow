import { useState, type FormEvent } from 'react'
import { Check, Globe2, LoaderCircle, Moon, Rabbit, Sun } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { SideNavigation } from '@/components/shell'
import { PostEditor } from '@/components/post-editor'
import { SearchDialog } from '@/components/search-dialog'
import { ExternalLink, NativeSelect } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useApp } from '@/lib/app-state'
import { instanceOrigin, INSTANCES, LemmyClient } from '@/lib/lemmy'
import { hostname } from '@/lib/utils'
import type { Layout, Theme } from '@/lib/types'

function LoginDialog({ onClose }: { onClose: () => void }) {
  const { origin, startSession, notify } = useApp()
  const navigate = useNavigate()
  const [instance, setInstance] = useState(origin)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  let signup: string | undefined
  let reset: string | undefined
  try { const resolved = instanceOrigin(instance); signup = resolved + '/signup'; reset = resolved + '/password_reset' } catch { /* The input is incomplete. */ }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const previousOrigin = origin
    setBusy(true)
    setError('')
    try {
      const target = instanceOrigin(instance)
      const response = await new LemmyClient(target).login(username.trim(), password, code.trim() || undefined)
      if (!response.jwt) throw new Error('The instance did not issue a session. Check your account status with the instance.')
      const site = await new LemmyClient(target, response.jwt).site()
      const person = site.my_user?.local_user_view.person
      if (!person) throw new Error('The instance did not return your account profile.')
      startSession(target, { origin: target, token: response.jwt, person })
      onClose()
      if (previousOrigin !== target) navigate('/')
      notify('Signed in as ' + (person.display_name || person.name) + '.')
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not sign in.') }
    finally { setBusy(false) }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <DialogContent>
      <DialogHeader>
        <span className="dialog-brand"><Rabbit size={25} /></span>
        <DialogTitle>Sign in to Burrow</DialogTitle>
        <DialogDescription>Use your existing account on a Lemmy instance.</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="dialog-form">
        <label className="form-field"><span>Instance</span><Input value={instance} onChange={event => setInstance(event.target.value)} placeholder="lemmy.world" autoCapitalize="none" spellCheck={false} required /></label>
        <label className="form-field"><span>Username or email</span><Input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" autoCapitalize="none" required /></label>
        <label className="form-field"><span>Password</span><Input value={password} onChange={event => setPassword(event.target.value)} type="password" autoComplete="current-password" required /></label>
        <label className="form-field"><span>Two-factor code <small>if enabled</small></span><Input value={code} onChange={event => setCode(event.target.value)} autoComplete="one-time-code" inputMode="numeric" /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <Button className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Sign in</Button>
        <div className="login-links"><ExternalLink href={signup}>Create an account</ExternalLink><ExternalLink href={reset}>Forgot password?</ExternalLink></div>
      </form>
    </DialogContent>
  </Dialog>
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { origin, preferences, updatePreferences, startSession, notify } = useApp()
  const navigate = useNavigate()
  const [value, setValue] = useState(origin)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function connect(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const next = instanceOrigin(value)
      if (next !== origin) {
        await new LemmyClient(next).site()
        startSession(next, null)
        navigate('/')
        notify('Connected to ' + hostname(next) + '.')
      }
      onClose()
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not connect to this instance.') }
    finally { setBusy(false) }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}>
    <DialogContent>
      <DialogHeader><DialogTitle>Settings</DialogTitle><DialogDescription>Set your instance and browser preferences.</DialogDescription></DialogHeader>
      <form onSubmit={connect} className="dialog-form">
        <div className="settings-group">
          <label className="form-field"><span>Browse from</span><span className="field-with-icon"><Globe2 size={16} /><Input value={value} onChange={event => setValue(event.target.value)} placeholder="lemmy.world" spellCheck={false} required /></span></label>
          <div className="instance-presets">{INSTANCES.map(item => <Button type="button" key={item} variant={value === item ? 'secondary' : 'outline'} size="sm" onClick={() => setValue(item)}>{value === item && <Check />}{hostname(item)}</Button>)}</div>
        </div>
        <div className="settings-group">
          <div className="settings-row"><span>{preferences.theme === 'dark' ? <Moon size={17} /> : <Sun size={17} />} Appearance</span><NativeSelect label="Appearance" value={preferences.theme} onChange={theme => updatePreferences({ theme: theme as Theme })} options={[[ 'system', 'System' ], [ 'light', 'Light' ], [ 'dark', 'Dark' ]]} /></div>
          <div className="settings-row"><span>Feed layout</span><NativeSelect label="Feed layout" value={preferences.layout} onChange={layout => updatePreferences({ layout: layout as Layout })} options={[[ 'card', 'Cards' ], [ 'compact', 'Compact' ]]} /></div>
          <label className="check-field"><input type="checkbox" checked={preferences.showImages} onChange={event => updatePreferences({ showImages: event.target.checked })} /> Show images and videos</label>
          <label className="check-field"><input type="checkbox" checked={preferences.showNsfw} onChange={event => updatePreferences({ showNsfw: event.target.checked })} /> Include NSFW posts and communities</label>
          <label className="check-field"><input type="checkbox" checked={preferences.showWelcome} onChange={event => updatePreferences({ showWelcome: event.target.checked })} /> Show the welcome card</label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <DialogFooter><Button disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{value.trim() === origin ? 'Done' : 'Connect'}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function AppDialogs() {
  const { modal, setModal } = useApp()
  const close = () => setModal(null)
  if (modal?.name === 'login') return <LoginDialog onClose={close} />
  if (modal?.name === 'settings') return <SettingsDialog onClose={close} />
  if (modal?.name === 'compose') return <PostEditor community={modal.community} onClose={close} />
  if (modal?.name === 'search') return <SearchDialog initialQuery={modal.searchQuery} initialType={modal.searchType} onClose={close} />
  if (modal?.name === 'menu') return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent className="mobile-menu-dialog"><DialogHeader><DialogTitle>Burrow</DialogTitle><DialogDescription className="sr-only">Navigation and settings</DialogDescription></DialogHeader><SideNavigation close={close} /></DialogContent>
  </Dialog>
  return null
}
