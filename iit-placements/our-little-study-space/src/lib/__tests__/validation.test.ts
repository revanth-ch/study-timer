import { describe, expect, it } from 'vitest'
import { validateManualOrEditedSession } from '@/lib/validation'
import type { StudySessionWithBreaks } from '@/types/database'

const existing: StudySessionWithBreaks[] = [
  {
    id: 's1',
    user_id: 'u1',
    start_time: '2026-12-02T10:00:00.000Z',
    end_time: '2026-12-02T12:00:00.000Z',
    status: 'completed',
    note: null,
    is_manual: false,
    created_at: '2026-12-02T10:00:00.000Z',
    updated_at: '2026-12-02T12:00:00.000Z',
    breaks: [],
  },
]

describe('validateManualOrEditedSession', () => {
  const nowMs = Date.parse('2026-12-02T16:00:00.000Z')

  it('rejects end <= start and future timestamps', () => {
    expect(
      validateManualOrEditedSession({
        startIso: '2026-12-02T13:00:00.000Z',
        endIso: '2026-12-02T13:00:00.000Z',
        nowMs,
        existingSessions: existing,
      }).valid,
    ).toBe(false)

    expect(
      validateManualOrEditedSession({
        startIso: '2026-12-02T15:00:00.000Z',
        endIso: '2026-12-02T18:00:00.000Z',
        nowMs,
        existingSessions: existing,
      }).valid,
    ).toBe(false)
  })

  it('rejects overlapping sessions and allows touching back-to-back sessions', () => {
    expect(
      validateManualOrEditedSession({
        startIso: '2026-12-02T11:30:00.000Z',
        endIso: '2026-12-02T13:00:00.000Z',
        nowMs,
        existingSessions: existing,
      }).valid,
    ).toBe(false)

    // Starts exactly when s1 ended (12:00:00)
    expect(
      validateManualOrEditedSession({
        startIso: '2026-12-02T12:00:00.000Z',
        endIso: '2026-12-02T13:30:00.000Z',
        nowMs,
        existingSessions: existing,
      }).valid,
    ).toBe(true)
  })

  it('ignores the edited session itself when checking overlaps', () => {
    expect(
      validateManualOrEditedSession({
        startIso: '2026-12-02T10:15:00.000Z',
        endIso: '2026-12-02T12:15:00.000Z',
        nowMs,
        existingSessions: existing,
        ignoreSessionId: 's1',
      }).valid,
    ).toBe(true)
  })
})
