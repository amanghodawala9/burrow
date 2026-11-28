export function communityPath(name: string) { return '/c/' + encodeURIComponent(name) }
export function personPath(name: string) { return '/u/' + encodeURIComponent(name) }
export function postPath(id: number, commentId?: number) { return '/post/' + id + (commentId ? '?comment=' + commentId : '') }
export const searchCategories = [
  ['Posts', 'posts', 'Posts'],
  ['Communities', 'communities', 'Communities'],
  ['Comments', 'comments', 'Comments'],
  ['Users', 'users', 'People'],
] as const

export function searchPath(q: string, type = 'Posts') {
  const params = new URLSearchParams({ q, type })
  return '/search?' + params
}
