import type { StudySessionWithBreaks } from '@/types/database'

export interface SessionValidationInput {
  startIso: string | null
  endIso: string | null
  nowMs: number
  existingSessions: StudySessionWithBreaks[]
  ignoreSessionId?: string
}

export interface SessionValidationResult {
  valid: boolean
  error?: string
}

const MAX_SINGLE_SESSION_MS = 24 * 60 * 60 * 1000
const FUTURE_TOLERANCE_MS = 60 * 1000

/**
 * Client-side validation mirroring PostgreSQL constraints and overlap checks.
 */
export function validateManualOrEditedSession(
  input: SessionValidationInput,
): SessionValidationResult {
  const { startIso, endIso, nowMs, existingSessions, ignoreSessionId } = input

  if (!startIso || !endIso) {
    return { valid: false, error: 'Please provide both start and end date/time.' }
  }

  const startMs = new Date(startIso).getTime()
  const endMs = new Date(endIso).getTime()

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { valid: false, error: 'Invalid date or time format.' }
  }

  if (startMs > nowMs + FUTURE_TOLERANCE_MS || endMs > nowMs + FUTURE_TOLERANCE_MS) {
    return { valid: false, error: 'Session times cannot be in the future.' }
  }

  if (endMs <= startMs) {
    return { valid: false, error: 'End time must be after start time.' }
  }

  if (endMs - startMs > MAX_SINGLE_SESSION_MS) {
    return {
      valid: false,
      error: 'A single study session cannot exceed 24 hours. Split across multiple sessions instead.',
    }
  }

  for (const existing of existingSessions) {
    if (ignoreSessionId && existing.id === ignoreSessionId) continue
    const exStart = new Date(existing.start_time).getTime()
    const exEnd = existing.end_time ? new Date(existing.end_time).getTime() : Number.POSITIVE_INFINITY

    // Half-open [start, end) overlap check
    if (startMs < exEnd && exStart < endMs) {
      return {
        valid: false,
        error: 'This time range overlaps with an existing study session.',
      }
    }
  }

  return { valid: true }
}

export function validateCustomStopTime(params: {
  session: StudySessionWithBreaks
  customEndIso: string | null
  nowMs: number
  existingSessions: StudySessionWithBreaks[]
}): SessionValidationResult {
  const { session, customEndIso, nowMs, existingSessions } = params
  return validateManualOrEditedSession({
    startIso: session.start_time,
    endIso: customEndIso,
    nowMs,
    existingSessions,
    ignoreSessionId: session.id,
  })
}
