import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  CustomStatusMessages,
  Reaction,
  ReactionType,
  SpaceAction,
  SpaceGetResponse,
  SpaceMutateResponse,
  SpaceState,
} from '@/types/database'
import { extractFriendlyError } from '@/lib/errors'

export type RealtimeConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline'

const CACHE_KEY = 'olss_cached_space_v1'
const CHANNEL_NAME = 'our-little-study-space-sync'

interface CachedSnapshot {
  state: SpaceState
  serverOffsetMs: number
  lastSyncedAtMs: number
}

function readCachedSnapshot(): CachedSnapshot | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedSnapshot
    if (parsed && parsed.state && Array.isArray(parsed.state.sessions)) {
      return parsed
    }
  } catch {
    // Ignore malformed localStorage
  }
  return null
}

function writeCachedSnapshot(snapshot: CachedSnapshot): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot))
  } catch {
    // Ignore storage quota errors
  }
}

export function useStudySpace(options?: {
  onIncomingReaction?: (reaction: Reaction) => void
  viewerRole?: 'student' | 'partner'
}) {
  const cached = useMemo(() => readCachedSnapshot(), [])

  const [loading, setLoading] = useState(!cached)
  const [error, setError] = useState<string | null>(null)
  const [storageUnconfigured, setStorageUnconfigured] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const [state, setState] = useState<SpaceState | null>(cached?.state ?? null)
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(cached?.serverOffsetMs ?? 0)
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + (cached?.serverOffsetMs ?? 0))
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(
    cached?.lastSyncedAtMs ?? null,
  )
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeConnectionStatus>('connecting')

  const serverOffsetRef = useRef(serverOffsetMs)
  serverOffsetRef.current = serverOffsetMs

  const stateRef = useRef<SpaceState | null>(state)
  stateRef.current = state

  const seenReactionIdsRef = useRef<Set<string> | null>(null)
  const onIncomingReactionRef = useRef(options?.onIncomingReaction)
  onIncomingReactionRef.current = options?.onIncomingReaction

  const channelRef = useRef<BroadcastChannel | null>(null)

  const applyAuthoritativeState = useCallback(
    (nextState: SpaceState, serverNowMs: number, rttMidpointMs: number) => {
      const offset = serverNowMs - rttMidpointMs
      const syncedNow = Date.now() + offset

      setServerOffsetMs(offset)
      serverOffsetRef.current = offset
      setNowMs(syncedNow)
      setLastSyncedAtMs(syncedNow)
      setError(null)
      setStorageUnconfigured(false)
      setRealtimeStatus('connected')

      if (seenReactionIdsRef.current === null) {
        seenReactionIdsRef.current = new Set(nextState.reactions.map((r) => r.id))
      } else {
        const newlyArrived = nextState.reactions.filter(
          (r) => !seenReactionIdsRef.current!.has(r.id),
        )
        for (const r of nextState.reactions) {
          seenReactionIdsRef.current.add(r.id)
        }
        if (options?.viewerRole === 'student' && newlyArrived.length > 0) {
          onIncomingReactionRef.current?.(newlyArrived[0])
        }
      }

      setState(nextState)
      stateRef.current = nextState
      writeCachedSnapshot({
        state: nextState,
        serverOffsetMs: offset,
        lastSyncedAtMs: syncedNow,
      })
    },
    [options?.viewerRole],
  )

  const syncNow = useCallback(
    async (forceFull = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false)
        setRealtimeStatus('offline')
        setLoading(false)
        return
      }

      try {
        const currentVersion = !forceFull && stateRef.current ? stateRef.current.version : null
        const url =
          currentVersion !== null
            ? `/api/space?sinceVersion=${encodeURIComponent(String(currentVersion))}`
            : '/api/space'

        const t0 = Date.now()
        const response = await fetch(url, {
          method: 'GET',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        })
        const t1 = Date.now()
        const midpoint = (t0 + t1) / 2

        const body = (await response.json()) as SpaceGetResponse & { error?: string }

        if (!response.ok) {
          if (response.status === 503 && body.error?.includes('STORAGE_NOT_CONFIGURED')) {
            setStorageUnconfigured(true)
          }
          throw new Error(body.error || `Sync failed (${response.status})`)
        }

        if (body.unchanged) {
          const offset = body.serverNowMs - midpoint
          const syncedNow = Date.now() + offset
          setServerOffsetMs(offset)
          serverOffsetRef.current = offset
          setNowMs(syncedNow)
          setLastSyncedAtMs(syncedNow)
          setError(null)
          setStorageUnconfigured(false)
          setRealtimeStatus('connected')
        } else {
          applyAuthoritativeState(body.state, body.serverNowMs, midpoint)
        }
      } catch (err) {
        const msg = extractFriendlyError(err, 'Unable to reach sync server.')
        setError(msg)
        setRealtimeStatus(navigator.onLine ? 'reconnecting' : 'offline')
      } finally {
        setLoading(false)
      }
    },
    [applyAuthoritativeState],
  )

  useEffect(() => {
    void syncNow(true)

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(CHANNEL_NAME)
      channelRef.current = bc
      bc.onmessage = (event) => {
        const msg = event.data as { state?: SpaceState; serverNowMs?: number }
        if (msg?.state && typeof msg.serverNowMs === 'number') {
          applyAuthoritativeState(msg.state, msg.serverNowMs, Date.now())
        }
      }
    }

    return () => {
      channelRef.current?.close()
      channelRef.current = null
    }
  }, [applyAuthoritativeState, syncNow])

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetRef.current)
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      setRealtimeStatus('connecting')
      void syncNow(false)
    }
    const handleOffline = () => {
      setIsOnline(false)
      setRealtimeStatus('offline')
    }
    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncNow(false)
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('focus', handleFocusOrVisible)
    document.addEventListener('visibilitychange', handleFocusOrVisible)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('focus', handleFocusOrVisible)
      document.removeEventListener('visibilitychange', handleFocusOrVisible)
    }
  }, [syncNow])

  const hasLiveSession = useMemo(
    () => Boolean(state?.sessions.some((s) => s.status === 'active' || s.status === 'on_break')),
    [state?.sessions],
  )

  useEffect(() => {
    if (!isOnline) return
    const intervalMs = hasLiveSession ? 2000 : 4000
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncNow(false)
      }
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [hasLiveSession, isOnline, syncNow])

  const sendMutation = useCallback(
    async (payload: SpaceAction): Promise<{ error?: string }> => {
      setActionLoading(true)
      const attemptPost = async () => {
        const t0 = Date.now()
        const response = await fetch('/api/space', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const t1 = Date.now()
        const body = (await response.json()) as SpaceMutateResponse & { error?: string }

        if (!response.ok) {
          if (response.status === 503 && body.error?.includes('STORAGE_NOT_CONFIGURED')) {
            setStorageUnconfigured(true)
          }
          const err = new Error(body.error || 'Action failed.')
          ;(err as Error & { status?: number }).status = response.status
          throw err
        }

        applyAuthoritativeState(body.state, body.serverNowMs, (t0 + t1) / 2)
        channelRef.current?.postMessage({
          state: body.state,
          serverNowMs: body.serverNowMs,
        })
      }

      try {
        try {
          await attemptPost()
        } catch (firstErr) {
          const status = (firstErr as Error & { status?: number }).status
          if (!status || status >= 500 || status === 409) {
            await new Promise((r) => setTimeout(r, 350))
            await attemptPost()
          } else {
            throw firstErr
          }
        }
        return {}
      } catch (err) {
        const friendly = extractFriendlyError(err)
        void syncNow(true)
        return { error: friendly }
      } finally {
        setActionLoading(false)
      }
    },
    [applyAuthoritativeState, syncNow],
  )

  const liveSession = useMemo(
    () =>
      state?.sessions.find((s) => s.status === 'active' || s.status === 'on_break') ?? null,
    [state?.sessions],
  )

  return {
    loading,
    error,
    storageUnconfigured,
    actionLoading,
    spaceName: state?.spaceName ?? 'Our Little Study Space',
    studentName: state?.studentName ?? 'Student',
    partnerName: state?.partnerName ?? 'Partner',
    settings: state?.settings ?? null,
    sessions: state?.sessions ?? [],
    liveSession,
    reactions: state?.reactions ?? [],
    partnerNotes: state?.partnerNotes ?? [],
    nowMs,
    lastSyncedAtMs,
    isOnline,
    realtimeStatus,
    refetch: () => syncNow(true),
    startStudy: (note?: string) => sendMutation({ action: 'start_study', note }),
    takeBreak: () => sendMutation({ action: 'take_break' }),
    resumeStudy: () => sendMutation({ action: 'resume_study' }),
    stopStudy: (customEndIso?: string) => sendMutation({ action: 'stop_study', customEndIso }),
    addManualSession: (startIso: string, endIso: string, note?: string) =>
      sendMutation({ action: 'add_manual_session', startIso, endIso, note }),
    updateCompletedSession: (sessionId: string, startIso: string, endIso: string, note?: string) =>
      sendMutation({ action: 'update_session', sessionId, startIso, endIso, note }),
    deleteSession: (sessionId: string) => sendMutation({ action: 'delete_session', sessionId }),
    updateSettings: (patch: {
      spaceName?: string
      studentName?: string
      partnerName?: string
      timezone?: string
      daily_goal_hours?: number
      custom_status_messages?: CustomStatusMessages
    }) => sendMutation({ action: 'update_settings', patch }),
    sendReaction: (reactionType: ReactionType, message?: string) =>
      sendMutation({ action: 'send_reaction', reactionType, message }),
    savePartnerNote: (content: string) => sendMutation({ action: 'save_note', content }),
    deletePartnerNote: (noteId: string) => sendMutation({ action: 'delete_note', noteId }),
  }
}
