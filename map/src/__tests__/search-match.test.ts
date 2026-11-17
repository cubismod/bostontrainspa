import { describe, expect, it } from 'vitest'
import { fuzzyScore } from '../search-match'

describe('search matching', () => {
  it.each([
    'Providence/Stoughton Line South Station Stopped at Pawtucket/Central Falls',
    'Wellington place-welln Orange Line',
    'Lansdowne Framingham/Worcester Line',
    'Longwood Medical Area Green Line E',
    'Melrose Highlands Haverhill Line'
  ])('rejects scattered matches for Lowell in %s', (value) => {
    expect(fuzzyScore('lowell', value)).toBeNull()
  })

  it.each(['lowel', 'lowwell', 'lowelk', 'lowlel', 'low'])(
    'accepts a close typo or prefix: %s',
    (query) => {
      expect(fuzzyScore(query, 'Lowell Line')).not.toBeNull()
    }
  )

  it('ranks a literal match above a typo', () => {
    expect(fuzzyScore('lowell', 'Lowell Line')!).toBeLessThan(
      fuzzyScore('lowlel', 'Lowell Line')!
    )
  })

  it('requires every search term and avoids fuzzy IDs', () => {
    expect(fuzzyScore('north staton', 'North Station')).not.toBeNull()
    expect(fuzzyScore('north lowell', 'North Station Orange Line')).toBeNull()
    expect(fuzzyScore('1708', 'Vehicle 1707')).toBeNull()
  })
})
