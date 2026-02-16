import { beforeAll } from 'vitest'

// Mock document.cookie for cookie-related tests
beforeAll(() => {
  Object.defineProperty(document, 'cookie', {
    writable: true,
    value: ''
  })
})
