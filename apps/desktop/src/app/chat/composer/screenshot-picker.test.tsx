import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { I18nProvider } from '@/i18n/context'

import { ScreenshotPicker } from './screenshot-picker'

function renderWithI18n(ui: React.ReactNode) {
  return render(
    <I18nProvider configClient={{ getConfig: async () => ({}), saveConfig: async () => ({ ok: true }) }}>
      {ui}
    </I18nProvider>
  )
}

function stubScreenshotBridge(overrides: Partial<Window['hermesDesktop']['screenshot']> = {}) {
  const screenshot = {
    listTargets: vi.fn(async () => ({
      targets: [
        { id: 'screen:1:0', kind: 'screen' as const, name: 'Display 1', thumbnailDataUrl: 'data:image/png;base64,x' },
        { id: 'window:9:0', kind: 'window' as const, name: 'Editor', thumbnailDataUrl: 'data:image/png;base64,y' }
      ]
    })),
    capture: vi.fn(async () => ({ path: '/tmp/shot.png' })),
    openPermissionSettings: vi.fn(async () => true),
    ...overrides
  }

  ;(window as unknown as { hermesDesktop: unknown }).hermesDesktop = { screenshot }

  return screenshot
}

describe('ScreenshotPicker', () => {
  afterEach(() => {
    cleanup()
    delete (window as unknown as { hermesDesktop?: unknown }).hermesDesktop
    vi.restoreAllMocks()
  })

  it('lists screens and windows, captures on click (screens hide the app window)', async () => {
    stubScreenshotBridge()
    const onCapture = vi.fn(async () => true)
    const onOpenChange = vi.fn()

    renderWithI18n(<ScreenshotPicker onCapture={onCapture} onOpenChange={onOpenChange} open />)

    const screenTarget = await screen.findByRole('button', { name: 'Display 1' })

    expect(screen.getByRole('button', { name: 'Editor' })).toBeDefined()

    fireEvent.click(screenTarget)

    await waitFor(() => expect(onCapture).toHaveBeenCalledWith('screen:1:0', { hideWindow: true }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('captures windows without hiding the app window and stays open on failure', async () => {
    stubScreenshotBridge()
    const onCapture = vi.fn(async () => false)
    const onOpenChange = vi.fn()

    renderWithI18n(<ScreenshotPicker onCapture={onCapture} onOpenChange={onOpenChange} open />)

    fireEvent.click(await screen.findByRole('button', { name: 'Editor' }))

    await waitFor(() => expect(onCapture).toHaveBeenCalledWith('window:9:0', { hideWindow: false }))
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('shows the permission state with a settings shortcut when screen capture is denied', async () => {
    const bridge = stubScreenshotBridge({
      listTargets: vi.fn(async () => ({ error: 'screen-permission' as const }))
    })

    renderWithI18n(<ScreenshotPicker onCapture={vi.fn(async () => true)} onOpenChange={vi.fn()} open />)

    const settingsButton = await screen.findByRole('button', { name: 'Open System Settings' })

    fireEvent.click(settingsButton)

    await waitFor(() => expect(bridge.openPermissionSettings).toHaveBeenCalled())
  })

  it('shows the empty state when nothing is capturable', async () => {
    stubScreenshotBridge({ listTargets: vi.fn(async () => ({ targets: [] })) })

    renderWithI18n(<ScreenshotPicker onCapture={vi.fn(async () => true)} onOpenChange={vi.fn()} open />)

    expect(await screen.findByText('Nothing available to capture.')).toBeDefined()
  })
})
