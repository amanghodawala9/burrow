import { Fragment, useState, type ReactNode } from 'react'
import { AlertCircle, Check, ChevronDown, Globe2, ImageOff, Inbox, LoaderCircle, X } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useApp } from '@/lib/app-state'
import { cn, safeUrl } from '@/lib/utils'

export function ExternalLink({ href, children, className, ...rest }: { href?: string; children: ReactNode; className?: string; title?: string }) {
  const url = safeUrl(href)
  return url ? <a href={url} className={className} {...rest} target="_blank" rel="noopener noreferrer">{children}</a> : <span className={className}>{children}</span>
}

export function Avatar({ url, name, className }: { url?: string; name: string; className?: string }) {
  const { preferences } = useApp()
  const [failed, setFailed] = useState<string>()
  const [loaded, setLoaded] = useState<string>()
  const src = preferences.showImages ? safeUrl(url) : undefined
  const tones = ['violet', 'blue', 'green', 'orange', 'pink']
  const tone = tones[Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) % tones.length]
  return <span className={cn('avatar', 'avatar-' + tone, className)} aria-hidden="true">
    {(!src || src !== loaded || src === failed) && (name.replace(/^[!@]/, '').slice(0, 1).toUpperCase() || <Globe2 size={16} />)}
    {src && src !== failed && <img src={src} alt="" onLoad={() => setLoaded(src)} onError={() => setFailed(src)} loading="lazy" />}
  </span>
}

export function MediaImage({ url, fallbackUrl, alt, className }: { url?: string; fallbackUrl?: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = [safeUrl(url), safeUrl(fallbackUrl)].find(value => value && !failed.includes(value))
  if (!src) return <div className={cn('missing-image', className)} role="img" aria-label="Image unavailable"><ImageOff size={22} /></div>
  return <img key={src} className={className} src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(old => [...old, src])} />
}

function markdownSections(value: string) {
  const lines = value.split(/\r?\n/)
  const sections: { body: string; spoiler?: string }[] = []
  let start = 0
  let spoilerStart: number | undefined
  let spoiler = ''
  let fence = ''
  for (const [index, line] of lines.entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
    if (marker) {
      if (!fence) fence = marker[1]
      else if (fence[0] === marker[1][0] && marker[1].length >= fence.length && !marker[2].trim()) fence = ''
      continue
    }
    if (fence) continue
    const startMarker = /^ {0,3}:::\s+spoiler(?:\s+(.+))?\s*$/i.exec(line)
    if (startMarker && spoilerStart === undefined) {
      spoilerStart = index
      spoiler = startMarker[1]?.trim() || 'Spoiler'
    } else if (spoilerStart !== undefined && /^ {0,3}:::\s*$/.test(line)) {
      if (start < spoilerStart) sections.push({ body: lines.slice(start, spoilerStart).join('\n') })
      sections.push({ body: lines.slice(spoilerStart + 1, index).join('\n'), spoiler })
      start = index + 1
      spoilerStart = undefined
    }
  }
  if (start < lines.length) sections.push({ body: lines.slice(start).join('\n') })
  return sections
}

export function Markdown({ value, showImages = true, excerpt = false }: { value: string; showImages?: boolean; excerpt?: boolean }) {
  const render = (body: string) => <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      skipHtml
      components={{
        a: ({ href, children }) => excerpt ? <span>{children}</span> : <ExternalLink href={href}>{children}</ExternalLink>,
        img: ({ src, alt }) => showImages ? <MediaImage url={typeof src === 'string' ? src : undefined} alt={alt ?? ''} /> : <span>{alt || 'Image'}</span>,
      }}
    >{body}</ReactMarkdown>
  return <div className="markdown">
    {markdownSections(value).filter(section => !excerpt || !section.spoiler).map((section, index) => section.spoiler
      ? <details key={index}><summary>{section.spoiler}</summary>{render(section.body)}</details>
      : <Fragment key={index}>{render(section.body)}</Fragment>)}
  </div>
}

export function NativeSelect({ label, value, onChange, options, className, disabled }: { label: string; value: string; onChange: (value: string) => void; options: ReadonlyArray<readonly [string, string]>; className?: string; disabled?: boolean }) {
  return <label className={cn('select-wrap', className)}>
    <span className="sr-only">{label}</span>
    <select disabled={disabled} value={value} onChange={event => onChange(event.target.value)}>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
    <ChevronDown size={15} aria-hidden />
  </label>
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <Card className="state-card"><span className="state-icon"><Inbox size={24} /></span><h2>{title}</h2>{children && <p>{children}</p>}{action}</Card>
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <Card className="state-card" role="alert">
    <span className="state-icon error-icon"><AlertCircle size={24} /></span>
    <h2>Couldn’t load this page</h2>
    <p>{error instanceof Error ? error.message : 'Something went wrong while connecting to Lemmy.'}</p>
    {retry && <Button variant="outline" onClick={retry}>Try again</Button>}
  </Card>
}

export function FeedSkeleton() {
  return <div className="feed-stack" aria-busy="true" aria-label="Loading the feed">
    {[0, 1, 2].map(value => <Card className="skeleton-card" key={value}>
      <div className="flex items-center gap-3"><Skeleton className="size-9 rounded-full" /><Skeleton className="h-4 w-32" /></div>
      <Skeleton className="h-6 w-4/5" /><Skeleton className="h-4 w-3/5" /><Skeleton className="h-8 w-1/3" />
    </Card>)}
  </div>
}

export function MoreButton({ loading, onClick }: { loading?: boolean; onClick: () => void }) {
  return <div className="load-more"><Button variant="outline" disabled={loading} onClick={onClick}>
    {loading && <LoaderCircle className="animate-spin" />} {loading ? 'Loading…' : 'Load more'}
  </Button></div>
}

export function NoticeView({ message, kind, close }: { message: string; kind: 'error' | 'success'; close: () => void }) {
  const Icon = kind === 'error' ? AlertCircle : Check
  return <div className={cn('notice', kind === 'error' && 'notice-error')} role={kind === 'error' ? 'alert' : 'status'}>
    <Icon size={19} /><span>{message}</span><Button size="icon" variant="ghost" aria-label="Dismiss notification" onClick={close}><X size={17} /></Button>
  </div>
}
