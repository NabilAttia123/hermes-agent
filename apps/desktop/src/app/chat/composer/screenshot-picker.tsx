import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useI18n } from '@/i18n'
import { AppWindow, type IconComponent, Loader2, Monitor } from '@/lib/icons'
import { cn } from '@/lib/utils'

// Structural mirror of HermesScreenshotTarget (global.d.ts) — kept local so the
// component stays importable in tests without the ambient declarations.
interface ScreenshotTarget {
  id: string
  kind: 'screen' | 'window'
  name: string
  thumbnailDataUrl: string
}

type PickerPhase = 'empty' | 'loading' | 'permission' | 'ready'

/** "+ → Screenshot…" picker: choose a screen or window, capture it in the main
 * process (desktopCapturer) and attach the PNG like any other composer image. */
export function ScreenshotPicker({ onCapture, onOpenChange, open }: ScreenshotPickerProps) {
  const { t } = useI18n()
  const c = t.composer
  const [phase, setPhase] = useState<PickerPhase>('loading')
  const [targets, setTargets] = useState<ScreenshotTarget[]>([])
  const [busyId, setBusyId] = useState<null | string>(null)

  const refresh = useCallback(async () => {
    setPhase('loading')

    try {
      const result = await window.hermesDesktop?.screenshot?.listTargets()

      if (result?.error === 'screen-permission') {
        setPhase('permission')

        return
      }

      const list = result?.targets ?? []

      setTargets(list)
      setPhase(list.length ? 'ready' : 'empty')
    } catch {
      setPhase('empty')
    }
  }, [])

  useEffect(() => {
    if (open) {
      setBusyId(null)
      void refresh()
    }
  }, [open, refresh])

  async function capture(target: ScreenshotTarget) {
    if (busyId) {
      return
    }

    setBusyId(target.id)

    try {
      // Whole-screen shots hide the Hermes window first so the capture shows what's
      // UNDER the app, not the composer itself; window shots don't need that.
      const ok = await onCapture(target.id, { hideWindow: target.kind === 'screen' })

      if (ok) {
        onOpenChange(false)
      }
    } finally {
      setBusyId(null)
    }
  }

  const screens = targets.filter(target => target.kind === 'screen')
  const windows = targets.filter(target => target.kind === 'window')

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-w-2xl gap-3">
        <DialogHeader>
          <DialogTitle>{c.screenshotTitle}</DialogTitle>
          <DialogDescription>{c.screenshotDesc}</DialogDescription>
        </DialogHeader>

        {phase === 'loading' && (
          <div className="grid place-items-center py-10">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {phase === 'permission' && (
          <div className="grid justify-items-center gap-3 py-8 text-center">
            <p className="max-w-sm text-sm text-muted-foreground">{c.screenshotPermission}</p>
            <div className="flex gap-2">
              <Button
                onClick={() => void window.hermesDesktop?.screenshot?.openPermissionSettings()}
                size="sm"
                type="button"
              >
                {c.screenshotOpenSettings}
              </Button>
              <Button onClick={() => void refresh()} size="sm" type="button" variant="ghost">
                {c.screenshotRetry}
              </Button>
            </div>
          </div>
        )}

        {phase === 'empty' && (
          <div className="grid justify-items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">{c.screenshotEmpty}</p>
            <Button onClick={() => void refresh()} size="sm" type="button" variant="ghost">
              {c.screenshotRetry}
            </Button>
          </div>
        )}

        {phase === 'ready' && (
          <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1">
            <TargetSection busyId={busyId} icon={Monitor} label={c.screenshotScreens} onPick={capture} targets={screens} />
            <TargetSection busyId={busyId} icon={AppWindow} label={c.screenshotWindows} onPick={capture} targets={windows} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function TargetSection({ busyId, icon: Icon, label, onPick, targets }: TargetSectionProps) {
  if (!targets.length) {
    return null
  }

  return (
    <section className="grid gap-1.5">
      <h3 className="text-[0.625rem] font-semibold uppercase tracking-wider text-(--ui-text-tertiary)">{label}</h3>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {targets.map(target => (
          <li key={target.id}>
            <button
              aria-label={target.name}
              className={cn(
                'group/shot grid w-full cursor-pointer gap-1.5 rounded-md border border-transparent p-1.5 text-left transition-colors',
                'hover:border-(--ui-stroke-tertiary) hover:bg-(--ui-control-hover-background)',
                'focus-visible:border-(--ui-stroke-tertiary) focus-visible:bg-(--ui-control-hover-background) focus-visible:outline-none',
                busyId && busyId !== target.id && 'pointer-events-none opacity-50'
              )}
              disabled={Boolean(busyId)}
              onClick={() => void onPick(target)}
              type="button"
            >
              <span className="relative grid aspect-video place-items-center overflow-hidden rounded border border-border/55 bg-muted/35">
                {target.thumbnailDataUrl ? (
                  <img alt="" className="size-full object-contain" draggable={false} src={target.thumbnailDataUrl} />
                ) : (
                  <Icon className="size-5 text-muted-foreground" />
                )}
                {busyId === target.id && (
                  <span className="absolute inset-0 grid place-items-center bg-background/60 backdrop-blur-[1px]">
                    <Loader2 className="size-4 animate-spin text-foreground/75" />
                  </span>
                )}
              </span>
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon className="size-3 shrink-0 text-(--ui-text-tertiary)" />
                <span className="truncate text-xs text-foreground/90">{target.name}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

interface ScreenshotPickerProps {
  onCapture: (sourceId: string, options?: { hideWindow?: boolean }) => Promise<boolean>
  onOpenChange: (open: boolean) => void
  open: boolean
}

interface TargetSectionProps {
  busyId: null | string
  icon: IconComponent
  label: string
  onPick: (target: ScreenshotTarget) => Promise<void> | void
  targets: ScreenshotTarget[]
}
