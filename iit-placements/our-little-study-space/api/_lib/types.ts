export type SessionStatus = 'active' | 'on_break' | 'completed'

export type LiveStudyState = 'studying' | 'on_break' | 'offline'

export type ReactionType = 'love' | 'keep_going' | 'proud' | 'hug' | 'break' | 'custom'

export interface SessionBreak {
  id: string
  session_id: string
  started_at: string
  ended_at: string | null
  created_at: string
}

export interface StudySession {
  id: string
  user_id: string
  start_time: string
  end_time: string | null
  status: SessionStatus
  note: string | null
  is_manual: boolean
  created_at: string
  updated_at: string
}

export interface StudySessionWithBreaks extends StudySession {
  breaks: SessionBreak[]
}

export interface Reaction {
  id: string
  space_id: string
  session_id: string | null
  sender_id: string
  reaction_type: ReactionType
  message: string | null
  created_at: string
}

export interface PartnerNote {
  id: string
  space_id: string
  author_id: string
  content: string
  created_at: string
  updated_at: string
}

export interface CustomStatusMessages {
  studying: string
  on_break: string
  offline: string
}

export interface StudentSettings {
  timezone: string
  daily_goal_hours: number
  custom_status_messages: CustomStatusMessages
}

export interface SpaceState {
  version: number
  updatedAt: string
  spaceName: string
  studentName: string
  partnerName: string
  settings: StudentSettings
  sessions: StudySessionWithBreaks[]
  reactions: Reaction[]
  partnerNotes: PartnerNote[]
}

export type SpaceAction =
  | { action: 'start_study'; note?: string }
  | { action: 'take_break' }
  | { action: 'resume_study' }
  | { action: 'stop_study'; customEndIso?: string }
  | { action: 'add_manual_session'; startIso: string; endIso: string; note?: string }
  | { action: 'update_session'; sessionId: string; startIso: string; endIso: string; note?: string }
  | { action: 'delete_session'; sessionId: string }
  | {
      action: 'update_settings'
      patch: {
        spaceName?: string
        studentName?: string
        partnerName?: string
        timezone?: string
        daily_goal_hours?: number
        custom_status_messages?: CustomStatusMessages
      }
    }
  | { action: 'send_reaction'; reactionType: ReactionType; message?: string }
  | { action: 'save_note'; content: string }
  | { action: 'delete_note'; noteId: string }

export type SpaceGetResponse =
  | {
      unchanged: true
      version: number
      serverNowMs: number
      storageMode: 'redis' | 'file'
    }
  | {
      unchanged: false
      state: SpaceState
      serverNowMs: number
      storageMode: 'redis' | 'file'
    }

export interface SpaceMutateResponse {
  state: SpaceState
  serverNowMs: number
  storageMode: 'redis' | 'file'
}

export const DEFAULT_STATUS_MESSAGES: CustomStatusMessages = {
  studying: "He's studying right now ❤️",
  on_break: 'Taking a little break ☕',
  offline: 'Done for today. Proud of the effort.',
}
