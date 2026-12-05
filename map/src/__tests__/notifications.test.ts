import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  dismissNotification,
  disposeNotifications,
  initNotifications,
  setInlineNotice,
  showNotification
} from '../notifications'

const region = () => document.getElementById('app-notifications')!
const toast = (id: string) =>
  document.querySelector<HTMLElement>(`[data-notification-id="${id}"]`)!
const announcer = () => document.querySelector('[role="status"]')!
const original = new Map(
  ['popover', 'showPopover', 'hidePopover'].map((key) => [
    key,
    Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)
  ])
)
const originalAriaNotify = Object.getOwnPropertyDescriptor(
  document,
  'ariaNotify'
)

beforeEach(() => {
  document.body.innerHTML = '<button id="origin">Locate</button>'
})

afterEach(() => {
  disposeNotifications()
  for (const [key, descriptor] of original) {
    if (descriptor)
      Object.defineProperty(HTMLElement.prototype, key, descriptor)
    else Reflect.deleteProperty(HTMLElement.prototype, key)
  }
  if (originalAriaNotify)
    Object.defineProperty(document, 'ariaNotify', originalAriaNotify)
  else Reflect.deleteProperty(document, 'ariaNotify')
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('shared notifications', () => {
  it('creates a named stack and a live region before messages arrive', () => {
    initNotifications()
    expect(region().getAttribute('aria-label')).toBe('Notifications')
    if (
      'popover' in HTMLElement.prototype &&
      typeof region().showPopover === 'function'
    )
      expect(region().getAttribute('popover')).toBe('manual')
    else expect(region().hasAttribute('popover')).toBe(false)
    expect(region().hidden).toBe(true)
    expect(announcer().textContent).toBe('')
    initNotifications()
    expect(document.querySelectorAll('#app-notifications')).toHaveLength(1)
  })

  it('renders feed text safely and updates repeat failures in place', () => {
    showNotification({
      id: 'location',
      message: '<img src=x onerror=alert(1)>',
      kind: 'warning'
    })
    expect(region().hidden).toBe(false)
    expect(toast('location').querySelector('img')).toBeNull()
    expect(announcer().textContent).toBe('<img src=x onerror=alert(1)>')
    const button = toast('location').querySelector('button')!
    button.focus()
    showNotification({
      id: 'location',
      message: 'Location unavailable',
      kind: 'warning'
    })
    expect(document.querySelectorAll('.app-toast')).toHaveLength(1)
    expect(toast('location').dataset.kind).toBe('warning')
    expect(document.activeElement).toBe(button)
    expect(announcer().textContent).toBe('Location unavailable')
  })

  it('supports persistent notices without taking focus, then returns focus to the trigger', () => {
    vi.useFakeTimers()
    const origin = document.getElementById('origin')!
    origin.focus()
    showNotification({ id: 'one', message: 'Tracking stopped', durationMs: 0 })
    expect(document.activeElement).toBe(origin)
    vi.advanceTimersByTime(120_000)
    expect(toast('one')).not.toBeNull()
    toast('one').querySelector('button')!.focus()
    showNotification({
      id: 'two',
      message: 'Location unavailable',
      durationMs: 0
    })
    toast('one').querySelector('button')!.click()
    expect(document.activeElement).toBe(toast('two').querySelector('button'))
    toast('two').querySelector('button')!.click()
    expect(document.activeElement).toBe(origin)
    expect(region().hidden).toBe(true)
  })

  it.each(['info', 'success', 'warning', 'error'] as const)(
    'automatically removes %s toasts after five visible seconds when transitions are disabled',
    (kind) => {
      vi.useFakeTimers()
      showNotification({ id: 'test', message: 'Playback paused', kind })
      vi.advanceTimersByTime(4999)
      expect(toast('test')).not.toBeNull()
      vi.advanceTimersByTime(1)
      expect(toast('test')).toBeNull()
      expect(region().hidden).toBe(true)
    }
  )

  it('fades before removal and cancels a fade when the user focuses the toast', async () => {
    vi.useFakeTimers()
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      transitionDuration: '0.18s'
    } as CSSStyleDeclaration)
    showNotification({ id: 'test', message: 'Playback paused' })
    vi.advanceTimersByTime(5000)
    expect(toast('test').classList.contains('is-leaving')).toBe(true)
    toast('test').querySelector('button')!.focus()
    expect(toast('test').classList.contains('is-leaving')).toBe(false)
    vi.advanceTimersByTime(10_000)
    expect(toast('test')).not.toBeNull()
    toast('test').querySelector('button')!.blur()
    await Promise.resolve()
    vi.advanceTimersByTime(5000)
    expect(toast('test').classList.contains('is-leaving')).toBe(true)
    vi.advanceTimersByTime(179)
    expect(toast('test')).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(toast('test')).toBeNull()
  })

  it('gives hovered toasts a fresh reading interval after the pointer leaves', () => {
    vi.useFakeTimers()
    showNotification({ id: 'test', message: 'Playback paused' })
    vi.advanceTimersByTime(4000)
    toast('test').dispatchEvent(new Event('pointerenter'))
    vi.advanceTimersByTime(10_000)
    expect(toast('test')).not.toBeNull()
    toast('test').dispatchEvent(new Event('pointerleave'))
    vi.advanceTimersByTime(4999)
    expect(toast('test')).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(toast('test')).toBeNull()
  })

  it('does not consume reading time behind dialogs or in background tabs', async () => {
    vi.useFakeTimers()
    const dialog = document.createElement('dialog')
    document.body.append(dialog)
    dialog.open = true
    showNotification({ id: 'test', message: 'Tracking stopped' })
    vi.advanceTimersByTime(20_000)
    expect(toast('test')).not.toBeNull()
    dialog.open = false
    await Promise.resolve()
    vi.advanceTimersByTime(4000)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(20_000)
    expect(toast('test')).not.toBeNull()
    expect(region().hidden).toBe(true)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(region().hidden).toBe(false)
    vi.advanceTimersByTime(4999)
    expect(toast('test')).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(toast('test')).toBeNull()
  })

  it('restarts reading time for updated messages and cancels their old removal timers', () => {
    vi.useFakeTimers()
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      transitionDuration: '180ms'
    } as CSSStyleDeclaration)
    showNotification({ id: 'test', message: 'Tracking vehicle 1' })
    vi.advanceTimersByTime(5000)
    expect(toast('test').classList.contains('is-leaving')).toBe(true)
    showNotification({ id: 'test', message: 'Tracking vehicle 2' })
    expect(toast('test').classList.contains('is-leaving')).toBe(false)
    vi.advanceTimersByTime(4999)
    expect(toast('test')).not.toBeNull()
    vi.advanceTimersByTime(181)
    expect(toast('test')).toBeNull()
  })

  it('clears all pending expiration and fade timers on disposal', () => {
    vi.useFakeTimers()
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue({
      transitionDuration: '180ms'
    } as CSSStyleDeclaration)
    showNotification({ id: 'one', message: 'Tracking vehicle 1' })
    vi.advanceTimersByTime(5000)
    showNotification({ id: 'two', message: 'Tracking vehicle 2' })
    disposeNotifications()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('queues messages while a dialog is open and announces them after it closes', async () => {
    initNotifications()
    const dialog = document.createElement('dialog')
    document.body.append(dialog)
    dialog.open = true
    showNotification({ id: 'tracking', message: 'Tracking stopped' })
    expect(region().hidden).toBe(true)
    expect(announcer().textContent).toBe('')
    showNotification({ id: 'tracking', message: 'Vehicle 1 is inactive' })
    dialog.open = false
    await Promise.resolve()
    expect(region().hidden).toBe(false)
    expect(announcer().textContent).toBe('Vehicle 1 is inactive')
    expect(document.querySelectorAll('.app-toast')).toHaveLength(1)
    dialog.open = true
    await Promise.resolve()
    expect(region().hidden).toBe(true)
    dismissNotification('tracking')
    dialog.open = false
    await Promise.resolve()
    expect(region().hidden).toBe(true)
  })

  it('uses native manual popovers and ariaNotify when available', () => {
    const show = vi.fn()
    const hide = vi.fn()
    const announce = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'popover', {
      value: '',
      configurable: true
    })
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      value: show,
      configurable: true
    })
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', {
      value: hide,
      configurable: true
    })
    Object.defineProperty(document, 'ariaNotify', {
      value: announce,
      configurable: true
    })
    showNotification({ id: 'test', message: 'Playback paused', kind: 'info' })
    expect(region().getAttribute('popover')).toBe('manual')
    expect(show).toHaveBeenCalledOnce()
    expect(announce).toHaveBeenCalledWith('Playback paused', {
      priority: 'normal'
    })
    expect(announcer().textContent).toBe('')
    dismissNotification('test')
    expect(hide).toHaveBeenCalledOnce()
  })

  it('falls back to a fixed stack when native popovers cannot open', () => {
    Object.defineProperty(HTMLElement.prototype, 'popover', {
      value: '',
      configurable: true
    })
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      value: () => {
        throw new Error('Unsupported')
      },
      configurable: true
    })
    showNotification({ id: 'test', message: 'Playback paused' })
    expect(region().hidden).toBe(false)
    expect(region().hasAttribute('popover')).toBe(false)
    dismissNotification('test')
    expect(region().hidden).toBe(true)
  })

  it('preserves inline retry controls and shares severity styling and icons', () => {
    const inline = document.createElement('div')
    inline.innerHTML =
      '<span data-notice-icon></span><p data-notice-message></p><button>Retry</button>'
    const retry = inline.querySelector('button')
    setInlineNotice(inline, 'Failed to load', 'error')
    expect(inline.classList.contains('app-notice')).toBe(true)
    expect(inline.dataset.kind).toBe('error')
    expect(inline.querySelector('[data-notice-icon]')?.textContent).toBe(
      'error'
    )
    expect(inline.querySelector('button')).toBe(retry)
    setInlineNotice(inline, '')
    expect(inline.hidden).toBe(true)
  })
})
