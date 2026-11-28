import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Command } from 'cmdk'
import { ChevronRight, Compass, FileText, LoaderCircle, MessageCircle, Search } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Avatar } from '@/components/shared'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useApp } from '@/lib/app-state'
import { rememberPostSource } from '@/lib/post-scroll'
import { communityPath, personPath, postPath, searchCategories, searchPath } from '@/lib/routes'
import type { SearchResponse, SearchType } from '@/lib/types'
import { useTrendingCommunities } from '@/lib/use-trending-communities'
import { hostname } from '@/lib/utils'

type Result = { path: string; title: string; detail: string; image?: string }

export function SearchDialog({ initialQuery, initialType, onClose }: {
  initialQuery?: string; initialType?: SearchType; onClose: () => void
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const { client, origin, scope, displayActor, preferences } = useApp()
  const currentSearch = new URLSearchParams(location.pathname === '/search' ? location.search : '')
  const [term, setTerm] = useState(initialQuery ?? currentSearch.get('q') ?? '')
  const [type, setType] = useState<SearchType>(initialType ?? searchCategories.find(([id]) => id === currentSearch.get('type'))?.[0] ?? 'Posts')
  const [selected, setSelected] = useState(term.trim() ? 'all-results' : '')
  const clean = term.trim()
  const [debounced, setDebounced] = useState(clean)
  const category = searchCategories.find(([id]) => id === type)?.[2] ?? 'Posts'

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(clean), 250)
    return () => window.clearTimeout(timer)
  }, [clean])

  const settled = clean === debounced
  const preview = useQuery({
    queryKey: [...scope, 'search-preview', debounced, type],
    queryFn: ({ signal }) => client.search(debounced, type, 'TopAll', 1, signal),
    enabled: settled && clean.length >= 2,
  })
  const trending = useTrendingCommunities(!clean)

  function includePost(post: { nsfw?: boolean }, community: { nsfw?: boolean }) {
    return preferences.showNsfw || !post.nsfw && !community.nsfw
  }

  function communityResults(views: SearchResponse['communities']): Result[] {
    return views.filter(({ community }) => preferences.showNsfw || !community.nsfw).slice(0, 5).map(({ community }) => ({
      path: communityPath(displayActor(community)), title: community.title || community.name,
      detail: '!' + displayActor(community), image: community.nsfw ? undefined : community.icon,
    }))
  }

  function searchResults(data: SearchResponse): Result[] {
    switch (type) {
      case 'Posts': return data.posts.filter(view => includePost(view.post, view.community)).slice(0, 5).map(({ post, community }) => ({
        path: postPath(post.id), title: post.name, detail: community.title || community.name,
      }))
      case 'Communities': return communityResults(data.communities)
      case 'Comments': return data.comments.filter(view => includePost(view.post, view.community)).slice(0, 5).map(({ comment, post }) => ({
        path: postPath(post.id, comment.id), title: comment.content, detail: post.name,
      }))
      case 'Users': return data.users.slice(0, 5).map(({ person }) => ({
        path: personPath(displayActor(person)), title: person.display_name || person.name, detail: 'u/' + displayActor(person), image: person.avatar,
      }))
    }
  }

  function go(path: string) {
    if (path.startsWith('/post/')) {
      rememberPostSource(location)
      void navigate(path, { state: { postSource: location.pathname } })
    } else {
      void navigate(path)
    }
    onClose()
  }

  const data = settled ? preview.data : undefined
  const results = clean ? data ? searchResults(data) : [] : communityResults(trending.data?.communities ?? [])
  const loading = clean ? clean.length >= 2 && (!settled || preview.isPending) : trending.isPending
  const Icon = !clean || type === 'Communities' ? Compass : type === 'Comments' ? MessageCircle : FileText

  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent className="search-dialog">
      <DialogHeader>
        <DialogTitle>Search the fediverse</DialogTitle>
        <DialogDescription>Search on {hostname(origin)}</DialogDescription>
      </DialogHeader>
      <Command className="search-command" label="Search Lemmy" shouldFilter={false} value={selected} onValueChange={setSelected}>
        <div className="command-field"><Search size={19} aria-hidden="true" />
          <Command.Input value={term} placeholder="Posts, communities, and more…" onValueChange={value => {
            setTerm(value)
            setSelected(value.trim() ? 'all-results' : '')
          }} />
        </div>
        <div className="search-categories" role="group" aria-label="Search category">
          {searchCategories.map(([id, , label]) => <button key={id} type="button" aria-pressed={type === id} onClick={() => {
            setType(id)
            setSelected(clean ? 'all-results' : '')
          }}>{label}</button>)}
        </div>
        <Command.List className="command-results" label="Search results">
          {clean && <Command.Item className="command-result command-view-all" value="all-results" onSelect={() => go(searchPath(clean, type))}>
            <span className="command-result-icon"><Search size={17} /></span>
            <span className="command-result-copy"><strong>Search all {category.toLowerCase()}</strong><small>Results for “{clean}”</small></span>
            <ChevronRight size={16} className="command-result-chevron" aria-hidden="true" />
          </Command.Item>}
          {results.length > 0 && <Command.Group heading={clean ? 'Matching ' + category.toLowerCase() : 'Popular communities'}>
            {results.map(item => <Command.Item className="command-result" value={item.path} key={item.path} onSelect={() => go(item.path)}>
              {item.image ? <Avatar url={item.image} name={item.title} /> : <span className="command-result-icon"><Icon size={17} /></span>}
              <span className="command-result-copy"><strong>{item.title}</strong><small>{item.detail}</small></span>
              <ChevronRight size={16} className="command-result-chevron" aria-hidden="true" />
            </Command.Item>)}
          </Command.Group>}
          {loading && <p className="command-status" role="status"><LoaderCircle size={16} className="animate-spin" />{clean ? 'Looking for matches…' : 'Loading communities…'}</p>}
          {!loading && !clean && !results.length && <p className="command-status">Type a keyword to find posts or communities.</p>}
          {!loading && clean.length === 1 && <p className="command-status">Type at least two characters for previews.</p>}
          {!loading && clean.length >= 2 && !results.length && <p className="command-status" role="status">
            {preview.isError ? 'Previews are unavailable. You can still open the full results.' : 'No matching previews.'}
          </p>}
        </Command.List>
        <div className="command-footer"><span><kbd>↑</kbd><kbd>↓</kbd> Select</span><span><kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></div>
      </Command>
    </DialogContent>
  </Dialog>
}
