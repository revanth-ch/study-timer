import { useMemo, useState } from 'react'
import { Heart } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { SyncStatusPill } from '@/components/SyncStatusPill'
import { StudyClockCard } from '@/components/StudyClockCard'
import { StudyStatsGrid } from '@/components/StudyStatsGrid'
import { StudyProgressChart, type ChartRangePreset } from '@/components/StudyProgressChart'
import { SessionHistorySection } from '@/components/SessionHistorySection'
import { ReactionsPanel } from '@/components/ReactionsPanel'
import { useStudySpace } from '@/hooks/useStudySpace'
import { computeStudyMetrics } from '@/lib/studyStats'
import { addCalendarDays, detectBrowserTimeZone, toZonedDateKey } from '@/lib/timezone'
import { DEFAULT_STATUS_MESSAGES } from '@/types/database'

export function PartnerSharedPage() {
  const spaceData = useStudySpace({ viewerRole: 'partner' })

  const [chartPreset, setChartPreset] = useState<ChartRangePreset>('7d')

  const studentTimeZone = spaceData.settings?.timezone ?? detectBrowserTimeZone()
  const todayKey = toZonedDateKey(spaceData.nowMs, studentTimeZone)

  const { rangeStartKey, rangeEndKey, rangeLabel } = useMemo(() => {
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
    return {
      rangeStartKey: addCalendarDays(todayKey, -6),
      rangeEndKey: todayKey,
      rangeLabel: '7d',
    }
  }, [chartPreset, todayKey])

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

  return (
    <div className="min-h-screen bg-[#090a0d] text-zinc-100">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(251,113,133,0.055),transparent_70%)]" />

      <div className="relative mx-auto max-w-6xl px-4 py-5 pb-24 sm:px-6 sm:py-8 sm:pb-12 space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-100">
                {spaceData.spaceName}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/20 bg-rose-400/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-200 shrink-0">
                <Heart className="h-3 w-3 shrink-0" />
                Shared Room
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Watching {spaceData.studentName}&apos;s study progress · Stats in {studentTimeZone}
            </p>
          </div>

          <div className="flex items-center">
            <SyncStatusPill
              isOnline={spaceData.isOnline}
              realtimeStatus={spaceData.realtimeStatus}
              lastSyncedAtMs={spaceData.lastSyncedAtMs}
              nowMs={spaceData.nowMs}
              onRetrySync={() => void spaceData.refetch()}
            />
          </div>
        </header>

        {spaceData.error && (
          <Card className="border-rose-500/30 bg-rose-500/10">
            <CardContent className="flex items-center justify-between gap-3 p-4 text-xs text-rose-100">
              <span>{spaceData.error}</span>
              <Button size="sm" variant="secondary" onClick={() => void spaceData.refetch()}>
                Retry Sync
              </Button>
            </CardContent>
          </Card>
        )}

        {spaceData.loading ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 h-64 rounded-2xl border border-white/[0.06] bg-white/[0.02] animate-pulse" />
            <div className="lg:col-span-5 h-64 rounded-2xl border border-white/[0.06] bg-white/[0.02] animate-pulse" />
          </div>
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-7">
                <StudyClockCard
                  mode="partner"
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
                />
              </div>

              <div className="lg:col-span-5">
                <ReactionsPanel
                  mode="partner"
                  reactions={spaceData.reactions}
                  partnerNotes={spaceData.partnerNotes}
                  sessions={spaceData.sessions}
                  partnerName={spaceData.partnerName}
                  studentName={spaceData.studentName}
                  nowMs={spaceData.nowMs}
                  onSendReaction={spaceData.sendReaction}
                  onSaveNote={spaceData.savePartnerNote}
                  onDeleteNote={spaceData.deletePartnerNote}
                />
              </div>
            </div>

            <StudyStatsGrid metrics={metrics} rangeLabel={rangeLabel} variant="partner" />

            <StudyProgressChart
              data={metrics.chartSeries}
              weeklyComparison={metrics.weeklyComparison}
              dailyAverageMs={metrics.dailyAverageInRangeMs}
              preset={chartPreset}
              onPresetChange={setChartPreset}
              customStartKey={rangeStartKey}
              customEndKey={rangeEndKey}
              onCustomRangeChange={() => {}}
              studentTimeZone={studentTimeZone}
              allowCustomRange={false}
            />

            <SessionHistorySection
              mode="partner"
              sessions={spaceData.sessions}
              studentTimeZone={studentTimeZone}
              nowMs={spaceData.nowMs}
            />
          </>
        )}
      </div>
    </div>
  )
}
