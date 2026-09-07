import { describe, it, expect } from 'vitest'
import { lineLabel } from './labels'

describe('lineLabel', () => {
  it('labels MT as Mattapan', () => {
    expect(lineLabel('MT')).toBe('Mattapan')
  })

  it('falls back to key for other lines', () => {
    expect(lineLabel('RL')).toBe('RL')
  })
})
