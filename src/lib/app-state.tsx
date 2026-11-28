import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { actorName, DEFAULT_ORIGIN, instanceOrigin, LemmyClient } from '@/lib/lemmy'
import type { CommentView, Layout, Person, PostView, SearchType, Session, Theme } from '@/lib/types'
import { readLocal, writeLocal } from '@/lib/utils'

interface Preferences { theme: Theme; layout: Layout; showNsfw: boolean; showImages: boolean; showWelcome: boolean }
const defaults: Preferences = { theme: 'system', layout: 'card', showNsfw: false, showImages: true, showWelcome: true }
export type ModalName = 'login' | 'settings' | 'compose' | 'menu' | 'search'
type Notice = { message: string; kind: 'error' | 'success'; id: number }
type ModalState = { name: ModalName; community?: string; searchQuery?: string; searchType?: SearchType } | null

function useAppState() {
  const [initial] = useState(() => {
    let origin = DEFAULT_ORIGIN
    try { origin = instanceOrigin(readLocal('instance', DEFAULT_ORIGIN)) } catch { /* Use the default. */ }
    const sharedInstance = new URLSearchParams(window.location.search).get('instance')
    if (sharedInstance) {
      try { origin = instanceOrigin(sharedInstance) } catch { /* Use the browser's selected instance. */ }
    }
    const session = readLocal<Session | null>('session', null)
    return { origin, session: session?.origin === origin && typeof session.token === 'string' && session.person?.id ? session : null }
  })
  const [origin, setOrigin] = useState(initial.origin)
  const [session, setSession] = useState<Session | null>(initial.session)
  const [preferences, setPreferences] = useState(() => ({ ...defaults, ...readLocal('preferences', defaults) }))
  const [modal, setModal] = useState<ModalState>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [postUpdates, setPostUpdates] = useState<Record<number, PostView>>({})
  const [commentUpdates, setCommentUpdates] = useState<Record<number, CommentView>>({})
  const cache = useQueryClient()
  const client = useMemo(() => new LemmyClient(origin, session?.token), [origin, session?.token])
  const scope = useMemo(() => [origin, session?.person.id ?? 'guest'] as const, [origin, session?.person.id])
  const site = useQuery({ queryKey: [...scope, 'site'], queryFn: ({ signal }) => client.site(signal), staleTime: 120_000 })
  const unread = useQuery({
    queryKey: [...scope, 'unread'], queryFn: ({ signal }) => client.unread(signal),
    enabled: Boolean(session), refetchInterval: 60_000,
  })
  const unreadCount = unread.data ? unread.data.replies + unread.data.mentions + unread.data.private_messages : 0
  const person = site.data?.my_user?.local_user_view.person ?? session?.person

  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', preferences.theme === 'dark' || (preferences.theme === 'system' && media.matches))
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [preferences.theme])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function notify(message: string, kind: Notice['kind'] = 'success') {
    setNotice({ message, kind, id: Date.now() })
  }

  function fail(error: unknown) {
    notify(error instanceof Error ? error.message : 'Something went wrong. Try again.', 'error')
  }

  function updatePreferences(next: Partial<Preferences>) {
    setPreferences(previous => {
      const updated = { ...previous, ...next }
      writeLocal('preferences', updated)
      return updated
    })
  }

  function startSession(nextOrigin: string, nextSession: Session | null) {
    void cache.cancelQueries()
    cache.clear()
    setPostUpdates({})
    setCommentUpdates({})
    setOrigin(nextOrigin)
    setSession(nextSession)
    const url = new URL(window.location.href)
    if (url.searchParams.has('instance')) {
      url.searchParams.delete('instance')
      window.history.replaceState(window.history.state, '', url)
    }
    writeLocal('instance', nextOrigin)
    writeLocal('session', nextSession)
  }

  function requireAccount() {
    if (session) return true
    setModal({ name: 'login' })
    return false
  }

  function compose(community?: string) {
    setModal(session ? { name: 'compose', community } : { name: 'login' })
  }

  function displayActor(actor: Person) { return actorName(actor, origin) }

  return {
    origin, session, person, preferences, modal, setModal, notice, setNotice, client, scope, site, unreadCount, cache,
    notify, fail, updatePreferences, startSession, requireAccount, compose, displayActor,
    postUpdates, commentUpdates,
    updatePost: (view: PostView) => setPostUpdates(old => ({ ...old, [view.post.id]: view })),
    updateComment: (view: CommentView) => setCommentUpdates(old => ({ ...old, [view.comment.id]: view })),
  }
}

const AppContext = createContext<ReturnType<typeof useAppState> | null>(null)
export function AppProvider({ children }: { children: ReactNode }) {
  const value = useAppState()
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const state = useContext(AppContext)
  if (!state) throw new Error('Missing application provider.')
  return state
}
