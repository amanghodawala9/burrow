import { lazy, Suspense, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AppDialogs } from '@/components/dialogs'
import { PostBackButton } from '@/components/post-navigation'
import { PostCard } from '@/components/posts'
import { HomePage } from '@/components/posts-feed'
import { EmptyState, ErrorState, FeedSkeleton } from '@/components/shared'
import { Shell } from '@/components/shell'
import { Button } from '@/components/ui/button'
import { useApp } from '@/lib/app-state'

const InboxPage = lazy(() => import('@/components/account').then(page => ({ default: page.InboxPage })))
const ProfilePage = lazy(() => import('@/components/account').then(page => ({ default: page.ProfilePage })))
const SavedPage = lazy(() => import('@/components/account').then(page => ({ default: page.SavedPage })))
const CommunitiesPage = lazy(() => import('@/components/discovery').then(page => ({ default: page.CommunitiesPage })))
const CommunityPage = lazy(() => import('@/components/discovery').then(page => ({ default: page.CommunityPage })))
const SearchPage = lazy(() => import('@/components/discovery').then(page => ({ default: page.SearchPage })))
const CommentThread = lazy(() => import('@/components/comments').then(page => ({ default: page.CommentThread })))

function PostPage() {
  const { id = '' } = useParams()
  const postId = /^\d+$/.test(id) ? Number(id) : NaN
  const { client, scope, session, postUpdates, preferences } = useApp()
  const query = useQuery({
    queryKey: [...scope, 'post', postId],
    queryFn: ({ signal }) => client.post(postId, signal),
    enabled: Number.isSafeInteger(postId) && postId > 0,
  })
  const view = query.data?.post_view
  const sensitive = Boolean(view && (view.community.nsfw || view.post.nsfw))
  useEffect(() => {
    if (!view || !session || view.read || sensitive && !preferences.showNsfw) return
    void client.markPostRead(view.post.id).catch(() => undefined)
  }, [client, view, session, sensitive, preferences.showNsfw])
  useEffect(() => {
    if (!view?.post.name || sensitive && !preferences.showNsfw) return
    document.title = view.post.name + ' — Burrow'
    return () => { document.title = 'Burrow — A Lemmy client' }
  }, [view?.post.name, sensitive, preferences.showNsfw])
  if (!query.isEnabled) return <NotFound />
  if (query.isPending) return <FeedSkeleton />
  if (query.isError) return <ErrorState error={query.error} retry={() => void query.refetch()} />
  if (!view) return <NotFound />
  if (sensitive && !preferences.showNsfw) return <EmptyState title="Sensitive post">Enable NSFW posts in Settings to view this post.</EmptyState>
  const current = postUpdates[view.post.id] ?? view
  return <>
    <PostCard view={view} detail />
    <Suspense fallback={<FeedSkeleton />}><CommentThread view={{ ...current, counts: view.counts }} /></Suspense>
  </>
}

function NotFound() {
  return <EmptyState title="Page not found" action={<Button asChild><Link to="/">Back to home</Link></Button>}>This address doesn’t match a page in Burrow.</EmptyState>
}

export default function App() {
  const { origin, session } = useApp()
  const location = useLocation()
  const key = origin + ':' + (session?.person.id ?? 'guest') + ':' + location.pathname
  return <>
    <Shell>
      <Suspense fallback={<FeedSkeleton />}><Routes key={key}>
        <Route path="/" element={<HomePage />} />
        <Route path="/subscribed" element={<HomePage subscriptions />} />
        <Route path="/communities" element={<CommunitiesPage />} />
        <Route path="/c/:name" element={<CommunityPage />} />
        <Route path="/post/:id" element={<><PostBackButton /><PostPage /></>} />
        <Route path="/u/:name" element={<ProfilePage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/saved" element={<SavedPage />} />
        <Route path="/inbox" element={<InboxPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes></Suspense>
    </Shell>
    <AppDialogs />
  </>
}
