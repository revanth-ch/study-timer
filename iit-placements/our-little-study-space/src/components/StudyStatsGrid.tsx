import { CalendarDays, Clock3, Flame, Layers, Sparkles, Trophy } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { formatHumanDuration } from '@/lib/format'
import type { ComputedStudyMetrics } from '@/lib/studyStats'

interface StudyStatsGridProps {
  metrics: ComputedStudyMetrics
  rangeLabel: string
  variant: 'student' | 'partner'
}

export function StudyStatsGrid({ metrics, rangeLabel, variant }: StudyStatsGridProps) {
  const items =
    variant === 'student'
      ? [
          {
            label: 'Today',
            value: formatHumanDuration(metrics.todayMs),
            sub: `${metrics.sessionsTodayCount} ${metrics.sessionsTodayCount === 1 ? 'session' : 'sessions'} today`,
            icon: Clock3,
          },
          {
            label: 'This Week',
            value: formatHumanDuration(metrics.thisWeekMs),
            sub: 'Mon – Sun total',
            icon: CalendarDays,
          },
          {
            label: `Daily Avg (${rangeLabel})`,
            value: formatHumanDuration(metrics.dailyAverageInRangeMs),
            sub: 'Includes zero-study days',
            icon: Layers,
          },
          {
            label: 'Total Study',
            value: formatHumanDuration(metrics.totalMs),
            sub: 'All recorded sessions',
            icon: Sparkles,
          },
          {
            label: 'Longest Session',
            value: formatHumanDuration(metrics.longestSessionMs),
            sub: 'Single sitting record',
            icon: Flame,
          },
          {
            label: 'Best Study Day',
            value: metrics.bestDay ? formatHumanDuration(metrics.bestDay.durationMs) : '0m',
            sub: metrics.bestDay ? metrics.bestDay.label : 'No sessions yet',
            icon: Trophy,
          },
        ]
      : [
          {
            label: 'Today',
            value: formatHumanDuration(metrics.todayMs),
            sub: `${metrics.sessionsTodayCount} ${metrics.sessionsTodayCount === 1 ? 'session' : 'sessions'} today`,
            icon: Clock3,
          },
          {
            label: 'This Week',
            value: formatHumanDuration(metrics.thisWeekMs),
            sub: 'Mon – Sun total',
            icon: CalendarDays,
          },
          {
            label: 'Total Hours',
            value: formatHumanDuration(metrics.totalMs),
            sub: 'All time together',
            icon: Sparkles,
          },
          {
            label: 'Best Day',
            value: metrics.bestDay ? formatHumanDuration(metrics.bestDay.durationMs) : '0m',
            sub: metrics.bestDay ? metrics.bestDay.label : 'Starting out',
            icon: Trophy,
          },
        ]

  return (
    <div
      className={
        variant === 'student'
          ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6'
          : 'grid grid-cols-2 gap-3 sm:grid-cols-4'
      }
    >
      {items.map((item) => {
        const Icon = item.icon
        return (
          <Card key={item.label} className="bg-[#0e1015]/90">
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-400">{item.label}</span>
                <Icon className="h-3.5 w-3.5 text-zinc-500" />
              </div>
              <p className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-zinc-100 tabular-nums">
                {item.value}
              </p>
              <p className="mt-1 text-[11px] text-zinc-500 truncate">{item.sub}</p>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
