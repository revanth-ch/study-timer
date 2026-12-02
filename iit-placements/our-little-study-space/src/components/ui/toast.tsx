import React, { createContext, useCallback, useContext, useState } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ToastTone = 'default' | 'mint' | 'rose' | 'error'

export interface ToastItem {
  id: string
  title: string
  description?: string
  emoji?: string
  tone?: ToastTone
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }])
      window.setTimeout(() => {
        dismiss(id)
      }, toast.tone === 'rose' ? 6500 : 4200)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-full sm:max-w-sm"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md transition-all duration-300 animate-in fade-in slide-in-from-bottom-3',
              t.tone === 'rose' && 'border-rose-400/30 bg-[#181217]/95 text-rose-50',
              t.tone === 'mint' && 'border-teal-400/30 bg-[#0f1716]/95 text-teal-50',
              t.tone === 'error' && 'border-rose-500/35 bg-[#1b1114]/95 text-rose-100',
              (!t.tone || t.tone === 'default') &&
                'border-white/[0.1] bg-[#13161d]/95 text-zinc-100',
            )}
          >
            {t.emoji && <span className="mt-0.5 text-lg leading-none shrink-0">{t.emoji}</span>}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-zinc-400 break-words">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="-mr-1 -mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return ctx
}
