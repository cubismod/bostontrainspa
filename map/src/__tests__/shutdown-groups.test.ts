import { describe, expect, it } from 'vitest'

import {
  OTHER_SHUTDOWN_GROUP_LABEL,
  groupShutdownsByLine,
  parseShutdownLine,
  type ShutdownNotice
} from '../shutdown-groups'
import { createUiStoreState } from '../ui-store'

const notice = (
  id: string,
  message: string,
  start = '2026-11-07T00:00:00-05:00'
): ShutdownNotice => ({
  id,
  message,
  start,
  end: '2026-11-16T03:00:00-05:00'
})

describe('parseShutdownLine', () => {
  it('splits the line name from the notice detail', () => {
    expect(
      parseShutdownLine(
        'Green Line: All branches suspended Nov 7-15 between Government Center and Babcock St (B).'
      )
    ).toEqual({
      line: 'Green Line',
      detail:
        'All branches suspended Nov 7-15 between Government Center and Babcock St (B).'
    })
  })

  it('keeps the full name for multi-line prefixes with slashes and ampersands', () => {
    expect(
      parseShutdownLine(
        'Greenbush & Kingston Lines: No service between South Station and Braintree on Nov 6.'
      )?.line
    ).toBe('Greenbush & Kingston Lines')
    expect(
      parseShutdownLine(
        'Franklin/Foxboro Line: Trains replaced by shuttle buses.'
      )?.line
    ).toBe('Franklin/Foxboro Line')
  })

  it('returns null when there is no usable line prefix', () => {
    expect(parseShutdownLine('Red Line service change Nov 7-15.')).toBeNull()
    expect(parseShutdownLine('Red Line:')).toBeNull()
    expect(parseShutdownLine(': no line name')).toBeNull()
    expect(
      parseShutdownLine(
        `${'A'.repeat(70)}: this prefix is too long to be a line name`
      )
    ).toBeNull()
  })
})

describe('groupShutdownsByLine', () => {
  it('groups notices by line, keeps date order inside each group, and orders groups by earliest notice', () => {
    const groups = groupShutdownsByLine([
      notice(
        'franklin-nov6',
        'Franklin/Foxboro Line: Shuttle Nov 6.',
        '2026-11-06T00:00:00-05:00'
      ),
      notice(
        'green-nov7',
        'Green Line: Suspended Nov 7-15.',
        '2026-11-07T00:00:00-05:00'
      ),
      notice(
        'franklin-nov9',
        'Franklin/Foxboro Line: Shuttle Nov 9.',
        '2026-11-09T00:00:00-05:00'
      ),
      notice(
        'franklin-nov13',
        'Franklin/Foxboro Line: Shuttle Nov 13.',
        '2026-11-13T00:00:00-05:00'
      )
    ])

    expect(groups.map((group) => group.line)).toEqual([
      'Franklin/Foxboro Line',
      'Green Line'
    ])
    expect(groups[0].notices.map((item) => item.id)).toEqual([
      'franklin-nov6',
      'franklin-nov9',
      'franklin-nov13'
    ])
    expect(groups[1].notices.map((item) => item.id)).toEqual(['green-nov7'])
  })

  it('removes the repeated line name from each notice detail', () => {
    const [group] = groupShutdownsByLine([
      notice(
        'needham-nov6',
        'Needham Line: No service Nov 6. Use the Orange Line.'
      )
    ])

    expect(group.notices[0].detail).toBe(
      'No service Nov 6. Use the Orange Line.'
    )
    expect(group.notices[0].message).toBe(
      'Needham Line: No service Nov 6. Use the Orange Line.'
    )
  })

  it('collects notices without a line prefix into a final group, with their text unchanged', () => {
    const groups = groupShutdownsByLine([
      notice('systemwide', 'Systemwide elevator work Nov 7.'),
      notice('red-nov20', 'Red Line: Shutdown Nov 20-22.')
    ])

    expect(groups.map((group) => group.line)).toEqual([
      'Red Line',
      OTHER_SHUTDOWN_GROUP_LABEL
    ])
    expect(groups[1].notices[0].detail).toBe('Systemwide elevator work Nov 7.')
  })

  it('returns no groups for an empty list', () => {
    expect(groupShutdownsByLine([])).toEqual([])
  })

  it('does not mutate the input notices', () => {
    const input = [notice('a', 'Red Line: Work.')]
    groupShutdownsByLine(input)

    expect(input[0]).not.toHaveProperty('detail')
    expect(input[0].message).toBe('Red Line: Work.')
  })
})

describe('ui store shutdown groups', () => {
  it('derives groups from the current shutdown list', () => {
    const state = createUiStoreState()
    expect(state.banner.shutdownGroups).toEqual([])

    state.banner.shutdowns = [
      notice('red-a', 'Red Line: Shutdown Nov 20.'),
      notice('red-b', 'Red Line: Shutdown Nov 21.')
    ]

    expect(state.banner.shutdownGroups).toHaveLength(1)
    expect(state.banner.shutdownGroups[0].notices).toHaveLength(2)
  })
})
