import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090a0d] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 active:scale-[0.985]',
  {
    variants: {
      variant: {
        default:
          'bg-teal-400 text-zinc-950 hover:bg-teal-300 shadow-[0_0_24px_-6px_rgba(45,212,191,0.5)]',
        secondary:
          'bg-white/[0.06] text-zinc-100 border border-white/[0.09] hover:bg-white/[0.1] hover:border-white/[0.14]',
        outline:
          'border border-white/[0.12] bg-transparent text-zinc-200 hover:bg-white/[0.06] hover:border-white/[0.2]',
        ghost: 'text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100',
        amber:
          'bg-amber-400/15 text-amber-200 border border-amber-400/30 hover:bg-amber-400/25',
        destructive:
          'bg-rose-500/15 text-rose-200 border border-rose-500/30 hover:bg-rose-500/25',
      },
      size: {
        default: 'min-h-[42px] px-4 py-2.5',
        sm: 'min-h-[36px] rounded-xl px-3.5 py-2 text-xs',
        lg: 'min-h-[46px] rounded-xl px-6 py-3 text-sm',
        icon: 'h-10 w-10 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'

export { Button, buttonVariants }
