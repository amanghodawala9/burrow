import type { ComponentProps } from 'react'
import { ChevronLeft } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { rememberPostSource } from '@/lib/post-scroll'

const listingNames: Record<string, string> = {
  '/': 'feed',
  '/subscribed': 'subscriptions',
  '/saved': 'saved posts',
  '/search': 'search results',
  '/inbox': 'inbox',
}

export function PostLink({ onClick, ...props }: Omit<ComponentProps<typeof Link>, 'state'>) {
  const location = useLocation()
  return <Link {...props} data-post-link="" state={{ postSource: location.pathname }} onClick={event => {
    onClick?.(event)
    if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey &&
        !event.shiftKey && !event.altKey && (!props.target || props.target === '_self')) {
      rememberPostSource(location, event.currentTarget)
    }
  }} />
}

export function PostBackButton() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const source = typeof state?.postSource === 'string' ? state.postSource : undefined
  const destination = source === undefined ? listingNames['/'] : listingNames[source]
    ?? (source.startsWith('/c/') ? 'community' : source.startsWith('/u/') ? 'profile' : undefined)

  return <Button className="post-back" variant="outline" onClick={() => {
    if (source) void navigate(-1)
    else void navigate('/', { replace: true })
  }}><ChevronLeft aria-hidden="true" /> {destination ? 'Back to ' + destination : 'Back'}</Button>
}
