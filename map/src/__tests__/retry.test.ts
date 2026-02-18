import { afterEach, describe, expect, it, vi } from 'vitest'

import { retryAsync } from '../retry'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('retryAsync', () => {
  it('retries with exponential backoff until success', async () => {
    vi.useFakeTimers()

    let attempts = 0
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    const promise = retryAsync(
      async () => {
        attempts += 1
        if (attempts < 3) throw new Error('fail')
        return 'ok'
      },
      {
        maxRetries: 3,
        baseDelayMs: 100,
        maxDelayMs: 1000
      }
    )

    const resolved = expect(promise).resolves.toBe('ok')
    await vi.runAllTimersAsync()
    await resolved
    expect(attempts).toBe(3)
    expect(setTimeoutSpy.mock.calls.map((call) => Number(call[1]))).toEqual([
      100, 200
    ])
  })

  it('throws after max retries are exhausted', async () => {
    vi.useFakeTimers()

    let attempts = 0
    const promise = retryAsync(
      async () => {
        attempts += 1
        throw new Error('fail')
      },
      {
        maxRetries: 2,
        baseDelayMs: 50,
        maxDelayMs: 200
      }
    )

    const rejected = expect(promise).rejects.toThrow('fail')
    await vi.runAllTimersAsync()
    await rejected
    expect(attempts).toBe(3)
  })
})
