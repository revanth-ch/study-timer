import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatHumanDuration } from '@/lib/format'
import type { DailyChartPoint, WeeklyComparison } from '@/lib/studyStats'
import { cn } from '@/lib/utils'

export type ChartRangePreset = '7d' | '30d' | '90d' | 'custom'

interface StudyProgressChartProps {
  data: DailyChartPoint[]
  weeklyComparison: WeeklyComparison
  dailyAverageMs: number
  preset: ChartRangePreset
  onPresetChange: (preset: ChartRangePreset) => void
  customStartKey: string
  customEndKey: string
  onCustomRangeChange: (startKey: string, endKey: string) => void
  studentTimeZone: string
  allowCustomRange?: boolean
}

function CustomChartTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: DailyChartPoint }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0].payload
  return (
    <div className="rounded-xl border border-white/[0.12] bg-[#12151c]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
      <p className="text-[11px] font-medium text-zinc-400">{point.fullDate}</p>
      <p className="mt-1 text-sm font-semibold text-teal-300 tabular-nums">
        {formatHumanDuration(point.durationMs)}
      </p>
    </div>
  )
}

export function StudyProgressChart({
  data,
  weeklyComparison,
  dailyAverageMs,
  preset,
  onPresetChange,
  customStartKey,
  customEndKey,
  onCustomRangeChange,
  studentTimeZone,
  allowCustomRange = true,
}: StudyProgressChartProps) {
  const maxHoursInSeries = data.reduce((max, d) => Math.max(max, d.hoursValue), 0)
  const yMax = Math.max(2, Math.ceil(maxHoursInSeries + 0.5))

  const tickInterval = data.length <= 10 ? 0 : data.length <= 35 ? 4 : 11

  const presets: Array<{ key: ChartRangePreset; label: string }> = allowCustomRange
    ? [
        { key: '7d', label: '7D' },
        { key: '30d', label: '30D' },
        { key: '90d', label: '90D' },
        { key: 'custom', label: 'Custom' },
      ]
    : [
        { key: '7d', label: '7D' },
        { key: '30d', label: '30D' },
        { key: '90d', label: '90D' },
      ]

  const pct = weeklyComparison.percentChange

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-teal-400" />
              Study Rhythm
            </CardTitle>
            <CardDescription className="mt-1">
              Daily hours in {studentTimeZone} · Avg {formatHumanDuration(dailyAverageMs)}/day
              (incl. rest days)
            </CardDescription>
          </div>

          <div
            className={cn(
              'grid w-full gap-1 rounded-xl border border-white/[0.07] bg-white/[0.03] p-1 sm:inline-flex sm:w-auto',
              allowCustomRange ? 'grid-cols-4' : 'grid-cols-3',
            )}
          >
            {presets.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onPresetChange(item.key)}
                className={cn(
                  'min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors text-center',
                  preset === item.key
                    ? 'bg-teal-400/15 text-teal-200 border border-teal-400/25'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {preset === 'custom' && allowCustomRange && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 pt-3 border-t border-white/[0.06] sm:flex sm:flex-wrap sm:items-center sm:gap-4">
            <label className="flex items-center justify-between gap-2.5 text-xs text-zinc-400 sm:justify-start">
              <span className="shrink-0">From</span>
              <Input
                type="date"
                value={customStartKey}
                max={customEndKey}
                onChange={(e) => onCustomRangeChange(e.target.value, customEndKey)}
                className="h-10 w-full sm:w-auto text-sm sm:text-xs"
              />
            </label>
            <label className="flex items-center justify-between gap-2.5 text-xs text-zinc-400 sm:justify-start">
              <span className="shrink-0">To</span>
              <Input
                type="date"
                value={customEndKey}
                min={customStartKey}
                onChange={(e) => onCustomRangeChange(customStartKey, e.target.value)}
                className="h-10 w-full sm:w-auto text-sm sm:text-xs"
              />
            </label>
          </div>
        )}
      </CardHeader>

      <CardContent className="pt-0 sm:pt-0 space-y-5">
        <div className="h-[240px] w-full sm:h-[285px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid
                strokeDasharray="3 4"
                vertical={false}
                stroke="rgba(255,255,255,0.06)"
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                interval={tickInterval}
                tick={{ fill: '#71717a', fontSize: 11 }}
                dy={8}
              />
              <YAxis
                domain={[0, yMax]}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                tickFormatter={(val: number) => `${val}h`}
                tick={{ fill: '#71717a', fontSize: 11 }}
              />
              <Tooltip
                content={<CustomChartTooltip />}
                cursor={{ stroke: 'rgba(45, 212, 191, 0.25)', strokeWidth: 1 }}
              />
              <Line
                type="monotone"
                dataKey="hoursValue"
                stroke="#2dd4bf"
                strokeWidth={2.5}
                dot={
                  data.length <= 14
                    ? { r: 3, fill: '#0c0e13', stroke: '#2dd4bf', strokeWidth: 2 }
                    : false
                }
                activeDot={{
                  r: 5,
                  fill: '#2dd4bf',
                  stroke: '#090a0d',
                  strokeWidth: 2,
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Weekly Comparison Bar */}
        <div className="grid grid-cols-1 divide-y divide-white/[0.06] rounded-xl border border-white/[0.06] bg-white/[0.02] sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
          <div className="p-4">
            <p className="text-[11px] font-medium text-zinc-400">
              This week ({weeklyComparison.currentWeekRangeLabel})
            </p>
            <p className="mt-1 text-lg font-semibold text-zinc-100 tabular-nums">
              {formatHumanDuration(weeklyComparison.currentWeekMs)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-zinc-400">
              Last week ({weeklyComparison.previousWeekRangeLabel})
            </p>
            <p className="mt-1 text-lg font-semibold text-zinc-300 tabular-nums">
              {formatHumanDuration(weeklyComparison.previousWeekMs)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium text-zinc-400">Week-over-week</p>
            <div className="mt-1 flex items-center gap-1.5">
              {!weeklyComparison.hasPreviousData ? (
                <span className="text-sm font-medium text-zinc-400">
                  {weeklyComparison.currentWeekMs > 0
                    ? 'First active week'
                    : 'No prior week data'}
                </span>
              ) : (
                <>
                  {pct !== null && pct > 0 && (
                    <ArrowUpRight className="h-4 w-4 text-teal-400" />
                  )}
                  {pct !== null && pct < 0 && (
                    <ArrowDownRight className="h-4 w-4 text-zinc-400" />
                  )}
                  {pct === 0 && <Minus className="h-4 w-4 text-zinc-400" />}
                  <span
                    className={cn(
                      'text-lg font-semibold tabular-nums',
                      pct !== null && pct > 0 ? 'text-teal-300' : 'text-zinc-300',
                    )}
                  >
                    {pct !== null ? `${pct > 0 ? '+' : ''}${pct}%` : '—'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
