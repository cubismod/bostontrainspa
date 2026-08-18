import { describe, expect, it } from 'vitest'

import { hasUndismissedShutdowns, type ShutdownEvent } from '../banner'

const shutdowns: ShutdownEvent[] = [
  {
    id: 'needham-line-aug14',
    message: 'Needham Line shutdown',
    start: '2026-08-14T23:00:00-04:00',
    end: '2026-08-18T03:00:00-04:00'
  }
]

describe('shutdown banner visibility', () => {
  it('shows an active shutdown when an old boolean dismissal cookie exists', () => {
    expect(hasUndismissedShutdowns(shutdowns, 'true')).toBe(true)
  })

  it('keeps a shutdown hidden when its event id was dismissed', () => {
    expect(hasUndismissedShutdowns(shutdowns, 'needham-line-aug14')).toBe(false)
  })

  it('shows a new shutdown when only another event was dismissed', () => {
    expect(hasUndismissedShutdowns(shutdowns, 'old-shutdown')).toBe(true)
  })
})
