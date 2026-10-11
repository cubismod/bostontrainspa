import { afterEach, describe, expect, it, vi } from 'vitest'

import { createNearbyView } from '../nearby-view'

describe('nearby live clock', () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('shows Boston time immediately, ticks without vehicle data and stops with the view', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-11T16:00:59Z'))
    document.body.innerHTML = '<main><time data-nearby-clock></time></main>'
    const root = document.querySelector('main')!
    const clock = root.querySelector('time')!
    const view = createNearbyView(root, () => [])
    view.start({ lat: 42.36, lng: -71.06 })
    expect(clock.textContent).toBe('12:00 PM EDT')
    expect(clock.dateTime).toBe('2026-10-11T16:00:59.000Z')
    vi.advanceTimersByTime(1000)
    expect(clock.textContent).toBe('12:01 PM EDT')
    view.stop()
    vi.advanceTimersByTime(60000)
    expect(clock.textContent).toBe('12:01 PM EDT')
    view.start({ lat: 42.36, lng: -71.06 })
    expect(clock.textContent).toBe('12:02 PM EDT')
    view.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})
