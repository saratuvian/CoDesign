import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatHebrewRelativeTime(value: string | Date): string {
  const timestamp = typeof value === 'string' ? new Date(value) : value
  const diffMs = Date.now() - timestamp.getTime()

  if (!Number.isFinite(diffMs)) {
    return 'כעת'
  }

  const diffMinutes = Math.floor(diffMs / 60_000)
  if (diffMinutes < 1) {
    return 'כעת'
  }
  if (diffMinutes < 60) {
    return `לפני ${diffMinutes} דקות`
  }

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours === 1) {
    return 'לפני שעה'
  }
  if (diffHours < 24) {
    return `לפני ${diffHours} שעות`
  }

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) {
    return 'אתמול'
  }
  return `לפני ${diffDays} ימים`
}
