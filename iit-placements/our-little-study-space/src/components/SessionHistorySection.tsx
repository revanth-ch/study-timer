import { useState } from 'react'
import { Download, Pencil, Plus, Trash2, History, Coffee } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatHumanDuration } from '@/lib/format'
import { getSessionBreakDurationMs, getSessionNetDurationMs } from '@/lib/studyStats'
import {
  detectBrowserTimeZone,
  formatDateKeyShort,
  formatTimeInZone,
  toZonedDateKey,
} from '@/lib/timezone'
import type { StudySessionWithBreaks } from '@/types/database'

interface SessionHistorySectionProps {
  mode: 'student' | 'partner'
  sessions: StudySessionWithBreaks[]
  studentTimeZone: string
  nowMs: number
  onAddClick?: () => void
  onEditClick?: (session: StudySessionWithBreaks) => void
  onDeleteSession?: (sessionId: string) => Promise<{ error?: string }>
  onExportCsv?: () => void
}

export function SessionHistorySection({
  mode,
  sessions,
  studentTimeZone,
  nowMs,
  onAddClick,
  onEditClick,
  onDeleteSession,
  onExportCsv,
}: SessionHistorySectionProps) {
  const [showAll, setShowAll] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<StudySessionWithBreaks | null>(null)
  const [deleting, setDeleting] = useState(false)

  const viewerTz = detectBrowserTimeZone()
  const displayTz = mode === 'student' ? studentTimeZone : viewerTz

  const visibleSessions = showAll ? sessions : sessions.slice(0, mode === 'partner' ? 8 : 12)

  const confirmDelete = async () => {
    if (!deleteTarget || !onDeleteSession) return
    setDeleting(true)
    await onDeleteSession(deleteTarget.id)
    setDeleting(false)
    setDeleteTarget(null)
  }

  return (
    <>
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-teal-400" />
                {mode === 'student' ? 'Study History' : 'Recent Study Sessions'}
              </CardTitle>
              <CardDescription className="mt-1">
                {sessions.length === 0
                  ? 'Sessions will appear here once study begins.'
                  : `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} recorded · Times shown in ${displayTz}`}
              </CardDescription>
            </div>

            {mode === 'student' && (
              <div className="flex w-full sm:w-auto flex-wrap items-center gap-2.5">
                {sessions.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onExportCsv}
                    className="flex-1 sm:flex-none"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onAddClick}
                  className="flex-1 sm:flex-none"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Session
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-0 sm:pt-0">
          {sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] py-10 text-center text-sm text-zinc-500">
              No study sessions logged yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleSessions.map((session) => {
                const startMs = new Date(session.start_time).getTime()
                const dateKey = toZonedDateKey(startMs, displayTz)
                const netMs = getSessionNetDurationMs(session, nowMs)
                const breakMs = getSessionBreakDurationMs(session, nowMs)
                const isLive = session.status === 'active' || session.status === 'on_break'

                return (
                  <div
                    key={session.id}
                    className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 transition-colors hover:border-white/[0.11] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-zinc-100">
                          {formatDateKeyShort(dateKey)}
                        </span>
                        <span className="text-xs text-zinc-400 tabular-nums">
                          {formatTimeInZone(session.start_time, displayTz)} –{' '}
                          {session.end_time
                            ? formatTimeInZone(session.end_time, displayTz)
                            : 'Now'}
                        </span>

                        {session.status === 'active' && <Badge variant="mint">Studying</Badge>}
                        {session.status === 'on_break' && <Badge variant="amber">On Break</Badge>}
                        {session.status === 'completed' && session.is_manual && (
                          <Badge variant="muted">Manual</Badge>
                        )}
                        {breakMs >= 60_000 && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                            <Coffee className="h-3 w-3" />
                            {formatHumanDuration(breakMs)} break
                          </span>
                        )}
                      </div>

                      {session.note && (
                        <p className="text-xs text-zinc-400 break-words">{session.note}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.05] sm:border-t-0 sm:pt-0 sm:justify-end">
                      <span className="font-mono text-sm font-semibold text-teal-300 tabular-nums">
                        {formatHumanDuration(netMs, { showSecondsIfUnderMinute: true })}
                      </span>

                      {mode === 'student' && !isLive && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-zinc-400 hover:text-zinc-100"
                            onClick={() => onEditClick?.(session)}
                            aria-label="Edit session"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 text-zinc-400 hover:text-rose-300"
                            onClick={() => setDeleteTarget(session)}
                            aria-label="Delete session"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}

              {sessions.length > visibleSessions.length && (
                <div className="pt-2 text-center">
                  <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
                    Show all {sessions.length} sessions
                  </Button>
                </div>
              )}
              {showAll && sessions.length > 12 && (
                <div className="pt-2 text-center">
                  <Button variant="ghost" size="sm" onClick={() => setShowAll(false)}>
                    Show fewer
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this session?</DialogTitle>
            <DialogDescription>
              This permanently removes the session and recalculates all study statistics.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete Session'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
