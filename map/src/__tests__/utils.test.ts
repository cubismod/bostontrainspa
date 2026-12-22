import { describe, it, expect, beforeEach } from 'vitest'

import {
  setCookie,
  getCookie,
  niceStatus,
  return_colors,
  getRouteDisplayName,
  getRouteBadgeHtml,
  getRouteBadgesHtml,
  getVehicleColor
} from '../utils'

describe('Cookie utilities', () => {
  beforeEach(() => {
    document.cookie = ''
  })

  describe('setCookie', () => {
    it('should set a cookie with default expiration of 365 days', () => {
      setCookie('testKey', 'testValue')
      expect(document.cookie).toContain('testKey=testValue')
    })

    it('should set a cookie with custom expiration days', () => {
      setCookie('testKey', 'testValue', 7)
      expect(document.cookie).toContain('testKey=testValue')
    })
  })

  describe('getCookie', () => {
    it('should retrieve an existing cookie value', () => {
      document.cookie = 'testKey=testValue'
      expect(getCookie('testKey')).toBe('testValue')
    })

    it('should return null for non-existent cookie', () => {
      expect(getCookie('nonExistent')).toBeNull()
    })

    it('should handle cookies with spaces', () => {
      document.cookie = ' testKey=testValue'
      expect(getCookie('testKey')).toBe('testValue')
    })

    it('should retrieve correct cookie when multiple cookies exist', () => {
      document.cookie = 'firstKey=firstValue'
      document.cookie = 'secondKey=secondValue'
      expect(getCookie('secondKey')).toBe('secondValue')
    })
  })
})

describe('niceStatus', () => {
  it('should return "Arriving" for INCOMING_AT status', () => {
    expect(niceStatus('INCOMING_AT')).toBe('Arriving')
  })

  it('should return "In Transit" for IN_TRANSIT_TO status', () => {
    expect(niceStatus('IN_TRANSIT_TO')).toBe('In Transit')
  })

  it('should return "Stopped" for STOPPED_AT status', () => {
    expect(niceStatus('STOPPED_AT')).toBe('Stopped')
  })

  it('should return the original status for unknown status values', () => {
    expect(niceStatus('UNKNOWN_STATUS')).toBe('UNKNOWN_STATUS')
    expect(niceStatus('DELAYED')).toBe('DELAYED')
    expect(niceStatus('')).toBe('')
  })
})

describe('return_colors', () => {
  describe('Green Line routes', () => {
    it('should return green color for Green Line routes', () => {
      expect(return_colors('Green-B')).toBe('#008150')
      expect(return_colors('Green-C')).toBe('#008150')
      expect(return_colors('Green-D')).toBe('#008150')
      expect(return_colors('Green-E')).toBe('#008150')
      expect(return_colors('Green')).toBe('#008150')
    })
  })

  describe('Blue Line routes', () => {
    it('should return blue color for Blue Line routes', () => {
      expect(return_colors('Blue')).toBe('#2F5DA6')
      expect(return_colors('Blue Line')).toBe('#2F5DA6')
    })
  })

  describe('Commuter Rail routes', () => {
    it('should return purple color for CR routes', () => {
      expect(return_colors('CR-Worcester')).toBe('#7B388C')
      expect(return_colors('CR-Fitchburg')).toBe('#7B388C')
      expect(return_colors('CR-Lowell')).toBe('#7B388C')
    })
  })

  describe('Red Line and Mattapan routes', () => {
    it('should return red color for Red Line routes', () => {
      expect(return_colors('Red')).toBe('#FA2D27')
      expect(return_colors('Red Line')).toBe('#FA2D27')
    })

    it('should return red color for Mattapan routes', () => {
      expect(return_colors('Mattapan')).toBe('#FA2D27')
      expect(return_colors('Mattapan Trolley')).toBe('#FA2D27')
    })
  })

  describe('Orange Line routes', () => {
    it('should return orange color for Orange Line routes', () => {
      expect(return_colors('Orange')).toBe('#FD8A03')
      expect(return_colors('Orange Line')).toBe('#FD8A03')
    })
  })

  describe('Silver Line and bus routes', () => {
    it('should return grey color for Silver Line routes', () => {
      expect(return_colors('SL1')).toBe('#9A9C9D')
      expect(return_colors('SL2')).toBe('#9A9C9D')
      expect(return_colors('SL3')).toBe('#9A9C9D')
    })

    it('should return grey color for 74 and 75 bus routes', () => {
      expect(return_colors('74')).toBe('#9A9C9D')
      expect(return_colors('75')).toBe('#9A9C9D')
    })
  })

  describe('Unknown routes', () => {
    it('should return default color for unknown routes', () => {
      expect(return_colors('Unknown')).toBe('#3e2426')
      expect(return_colors('1')).toBe('#3e2426')
      expect(return_colors('22')).toBe('#3e2426')
      expect(return_colors('')).toBe('#3e2426')
    })
  })

  describe('Ferry routes', () => {
    it('should return the ferry color for Boat routes', () => {
      expect(return_colors('Boat-F2H')).toBe('#0066FF')
      expect(return_colors('Boat-F4')).toBe('#0066FF')
      expect(return_colors('Boat-EastBoston')).toBe('#0066FF')
    })
  })
})

describe('getVehicleColor', () => {
  it('uses #0066FF for ferry routes even when the feed supplies marker-color', () => {
    expect(
      getVehicleColor({ route: 'Boat-F2H', 'marker-color': '#008EAA' })
    ).toBe('#0066FF')
    expect(
      getVehicleColor({ route: 'Boat-F4', 'marker-color': '#008EAA' })
    ).toBe('#0066FF')
    expect(getVehicleColor({ route: 'Boat-Lynn' })).toBe('#0066FF')
  })

  it('preserves the feed marker-color for non-ferry vehicles', () => {
    expect(getVehicleColor({ route: 'Red', 'marker-color': '#FA2D27' })).toBe(
      '#FA2D27'
    )
    expect(getVehicleColor({ route: 'Red' })).toBe('#FA2D27')
  })
})

describe('getRouteDisplayName', () => {
  it('returns the MBTA long name for ferry routes', () => {
    expect(getRouteDisplayName('Boat-F1')).toBe('Hingham Ferry')
    expect(getRouteDisplayName('Boat-F2H')).toBe('Hingham/Hull Ferry')
    expect(getRouteDisplayName('Boat-F4')).toBe('Charlestown Ferry')
    expect(getRouteDisplayName('Boat-F6')).toBe('Winthrop Ferry')
    expect(getRouteDisplayName('Boat-F7')).toBe('Quincy Ferry')
    expect(getRouteDisplayName('Boat-F10')).toBe('Harbor Loop Ferry')
    expect(getRouteDisplayName('Boat-EastBoston')).toBe('East Boston Ferry')
    expect(getRouteDisplayName('Boat-Lynn')).toBe('Lynn Ferry')
  })

  it('falls back to the route suffix for unknown ferry routes', () => {
    expect(getRouteDisplayName('Boat-F9')).toBe('F9')
  })

  it.each([
    ['CR-Needham', 'Needham Line'],
    ['CR-Worcester', 'Framingham/Worcester Line'],
    ['CR-Newburyport', 'Newburyport/Rockport Line'],
    ['CR-Providence', 'Providence/Stoughton Line'],
    ['CR-Franklin', 'Franklin/Foxboro Line'],
    ['CR-NewBedford', 'Fall River/New Bedford Line'],
    ['Red', 'Red Line'],
    ['Green-B', 'Green Line B'],
    ['SL1', 'Silver Line SL1']
  ])('names %s as %s', (route, name) => {
    expect(getRouteDisplayName(route)).toBe(name)
  })

  it('preserves bus numbers, unknown routes, and empty values', () => {
    expect(getRouteDisplayName('39')).toBe('39')
    expect(getRouteDisplayName('Unknown')).toBe('Unknown')
    expect(getRouteDisplayName('CR-Unknown')).toBe('CR-Unknown')
    expect(getRouteDisplayName('')).toBe('')
  })
})

describe('getRouteBadgeHtml', () => {
  it('renders a commuter line name while preserving its route color', () => {
    const html = getRouteBadgeHtml('CR-Needham')
    expect(html).toContain('Needham Line')
    expect(html).toContain('background-color:#7B388C')
    expect(html).not.toContain('CR-Needham')
  })
  it('renders the full ferry name and ferry color', () => {
    const html = getRouteBadgeHtml('Boat-F2H')
    expect(html).toContain('Hingham/Hull Ferry')
    expect(html).toContain('background-color:#0066FF')
  })

  it('escapes special characters in the label', () => {
    const html = getRouteBadgeHtml('<b>&"')
    expect(html).toContain('&lt;b&gt;&amp;&quot;')
  })
})

describe('shared route badge groups', () => {
  it('renders the same badge inside and outside a group', () => {
    expect(getRouteBadgesHtml(['Orange'])).toBe(getRouteBadgeHtml('Orange'))
  })

  it('deduplicates and groups Green branches while preserving other line badges', () => {
    const root = document.createElement('div')
    root.innerHTML = getRouteBadgesHtml([
      'Blue',
      'Green-E',
      'Green-B',
      'Green-C',
      'Green-D',
      'Green-B'
    ])
    expect(root.querySelectorAll('.route-badge')).toHaveLength(2)
    expect(root.querySelectorAll('.route-badge-branch')).toHaveLength(4)
    expect(
      [...root.querySelectorAll('.route-badge-branch')].map(
        (branch) => branch.textContent
      )
    ).toEqual(['B', 'C', 'D', 'E'])
    expect(root.querySelector('.route-badge')?.textContent).toBe('Blue Line')
  })

  it('collapses large commuter rail groups while keeping line names available on demand', () => {
    const root = document.createElement('div')
    root.innerHTML = getRouteBadgesHtml([
      'CR-Fairmount',
      'CR-Needham',
      'CR-Worcester',
      'Red',
      'CR-Needham'
    ])
    const details = root.querySelector('details')!
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')?.textContent).toContain(
      'Commuter Rail3 lines'
    )
    expect(root.querySelectorAll('.route-badge')).toHaveLength(2)
    expect(
      [...details.querySelectorAll('li')].map((line) => line.textContent)
    ).toEqual(['Fairmount Line', 'Needham Line', 'Framingham/Worcester Line'])
    details.querySelector('summary')!.click()
    expect(details.open).toBe(true)
  })

  it('escapes labels supplied by alert feeds', () => {
    const root = document.createElement('div')
    root.innerHTML = getRouteBadgesHtml(
      ['Unknown'],
      () => '<img src=x onerror=alert(1)>'
    )
    expect(root.querySelector('img')).toBeNull()
    expect(root.textContent).toBe('<img src=x onerror=alert(1)>')
  })
})
