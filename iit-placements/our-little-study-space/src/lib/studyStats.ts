import type { StudySessionWithBreaks } from '@/types/database'
import {
  addCalendarDays,
  enumerateDateKeys,
  formatDateKeyFull,
  formatDateKeyShort,
  getIsoWeekdayIndex,
  getZonedDayBoundsMs,
  toZonedDateKey,
} from '@/lib/timezone'

export interface IntervalMs {
  startMs: number
  endMs: number
}

export interface DailyChartPoint {
  dateKey: string
  label: string
  fullDate: string
  durationMs: number
  /** Hours computed for Recharts Y-axis positioning; tooltips display exact human duration */
  hoursValue: number
}

export interface WeeklyComparison {
  currentWeekMs: number
  previousWeekMs: number
  percentChange: number | null
  hasPreviousData: boolean
  currentWeekRangeLabel: string
  previousWeekRangeLabel: string
}

export interface MilestoneStatus {
  id: string
  title: string
  description: string
  achieved: boolean
  progressPct: number
}

export interface ComputedStudyMetrics {
  todayMs: number
  totalMs: number
  thisWeekMs: number
  sessionsTodayCount: number
  longestSessionMs: number
  bestDay: {
    dateKey: string
    label: string
    durationMs: number
  } | null
  dailyTotalsMs: Map<string, number>
  dailyAverageInRangeMs: number
  chartSeries: DailyChartPoint[]
  weeklyComparison: WeeklyComparison
  currentStreakDays: number
  longestStreakDays: number
  studiedToday: boolean
  milestones: MilestoneStatus[]
}

/**
 * Computes active non-break study intervals [startMs, endMs] for a session at reference `nowMs`.
 * Guarantees break intervals are subtracted accurately even across midnight boundaries.
 */
export function getSessionActiveIntervals(
  session: StudySessionWithBreaks,
  nowMs: number,
): IntervalMs[] {
  const startMs = new Date(session.start_time).getTime()
  if (Number.isNaN(startMs)) return []

  let rawEndMs: number
  if (session.status === 'completed' && session.end_time) {
    rawEndMs = new Date(session.end_time).getTime()
  } else if (session.status === 'on_break') {
    const openBreak = session.breaks.find((b) => b.ended_at === null)
    rawEndMs = openBreak ? new Date(openBreak.started_at).getTime() : nowMs
  } else {
    rawEndMs = nowMs
  }

  if (rawEndMs <= startMs) return []

  const closedBreaks = session.breaks
    .filter((b) => b.ended_at !== null)
    .map((b) => ({
      startMs: Math.max(startMs, new Date(b.started_at).getTime()),
      endMs: Math.min(rawEndMs, new Date(b.ended_at as string).getTime()),
    }))
    .filter((b) => b.endMs > b.startMs)
    .sort((a, b) => a.startMs - b.startMs)

  // Merge any touching/overlapping breaks before subtracting
  const mergedBreaks: IntervalMs[] = []
  for (const brk of closedBreaks) {
    const prev = mergedBreaks[mergedBreaks.length - 1]
    if (prev && brk.startMs <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, brk.endMs)
    } else {
      mergedBreaks.push({ ...brk })
    }
  }

  const activeIntervals: IntervalMs[] = []
  let cursor = startMs
  for (const brk of mergedBreaks) {
    if (brk.startMs > cursor) {
      activeIntervals.push({ startMs: cursor, endMs: brk.startMs })
    }
    cursor = Math.max(cursor, brk.endMs)
  }

  if (rawEndMs > cursor) {
    activeIntervals.push({ startMs: cursor, endMs: rawEndMs })
  }

  return activeIntervals
}

/**
 * Returns total net study duration in milliseconds for a single session (excluding breaks).
 */
export function getSessionNetDurationMs(
  session: StudySessionWithBreaks,
  nowMs: number,
): number {
  return getSessionActiveIntervals(session, nowMs).reduce(
    (sum, seg) => sum + (seg.endMs - seg.startMs),
    0,
  )
}

/**
 * Returns total break duration in milliseconds for a session.
 */
export function getSessionBreakDurationMs(
  session: StudySessionWithBreaks,
  nowMs: number,
): number {
  return session.breaks.reduce((sum, brk) => {
    const s = new Date(brk.started_at).getTime()
    const e = brk.ended_at ? new Date(brk.ended_at).getTime() : nowMs
    return e > s ? sum + (e - s) : sum
  }, 0)
}

/**
 * Returns elapsed duration of the current open break (if status === 'on_break').
 */
export function getCurrentBreakElapsedMs(
  session: StudySessionWithBreaks | null,
  nowMs: number,
): number {
  if (!session || session.status !== 'on_break') return 0
  const openBreak = session.breaks.find((b) => b.ended_at === null)
  if (!openBreak) return 0
  return Math.max(0, nowMs - new Date(openBreak.started_at).getTime())
}

/**
 * Splits active study intervals across midnight boundaries in `timeZone`
 * and returns a map of dateKey ('YYYY-MM-DD') -> study duration in ms,
 * plus the set of dateKeys touched by each session.
 */
export function allocateSessionsByDate(
  sessions: StudySessionWithBreaks[],
  timeZone: string,
  nowMs: number,
): {
  dailyTotalsMs: Map<string, number>
  sessionDatesMap: Map<string, Set<string>>
} {
  const dailyTotalsMs = new Map<string, number>()
  const sessionDatesMap = new Map<string, Set<string>>()

  for (const session of sessions) {
    const intervals = getSessionActiveIntervals(session, nowMs)
    const touchedDates = new Set<string>()

    for (const seg of intervals) {
      let cursor = seg.startMs
      // Safety iteration bound (max ~40 days per single segment)
      for (let guard = 0; guard < 45 && cursor < seg.endMs; guard++) {
        const dateKey = toZonedDateKey(cursor, timeZone)
        const [, dayEndMs] = getZonedDayBoundsMs(dateKey, timeZone)
        const sliceEnd = Math.min(seg.endMs, dayEndMs)
        const sliceMs = sliceEnd - cursor

        if (sliceMs > 0) {
          dailyTotalsMs.set(dateKey, (dailyTotalsMs.get(dateKey) ?? 0) + sliceMs)
          touchedDates.add(dateKey)
        }

        if (sliceEnd >= seg.endMs) break
        cursor = dayEndMs
      }
    }

    sessionDatesMap.set(session.id, touchedDates)
  }

  return { dailyTotalsMs, sessionDatesMap }
}

/**
 * Computes consecutive study day streaks in `timeZone`.
 * Gentle streak rule: if today has no study activity yet, preserve yesterday's ongoing streak.
 */
export function calculateStreaks(
  dailyTotalsMs: Map<string, number>,
  todayKey: string,
): {
  currentStreakDays: number
  longestStreakDays: number
  studiedToday: boolean
} {
  const activeDates = Array.from(dailyTotalsMs.entries())
    .filter(([, ms]) => ms > 0)
    .map(([dateKey]) => dateKey)
    .sort()

  if (activeDates.length === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0, studiedToday: false }
  }

  const activeSet = new Set(activeDates)
  const studiedToday = activeSet.has(todayKey)
  const yesterdayKey = addCalendarDays(todayKey, -1)

  let currentStreakDays = 0
  let cursor: string | null = studiedToday
    ? todayKey
    : activeSet.has(yesterdayKey)
      ? yesterdayKey
      : null

  while (cursor && activeSet.has(cursor)) {
    currentStreakDays++
    cursor = addCalendarDays(cursor, -1)
  }

  let longestStreakDays = 0
  let run = 0
  let prevKey: string | null = null

  for (const key of activeDates) {
    if (prevKey && addCalendarDays(prevKey, 1) === key) {
      run++
    } else {
      run = 1
    }
    if (run > longestStreakDays) longestStreakDays = run
    prevKey = key
  }

  return { currentStreakDays, longestStreakDays, studiedToday }
}

/**
 * Computes all dashboard & shared view metrics for the requested date range.
 */
export function computeStudyMetrics(params: {
  sessions: StudySessionWithBreaks[]
  timeZone: string
  nowMs: number
  rangeStartKey: string
  rangeEndKey: string
}): ComputedStudyMetrics {
  const { sessions, timeZone, nowMs, rangeStartKey, rangeEndKey } = params
  const todayKey = toZonedDateKey(nowMs, timeZone)
  const { dailyTotalsMs, sessionDatesMap } = allocateSessionsByDate(sessions, timeZone, nowMs)

  const todayMs = dailyTotalsMs.get(todayKey) ?? 0

  let totalMs = 0
  let longestSessionMs = 0
  let sessionsTodayCount = 0

  for (const session of sessions) {
    const netMs = getSessionNetDurationMs(session, nowMs)
    totalMs += netMs
    if (netMs > longestSessionMs) longestSessionMs = netMs

    const touched = sessionDatesMap.get(session.id)
    if (touched?.has(todayKey)) {
      sessionsTodayCount++
    } else if (
      session.status !== 'completed' &&
      toZonedDateKey(new Date(session.start_time).getTime(), timeZone) === todayKey
    ) {
      sessionsTodayCount++
    }
  }

  // Best study day across all recorded history
  let bestDay: ComputedStudyMetrics['bestDay'] = null
  for (const [dateKey, ms] of dailyTotalsMs.entries()) {
    if (ms > 0 && (!bestDay || ms > bestDay.durationMs)) {
      bestDay = {
        dateKey,
        label: formatDateKeyShort(dateKey),
        durationMs: ms,
      }
    }
  }

  // Calendar week (Mon -> Sun) in student's timezone
  const weekdayIdx = getIsoWeekdayIndex(todayKey)
  const currentWeekStartKey = addCalendarDays(todayKey, -weekdayIdx)
  const currentWeekEndKey = addCalendarDays(currentWeekStartKey, 6)
  const prevWeekStartKey = addCalendarDays(currentWeekStartKey, -7)
  const prevWeekEndKey = addCalendarDays(currentWeekStartKey, -1)

  const currentWeekKeys = enumerateDateKeys(currentWeekStartKey, currentWeekEndKey)
  const prevWeekKeys = enumerateDateKeys(prevWeekStartKey, prevWeekEndKey)

  const currentWeekMs = currentWeekKeys.reduce((acc, k) => acc + (dailyTotalsMs.get(k) ?? 0), 0)
  const previousWeekMs = prevWeekKeys.reduce((acc, k) => acc + (dailyTotalsMs.get(k) ?? 0), 0)

  const percentChange =
    previousWeekMs > 0
      ? Math.round(((currentWeekMs - previousWeekMs) / previousWeekMs) * 100)
      : null

  const weeklyComparison: WeeklyComparison = {
    currentWeekMs,
    previousWeekMs,
    percentChange,
    hasPreviousData: previousWeekMs > 0,
    currentWeekRangeLabel: `${formatDateKeyShort(currentWeekStartKey)} – ${formatDateKeyShort(todayKey)}`,
    previousWeekRangeLabel: `${formatDateKeyShort(prevWeekStartKey)} – ${formatDateKeyShort(prevWeekEndKey)}`,
  }

  // Chart series including zero-study days
  const rangeKeys = enumerateDateKeys(rangeStartKey, rangeEndKey)
  const chartSeries: DailyChartPoint[] = rangeKeys.map((dateKey) => {
    const durationMs = dailyTotalsMs.get(dateKey) ?? 0
    return {
      dateKey,
      label: formatDateKeyShort(dateKey),
      fullDate: formatDateKeyFull(dateKey),
      durationMs,
      hoursValue: Number((durationMs / 3_600_000).toFixed(3)),
    }
  })

  const totalRangeMs = chartSeries.reduce((sum, d) => sum + d.durationMs, 0)
  const dailyAverageInRangeMs = rangeKeys.length > 0 ? totalRangeMs / rangeKeys.length : 0

  const { currentStreakDays, longestStreakDays, studiedToday } = calculateStreaks(
    dailyTotalsMs,
    todayKey,
  )

  const totalHours = totalMs / 3_600_000
  const milestones: MilestoneStatus[] = [
    {
      id: '10h',
      title: '10 Hours',
      description: 'First 10 total study hours',
      achieved: totalHours >= 10,
      progressPct: Math.min(100, Math.round((totalHours / 10) * 100)),
    },
    {
      id: '50h',
      title: '50 Hours',
      description: '50 hours of focused effort',
      achieved: totalHours >= 50,
      progressPct: Math.min(100, Math.round((totalHours / 50) * 100)),
    },
    {
      id: '100h',
      title: '100 Hours',
      description: '100 hours milestone unlocked',
      achieved: totalHours >= 100,
      progressPct: Math.min(100, Math.round((totalHours / 100) * 100)),
    },
    {
      id: 'streak7',
      title: '7-Day Streak',
      description: 'Studied 7 consecutive days',
      achieved: longestStreakDays >= 7,
      progressPct: Math.min(100, Math.round((longestStreakDays / 7) * 100)),
    },
  ]

  return {
    todayMs,
    totalMs,
    thisWeekMs: currentWeekMs,
    sessionsTodayCount,
    longestSessionMs,
    bestDay,
    dailyTotalsMs,
    dailyAverageInRangeMs,
    chartSeries,
    weeklyComparison,
    currentStreakDays,
    longestStreakDays,
    studiedToday,
    milestones,
  }
}
