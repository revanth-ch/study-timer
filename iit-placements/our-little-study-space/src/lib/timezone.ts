/**
 * Timezone-accurate calendar & midnight boundary utilities using standard Intl.DateTimeFormat.
 * Ensures daily and weekly study buckets strictly follow the student's configured IANA timezone,
 * even when the partner is viewing from another timezone or sessions cross midnight / DST.
 */

interface DateParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
  let fmt = formatterCache.get(safeTz)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    formatterCache.set(safeTz, fmt)
  }
  return fmt
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone })
    return true
  } catch {
    return false
  }
}

export function detectBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return isValidTimeZone(tz) ? tz : 'UTC'
  } catch {
    return 'UTC'
  }
}

function extractDateParts(epochMs: number, timeZone: string): DateParts {
  const parts = getPartsFormatter(timeZone).formatToParts(new Date(epochMs))
  const map: Record<string, number> = {}
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value)
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  }
}

/**
 * Formats an epoch millisecond timestamp into a calendar date key ('YYYY-MM-DD') in `timeZone`.
 */
export function toZonedDateKey(epochMs: number, timeZone: string): string {
  const { year, month, day } = extractDateParts(epochMs, timeZone)
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Parses a 'YYYY-MM-DD' date key into numeric components.
 */
export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split('-').map(Number)
  return { year: y, month: m, day: d }
}

/**
 * Adds `days` calendar days to a 'YYYY-MM-DD' date key (timezone-independent calendar arithmetic).
 */
export function addCalendarDays(dateKey: string, days: number): string {
  const { year, month, day } = parseDateKey(dateKey)
  const dt = new Date(Date.UTC(year, month - 1, day + days))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

/**
 * Returns the day-of-week index (0 = Monday, 6 = Sunday) for a 'YYYY-MM-DD' calendar date.
 */
export function getIsoWeekdayIndex(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey)
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  // Convert Sun=0..Sat=6 -> Mon=0..Sun=6
  return (utcDay + 6) % 7
}

/**
 * Lists all 'YYYY-MM-DD' date keys inclusively between startDateKey and endDateKey.
 */
export function enumerateDateKeys(startDateKey: string, endDateKey: string): string[] {
  if (startDateKey > endDateKey) return []
  const keys: string[] = []
  let current = startDateKey
  // Safety cap at 1000 days to avoid runaway loops on malformed input
  for (let i = 0; i < 1000 && current <= endDateKey; i++) {
    keys.push(current)
    current = addCalendarDays(current, 1)
  }
  return keys
}

/**
 * Converts a local wall-clock midnight (00:00:00.000) of `dateKey` in `timeZone`
 * into its exact UTC epoch millisecond timestamp.
 */
export function getZonedMidnightUtcMs(dateKey: string, timeZone: string): number {
  const { year, month, day } = parseDateKey(dateKey)
  const targetAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0)
  let guess = targetAsUtc

  // Iterate 3 times to converge cleanly even across DST transitions
  for (let i = 0; i < 3; i++) {
    const parts = extractDateParts(guess, timeZone)
    const wallAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    )
    const diff = targetAsUtc - wallAsUtc
    if (diff === 0) break
    guess += diff
  }

  return guess
}

/**
 * Returns [startUtcMs, endUtcMs) for a calendar date in the target timezone.
 */
export function getZonedDayBoundsMs(dateKey: string, timeZone: string): [number, number] {
  const start = getZonedMidnightUtcMs(dateKey, timeZone)
  const nextKey = addCalendarDays(dateKey, 1)
  const end = getZonedMidnightUtcMs(nextKey, timeZone)
  return [start, end]
}

/**
 * Returns a concise human label for a 'YYYY-MM-DD' date key, e.g. 'Dec 2'.
 */
export function formatDateKeyShort(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey)
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(dt)
}

/**
 * Returns a fuller date label for tooltips/records, e.g. 'Tue, Dec 2, 2026'.
 */
export function formatDateKeyFull(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey)
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(dt)
}

/**
 * Formats an instant timestamp for display in a specific timezone.
 */
export function formatTimeInZone(isoOrMs: string | number, timeZone: string): string {
  const dt = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs)
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: 'numeric',
    minute: '2-digit',
  }).format(dt)
}

export function formatDateTimeInZone(isoOrMs: string | number, timeZone: string): string {
  const dt = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs)
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(dt)
}

/**
 * Converts a UTC ISO string into an <input type="datetime-local"> value
 * expressed in the given IANA timezone ('YYYY-MM-DDTHH:mm').
 */
export function toDateTimeLocalInput(isoString: string, timeZone: string): string {
  const ms = new Date(isoString).getTime()
  const p = extractDateParts(ms, timeZone)
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

/**
 * Converts a 'YYYY-MM-DDTHH:mm' wall-clock value in `timeZone` into a UTC ISO string.
 */
export function fromDateTimeLocalInput(localValue: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localValue.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])

  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0)
  let guess = targetAsUtc
  for (let i = 0; i < 3; i++) {
    const parts = extractDateParts(guess, timeZone)
    const wallAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    )
    const diff = targetAsUtc - wallAsUtc
    if (diff === 0) break
    guess += diff
  }

  return new Date(guess).toISOString()
}

export const COMMON_TIMEZONES: string[] = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
]
