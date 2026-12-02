import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-white/[0.1] bg-white/[0.06] text-zinc-200',
        mint: 'border-teal-400/25 bg-teal-400/10 text-teal-300',
        amber: 'border-amber-400/25 bg-amber-400/10 text-amber-300',
        rose: 'border-rose-400/25 bg-rose-400/10 text-rose-200',
        muted: 'border-white/[0.06] bg-white/[0.03] text-zinc-400',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
