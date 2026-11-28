import { hostname, safeUrl } from '@/lib/utils'
import type {
  CommentSort, CommentView, CommunityResponse, CommunityView, FeedType, MessageView, Notification,
  Person, PostFields, PostPage, PostResponse, PostSort, PostView, ProfileResponse, SearchResponse, SearchType,
  SiteResponse, UnreadCounts,
} from '@/lib/types'

export const DEFAULT_ORIGIN = 'https://lemmy.world'
export const INSTANCES = ['https://lemmy.world', 'https://lemmy.zip', 'https://lemmy.ml', 'https://programming.dev', 'https://discuss.tchncs.de']

export function instanceOrigin(value: string) {
  const input = value.trim()
  if (!input) throw new Error('Enter a Lemmy instance, such as lemmy.world.')
  try {
    const url = new URL(input.includes('://') ? input : 'https://' + input)
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || (url.protocol !== 'https:' && !(isLocal && url.protocol === 'http:'))) throw new Error()
    return url.origin
  } catch {
    throw new Error('Enter an HTTPS instance address without a path, such as https://lemmy.world.')
  }
}

export function actorName(actor: { name: string; actor_id?: string; ap_id?: string }, origin: string) {
  const host = hostname(actor.actor_id ?? actor.ap_id)
  return host && host !== hostname(origin) ? actor.name + '@' + host : actor.name
}

export class LemmyError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.name = 'LemmyError'
    this.status = status
  }
}

const errors: Record<string, string> = {
  incorrect_login: 'The username, email, or password is incorrect.',
  missing_totp_token: 'Enter the code from your authenticator.',
  incorrect_totp_token: 'The authenticator code is incorrect.',
  not_logged_in: 'Your session expired. Sign in again to continue.',
  couldnt_find_post: 'This post is unavailable on this instance.',
  couldnt_find_community: 'This community is unavailable on this instance.',
  couldnt_find_person: 'This user is unavailable on this instance.',
  rate_limit_error: 'The instance is receiving too many requests. Try again in a moment.',
  instance_is_private: 'This instance requires an account to browse.',
  couldnt_resolve_object: 'This instance could not find that federated address.',
  community_has_no_followers: 'This community has no subscribers on the selected instance yet.',
  downvotes_disabled: 'The instance has disabled downvotes.',
}

type Params = Record<string, string | number | boolean | undefined>
type Options = { query?: Params; body?: object; method?: 'POST' | 'PUT'; signal?: AbortSignal }

export class LemmyClient {
  constructor(readonly origin: string, private readonly token?: string) {}

  private async request<T>(path: string, { query, body, method, signal }: Options = {}): Promise<T> {
    const url = new URL('/api/v3/' + path, this.origin)
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value))
    }

    const headers = new Headers({ Accept: 'application/json' })
    if (this.token) headers.set('Authorization', 'Bearer ' + this.token)
    if (body) headers.set('Content-Type', 'application/json')
    const timeout = AbortSignal.timeout(15000)
    let response: Response
    try {
      response = await fetch(url, {
        method: method ?? (body ? 'POST' : 'GET'),
        body: body ? JSON.stringify(body) : undefined,
        headers,
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      })
    } catch (error) {
      if (signal?.aborted) throw error
      if (timeout.aborted) throw new LemmyError('The instance took too long to respond. Try again.')
      throw new LemmyError('Could not reach ' + hostname(this.origin) + ' from this browser. Check the address or try another instance.')
    }

    const payload = await response.json().catch(() => undefined)
    if (!response.ok || typeof payload?.error === 'string') {
      const code = typeof payload?.error === 'string' ? payload.error : ''
      const message = this.token && response.status === 401 && (!code || code === 'incorrect_login')
        ? errors.not_logged_in
        : errors[code] ?? (response.status === 429 ? errors.rate_limit_error : code ? code.replaceAll('_', ' ') : 'The instance returned an error (' + response.status + ').')
      throw new LemmyError(message, response.status)
    }
    if (!payload || typeof payload !== 'object') throw new LemmyError('This address did not return a Lemmy API response.')
    return payload as T
  }

  async site(signal?: AbortSignal) {
    const site = await this.request<SiteResponse>('site', { signal })
    if (!site.site_view?.site?.name) throw new LemmyError('This address did not return a Lemmy site.')
    return site
  }
  login(username_or_email: string, password: string, totp_2fa_token?: string) {
    return this.request<{ jwt?: string; verify_email_sent?: boolean; registration_created?: boolean }>('user/login', { body: { username_or_email, password, totp_2fa_token } })
  }
  posts(query: { type_: FeedType; sort: PostSort; page_cursor?: string; page?: number; community_id?: number; community_name?: string; saved_only?: boolean; show_nsfw?: boolean }, signal?: AbortSignal) {
    return this.request<PostPage>('post/list', { query: { limit: 16, ...query }, signal })
  }
  post(id: number, signal?: AbortSignal) { return this.request<PostResponse>('post', { query: { id }, signal }) }
  markPostRead(post_id: number) { return this.request('post/mark_as_read', { body: { post_ids: [post_id], read: true } }) }
  communities(type_: FeedType, sort: PostSort, page: number, show_nsfw: boolean, signal?: AbortSignal, limit = 24) {
    return this.request<{ communities: CommunityView[] }>('community/list', { query: { type_, sort, page, limit, show_nsfw }, signal })
  }
  community(name: string, signal?: AbortSignal) {
    return this.request<CommunityResponse>('community', { query: { name }, signal })
  }
  createCommunity(fields: { name: string; title: string; description?: string; nsfw: boolean; posting_restricted_to_mods: boolean }) {
    return this.request<CommunityResponse>('community', { body: fields })
  }
  search(q: string, type_: SearchType, sort: PostSort, page: number, signal?: AbortSignal) {
    return this.request<SearchResponse>('search', { query: { q, type_, sort, page, limit: 20, listing_type: 'All' }, signal })
  }
  resolve(q: string, signal?: AbortSignal) {
    return this.request<{ post?: PostView; comment?: CommentView; community?: CommunityView; person?: { person: Person } }>('resolve_object', { query: { q }, signal })
  }
  profile(username: string, sort: PostSort, page: number, signal?: AbortSignal) {
    return this.request<ProfileResponse>('user', { query: { username, sort, page, limit: 20 }, signal })
  }
  comments(post_id: number, sort: CommentSort, signal?: AbortSignal, parent_id?: number, page = 1) {
    return this.request<{ comments: CommentView[] }>('comment/list', { query: { post_id, sort, type_: 'All', max_depth: 8, limit: 50, parent_id, page }, signal })
  }
  commentsUnthreaded(post_id: number, sort: CommentSort, page: number) {
    return this.request<{ comments: CommentView[] }>('comment/list', { query: { post_id, sort, type_: 'All', limit: 50, page } })
  }
  createPost(community_id: number, fields: PostFields) {
    return this.request<{ post_view: PostView }>('post', { body: { community_id, ...fields } })
  }
  editPost(post_id: number, fields: PostFields) {
    return this.request<{ post_view: PostView }>('post', { method: 'PUT', body: { post_id, ...fields } })
  }
  deletePost(post_id: number, deleted: boolean) {
    return this.request<{ post_view: PostView }>('post/delete', { body: { post_id, deleted } })
  }
  votePost(post_id: number, score: number) {
    return this.request<{ post_view: PostView }>('post/like', { body: { post_id, score } })
  }
  savePost(post_id: number, save: boolean) {
    return this.request<{ post_view: PostView }>('post/save', { method: 'PUT', body: { post_id, save } })
  }
  reportPost(post_id: number, reason: string) {
    return this.request('post/report', { body: { post_id, reason } })
  }
  createComment(post_id: number, content: string, parent_id?: number) {
    return this.request<{ comment_view: CommentView }>('comment', { body: { post_id, content, parent_id } })
  }
  editComment(comment_id: number, content: string) {
    return this.request<{ comment_view: CommentView }>('comment', { method: 'PUT', body: { comment_id, content } })
  }
  deleteComment(comment_id: number, deleted: boolean) {
    return this.request<{ comment_view: CommentView }>('comment/delete', { body: { comment_id, deleted } })
  }
  voteComment(comment_id: number, score: number) {
    return this.request<{ comment_view: CommentView }>('comment/like', { body: { comment_id, score } })
  }
  saveComment(comment_id: number, save: boolean) {
    return this.request<{ comment_view: CommentView }>('comment/save', { method: 'PUT', body: { comment_id, save } })
  }
  savedComments(page: number, signal?: AbortSignal) {
    return this.request<{ comments: CommentView[] }>('comment/list', { query: { page, limit: 20, sort: 'New', saved_only: true }, signal })
  }
  reportComment(comment_id: number, reason: string) {
    return this.request('comment/report', { body: { comment_id, reason } })
  }
  follow(community_id: number, follow: boolean) {
    return this.request<CommunityResponse>('community/follow', { body: { community_id, follow } })
  }
  blockCommunity(community_id: number, block: boolean) {
    return this.request<CommunityResponse>('community/block', { body: { community_id, block } })
  }
  blockUser(person_id: number, block: boolean) {
    return this.request<{ person_view: { person: Person }; blocked: boolean }>('user/block', { body: { person_id, block } })
  }
  saveProfile(fields: { display_name: string; bio: string; avatar: string; banner: string; bot_account: boolean }) {
    return this.request('user/save_user_settings', { method: 'PUT', body: fields })
  }
  replies(unread_only: boolean, page: number, signal?: AbortSignal) {
    return this.request<{ replies: Notification[] }>('user/replies', { query: { unread_only, page, sort: 'New', limit: 20 }, signal })
  }
  mentions(unread_only: boolean, page: number, signal?: AbortSignal) {
    return this.request<{ mentions: Notification[] }>('user/mention', { query: { unread_only, page, sort: 'New', limit: 20 }, signal })
  }
  messages(unread_only: boolean, page: number, signal?: AbortSignal) {
    return this.request<{ private_messages: MessageView[] }>('private_message/list', { query: { unread_only, page, limit: 20 }, signal })
  }
  unread(signal?: AbortSignal) { return this.request<UnreadCounts>('user/unread_count', { signal }) }
  readNotification(kind: 'reply' | 'mention' | 'message', id: number, read: boolean) {
    if (kind === 'reply') return this.request('comment/mark_as_read', { body: { comment_reply_id: id, read } })
    if (kind === 'mention') return this.request('user/mention/mark_as_read', { body: { person_mention_id: id, read } })
    return this.request('private_message/mark_as_read', { body: { private_message_id: id, read } })
  }
  readAll() { return this.request('user/mark_all_as_read', { body: {} }) }
  sendMessage(recipient_id: number, content: string) {
    return this.request<{ private_message_view: MessageView }>('private_message', { body: { recipient_id, content } })
  }
  async uploadImage(file: File) {
    if (!this.token) throw new LemmyError('Sign in to upload an image.')
    const body = new FormData()
    body.append('images[]', file)
    let response: Response
    try {
      response = await fetch(this.origin + '/pictrs/image', {
        method: 'POST', body, headers: { Authorization: 'Bearer ' + this.token, Accept: 'application/json' },
        credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45_000),
      })
    } catch {
      throw new LemmyError('Could not upload the image to ' + hostname(this.origin) + '.')
    }
    const result = await response.json().catch(() => undefined)
    if (!response.ok) throw new LemmyError('This instance rejected the image upload (' + response.status + ').', response.status)
    const url = safeUrl(result?.url) ?? (typeof result?.files?.[0]?.file === 'string'
      ? this.origin + '/pictrs/image/' + encodeURIComponent(result.files[0].file) : undefined)
    if (!url) throw new LemmyError('The instance did not return an image URL.')
    return url
  }
  logout() { return this.request('user/logout', { body: {} }) }
}
