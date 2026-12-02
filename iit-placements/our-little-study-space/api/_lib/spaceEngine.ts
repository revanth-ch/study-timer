import type {
  Reaction,
  SessionBreak,
  SpaceAction,
  SpaceState,
  StudySessionWithBreaks,
} from './types.js'
import { DEFAULT_STATUS_MESSAGES } from './types.js'

export class SpaceActionError extends Error {
  statusCode: number

  constructor(message: string, statusCode = 400) {
    super(message)
    this.name = 'SpaceActionError'
    this.statusCode = statusCode
  }
}

const MAX_SINGLE_SESSION_MS = 24 * 60 * 60 * 1000
const FUTURE_TOLERANCE_MS = 90 * 1000
const MAX_REACTIONS = 200
const MAX_NOTES = 30

function createId(): string {
  return globalThis.crypto.randomUUID()
}

export function createInitialSpaceState(nowMs = Date.now()): SpaceState {
  return {
    version: 1,
    updatedAt: new Date(nowMs).toISOString(),
    spaceName: 'Our Little Study Space',
    studentName: 'Student',
    partnerName: 'Partner',
    settings: {
      timezone: 'Asia/Kolkata',
      daily_goal_hours: 4,
      custom_status_messages: { ...DEFAULT_STATUS_MESSAGES },
    },
    sessions: [],
    reactions: [],
    partnerNotes: [],
  }
}

function sortSessionsDesc(sessions: StudySessionWithBreaks[]): StudySessionWithBreaks[] {
  return sessions
    .slice()
    .sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime())
}

function validateSessionBounds(
  startIso: string,
  endIso: string,
  nowMs: number,
  existingSessions: StudySessionWithBreaks[],
  ignoreSessionId?: string,
): { startMs: number; endMs: number } {
  const startMs = new Date(startIso).getTime()
  const endMs = new Date(endIso).getTime()

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throw new SpaceActionError('Invalid date or time format.')
  }

  if (startMs > nowMs + FUTURE_TOLERANCE_MS || endMs > nowMs + FUTURE_TOLERANCE_MS) {
    throw new SpaceActionError('Session times cannot be in the future.')
  }

  if (endMs <= startMs) {
    throw new SpaceActionError('End time must be after start time.')
  }

  if (endMs - startMs > MAX_SINGLE_SESSION_MS) {
    throw new SpaceActionError('A single session cannot exceed 24 hours.')
  }

  for (const s of existingSessions) {
    if (ignoreSessionId && s.id === ignoreSessionId) continue
    const sStart = new Date(s.start_time).getTime()
    const sEnd = s.end_time ? new Date(s.end_time).getTime() : Number.POSITIVE_INFINITY
    if (startMs < sEnd && sStart < endMs) {
      throw new SpaceActionError('This time range overlaps with another study session.', 409)
    }
  }

  return { startMs, endMs }
}

function clampBreaksToBounds(
  breaks: SessionBreak[],
  startMs: number,
  endMs: number,
): SessionBreak[] {
  const clamped: SessionBreak[] = []
  for (const b of breaks) {
    const bStart = Math.max(startMs, new Date(b.started_at).getTime())
    const bEnd = b.ended_at ? Math.min(endMs, new Date(b.ended_at).getTime()) : endMs
    if (bEnd > bStart) {
      clamped.push({
        ...b,
        started_at: new Date(bStart).toISOString(),
        ended_at: new Date(bEnd).toISOString(),
      })
    }
  }
  return clamped.sort((a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime())
}

/**
 * Pure atomic state transition function using authoritative server `nowMs`.
 * Throws SpaceActionError on invalid transitions, overlaps, or rate limits.
 */
export function applySpaceAction(
  prevState: SpaceState,
  action: SpaceAction,
  nowMs: number,
): SpaceState {
  const nowIso = new Date(nowMs).toISOString()
  const state: SpaceState = structuredClone(prevState)

  switch (action.action) {
    case 'start_study': {
      const live = state.sessions.find((s) => s.status === 'active' || s.status === 'on_break')
      if (live) {
        throw new SpaceActionError('A study session is already running.', 409)
      }

      // Prevent start_time overlapping a recently edited/completed session in edge cases
      const latestCompleted = state.sessions.find((s) => s.end_time !== null)
      const effectiveStartMs =
        latestCompleted?.end_time && new Date(latestCompleted.end_time).getTime() > nowMs
          ? new Date(latestCompleted.end_time).getTime()
          : nowMs

      const cleanNote = action.note?.trim() ? action.note.trim().slice(0, 200) : null
      const session: StudySessionWithBreaks = {
        id: createId(),
        user_id: 'student',
        start_time: new Date(effectiveStartMs).toISOString(),
        end_time: null,
        status: 'active',
        note: cleanNote,
        is_manual: false,
        created_at: nowIso,
        updated_at: nowIso,
        breaks: [],
      }

      state.sessions = sortSessionsDesc([session, ...state.sessions])
      break
    }

    case 'take_break': {
      const session = state.sessions.find((s) => s.status === 'active')
      if (!session) {
        throw new SpaceActionError('No running study session to pause.', 409)
      }

      const brk: SessionBreak = {
        id: createId(),
        session_id: session.id,
        started_at: nowIso,
        ended_at: null,
        created_at: nowIso,
      }
      session.status = 'on_break'
      session.updated_at = nowIso
      session.breaks.push(brk)
      break
    }

    case 'resume_study': {
      const session = state.sessions.find((s) => s.status === 'on_break')
      if (!session) {
        throw new SpaceActionError('No paused study session to resume.', 409)
      }

      const openBreak = session.breaks.find((b) => b.ended_at === null)
      if (openBreak) {
        const startMs = new Date(openBreak.started_at).getTime()
        openBreak.ended_at = new Date(Math.max(nowMs, startMs + 1)).toISOString()
      }
      session.status = 'active'
      session.updated_at = nowIso
      break
    }

    case 'stop_study': {
      const session = state.sessions.find((s) => s.status === 'active' || s.status === 'on_break')
      if (!session) {
        throw new SpaceActionError('No active or paused study session found.', 409)
      }

      const startMs = new Date(session.start_time).getTime()
      let finalEndMs: number

      if (action.customEndIso) {
        const validated = validateSessionBounds(
          session.start_time,
          action.customEndIso,
          nowMs,
          state.sessions,
          session.id,
        )
        finalEndMs = validated.endMs
        session.breaks = clampBreaksToBounds(session.breaks, startMs, finalEndMs)
      } else if (session.status === 'on_break') {
        const openBreak = session.breaks.find((b) => b.ended_at === null)
        const openStartMs = openBreak ? new Date(openBreak.started_at).getTime() : nowMs
        if (openBreak && openStartMs > startMs) {
          finalEndMs = openStartMs
          session.breaks = session.breaks.filter((b) => b.id !== openBreak.id)
        } else {
          finalEndMs = Math.max(nowMs, startMs + 1000)
          session.breaks = clampBreaksToBounds(session.breaks, startMs, finalEndMs)
        }
      } else {
        finalEndMs = Math.max(nowMs, startMs + 1000)
      }

      session.status = 'completed'
      session.end_time = new Date(finalEndMs).toISOString()
      session.updated_at = nowIso
      break
    }

    case 'add_manual_session': {
      const { startMs, endMs } = validateSessionBounds(
        action.startIso,
        action.endIso,
        nowMs,
        state.sessions,
      )
      const cleanNote = action.note?.trim() ? action.note.trim().slice(0, 200) : null
      const manual: StudySessionWithBreaks = {
        id: createId(),
        user_id: 'student',
        start_time: new Date(startMs).toISOString(),
        end_time: new Date(endMs).toISOString(),
        status: 'completed',
        note: cleanNote,
        is_manual: true,
        created_at: nowIso,
        updated_at: nowIso,
        breaks: [],
      }
      state.sessions = sortSessionsDesc([manual, ...state.sessions])
      break
    }

    case 'update_session': {
      const target = state.sessions.find((s) => s.id === action.sessionId)
      if (!target) {
        throw new SpaceActionError('Study session not found.', 404)
      }
      if (target.status !== 'completed') {
        throw new SpaceActionError('Stop the session before editing its full time range.', 409)
      }

      const { startMs, endMs } = validateSessionBounds(
        action.startIso,
        action.endIso,
        nowMs,
        state.sessions,
        target.id,
      )

      target.start_time = new Date(startMs).toISOString()
      target.end_time = new Date(endMs).toISOString()
      target.note = action.note?.trim() ? action.note.trim().slice(0, 200) : null
      target.breaks = clampBreaksToBounds(target.breaks, startMs, endMs)
      target.updated_at = nowIso
      state.sessions = sortSessionsDesc(state.sessions)
      break
    }

    case 'delete_session': {
      const before = state.sessions.length
      state.sessions = state.sessions.filter((s) => s.id !== action.sessionId)
      if (state.sessions.length === before) {
        throw new SpaceActionError('Study session not found.', 404)
      }
      // Keep reaction history intact, clearing dangling session_id references cleanly
      state.reactions = state.reactions.map((r) =>
        r.session_id === action.sessionId ? { ...r, session_id: null } : r,
      )
      break
    }

    case 'update_settings': {
      const { patch } = action
      if (patch.spaceName !== undefined) {
        const clean = patch.spaceName.trim()
        if (!clean || clean.length > 80) {
          throw new SpaceActionError('Space title must be between 1 and 80 characters.')
        }
        state.spaceName = clean
      }
      if (patch.studentName !== undefined) {
        const clean = patch.studentName.trim()
        if (!clean || clean.length > 60) {
          throw new SpaceActionError('Student name must be between 1 and 60 characters.')
        }
        state.studentName = clean
      }
      if (patch.partnerName !== undefined) {
        const clean = patch.partnerName.trim()
        if (!clean || clean.length > 60) {
          throw new SpaceActionError('Partner name must be between 1 and 60 characters.')
        }
        state.partnerName = clean
      }
      if (patch.timezone !== undefined) {
        const tz = patch.timezone.trim()
        try {
          Intl.DateTimeFormat(undefined, { timeZone: tz })
        } catch {
          throw new SpaceActionError('Invalid timezone selected.')
        }
        state.settings.timezone = tz
      }
      if (patch.daily_goal_hours !== undefined) {
        const goal = Number(patch.daily_goal_hours)
        if (Number.isNaN(goal) || goal < 0.5 || goal > 18) {
          throw new SpaceActionError('Daily goal must be between 0.5 and 18 hours.')
        }
        state.settings.daily_goal_hours = goal
      }
      if (patch.custom_status_messages !== undefined) {
        state.settings.custom_status_messages = {
          studying:
            patch.custom_status_messages.studying.trim().slice(0, 120) ||
            DEFAULT_STATUS_MESSAGES.studying,
          on_break:
            patch.custom_status_messages.on_break.trim().slice(0, 120) ||
            DEFAULT_STATUS_MESSAGES.on_break,
          offline:
            patch.custom_status_messages.offline.trim().slice(0, 120) ||
            DEFAULT_STATUS_MESSAGES.offline,
        }
      }
      break
    }

    case 'send_reaction': {
      const allowedTypes = new Set(['love', 'keep_going', 'proud', 'hug', 'break', 'custom'])
      if (!allowedTypes.has(action.reactionType)) {
        throw new SpaceActionError('Unsupported reaction type.')
      }

      const cleanMsg = action.message?.trim() ? action.message.trim().slice(0, 240) : null
      if (action.reactionType === 'custom' && !cleanMsg) {
        throw new SpaceActionError('Please write a short message first.')
      }

      // Rate limit: minimum 4 seconds between reactions and max 12 in 60 seconds
      const latest = state.reactions[0]
      if (latest && nowMs - new Date(latest.created_at).getTime() < 4000) {
        throw new SpaceActionError('Please wait a few seconds before sending another reaction.', 429)
      }
      const recentCount = state.reactions.filter(
        (r) => nowMs - new Date(r.created_at).getTime() < 60_000,
      ).length
      if (recentCount >= 12) {
        throw new SpaceActionError('Too many reactions in a minute. Try again shortly.', 429)
      }

      const live = state.sessions.find((s) => s.status === 'active' || s.status === 'on_break')
      const reaction: Reaction = {
        id: createId(),
        space_id: 'default',
        session_id: live?.id ?? null,
        sender_id: 'partner',
        reaction_type: action.reactionType,
        message: cleanMsg,
        created_at: nowIso,
      }

      state.reactions = [reaction, ...state.reactions].slice(0, MAX_REACTIONS)
      break
    }

    case 'save_note': {
      const clean = action.content.trim().slice(0, 300)
      if (!clean) {
        throw new SpaceActionError('Please enter a short note first.')
      }
      state.partnerNotes = [
        {
          id: createId(),
          space_id: 'default',
          author_id: 'partner',
          content: clean,
          created_at: nowIso,
          updated_at: nowIso,
        },
        ...state.partnerNotes,
      ].slice(0, MAX_NOTES)
      break
    }

    case 'delete_note': {
      state.partnerNotes = state.partnerNotes.filter((n) => n.id !== action.noteId)
      break
    }

    default: {
      throw new SpaceActionError('Unknown action.')
    }
  }

  state.version = prevState.version + 1
  state.updatedAt = nowIso
  return state
}
