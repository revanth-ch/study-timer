import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Database, ExternalLink, Settings, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useToast } from '@/components/ui/toast'
import { SyncStatusPill } from '@/components/SyncStatusPill'
import { StudyClockCard } from '@/components/StudyClockCard'
import { StudyStatsGrid } from '@/components/StudyStatsGrid'
import { StudyProgressChart, type ChartRangePreset } from '@/components/StudyProgressChart'
import { MilestonesStrip } from '@/components/MilestonesStrip'
import { SessionHistorySection } from '@/components/SessionHistorySection'
import { SessionModal, type SessionModalMode } from '@/components/SessionModal'
import { ReactionsPanel } from '@/components/ReactionsPanel'
import { SettingsDialog } from '@/components/SettingsDialog'
import { useStudySpace } from '@/hooks/useStudySpace'
import { buildStudyHistoryCsv, downloadCsvFile } from '@/lib/csvExport'
import { getReactionMeta } from '@/lib/reactions'
import { computeStudyMetrics } from '@/lib/studyStats'
import { addCalendarDays, detectBrowserTimeZone, toZonedDateKey } from '@/lib/timezone'
import { DEFAULT_STATUS_MESSAGES, type Reaction } from '@/types/database'

export function StudentDashboardPage() {
  const { pushToast } = useToast()

  const [latestAnimatedReactionId, setLatestAnimatedReactionId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sessionModal, setSessionModal] = useState<SessionModalMode>({ type: 'closed' })
  const [chartPreset, setChartPreset] = useState<ChartRangePreset>('7d')
  const [customStartKey, setCustomStartKey] = useState('')
  const [customEndKey, setCustomEndKey] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)

  const handleIncomingReaction = useCallback(
    (reaction: Reaction) => {
      const meta = getReactionMeta(reaction.reaction_type)
      setLatestAnimatedReactionId(reaction.id)
      pushToast({
        tone: 'rose',
        emoji: meta.emoji,
        title: reaction.message ? reaction.message : meta.label,
        description: 'Sent from your shared space just now',
      })
    },
    [pushToast],
  )

  useEffect(() => {
    if (!latestAnimatedReactionId) return
    const timer = window.setTimeout(() => setLatestAnimatedReactionId(null), 6500)
    return () => window.clearTimeout(timer)
  }, [latestAnimatedReactionId])

  const spaceData = useStudySpace({
    onIncomingReaction: handleIncomingReaction,
    viewerRole: 'student',
  })

  const studentTimeZone = spaceData.settings?.timezone ?? detectBrowserTimeZone()
  const todayKey = toZonedDateKey(spaceData.nowMs, studentTimeZone)

  useEffect(() => {
    if (!customEndKey) setCustomEndKey(todayKey)
    if (!customStartKey) setCustomStartKey(addCalendarDays(todayKey, -13))
  }, [customEndKey, customStartKey, todayKey])

  const { rangeStartKey, rangeEndKey, rangeLabel } = useMemo(() => {
    if (chartPreset === '7d') {
      return {
        rangeStartKey: addCalendarDays(todayKey, -6),
        rangeEndKey: todayKey,
        rangeLabel: '7d',
      }
    }
    if (chartPreset === '30d') {
      return {
        rangeStartKey: addCalendarDays(todayKey, -29),
        rangeEndKey: todayKey,
        rangeLabel: '30d',
      }
    }
    if (chartPreset === '90d') {
      return {
        rangeStartKey: addCalendarDays(todayKey, -89),
        rangeEndKey: todayKey,
        rangeLabel: '90d',
      }
    }
    const start = customStartKey || addCalendarDays(todayKey, -13)
    const end = customEndKey || todayKey
    return {
      rangeStartKey: start <= end ? start : end,
      rangeEndKey: end >= start ? end : start,
      rangeLabel: 'custom',
    }
  }, [chartPreset, customEndKey, customStartKey, todayKey])

  const metrics = useMemo(
    () =>
      computeStudyMetrics({
        sessions: spaceData.sessions,
        timeZone: studentTimeZone,
        nowMs: spaceData.nowMs,
        rangeStartKey,
        rangeEndKey,
      }),
    [rangeEndKey, rangeStartKey, spaceData.nowMs, spaceData.sessions, studentTimeZone],
  )

  const runActionWithToast = async (fn: () => Promise<{ error?: string }>) => {
    const res = await fn()
    if (res.error) {
      pushToast({ tone: 'error', title: 'Action could not complete', description: res.error })
    }
  }

  const handleExportCsv = () => {
    const csv = buildStudyHistoryCsv(spaceData.sessions, studentTimeZone, spaceData.nowMs)
    downloadCsvFile(`study-history-${todayKey}.csv`, csv)
    pushToast({ tone: 'mint', title: 'Study history exported', description: 'Saved as CSV.' })
  }

  const handleCopyPartnerLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/shared`)
    setCopiedLink(true)
    pushToast({
      tone: 'mint',
      title: 'Shared link copied',
      description: 'Send /shared to your girlfriend — no login needed.',
    })
    window.setTimeout(() => setCopiedLink(false), 2000)
  }

  return (
    <div className="min-h-screen bg-[#090a0d] text-zinc-100">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(45,212,191,0.06),transparent_70%)]" />

      <div className="relative mx-auto max-w-6xl px-4 py-5 pb-24 sm:px-6 sm:py-8 sm:pb-12 space-y-6">
        <header className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-100">
                {spaceData.spaceName}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/20 bg-rose-400/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-200">
                <Sparkles className="h-3 w-3 shrink-0" />
                {spaceData.studentName} &amp; {spaceData.partnerName}
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              {spaceData.studentName}&apos;s Desk · {studentTimeZone}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SyncStatusPill
              isOnline={spaceData.isOnline}
              realtimeStatus={spaceData.realtimeStatus}
              lastSyncedAtMs={spaceData.lastSyncedAtMs}
              nowMs={spaceData.nowMs}
              onRetrySync={() => void spaceData.refetch()}
            />

            <Button variant="secondary" size="sm" onClick={() => void handleCopyPartnerLink()}>
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-teal-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>Her Link</span>
            </Button>

            <Button variant="outline" size="sm" asChild>
              <Link to="/shared">
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Shared View</span>
              </Link>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </Button>
          </div>
        </header>

        {spaceData.storageUnconfigured && (
          <Card className="border-amber-400/30 bg-amber-400/10">
            <CardContent className="flex items-start gap-3 p-4 text-xs text-amber-100">
              <Database className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Connect Redis in Vercel Storage for cloud persistence</p>
                <p className="text-amber-200/80">
                  In Vercel Dashboard -&gt; Storage -&gt; Create Upstash Redis Database -&gt; Connect to Project, then redeploy. Local dev works automatically with zero config.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {spaceData.error && !spaceData.storageUnconfigured && (
          <Card className="border-rose-500/30 bg-rose-500/10">
            <CardContent className="flex items-center justify-between gap-3 p-4 text-xs text-rose-100">
              <span>{spaceData.error} · Timer continues accurately from saved start timestamp.</span>
              <Button size="sm" variant="secondary" onClick={() => void spaceData.refetch()}>
                Retry Sync
              </Button>
            </CardContent>
          </Card>
        )}

        {spaceData.loading ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 h-64 rounded-2xl border border-white/[0.06] bg-white/[0.02] animate-pulse" />
            <div className="lg:col-span-4 h-64 rounded-2xl border border-white/[0.06] bg-white/[0.02] animate-pulse" />
          </div>
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-8">
                <StudyClockCard
                  mode="student"
                  studentName={spaceData.studentName}
                  liveSession={spaceData.liveSession}
                  todayMs={metrics.todayMs}
                  dailyGoalHours={spaceData.settings?.daily_goal_hours ?? 4}
                  currentStreakDays={metrics.currentStreakDays}
                  studiedToday={metrics.studiedToday}
                  studentTimeZone={studentTimeZone}
                  statusMessages={
                    spaceData.settings?.custom_status_messages ?? DEFAULT_STATUS_MESSAGES
                  }
                  nowMs={spaceData.nowMs}
                  actionLoading={spaceData.actionLoading}
                  onStart={(note) => runActionWithToast(() => spaceData.startStudy(note))}
                  onTakeBreak={() => runActionWithToast(() => spaceData.takeBreak())}
                  onResume={() => runActionWithToast(() => spaceData.resumeStudy())}
                  onStop={() => runActionWithToast(() => spaceData.stopStudy())}
                  onOpenCustomStop={() => {
                    if (spaceData.liveSession) {
                      setSessionModal({ type: 'custom_stop', session: spaceData.liveSession })
                    }
                  }}
                />
              </div>

              <div className="lg:col-span-4">
                <ReactionsPanel
                  mode="student"
                  reactions={spaceData.reactions}
                  partnerNotes={spaceData.partnerNotes}
                  sessions={spaceData.sessions}
                  partnerName={spaceData.partnerName}
                  studentName={spaceData.studentName}
                  nowMs={spaceData.nowMs}
                  latestAnimatedReactionId={latestAnimatedReactionId}
                />
              </div>
            </div>

            <StudyStatsGrid metrics={metrics} rangeLabel={rangeLabel} variant="student" />

            <StudyProgressChart
              data={metrics.chartSeries}
              weeklyComparison={metrics.weeklyComparison}
              dailyAverageMs={metrics.dailyAverageInRangeMs}
              preset={chartPreset}
              onPresetChange={setChartPreset}
              customStartKey={customStartKey}
              customEndKey={customEndKey}
              onCustomRangeChange={(s, e) => {
                setCustomStartKey(s)
                setCustomEndKey(e)
              }}
              studentTimeZone={studentTimeZone}
              allowCustomRange
            />

            <MilestonesStrip milestones={metrics.milestones} />

            <SessionHistorySection
              mode="student"
              sessions={spaceData.sessions}
              studentTimeZone={studentTimeZone}
              nowMs={spaceData.nowMs}
              onAddClick={() => setSessionModal({ type: 'add' })}
              onEditClick={(session) => setSessionModal({ type: 'edit', session })}
              onDeleteSession={(id) => spaceData.deleteSession(id)}
              onExportCsv={handleExportCsv}
            />
          </>
        )}
      </div>

      <SessionModal
        mode={sessionModal}
        onClose={() => setSessionModal({ type: 'closed' })}
        studentTimeZone={studentTimeZone}
        nowMs={spaceData.nowMs}
        existingSessions={spaceData.sessions}
        onAddManual={spaceData.addManualSession}
        onUpdateCompleted={spaceData.updateCompletedSession}
        onCustomStop={(endIso) => spaceData.stopStudy(endIso)}
      />

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        spaceName={spaceData.spaceName}
        studentName={spaceData.studentName}
        partnerName={spaceData.partnerName}
        settings={spaceData.settings}
        onSaveSettings={spaceData.updateSettings}
      />
    </div>
  )
}
