import { useEffect, useMemo, useState } from 'react'
import { Heart, Send, StickyNote, Trash2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { formatRelativeTime } from '@/lib/format'
import { getReactionMeta, PRESET_REACTIONS } from '@/lib/reactions'
import { detectBrowserTimeZone, formatDateTimeInZone } from '@/lib/timezone'
import type { PartnerNote, Reaction, ReactionType, StudySessionWithBreaks } from '@/types/database'
import { cn } from '@/lib/utils'

interface ReactionsPanelProps {
  mode: 'student' | 'partner'
  reactions: Reaction[]
  partnerNotes: PartnerNote[]
  sessions: StudySessionWithBreaks[]
  partnerName: string
  studentName: string
  nowMs: number
  latestAnimatedReactionId?: string | null
  onSendReaction?: (type: ReactionType, message?: string) => Promise<{ error?: string }>
  onSaveNote?: (content: string) => Promise<{ error?: string }>
  onDeleteNote?: (noteId: string) => Promise<{ error?: string }>
}

const COOLDOWN_MS = 4000

export function ReactionsPanel({
  mode,
  reactions,
  partnerNotes,
  sessions,
  partnerName,
  studentName,
  nowMs,
  latestAnimatedReactionId,
  onSendReaction,
  onSaveNote,
  onDeleteNote,
}: ReactionsPanelProps) {
  const [customOpen, setCustomOpen] = useState(false)
  const [customMessage, setCustomMessage] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [sending, setSending] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  const [sentPulseEmoji, setSentPulseEmoji] = useState<string | null>(null)

  const viewerTz = detectBrowserTimeZone()
  const sessionsById = useMemo(
    () => new Map(sessions.map((s) => [s.id, s])),
    [sessions],
  )

  const cooldownRemainingSec = Math.max(0, Math.ceil((cooldownUntilMs - nowMs) / 1000))
  const isCoolingDown = cooldownRemainingSec > 0

  useEffect(() => {
    if (!sentPulseEmoji) return
    const timer = window.setTimeout(() => setSentPulseEmoji(null), 2200)
    return () => window.clearTimeout(timer)
  }, [sentPulseEmoji])

  const triggerReaction = async (type: ReactionType, msg?: string) => {
    if (!onSendReaction || sending || isCoolingDown) return
    setFeedbackError(null)
    setSending(true)
    const res = await onSendReaction(type, msg)
    setSending(false)

    if (res.error) {
      setFeedbackError(res.error)
      return
    }

    setCooldownUntilMs(Date.now() + COOLDOWN_MS)
    const meta = getReactionMeta(type)
    setSentPulseEmoji(meta.emoji)

    if (type === 'custom') {
      setCustomMessage('')
      setCustomOpen(false)
    }
  }

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = customMessage.trim()
    if (!clean) {
      setFeedbackError('Write a short message first.')
      return
    }
    await triggerReaction('custom', clean)
  }

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!onSaveNote || savingNote) return
    const clean = noteInput.trim()
    if (!clean) return
    setFeedbackError(null)
    setSavingNote(true)
    const res = await onSaveNote(clean)
    setSavingNote(false)
    if (res.error) {
      setFeedbackError(res.error)
    } else {
      setNoteInput('')
    }
  }

  const latestNote = partnerNotes[0] ?? null

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <Heart className="h-4 w-4 shrink-0 text-rose-400" />
              <span className="truncate">
                {mode === 'partner' ? 'Send Love & Encouragement' : `Notes from ${partnerName}`}
              </span>
            </CardTitle>
            <CardDescription className="mt-1">
              {mode === 'partner'
                ? `Delivered to ${studentName} in real time`
                : 'Live reactions and quiet encouragement'}
            </CardDescription>
          </div>
          {sentPulseEmoji && (
            <span className="shrink-0 rounded-full border border-rose-400/25 bg-rose-400/10 px-2.5 py-1 text-xs text-rose-200 animate-in fade-in zoom-in-95">
              Sent {sentPulseEmoji}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-0 sm:pt-0 space-y-5">
        {/* Partner Reaction Buttons */}
        {mode === 'partner' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
              {PRESET_REACTIONS.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  disabled={sending || isCoolingDown}
                  onClick={() => void triggerReaction(item.type)}
                  className={cn(
                    'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition-all',
                    'hover:border-rose-400/30 hover:bg-rose-400/10 active:scale-[0.97]',
                    'disabled:opacity-50 disabled:pointer-events-none',
                  )}
                >
                  <span className="text-base leading-none shrink-0">{item.emoji}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setCustomOpen((v) => !v)}
                className={cn(
                  'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-all',
                  customOpen
                    ? 'border-teal-400/35 bg-teal-400/15 text-teal-200'
                    : 'border-white/[0.08] bg-white/[0.03] text-zinc-200 hover:border-teal-400/30 hover:bg-teal-400/10',
                )}
              >
                <span className="text-base leading-none shrink-0">💌</span>
                <span className="truncate">Message</span>
              </button>
            </div>

            {customOpen && (
              <form onSubmit={(e) => void handleCustomSubmit(e)} className="flex items-center gap-2">
                <Input
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  placeholder={`Write something warm for ${studentName}...`}
                  maxLength={240}
                  disabled={sending}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={sending || isCoolingDown}
                  aria-label="Send message"
                  className="h-11 w-11 sm:h-10 sm:w-10 shrink-0"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            )}

            {isCoolingDown && (
              <p className="text-[11px] text-zinc-500">
                Ready for next reaction in {cooldownRemainingSec}s
              </p>
            )}
          </div>
        )}

        {/* Shared Pinned Note */}
        {(latestNote || mode === 'partner') && (
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-300/80" />
                {mode === 'partner' ? 'Shared Note' : `Pinned Note from ${partnerName}`}
              </span>
              {mode === 'partner' && latestNote && onDeleteNote && (
                <button
                  type="button"
                  onClick={() => void onDeleteNote(latestNote.id)}
                  className="-mr-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.06] hover:text-rose-300 transition-colors"
                  aria-label="Remove note"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {latestNote ? (
              <p className="text-sm text-zinc-200 leading-relaxed break-words">
                &ldquo;{latestNote.content}&rdquo;
              </p>
            ) : (
              <p className="text-xs text-zinc-500">
                Leave a little encouraging note that stays pinned on his desk.
              </p>
            )}

            {mode === 'partner' && (
              <form onSubmit={(e) => void handleSaveNote(e)} className="flex items-center gap-2 pt-1">
                <Input
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Update encouraging note..."
                  maxLength={300}
                  disabled={savingNote}
                  className="min-w-0 flex-1"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={savingNote || !noteInput.trim()}
                  className="h-11 sm:h-10 px-4 shrink-0"
                >
                  Pin
                </Button>
              </form>
            )}
          </div>
        )}

        {feedbackError && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            {feedbackError}
          </p>
        )}

        <Separator />

        {/* Reaction History */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            {mode === 'partner' ? 'Your Reaction History' : 'Recent Reactions'}
          </p>

          {reactions.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500">
              {mode === 'partner'
                ? 'No reactions sent yet — tap one above to say hi.'
                : 'Reactions from your partner will appear here in real time.'}
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {reactions.slice(0, 25).map((reaction) => {
                const meta = getReactionMeta(reaction.reaction_type)
                const linkedSession = reaction.session_id
                  ? sessionsById.get(reaction.session_id)
                  : undefined
                const isFresh = latestAnimatedReactionId === reaction.id

                return (
                  <div
                    key={reaction.id}
                    className={cn(
                      'flex items-start gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-2.5 transition-all',
                      isFresh &&
                        'border-rose-400/40 bg-rose-400/10 shadow-[0_0_24px_-10px_rgba(251,113,133,0.45)]',
                    )}
                  >
                    <span className="mt-0.5 text-lg leading-none shrink-0">{meta.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-zinc-200 break-words">
                        {reaction.message ? reaction.message : meta.label}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
                        <span title={formatDateTimeInZone(reaction.created_at, viewerTz)}>
                          {formatRelativeTime(reaction.created_at, nowMs)}
                        </span>
                        <span>·</span>
                        <span>
                          {linkedSession
                            ? `Session (${formatDateTimeInZone(linkedSession.start_time, viewerTz)})`
                            : 'While resting'}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
