/**
 * Human-readable duration and relative timestamp formatting helpers.
 * Avoids unnecessary decimal values for study hours/minutes.
 */

export function formatClockHMS(totalMs: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalMs / 1000))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':')
}

/**
 * Formats durations cleanly as e.g. '2h 35m', '45m', '18h 20m', '2h', '0m'.
 * Never outputs decimal hours like '2.58h'.
 */
export function formatHumanDuration(
  totalMs: number,
  options?: { showSecondsIfUnderMinute?: boolean },
): string {
  const safeMs = Math.max(0, totalMs)
  if (safeMs === 0) return '0m'

  const totalSeconds = Math.floor(safeMs / 1000)
  if (totalSeconds < 60) {
    if (options?.showSecondsIfUnderMinute) {
      return `${Math.max(1, totalSeconds)}s`
    }
    return '< 1m'
  }

  const totalMinutes = Math.floor(totalSeconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

export function formatGoalHours(goalHours: number): string {
  return formatHumanDuration(Math.round(goalHours * 3600 * 1000))
}

export function formatRelativeSync(syncedAtMs: number | null, nowMs: number): string {
  if (!syncedAtMs) return 'Syncing...'
  const diffSec = Math.max(0, Math.floor((nowMs - syncedAtMs) / 1000))
  if (diffSec < 10) return 'Synced just now'
  if (diffSec < 60) return `Synced ${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `Synced ${diffMin}m ago`
  const diffHrs = Math.floor(diffMin / 60)
  return `Synced ${diffHrs}h ago`
}

export function formatRelativeTime(isoString: string, nowMs: number): string {
  const targetMs = new Date(isoString).getTime()
  const diffSec = Math.max(0, Math.floor((nowMs - targetMs) / 1000))
  if (diffSec < 45) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHrs = Math.floor(diffMin / 60)
  if (diffHrs < 24) return `${diffHrs}h ago`
  const diffDays = Math.floor(diffHrs / 24)
  return `${diffDays}d ago`
}
