import { useEffect, useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { COMMON_TIMEZONES, detectBrowserTimeZone } from '@/lib/timezone'
import type { CustomStatusMessages, StudentSettings } from '@/types/database'
import { DEFAULT_STATUS_MESSAGES } from '@/types/database'

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  spaceName: string
  studentName: string
  partnerName: string
  settings: StudentSettings | null
  onSaveSettings: (patch: {
    spaceName?: string
    studentName?: string
    partnerName?: string
    timezone?: string
    daily_goal_hours?: number
    custom_status_messages?: CustomStatusMessages
  }) => Promise<{ error?: string }>
}

export function SettingsDialog({
  open,
  onOpenChange,
  spaceName,
  studentName,
  partnerName,
  settings,
  onSaveSettings,
}: SettingsDialogProps) {
  const [nextSpaceName, setNextSpaceName] = useState(spaceName)
  const [nextStudentName, setNextStudentName] = useState(studentName)
  const [nextPartnerName, setNextPartnerName] = useState(partnerName)
  const [timezone, setTimezone] = useState('UTC')
  const [dailyGoalHours, setDailyGoalHours] = useState('4')
  const [studyingMsg, setStudyingMsg] = useState(DEFAULT_STATUS_MESSAGES.studying)
  const [breakMsg, setBreakMsg] = useState(DEFAULT_STATUS_MESSAGES.on_break)
  const [offlineMsg, setOfflineMsg] = useState(DEFAULT_STATUS_MESSAGES.offline)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)
  const [copiedShared, setCopiedShared] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setSavedNotice(false)
    setNextSpaceName(spaceName)
    setNextStudentName(studentName)
    setNextPartnerName(partnerName)
    setTimezone(settings?.timezone ?? detectBrowserTimeZone())
    setDailyGoalHours(String(settings?.daily_goal_hours ?? 4))
    setStudyingMsg(settings?.custom_status_messages.studying ?? DEFAULT_STATUS_MESSAGES.studying)
    setBreakMsg(settings?.custom_status_messages.on_break ?? DEFAULT_STATUS_MESSAGES.on_break)
    setOfflineMsg(settings?.custom_status_messages.offline ?? DEFAULT_STATUS_MESSAGES.offline)
  }, [open, partnerName, settings, spaceName, studentName])

  const timezoneOptions = useMemo(() => {
    const detected = detectBrowserTimeZone()
    return Array.from(new Set([timezone, detected, ...COMMON_TIMEZONES].filter(Boolean)))
  }, [timezone])

  const sharedUrl = `${window.location.origin}/shared`

  const copySharedUrl = async () => {
    await navigator.clipboard.writeText(sharedUrl)
    setCopiedShared(true)
    window.setTimeout(() => setCopiedShared(false), 2000)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const goalNum = Number(dailyGoalHours)
    if (Number.isNaN(goalNum) || goalNum < 0.5 || goalNum > 18) {
      setError('Daily study goal must be between 0.5 and 18 hours.')
      return
    }
    setSaving(true)
    const res = await onSaveSettings({
      spaceName: nextSpaceName,
      studentName: nextStudentName,
      partnerName: nextPartnerName,
      timezone,
      daily_goal_hours: goalNum,
      custom_status_messages: {
        studying: studyingMsg.trim() || DEFAULT_STATUS_MESSAGES.studying,
        on_break: breakMsg.trim() || DEFAULT_STATUS_MESSAGES.on_break,
        offline: offlineMsg.trim() || DEFAULT_STATUS_MESSAGES.offline,
      },
    })
    setSaving(false)
    if (res.error) {
      setError(res.error)
    } else {
      setSavedNotice(true)
      window.setTimeout(() => setSavedNotice(false), 2500)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Study Space Settings</DialogTitle>
          <DialogDescription>
            Customize names, timezone, daily study goal, and messages shown on her screen.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-5 mt-1">
          <div className="space-y-2">
            <Label htmlFor="space-name">Space title</Label>
            <Input
              id="space-name"
              value={nextSpaceName}
              onChange={(e) => setNextSpaceName(e.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="student-name">Your name</Label>
              <Input
                id="student-name"
                value={nextStudentName}
                onChange={(e) => setNextStudentName(e.target.value)}
                maxLength={60}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="partner-name">Partner&apos;s name</Label>
              <Input
                id="partner-name"
                value={nextPartnerName}
                onChange={(e) => setNextPartnerName(e.target.value)}
                maxLength={60}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Study timezone</Label>
                <button
                  type="button"
                  onClick={() => setTimezone(detectBrowserTimeZone())}
                  className="text-[11px] text-teal-400 hover:text-teal-300"
                >
                  Auto-detect
                </button>
              </div>
              <Select value={timezone} onValueChange={setTimezone}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timezoneOptions.map((tz) => (
                    <SelectItem key={tz} value={tz}>
                      {tz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="daily-goal">Daily study goal (hours)</Label>
              <Input
                id="daily-goal"
                type="number"
                step="0.5"
                min="0.5"
                max="18"
                value={dailyGoalHours}
                onChange={(e) => setDailyGoalHours(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>Messages shown on her shared view</Label>
            <div className="space-y-2.5">
              <Input
                value={studyingMsg}
                onChange={(e) => setStudyingMsg(e.target.value)}
                placeholder="When studying..."
                maxLength={120}
              />
              <Input
                value={breakMsg}
                onChange={(e) => setBreakMsg(e.target.value)}
                placeholder="When on break..."
                maxLength={120}
              />
              <Input
                value={offlineMsg}
                onChange={(e) => setOfflineMsg(e.target.value)}
                placeholder="When offline..."
                maxLength={120}
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            {savedNotice ? (
              <span className="text-xs text-teal-300 flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" />
                Saved &amp; synced
              </span>
            ) : (
              <span className="hidden sm:block" />
            )}
            <Button type="submit" disabled={saving} className="w-full sm:w-auto">
              {saving ? 'Saving...' : 'Save Preferences'}
            </Button>
          </div>
        </form>

        <Separator />

        <div className="space-y-2.5">
          <Label>Girlfriend&apos;s Live View Link</Label>
          <div className="flex items-center gap-2">
            <Input
              value={sharedUrl}
              readOnly
              className="min-w-0 flex-1 font-mono text-xs text-zinc-300"
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => void copySharedUrl()}
              aria-label="Copy shared link"
              className="h-11 w-11 sm:h-10 sm:w-10 shrink-0"
            >
              {copiedShared ? (
                <Check className="h-4 w-4 text-teal-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            No login required — she can bookmark this link on her phone or laptop to watch live and send reactions.
          </p>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
