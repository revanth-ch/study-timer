import type { StudySessionWithBreaks } from '@/types/database'
import { formatHumanDuration } from '@/lib/format'
import { getSessionBreakDurationMs, getSessionNetDurationMs } from '@/lib/studyStats'
import { formatDateKeyFull, formatTimeInZone, toZonedDateKey } from '@/lib/timezone'

function escapeCsvField(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function buildStudyHistoryCsv(
  sessions: StudySessionWithBreaks[],
  timeZone: string,
  nowMs: number,
): string {
  const headers = [
    'Date',
    'Start Time',
    'End Time',
    'Net Duration',
    'Net Minutes',
    'Break Minutes',
    'Status',
    'Entry Type',
    'Note',
    'Timezone',
  ]

  const rows = sessions
    .slice()
    .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime())
    .map((session) => {
      const startMs = new Date(session.start_time).getTime()
      const dateKey = toZonedDateKey(startMs, timeZone)
      const netMs = getSessionNetDurationMs(session, nowMs)
      const breakMs = getSessionBreakDurationMs(session, nowMs)

      return [
        formatDateKeyFull(dateKey),
        formatTimeInZone(session.start_time, timeZone),
        session.end_time ? formatTimeInZone(session.end_time, timeZone) : 'In progress',
        formatHumanDuration(netMs, { showSecondsIfUnderMinute: true }),
        String(Math.round(netMs / 60_000)),
        String(Math.round(breakMs / 60_000)),
        session.status,
        session.is_manual ? 'manual' : 'timer',
        session.note ?? '',
        timeZone,
      ]
        .map(escapeCsvField)
        .join(',')
    })

  return [headers.join(','), ...rows].join('\n')
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
