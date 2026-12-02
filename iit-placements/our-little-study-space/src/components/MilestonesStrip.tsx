import { Award, CheckCircle2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import type { MilestoneStatus } from '@/lib/studyStats'
import { cn } from '@/lib/utils'

export function MilestonesStrip({ milestones }: { milestones: MilestoneStatus[] }) {
  return (
    <Card className="bg-[#0d0f14]/80">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 shrink-0 text-teal-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Milestones
            </span>
          </div>
          <span className="text-[11px] text-zinc-500">
            {milestones.filter((m) => m.achieved).length} / {milestones.length} unlocked
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {milestones.map((m) => (
            <div
              key={m.id}
              className={cn(
                'rounded-xl border p-3.5 transition-colors',
                m.achieved
                  ? 'border-teal-400/25 bg-teal-400/[0.07]'
                  : 'border-white/[0.06] bg-white/[0.02]',
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={cn(
                    'text-xs font-semibold',
                    m.achieved ? 'text-teal-200' : 'text-zinc-300',
                  )}
                >
                  {m.title}
                </span>
                {m.achieved ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400 shrink-0" />
                ) : (
                  <span className="text-[11px] text-zinc-500 tabular-nums">{m.progressPct}%</span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-zinc-500 leading-snug">{m.description}</p>
              {!m.achieved && (
                <Progress value={m.progressPct} className="mt-2.5 h-1 bg-white/[0.05]" />
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
