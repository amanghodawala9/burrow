export function communityPath(name: string) { return '/c/' + encodeURIComponent(name) }
export function personPath(name: string) { return '/u/' + encodeURIComponent(name) }
export function postPath(id: number, commentId?: number) { return '/post/' + id + (commentId ? '?comment=' + commentId : '') }
export function searchPath(q: string, type = 'Posts') {
  const params = new URLSearchParams({ q, type })
  return '/search?' + params
}

const postSourceScroll = new Map<string, number>()

export function rememberPostSource(key: string) {
  postSourceScroll.set(key, window.scrollY)
}

export function getPostSourceScroll(key: string) {
  return postSourceScroll.get(key)
}
