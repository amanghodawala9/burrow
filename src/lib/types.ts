export type FeedType = 'All' | 'Local' | 'Subscribed'
export type PostSort = 'Active' | 'Hot' | 'New' | 'TopDay' | 'TopWeek' | 'TopMonth' | 'TopAll' | 'MostComments' | 'NewComments' | 'Scaled'
export type CommentSort = 'Hot' | 'Top' | 'New' | 'Old' | 'Controversial'
export type Subscription = 'Subscribed' | 'NotSubscribed' | 'Pending' | 'ApprovalRequired'
export type SearchType = 'Posts' | 'Comments' | 'Communities' | 'Users'
export type Theme = 'light' | 'dark' | 'system'
export type Layout = 'card' | 'compact'
export interface Session { origin: string; token: string; person: Person }
export interface Person {
  id: number
  name: string
  display_name?: string
  actor_id?: string
  ap_id?: string
  avatar?: string
  bio?: string
  banner?: string
  published?: string
  local?: boolean
  bot_account?: boolean
  deleted?: boolean
}
export interface Community {
  id: number
  name: string
  title: string
  actor_id?: string
  ap_id?: string
  icon?: string
  banner?: string
  description?: string
  nsfw?: boolean
  removed?: boolean
  deleted?: boolean
  posting_restricted_to_mods?: boolean
}
export interface CommunityView {
  community: Community
  subscribed?: Subscription
  blocked?: boolean
  counts?: { subscribers?: number; posts?: number; comments?: number; users_active_day?: number }
}
export interface Post {
  id: number
  name: string
  body?: string
  url?: string
  alt_text?: string
  thumbnail_url?: string
  url_content_type?: string
  embed_title?: string
  embed_description?: string
  ap_id?: string
  published: string
  updated?: string
  nsfw?: boolean
  locked?: boolean
  removed?: boolean
  deleted?: boolean
  featured_community?: boolean
  featured_local?: boolean
  language_id?: number
}
export interface PostView {
  post: Post
  creator: Person
  community: Community
  counts: { score: number; comments: number; upvotes?: number; downvotes?: number }
  my_vote?: number
  saved?: boolean
  read?: boolean
  hidden?: boolean
}
export interface Comment {
  id: number
  post_id: number
  content: string
  published: string
  updated?: string
  path: string
  ap_id?: string
  removed?: boolean
  deleted?: boolean
  language_id?: number
}
export interface CommentView {
  comment: Comment
  creator: Person
  post: Post
  community: Community
  counts: { score: number; child_count?: number }
  my_vote?: number
  saved?: boolean
}
export interface SiteResponse {
  version: string
  site_view: {
    site: { name: string; description?: string; sidebar?: string; icon?: string }
    counts?: { users?: number; posts?: number; comments?: number; communities?: number }
    local_site?: { enable_downvotes?: boolean; private_instance?: boolean; community_creation_admin_only?: boolean }
  }
  my_user?: {
    local_user_view: { person: Person; local_user?: { admin?: boolean } }
    follows?: { community: Community }[]
    person_blocks?: { target: Person }[]
  }
  all_languages?: { id: number; code: string; name: string }[]
}
export interface PostResponse { post_view: PostView; community_view: CommunityView; cross_posts?: PostView[] }
export interface PostPage { posts: PostView[]; next_page?: string | null }
export interface CommunityResponse { community_view: CommunityView; moderators?: { moderator: Person }[]; discussion_languages?: number[] }
export interface SearchResponse { posts: PostView[]; comments: CommentView[]; communities: CommunityView[]; users: { person: Person }[] }
export interface ProfileResponse {
  person_view: { person: Person; counts?: { post_count?: number; comment_count?: number } }
  posts: PostView[]
  comments: CommentView[]
}
export interface Notification extends CommentView {
  comment_reply?: { id: number; read: boolean }
  person_mention?: { id: number; read: boolean }
  person?: Person
}
export interface MessageView {
  private_message: { id: number; content: string; published: string; read: boolean; creator_id: number }
  creator: Person
  recipient: Person
}
export interface UnreadCounts { replies: number; mentions: number; private_messages: number }
export interface PostFields { name: string; body?: string; url?: string; alt_text?: string; nsfw: boolean; language_id?: number }
