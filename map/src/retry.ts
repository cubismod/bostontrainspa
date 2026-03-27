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

/**
 * Retries an async operation with exponential backoff until it succeeds or the
 * retry limit is reached.
 *
 * @typeParam T - Operation return type.
 * @param operation - Async operation to run.
 * @param options - Retry policy and callback hooks.
 * @returns The successful operation result.
 * @throws The final operation error after retry attempts are exhausted.
 */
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
