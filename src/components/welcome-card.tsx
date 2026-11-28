import { X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useApp } from '@/lib/app-state'
import { cn } from '@/lib/utils'

export function WelcomeCard({ className }: { className: string }) {
  const { session, preferences, updatePreferences, setModal } = useApp()
  if (!preferences.showWelcome) return null

  return <Card className={cn('welcome-card', className)}>
    <div className="welcome-art" aria-hidden="true" />
    <div className="welcome-copy">
      <h2>{session ? 'Find your next community' : 'Make it your feed'}</h2>
      <p>{session ? 'Discover more discussions from across the fediverse.' : 'Sign in to follow communities, save posts, and join the discussion.'}</p>
      {session
        ? <Button asChild variant="outline"><Link to="/communities">Find communities</Link></Button>
        : <Button variant="outline" onClick={() => setModal({ name: 'login' })}>Sign in to Lemmy</Button>}
    </div>
    <Button variant="ghost" size="icon" className="welcome-close" aria-label="Dismiss welcome card" onClick={() => updatePreferences({ showWelcome: false })}><X /></Button>
  </Card>
}
