export type RetryOptions = {
  maxRetries: number
  baseDelayMs: number
  maxDelayMs: number
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void
}

const sleep = (delayMs: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, delayMs)
  })

export async function retryAsync<T>(
  operation: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const { maxRetries, baseDelayMs, maxDelayMs, onRetry } = options
  let attempt = 0

  while (true) {
    try {
      return await operation()
    } catch (error) {
      if (attempt >= maxRetries) throw error
      const delayMs = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs)
      attempt += 1
      onRetry?.(attempt, delayMs, error)
      await sleep(delayMs)
    }
  }
}
