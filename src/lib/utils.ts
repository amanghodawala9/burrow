import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function safeUrl(value?: string) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href
  } catch {
    return undefined
  }
}

export function hostname(value?: string) {
  const url = safeUrl(value)
  return url ? new URL(url).hostname : ''
}

export function compact(value = 0) {
  return Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export function age(value: string) {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000)
  if (!Number.isFinite(seconds)) return ''
  if (seconds < 60) return 'just now'
  const units = [[86400 * 365, 'y'], [86400 * 30, 'mo'], [86400, 'd'], [3600, 'h'], [60, 'm']] as const
  const [size, unit] = units.find(([size]) => seconds >= size) ?? units[4]
  return Math.floor(seconds / size) + unit + ' ago'
}

export function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('burrow:' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}

export function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem('burrow:' + key, JSON.stringify(value))
  } catch {
    // The app can still run with this tab's in-memory state.
  }
}
