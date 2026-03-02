import { beforeAll } from 'vitest'

// Mock document.cookie for cookie-related tests
beforeAll(() => {
  if (typeof document === 'undefined') return
  Object.defineProperty(document, 'cookie', {
    writable: true,
    value: ''
  })
})
