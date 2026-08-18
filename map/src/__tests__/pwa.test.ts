import { describe, expect, it } from 'vitest'

import { isStandalonePwa } from '../pwa'

describe('PWA display mode', () => {
  it('recognizes iOS standalone mode when navigator.standalone is true', () => {
    const navigatorValue = { standalone: true } as Navigator & {
      standalone: boolean
    }

    expect(isStandalonePwa(navigatorValue, false)).toBe(true)
  })

  it('recognizes standards-based standalone mode', () => {
    const navigatorValue = { standalone: false } as Navigator & {
      standalone: boolean
    }

    expect(isStandalonePwa(navigatorValue, true)).toBe(true)
  })

  it('does not classify a regular browser as standalone', () => {
    const navigatorValue = { standalone: false } as Navigator & {
      standalone: boolean
    }

    expect(isStandalonePwa(navigatorValue, false)).toBe(false)
  })
})
