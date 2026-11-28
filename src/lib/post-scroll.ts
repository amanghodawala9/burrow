type HistoryEntry = { key: string; pathname: string; search: string }

type PostPosition = {
  path: string
  href: string
  offset: number
  top: number
  pages: number
}

const positions = new Map<string, PostPosition>()
const storageKey = (key: string) => 'burrow:post-position:' + key

export function rememberPostSource(entry: HistoryEntry, link?: HTMLAnchorElement) {
  const card = link?.closest('article') ?? link
  const listing = link?.closest<HTMLElement>('[data-feed-pages]') ?? document.querySelector<HTMLElement>('main [data-feed-pages]')
  const position = {
    path: entry.pathname + entry.search,
    href: link?.getAttribute('href') ?? '',
    offset: card?.getBoundingClientRect().top ?? 0,
    top: window.scrollY,
    pages: Number(listing?.dataset.feedPages) || 1,
  }
  positions.set(entry.key, position)
  try {
    sessionStorage.setItem(storageKey(entry.key), JSON.stringify(position))
  } catch {
    // The open tab can still return to the post with its in-memory position.
  }
}

export function getPostSourcePosition(entry: HistoryEntry) {
  const path = entry.pathname + entry.search
  const cached = positions.get(entry.key)
  if (cached?.path === path) return cached
  try {
    const position: PostPosition | null = JSON.parse(sessionStorage.getItem(storageKey(entry.key)) ?? 'null')
    if (position?.path === path && typeof position.href === 'string' &&
        Number.isFinite(position.offset) && Number.isFinite(position.top) &&
        Number.isInteger(position.pages) && position.pages > 0) {
      positions.set(entry.key, position)
      return position
    }
  } catch {
    // A missing or unavailable position falls back to normal navigation.
  }
}

export function restorePostSource(main: HTMLElement, position: PostPosition) {
  function restore() {
    if (main.querySelector('[aria-busy="true"]')) return false
    const link = Array.from(main.querySelectorAll<HTMLAnchorElement>('a[data-post-link]'))
      .find(element => element.getAttribute('href') === position.href)
    const card = link?.closest('article') ?? link
    window.scrollTo(0, card ? window.scrollY + card.getBoundingClientRect().top - position.offset : position.top)
    return true
  }

  if (restore()) return
  const observer = new MutationObserver(() => { if (restore()) stop() })
  const interactions = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const
  function stop() {
    observer.disconnect()
    for (const event of interactions) window.removeEventListener(event, stop)
  }
  observer.observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy'] })
  for (const event of interactions) window.addEventListener(event, stop, { passive: true })
  return stop
}
