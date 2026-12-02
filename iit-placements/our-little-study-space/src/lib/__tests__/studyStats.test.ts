import { describe, expect, it } from 'vitest'
import { buildStudyHistoryCsv } from '@/lib/csvExport'
import { formatClockHMS, formatHumanDuration } from '@/lib/format'
import {
  allocateSessionsByDate,
  computeStudyMetrics,
  getCurrentBreakElapsedMs,
  getSessionNetDurationMs,
} from '@/lib/studyStats'
import { fromDateTimeLocalInput, toDateTimeLocalInput, toZonedDateKey } from '@/lib/timezone'
import type { StudySessionWithBreaks } from '@/types/database'

function makeSession(
  overrides: Partial<StudySessionWithBreaks> & { id: string; start_time: string },
): StudySessionWithBreaks {
  return {
    user_id: 'student-1',
    end_time: null,
    status: 'completed',
    note: null,
    is_manual: false,
    created_at: overrides.start_time,
    updated_at: overrides.start_time,
    breaks: [],
    ...overrides,
  }
}

describe('formatHumanDuration & formatClockHMS', () => {
  it('formats durations without unnecessary decimals', () => {
    expect(formatHumanDuration(0)).toBe('0m')
    expect(formatHumanDuration(45 * 60_000)).toBe('45m')
    expect(formatHumanDuration((2 * 60 + 35) * 60_000)).toBe('2h 35m')
    expect(formatHumanDuration((18 * 60 + 20) * 60_000)).toBe('18h 20m')
    expect(formatHumanDuration(2 * 3_600_000)).toBe('2h')
    expect(formatHumanDuration(30_000)).toBe('< 1m')
    expect(formatHumanDuration(30_000, { showSecondsIfUnderMinute: true })).toBe('30s')
  })

  it('formats HH:MM:SS clock accurately', () => {
    expect(formatClockHMS(0)).toBe('00:00:00')
    expect(formatClockHMS(3_661_000)).toBe('01:01:01')
  })
})

describe('timezone conversions', () => {
  it('round-trips datetime-local strings in IANA timezones including DST', () => {
    const tz = 'America/New_York'
    const iso = '2026-03-08T08:30:00.000Z' // After spring-forward DST jump in NY
    const local = toDateTimeLocalInput(iso, tz)
    expect(local).toBe('2026-03-08T04:30')
    expect(fromDateTimeLocalInput(local, tz)).toBe(iso)
  })
})

describe('session duration, breaks, and midnight allocation', () => {
  it('calculates net study duration for active and paused sessions without drifting', () => {
    const nowMs = Date.parse('2026-12-02T10:30:00.000Z')
    const activeWithBreak = makeSession({
      id: 's1',
      status: 'active',
      start_time: '2026-12-02T09:00:00.000Z',
      breaks: [
        {
          id: 'b1',
          session_id: 's1',
          started_at: '2026-12-02T09:40:00.000Z',
          ended_at: '2026-12-02T09:55:00.000Z',
          created_at: '2026-12-02T09:40:00.000Z',
        },
      ],
    })
    // 90m elapsed - 15m break = 75m
    expect(getSessionNetDurationMs(activeWithBreak, nowMs)).toBe(75 * 60_000)

    const pausedSession = makeSession({
      id: 's2',
      status: 'on_break',
      start_time: '2026-12-02T09:00:00.000Z',
      breaks: [
        {
          id: 'b2',
          session_id: 's2',
          started_at: '2026-12-02T10:00:00.000Z',
          ended_at: null,
          created_at: '2026-12-02T10:00:00.000Z',
        },
      ],
    })
    // Frozen at break start (60m study), break elapsed = 30m
    expect(getSessionNetDurationMs(pausedSession, nowMs)).toBe(60 * 60_000)
    expect(getCurrentBreakElapsedMs(pausedSession, nowMs)).toBe(30 * 60_000)
  })

  it('splits a session crossing midnight with a midnight break into exact calendar dates', () => {
    // In Asia/Kolkata (+05:30):
    // 23:00 Dec 1 IST = 17:30 UTC Dec 1
    // 23:45 Dec 1 IST = 18:15 UTC Dec 1
    // 00:15 Dec 2 IST = 18:45 UTC Dec 1
    // 01:00 Dec 2 IST = 19:30 UTC Dec 1
    const session = makeSession({
      id: 'overnight',
      status: 'completed',
      start_time: '2026-12-01T17:30:00.000Z',
      end_time: '2026-12-01T19:30:00.000Z',
      breaks: [
        {
          id: 'b-mid',
          session_id: 'overnight',
          started_at: '2026-12-01T18:15:00.000Z',
          ended_at: '2026-12-01T18:45:00.000Z',
          created_at: '2026-12-01T18:15:00.000Z',
        },
      ],
    })

    const { dailyTotalsMs } = allocateSessionsByDate(
      [session],
      'Asia/Kolkata',
      Date.parse('2026-12-02T08:00:00.000Z'),
    )

    expect(dailyTotalsMs.get('2026-12-01')).toBe(45 * 60_000)
    expect(dailyTotalsMs.get('2026-12-02')).toBe(45 * 60_000)
  })
})

describe('computeStudyMetrics', () => {
  it('includes zero-study days in chartSeries and dailyAverageInRangeMs', () => {
    const tz = 'UTC'
    const nowMs = Date.parse('2026-12-07T15:00:00.000Z') // Monday Dec 7
    const sessions: StudySessionWithBreaks[] = [
      // Monday Nov 30 (last week): 2h
      makeSession({
        id: 'w1-a',
        start_time: '2026-11-30T10:00:00.000Z',
        end_time: '2026-11-30T12:00:00.000Z',
      }),
      // Wednesday Dec 2 (last week): 2h
      makeSession({
        id: 'w1-b',
        start_time: '2026-12-02T10:00:00.000Z',
        end_time: '2026-12-02T12:00:00.000Z',
      }),
      // Sunday Dec 6 (last week): 3h
      makeSession({
        id: 'w1-c',
        start_time: '2026-12-06T10:00:00.000Z',
        end_time: '2026-12-06T13:00:00.000Z',
      }),
      // Monday Dec 7 (this week): 3h 30m
      makeSession({
        id: 'w2-a',
        start_time: '2026-12-07T10:00:00.000Z',
        end_time: '2026-12-07T13:30:00.000Z',
      }),
    ]

    const todayKey = toZonedDateKey(nowMs, tz)
    expect(todayKey).toBe('2026-12-07')

    const metrics = computeStudyMetrics({
      sessions,
      timeZone: tz,
      nowMs,
      rangeStartKey: '2026-12-01',
      rangeEndKey: '2026-12-07',
    })

    // 7 calendar days Dec 1..Dec 7
    expect(metrics.chartSeries).toHaveLength(7)
    // Zero-study days Dec 1, Dec 3, Dec 4, Dec 5 must be 0
    expect(metrics.chartSeries.find((d) => d.dateKey === '2026-12-01')?.durationMs).toBe(0)
    expect(metrics.chartSeries.find((d) => d.dateKey === '2026-12-03')?.durationMs).toBe(0)

    // Total in range Dec 1..7 = 2h + 3h + 3.5h = 8.5h across 7 days
    expect(metrics.dailyAverageInRangeMs).toBeCloseTo((8.5 * 3_600_000) / 7)

    // Weekly comparison: current week (Dec 7) = 3.5h, previous week (Nov 30 - Dec 6) = 7h => -50%
    expect(metrics.weeklyComparison.currentWeekMs).toBe(3.5 * 3_600_000)
    expect(metrics.weeklyComparison.previousWeekMs).toBe(7 * 3_600_000)
    expect(metrics.weeklyComparison.percentChange).toBe(-50)

    // Streak: Dec 6 and Dec 7 => 2 days
    expect(metrics.currentStreakDays).toBe(2)
    expect(metrics.studiedToday).toBe(true)
    expect(metrics.bestDay?.dateKey).toBe('2026-12-07')
    expect(metrics.totalMs).toBe(10.5 * 3_600_000)
    expect(metrics.milestones.find((m) => m.id === '10h')?.achieved).toBe(true)
  })

  it('preserves active streak gently when student has not studied yet today', () => {
    const tz = 'UTC'
    const nowMs = Date.parse('2026-12-03T08:00:00.000Z')
    const sessions = [
      makeSession({
        id: 'd1',
        start_time: '2026-12-01T10:00:00.000Z',
        end_time: '2026-12-01T11:00:00.000Z',
      }),
      makeSession({
        id: 'd2',
        start_time: '2026-12-02T10:00:00.000Z',
        end_time: '2026-12-02T11:00:00.000Z',
      }),
    ]

    const metrics = computeStudyMetrics({
      sessions,
      timeZone: tz,
      nowMs,
      rangeStartKey: '2026-11-27',
      rangeEndKey: '2026-12-03',
    })

    expect(metrics.studiedToday).toBe(false)
    expect(metrics.currentStreakDays).toBe(2)
  })
})

describe('buildStudyHistoryCsv', () => {
  it('exports RFC-4180 CSV with escaped notes and accurate net/break minutes', () => {
    const csv = buildStudyHistoryCsv(
      [
        makeSession({
          id: 'csv-1',
          start_time: '2026-12-02T09:00:00.000Z',
          end_time: '2026-12-02T10:30:00.000Z',
          note: 'Algorithms, DP & "Graphs"',
          breaks: [
            {
              id: 'b-csv',
              session_id: 'csv-1',
              started_at: '2026-12-02T09:45:00.000Z',
              ended_at: '2026-12-02T10:00:00.000Z',
              created_at: '2026-12-02T09:45:00.000Z',
            },
          ],
        }),
      ],
      'UTC',
      Date.parse('2026-12-02T12:00:00.000Z'),
    )

    const lines = csv.split('\n')
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('Date,Start Time,End Time,Net Duration,Net Minutes,Break Minutes')
    expect(lines[1]).toContain('1h 15m,75,15,completed,timer,"Algorithms, DP & ""Graphs""",UTC')
  })
})
