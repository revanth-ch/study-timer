import { Wifi, WifiOff, RefreshCw } from 'lucide-react'
import type { RealtimeConnectionStatus } from '@/hooks/useStudySpace'
import { formatRelativeSync } from '@/lib/format'

interface SyncStatusPillProps {
  isOnline: boolean
  realtimeStatus: RealtimeConnectionStatus
  lastSyncedAtMs: number | null
  nowMs: number
  onRetrySync?: () => void
}

export function SyncStatusPill({
  isOnline,
  realtimeStatus,
  lastSyncedAtMs,
  nowMs,
  onRetrySync,
}: SyncStatusPillProps) {
  const syncText = formatRelativeSync(lastSyncedAtMs, nowMs)

  if (!isOnline || realtimeStatus === 'offline') {
    return (
      <div className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200">
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span>Offline · {syncText}</span>
      </div>
    )
  }

  if (realtimeStatus === 'reconnecting' || realtimeStatus === 'connecting') {
    return (
      <button
        type="button"
        onClick={onRetrySync}
        className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.08]"
        title="Click to sync now"
      >
        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-400" />
        <span>Syncing · {syncText}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onRetrySync}
      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-white/[0.14] hover:text-zinc-200"
      title="Synced with server · Click to refresh"
    >
      <Wifi className="h-3.5 w-3.5 shrink-0 text-teal-400" />
      <span>Live · {syncText}</span>
    </button>
  )
}
