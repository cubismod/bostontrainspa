import { describe, expect, it } from 'vitest'

import { createFrameCoalescer } from '../frame-coalescer'

describe('createFrameCoalescer', () => {
  it('coalesces multiple calls in one frame and runs latest value once', () => {
    const scheduled: FrameRequestCallback[] = []
    const received: number[] = []

    const coalesce = createFrameCoalescer<number>(
      (cb) => {
        scheduled.push(cb)
        return scheduled.length
      },
      (value) => {
        received.push(value)
      }
    )

    coalesce(1)
    coalesce(2)
    coalesce(3)

    expect(scheduled).toHaveLength(1)
    expect(received).toEqual([])

    scheduled[0](0)

    expect(received).toEqual([3])
  })

  it('schedules a new frame after previous frame flushes', () => {
    const scheduled: FrameRequestCallback[] = []
    const received: string[] = []

    const coalesce = createFrameCoalescer<string>(
      (cb) => {
        scheduled.push(cb)
        return scheduled.length
      },
      (value) => {
        received.push(value)
      }
    )

    coalesce('a')
    scheduled[0](0)
    coalesce('b')

    expect(scheduled).toHaveLength(2)
    scheduled[1](0)
    expect(received).toEqual(['a', 'b'])
  })
})
