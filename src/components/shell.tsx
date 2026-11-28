import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bell, Bookmark, Compass, ExternalLink as ExternalIcon, Globe2, House, LogOut, Menu, Plus,
  Rabbit, Search, Settings2, TrendingUp, UsersRound, UserRound,
} from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { Avatar, ExternalLink, NoticeView } from '@/components/shared'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { WelcomeCard } from '@/components/welcome-card'
import { useApp } from '@/lib/app-state'
import { actorName } from '@/lib/lemmy'
import { communityPath, getPostSourceScroll, personPath, searchPath } from '@/lib/routes'
import { cn, compact, hostname } from '@/lib/utils'

const navigation = [
  { path: '/', label: 'Home', icon: House },
  { path: '/communities', label: 'Communities', icon: Compass },
  { path: '/subscribed', label: 'Subscriptions', icon: UsersRound },
  { path: '/saved', label: 'Saved', icon: Bookmark },
  { path: '/inbox', label: 'Inbox', icon: Bell },
] as const

function Brand() {
  return <Link to="/" className="brand" aria-label="Burrow home">
    <span className="brand-mark"><Rabbit size={23} strokeWidth={1.9} /></span><span>Burrow</span>
  </Link>
}

function Header() {
  const { person, session, origin, setModal, compose, startSession, client, notify, unreadCount } = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setSearch(location.pathname === '/search' ? new URLSearchParams(location.search).get('q') ?? '' : '')
  }, [location.pathname, location.search])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const isTyping = Boolean(target?.closest('input, textarea, select, [contenteditable]'))
      if (!isTyping && !event.altKey && !event.metaKey && !event.ctrlKey && event.key === '/' && input.current?.getClientRects().length) {
        event.preventDefault()
        input.current.focus()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (search.trim()) {
      navigate(searchPath(search.trim()))
      input.current?.blur()
    }
  }

  function logOut() {
    void client.logout().catch(() => undefined)
    startSession(origin, null)
    notify('Signed out of Burrow.')
    navigate('/')
  }

  return <header className="topbar">
    <div className="topbar-inner">
      <div className="topbar-brand"><Button variant="ghost" size="icon" className="mobile-menu-button" aria-label="Open menu" onClick={() => setModal({ name: 'menu' })}><Menu /></Button><Brand /></div>
      <form className="top-search" role="search" onSubmit={submit}>
        <Search size={17} aria-hidden />
        <Input ref={input} aria-label="Search Lemmy" placeholder="Search posts and communities…" value={search} onChange={event => setSearch(event.target.value)} />
        <kbd aria-hidden>/</kbd>
      </form>
      <div className="header-actions">
        <Button variant="ghost" size="icon" asChild className="mobile-search"><Link to="/search" aria-label="Search"><Search /></Link></Button>
        <Button className="header-post" onClick={() => compose()}><Plus /> Create post</Button>
        {session && person ? <>
          <Button variant="ghost" size="icon" asChild className="header-bell"><Link to="/inbox" aria-label={unreadCount ? 'Inbox, ' + unreadCount + ' unread' : 'Inbox'}><Bell />{unreadCount > 0 && <i />}</Link></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Account menu"><Avatar url={person.avatar} name={person.name} /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <div className="account-menu-label"><strong>{person.display_name || person.name}</strong><span>@{hostname(origin)}</span></div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link to={personPath(person.name)}><UserRound /> View profile</Link></DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setModal({ name: 'settings' })}><Settings2 /> Settings</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={logOut}><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </> : <Button variant="outline" className="sign-in" onClick={() => setModal({ name: 'login' })}>Sign in</Button>}
      </div>
    </div>
  </header>
}

export function SideNavigation({ close }: { close?: () => void }) {
  const { origin, site, setModal, unreadCount, compose } = useApp()
  const follows = site.data?.my_user?.follows ?? []
  return <>
    <nav className="side-navigation" aria-label="Main navigation">
      <div className="nav-group">
        <p className="nav-heading">Explore</p>
        {navigation.slice(0, 3).map(({ path, label, icon: Icon }) => <NavLink end={path === '/'} key={path} to={path} onClick={close}>
          <Icon size={19} /><span>{label}</span>
        </NavLink>)}
      </div>
      <div className="nav-group">
        <p className="nav-heading">Your library</p>
        {navigation.slice(3).map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} onClick={close}>
          <Icon size={19} /><span>{label}</span>{path === '/inbox' && unreadCount > 0 && <b>{compact(unreadCount)}</b>}
        </NavLink>)}
      </div>
    </nav>
    {follows.length > 0 && <>
      <div className="side-divider" /><p className="nav-heading">Following</p>
      <nav className="side-navigation followed-navigation" aria-label="Followed communities">
        {follows.slice(0, 7).map(({ community }) => <NavLink key={community.id} to={communityPath(actorName(community, origin))} onClick={close}>
          <Avatar url={community.nsfw ? undefined : community.icon} name={community.name} /><span>{community.title || community.name}</span>
        </NavLink>)}
      </nav>
    </>}
    <div className="sidebar-footer">
      <p className="nav-heading">Connection</p>
      <button className="instance-tile" aria-label={'Instance settings for ' + hostname(origin)} onClick={() => setModal({ name: 'settings' })}>
        <span className="instance-icon"><Globe2 size={18} /></span>
        <span><strong>{hostname(origin)}</strong><small><i className={cn('connection-dot', site.isError && 'connection-error', site.isPending && 'connection-pending')}/>{site.isError ? 'Unavailable' : site.isPending ? 'Connecting' : 'Connected'}</small></span>
        <Settings2 className="instance-control" size={16} />
      </button>
      {close && <button className="side-settings" onClick={() => { close(); compose() }}><Plus size={19} /> Create post</button>}
      <button className="side-settings" onClick={() => setModal({ name: 'settings' })}><Settings2 size={19} /> Settings</button>
    </div>
  </>
}

export function RightRail() {
  const { origin, client, scope, preferences } = useApp()
  const { pathname } = useLocation()
  const trending = useQuery({
    queryKey: [...scope, 'trending', preferences.showNsfw],
    queryFn: ({ signal }) => client.communities('All', 'TopWeek', 1, preferences.showNsfw, signal, 7),
    staleTime: 120_000,
  })
  const communities = (trending.data?.communities ?? []).filter(view => preferences.showNsfw || !view.community.nsfw).slice(0, 5)
  return <aside className="right-rail" aria-label="Community discovery">
    <Card className="rail-card trending-card">
      <div className="rail-heading">
        <span className="rail-heading-icon"><TrendingUp size={18} /></span>
        <div><h2>Trending communities</h2><p>Most active this week</p></div>
      </div>
      <div className="trending-list">
        {communities.map(({ community, counts }) => <Link className="trending-row" key={community.id} to={communityPath(actorName(community, origin))}>
          <Avatar url={community.nsfw ? undefined : community.icon} name={community.name} />
          <span className="trending-name"><strong>{community.title || community.name}</strong><small>!{actorName(community, origin)}</small></span>
          {typeof counts?.subscribers === 'number' && <span className="trending-count" title={counts.subscribers.toLocaleString() + ' subscribers'}><UsersRound size={13} />{compact(counts.subscribers)}</span>}
        </Link>)}
        {trending.isPending && [0, 1, 2, 3, 4].map(item => <div className="trending-row trending-placeholder" key={item}><i /><span /></div>)}
        {!trending.isPending && !communities.length && <p className="rail-empty">No trending communities to show.</p>}
      </div>
      <Button asChild variant="ghost" className="rail-link"><Link to="/communities">Browse all communities</Link></Button>
    </Card>
    {pathname === '/' && <WelcomeCard className="welcome-rail" />}
    <footer className="rail-footer">
      <ExternalLink href="https://join-lemmy.org/">About Lemmy <ExternalIcon size={11} /></ExternalLink>
      <ExternalLink href={origin}>Instance home <ExternalIcon size={11} /></ExternalLink>
    </footer>
  </aside>
}

function MobileNavigation() {
  const { unreadCount } = useApp()
  const paths = ['/', '/communities', '/saved', '/inbox']
  return <nav className="mobile-navigation" aria-label="Mobile navigation">
    {navigation.filter(item => paths.includes(item.path)).map(({ path, label, icon: Icon }) => <NavLink end={path === '/'} key={path} to={path}>
      <span><Icon size={20} />{path === '/inbox' && unreadCount > 0 && <i />}</span><small>{label === 'Communities' ? 'Explore' : label}</small>
    </NavLink>)}
  </nav>
}

export function Shell({ children }: { children: ReactNode }) {
  const { notice, setNotice } = useApp()
  const { key, pathname } = useLocation()
  const navigationType = useNavigationType()
  const previousPathname = useRef<string>(undefined)
  useLayoutEffect(() => {
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname
    window.scrollTo(0, navigationType === 'POP' ? getPostSourceScroll(key) ?? 0 : 0)
  }, [key, navigationType, pathname])
  return <>
    <a className="skip-link" href="#main-content" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
    <Header />
    <div className="app-layout">
      <aside className="left-rail"><SideNavigation /></aside>
      <main className="main-content" id="main-content" tabIndex={-1}>{children}</main>
      <RightRail />
    </div>
    <MobileNavigation />
    {notice && <NoticeView key={notice.id} message={notice.message} kind={notice.kind} close={() => setNotice(null)} />}
  </>
}
