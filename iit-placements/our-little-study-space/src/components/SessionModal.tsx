import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatHumanDuration } from '@/lib/format'
import { fromDateTimeLocalInput, toDateTimeLocalInput } from '@/lib/timezone'
import { validateCustomStopTime, validateManualOrEditedSession } from '@/lib/validation'
import type { StudySessionWithBreaks } from '@/types/database'

export type SessionModalMode =
  | { type: 'closed' }
  | { type: 'add' }
  | { type: 'edit'; session: StudySessionWithBreaks }
  | { type: 'custom_stop'; session: StudySessionWithBreaks }

interface SessionModalProps {
  mode: SessionModalMode
  onClose: () => void
  studentTimeZone: string
  nowMs: number
  existingSessions: StudySessionWithBreaks[]
  onAddManual: (startIso: string, endIso: string, note?: string) => Promise<{ error?: string }>
  onUpdateCompleted: (
    sessionId: string,
    startIso: string,
    endIso: string,
    note?: string,
  ) => Promise<{ error?: string }>
  onCustomStop: (endIso: string) => Promise<{ error?: string }>
}

export function SessionModal({
  mode,
  onClose,
  studentTimeZone,
  nowMs,
  existingSessions,
  onAddManual,
  onUpdateCompleted,
  onCustomStop,
}: SessionModalProps) {
  const [startLocal, setStartLocal] = useState('')
  const [endLocal, setEndLocal] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    setFormError(null)
    if (mode.type === 'add') {
      const endDefaultIso = new Date(nowMs).toISOString()
      const startDefaultIso = new Date(nowMs - 60 * 60 * 1000).toISOString()
      setStartLocal(toDateTimeLocalInput(startDefaultIso, studentTimeZone))
      setEndLocal(toDateTimeLocalInput(endDefaultIso, studentTimeZone))
      setNote('')
    } else if (mode.type === 'edit') {
      setStartLocal(toDateTimeLocalInput(mode.session.start_time, studentTimeZone))
      setEndLocal(
        toDateTimeLocalInput(
          mode.session.end_time ?? new Date(nowMs).toISOString(),
          studentTimeZone,
        ),
      )
      setNote(mode.session.note ?? '')
    } else if (mode.type === 'custom_stop') {
      setStartLocal(toDateTimeLocalInput(mode.session.start_time, studentTimeZone))
      const suggestedEnd = Math.min(
        nowMs,
        new Date(mode.session.start_time).getTime() + 2 * 60 * 60 * 1000,
      )
      setEndLocal(toDateTimeLocalInput(new Date(suggestedEnd).toISOString(), studentTimeZone))
      setNote(mode.session.note ?? '')
    }
  }, [mode, nowMs, studentTimeZone])

  const startIso = startLocal ? fromDateTimeLocalInput(startLocal, studentTimeZone) : null
  const endIso = endLocal ? fromDateTimeLocalInput(endLocal, studentTimeZone) : null

  const previewMs =
    startIso && endIso
      ? Math.max(0, new Date(endIso).getTime() - new Date(startIso).getTime())
      : 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (mode.type === 'custom_stop') {
      const check = validateCustomStopTime({
        session: mode.session,
        customEndIso: endIso,
        nowMs,
        existingSessions,
      })
      if (!check.valid || !endIso) {
        setFormError(check.error ?? 'Invalid end time.')
        return
      }
      setSubmitting(true)
      const res = await onCustomStop(endIso)
      setSubmitting(false)
      if (res.error) {
        setFormError(res.error)
      } else {
        onClose()
      }
      return
    }

    const validation = validateManualOrEditedSession({
      startIso,
      endIso,
      nowMs,
      existingSessions,
      ignoreSessionId: mode.type === 'edit' ? mode.session.id : undefined,
    })

    if (!validation.valid || !startIso || !endIso) {
      setFormError(validation.error ?? 'Invalid session bounds.')
      return
    }

    setSubmitting(true)
    const res =
      mode.type === 'add'
        ? await onAddManual(startIso, endIso, note)
        : mode.type === 'edit'
          ? await onUpdateCompleted(mode.session.id, startIso, endIso, note)
          : {}

    setSubmitting(false)
    if (res.error) {
      setFormError(res.error)
    } else {
      onClose()
    }
  }

  const title =
    mode.type === 'add'
      ? 'Log a Study Session'
      : mode.type === 'edit'
        ? 'Edit Study Session'
        : 'Set Actual End Time'

  const description =
    mode.type === 'custom_stop'
      ? `Choose when you actually finished studying (${studentTimeZone}).`
      : `Times are interpreted in your study timezone (${studentTimeZone}). Overlapping sessions are prevented.`

  return (
    <Dialog open={mode.type !== 'closed'} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 mt-1">
          <div className="space-y-2">
            <Label htmlFor="session-start">Start time</Label>
            <Input
              id="session-start"
              type="datetime-local"
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
              disabled={mode.type === 'custom_stop' || submitting}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="session-end">End time</Label>
            <Input
              id="session-end"
              type="datetime-local"
              value={endLocal}
              onChange={(e) => setEndLocal(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          {mode.type !== 'custom_stop' && (
            <div className="space-y-2">
              <Label htmlFor="session-note">Subject / Note (optional)</Label>
              <Input
                id="session-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Algorithms practice, Mock test review"
                maxLength={200}
                disabled={submitting}
              />
            </div>
          )}

          {previewMs > 0 && (
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300 flex items-center justify-between">
              <span className="text-zinc-400">Span duration</span>
              <span className="font-semibold text-teal-300 tabular-nums">
                {formatHumanDuration(previewMs, { showSecondsIfUnderMinute: true })}
              </span>
            </div>
          )}

          {formError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={submitting}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
              {submitting
                ? 'Saving...'
                : mode.type === 'add'
                  ? 'Add Session'
                  : mode.type === 'edit'
                    ? 'Save Changes'
                    : 'Stop & Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
