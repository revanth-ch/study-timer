import { useState } from 'react'
import { Coffee, Play, Square, RotateCcw, Clock, AlertTriangle, Sparkles } from 'lucide-react'
import type {
  CustomStatusMessages,
  LiveStudyState,
  StudySessionWithBreaks,
} from '@/types/database'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { formatClockHMS, formatGoalHours, formatHumanDuration } from '@/lib/format'
import { getCurrentBreakElapsedMs, getSessionNetDurationMs } from '@/lib/studyStats'
import { detectBrowserTimeZone, formatTimeInZone } from '@/lib/timezone'
import { cn } from '@/lib/utils'

interface StudyClockCardProps {
  mode: 'student' | 'partner'
  studentName: string
  liveSession: StudySessionWithBreaks | null
  todayMs: number
  dailyGoalHours: number
  currentStreakDays: number
  studiedToday: boolean
  studentTimeZone: string
  statusMessages: CustomStatusMessages
  nowMs: number
  actionLoading?: boolean
  onStart?: (note?: string) => Promise<void>
  onTakeBreak?: () => Promise<void>
  onResume?: () => Promise<void>
  onStop?: () => Promise<void>
  onOpenCustomStop?: () => void
}

const LONG_SESSION_WARNING_MS = 6 * 60 * 60 * 1000

export function StudyClockCard({
  mode,
  studentName,
  liveSession,
  todayMs,
  dailyGoalHours,
  currentStreakDays,
  studiedToday,
  studentTimeZone,
  statusMessages,
  nowMs,
  actionLoading = false,
  onStart,
  onTakeBreak,
  onResume,
  onStop,
  onOpenCustomStop,
}: StudyClockCardProps) {
  const [sessionNote, setSessionNote] = useState('')
  const [dismissedLongWarningId, setDismissedLongWarningId] = useState<string | null>(null)

  const liveState: LiveStudyState =
    liveSession?.status === 'active'
      ? 'studying'
      : liveSession?.status === 'on_break'
        ? 'on_break'
        : 'offline'

  const sessionElapsedMs = liveSession ? getSessionNetDurationMs(liveSession, nowMs) : 0
  const breakElapsedMs = getCurrentBreakElapsedMs(liveSession, nowMs)
  const goalMs = Math.max(1, dailyGoalHours * 3_600_000)
  const goalPct = Math.min(100, Math.round((todayMs / goalMs) * 100))

  const viewerTz = detectBrowserTimeZone()
  const timeZoneDiffers = viewerTz !== studentTimeZone

  const showForgottenBanner =
    mode === 'student' &&
    liveSession !== null &&
    dismissedLongWarningId !== liveSession.id &&
    nowMs - new Date(liveSession.start_time).getTime() >= LONG_SESSION_WARNING_MS

  const statusLabel =
    liveState === 'studying' ? 'Studying' : liveState === 'on_break' ? 'On Break' : 'Offline'

  const warmBannerMessage =
    liveState === 'studying'
      ? statusMessages.studying
      : liveState === 'on_break'
        ? statusMessages.on_break
        : statusMessages.offline

  const handleStartClick = async () => {
    if (!onStart) return
    await onStart(sessionNote)
    setSessionNote('')
  }

  return (
    <Card
      className={cn(
        'relative overflow-hidden transition-all duration-500',
        liveState === 'studying' &&
          'border-teal-400/25 shadow-[0_0_50px_-24px_rgba(45,212,191,0.35)]',
        liveState === 'on_break' &&
          'border-amber-400/25 shadow-[0_0_50px_-24px_rgba(251,191,36,0.22)]',
      )}
    >
      <div
        className={cn(
          'h-[2px] w-full transition-colors duration-500',
          liveState === 'studying' &&
            'bg-gradient-to-r from-transparent via-teal-400/70 to-transparent',
          liveState === 'on_break' &&
            'bg-gradient-to-r from-transparent via-amber-400/60 to-transparent',
          liveState === 'offline' &&
            'bg-gradient-to-r from-transparent via-white/10 to-transparent',
        )}
      />

      <CardContent className="p-5 sm:p-7">
        {/* Top Status Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge
              variant={
                liveState === 'studying' ? 'mint' : liveState === 'on_break' ? 'amber' : 'muted'
              }
              className="px-3 py-1 text-xs shrink-0"
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  liveState === 'studying' && 'bg-teal-400 animate-pulse-soft',
                  liveState === 'on_break' && 'bg-amber-400',
                  liveState === 'offline' && 'bg-zinc-500',
                )}
              />
              {statusLabel}
            </Badge>

            {liveSession?.note && (
              <span className="inline-flex max-w-full sm:max-w-xs items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-zinc-300">
                <Sparkles className="h-3 w-3 shrink-0 text-teal-400" />
                <span className="truncate">{liveSession.note}</span>
              </span>
            )}
          </div>

          {currentStreakDays > 0 && (
            <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs text-zinc-300 shrink-0">
              {currentStreakDays}d streak{!studiedToday ? ' · keep it warm today' : ''}
            </span>
          )}
        </div>

        {/* Partner Personal Status Message */}
        {mode === 'partner' && (
          <p className="mt-4 text-base sm:text-lg font-medium text-zinc-200 tracking-tight leading-snug">
            {warmBannerMessage}
          </p>
        )}

        {/* Main Digital Table Clock Display & Responsive Controls */}
        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-widest text-zinc-500">
              {liveSession ? 'Current Session' : 'Ready when you are'}
            </p>
            <div
              className={cn(
                'mt-1.5 font-mono text-[2.75rem] leading-none sm:text-5xl xl:text-[3.5rem] font-semibold tracking-tight tabular-nums transition-colors',
                liveState === 'studying' && 'text-zinc-50',
                liveState === 'on_break' && 'text-amber-100/90',
                liveState === 'offline' && 'text-zinc-500',
              )}
            >
              {formatClockHMS(sessionElapsedMs)}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
              {liveSession ? (
                <>
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    <span>Started at</span>
                    <span className="text-zinc-200 font-medium">
                      {formatTimeInZone(liveSession.start_time, viewerTz)}
                    </span>
                    {timeZoneDiffers && (
                      <span className="text-zinc-500">
                        ({formatTimeInZone(liveSession.start_time, studentTimeZone)} {studentName}
                        &apos;s time)
                      </span>
                    )}
                  </span>
                  {liveState === 'on_break' && (
                    <span className="inline-flex items-center gap-1.5 text-amber-300/90 font-mono tabular-nums">
                      <Coffee className="h-3.5 w-3.5 shrink-0" />
                      Break: {formatClockHMS(breakElapsedMs)}
                    </span>
                  )}
                </>
              ) : (
                <span>
                  {mode === 'student'
                    ? 'Press Start Study to sync your table session live.'
                    : `${studentName} is currently away from the desk.`}
                </span>
              )}
            </div>
          </div>

          {/* Student Timer Controls */}
          {mode === 'student' && (
            <div className="w-full sm:w-auto flex flex-col gap-2.5">
              {liveState === 'offline' && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full">
                  <Input
                    value={sessionNote}
                    onChange={(e) => setSessionNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !actionLoading) {
                        void handleStartClick()
                      }
                    }}
                    placeholder="What are you studying? (optional)"
                    maxLength={120}
                    className="w-full sm:w-52 h-11 bg-[#0b0d11]"
                    disabled={actionLoading}
                  />
                  <Button
                    size="lg"
                    onClick={() => void handleStartClick()}
                    disabled={actionLoading}
                    className="w-full sm:w-auto font-semibold"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Start Study
                  </Button>
                </div>
              )}

              {liveState === 'studying' && (
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 w-full sm:w-auto">
                  <Button
                    variant="amber"
                    size="lg"
                    onClick={() => void onTakeBreak?.()}
                    disabled={actionLoading}
                    className="w-full sm:w-auto"
                  >
                    <Coffee className="h-4 w-4" />
                    Take a Break
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => void onStop?.()}
                    disabled={actionLoading}
                    className="w-full sm:w-auto"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Study
                  </Button>
                </div>
              )}

              {liveState === 'on_break' && (
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 w-full sm:w-auto">
                  <Button
                    size="lg"
                    onClick={() => void onResume?.()}
                    disabled={actionLoading}
                    className="w-full sm:w-auto"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Resume Study
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => void onStop?.()}
                    disabled={actionLoading}
                    className="w-full sm:w-auto"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Study
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Forgotten Timer Safety Banner */}
        {showForgottenBanner && (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-xs text-amber-100 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
              <div>
                <p className="font-medium">This session has been open for over 6 hours.</p>
                <p className="text-amber-200/80 mt-0.5">
                  Still studying, or did you forget to stop your clock earlier?
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
              <Button
                size="sm"
                variant="amber"
                onClick={() => onOpenCustomStop?.()}
                disabled={actionLoading}
                className="flex-1 sm:flex-none"
              >
                Set Actual End Time
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void onStop?.()}
                disabled={actionLoading}
                className="flex-1 sm:flex-none"
              >
                Stop Now
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDismissedLongWarningId(liveSession.id)}
                className="w-full sm:w-auto"
              >
                Still Studying
              </Button>
            </div>
          </div>
        )}

        {/* Today's Total & Daily Goal Progress */}
        <div className="mt-6 pt-5 border-t border-white/[0.07]">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <div className="flex items-baseline gap-2">
              <span className="text-zinc-400 text-xs">Today&apos;s total</span>
              <span className="font-semibold text-zinc-100 tabular-nums text-base">
                {formatHumanDuration(todayMs)}
              </span>
            </div>
            <span className="text-xs text-zinc-400 tabular-nums">
              Daily goal: {formatGoalHours(dailyGoalHours)} ({goalPct}%)
            </span>
          </div>
          <Progress
            value={goalPct}
            className="mt-2.5 h-1.5 bg-white/[0.06]"
            indicatorClassName={cn(
              goalPct >= 100
                ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.6)]'
                : 'bg-teal-400',
            )}
          />
        </div>
      </CardContent>
    </Card>
  )
}
