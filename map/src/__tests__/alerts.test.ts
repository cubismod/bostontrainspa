import { describe, it, expect, vi, beforeEach } from 'vitest'

import {
  Alert,
  alertAffectsRoute,
  getAlertRouteHighlight,
  fetchAlerts,
  getAlertsForRoute,
  formatAlertForPopup,
  alertSeverityToClass
} from '../alerts'

describe('alert route highlights', () => {
  it.each([
    ['Red', '#FA2D27'],
    ['Mattapan', '#FA2D27'],
    ['CR-Needham', '#7B388C'],
    ['Green-B', '#008150'],
    ['Orange', '#FD8A03'],
    ['Blue', '#2F5DA6'],
    ['SL1', '#9A9C9D'],
    ['Boat-F4', '#0066FF'],
    ['39', '#FFFF00']
  ])('uses the route theme for %s', (route, color) => {
    expect(getAlertRouteHighlight([{ route }])).toBe(
      `linear-gradient(180deg, ${color} 0% 100%)`
    )
  })

  it('shows distinct route colors once for shared alerts', () => {
    expect(
      getAlertRouteHighlight([
        { route: 'Red' },
        { route: 'CR-Needham' },
        { route: 'CR-Lowell' }
      ])
    ).toBe('linear-gradient(180deg, #FA2D27 0% 50%, #7B388C 50% 100%)')
  })

  it('uses a commuter rail mode color when no specific route is provided', () => {
    expect(getAlertRouteHighlight([{ route_type: 2 }])).toBe(
      'linear-gradient(180deg, #7B388C 0% 100%)'
    )
  })

  it('leaves notices without an identifiable theme uncolored', () => {
    expect(getAlertRouteHighlight([])).toBe('')
    expect(getAlertRouteHighlight([{}])).toBe('')
    expect(getAlertRouteHighlight([{ route_type: 1 }])).toBe('')
    expect(getAlertRouteHighlight([{ route: 'Unknown', route_type: 2 }])).toBe(
      ''
    )
  })
})

const mockAlerts: Alert[] = [
  {
    id: '698618',
    attributes: {
      header: 'Needham Line shuttle this weekend',
      effect: 'SERVICE_CHANGE',
      severity: 8,
      informed_entity: [
        {
          route_type: 2,
          route: 'CR-Needham',
          activities: ['BOARD', 'EXIT', 'RIDE']
        }
      ]
    }
  },
  {
    id: '695321',
    attributes: {
      header: 'Red Line shuttle buses between Broadway and Ashmont',
      effect: 'SHUTTLE',
      severity: 7,
      informed_entity: [
        { route_type: 1, route: 'Red', activities: ['BOARD', 'RIDE'] }
      ]
    }
  },
  {
    id: '698343',
    attributes: {
      header: 'Newburyport/Rockport shuttle buses this weekend',
      effect: 'SERVICE_CHANGE',
      severity: 9,
      informed_entity: [
        {
          route_type: 2,
          route: 'CR-Newburyport',
          activities: ['BOARD', 'EXIT', 'RIDE']
        }
      ]
    }
  }
]

describe('alerts', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  describe('fetchAlerts', () => {
    it('should fetch and parse alerts from the API', async () => {
      const mockResponse = {
        data: mockAlerts
      }
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse)
      })

      const alerts = await fetchAlerts('https://api.bostontraintracker.com')

      expect(fetch).toHaveBeenCalledWith(
        'https://api.bostontraintracker.com/alerts'
      )
      expect(alerts).toEqual(mockAlerts)
    })

    it('should return empty array on fetch error', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'))

      const alerts = await fetchAlerts('https://api.bostontraintracker.com')

      expect(alerts).toEqual([])
    })
  })

  describe('getAlertsForRoute', () => {
    it('should return alerts for matching CR route', () => {
      const result = getAlertsForRoute(mockAlerts, 'CR-Needham')

      expect(result).toHaveLength(1)
      expect(result[0].id).toBe('698618')
    })

    it('should return alerts for matching Red route', () => {
      const result = getAlertsForRoute(mockAlerts, 'Red')

      expect(result).toHaveLength(1)
      expect(result[0].id).toBe('695321')
    })

    it('should return empty array for route with no alerts', () => {
      const result = getAlertsForRoute(mockAlerts, 'CR-Worcester')

      expect(result).toHaveLength(0)
    })

    it('should return empty array for empty alerts', () => {
      const result = getAlertsForRoute([], 'CR-Needham')

      expect(result).toHaveLength(0)
    })
  })

  describe('formatAlertForPopup', () => {
    it('should format alert header with severity styling', () => {
      const alert = mockAlerts[0]
      const result = formatAlertForPopup(alert)

      expect(result).toContain('Needham Line shuttle this weekend')
      expect(result).toContain('bg-rose-200')
    })

    it('should include header text in formatted alert', () => {
      const alert = mockAlerts[1]
      const result = formatAlertForPopup(alert)

      expect(result).toContain(
        'Red Line shuttle buses between Broadway and Ashmont'
      )
      expect(result).toContain('bg-orange-300')
    })

    it('sanitizes unsafe alert header markup', () => {
      const alert: Alert = {
        id: 'unsafe',
        attributes: {
          header: '<img src=x onerror=alert(1)>Delay <script>alert(2)</script>',
          effect: 'SERVICE_CHANGE',
          severity: 8,
          informed_entity: []
        }
      }

      const result = formatAlertForPopup(alert)

      expect(result).toContain('Delay')
      expect(result).not.toContain('onerror')
      expect(result).not.toContain('<script')
    })
  })

  describe('alertSeverityToClass', () => {
    it('should return severity-7 for severity 7', () => {
      expect(alertSeverityToClass(7)).toBe('severity-7')
    })

    it('should return severity-9 for severity 9', () => {
      expect(alertSeverityToClass(9)).toBe('severity-9')
    })

    it('should return severity-default for unknown severity', () => {
      expect(alertSeverityToClass(0)).toBe('severity-default')
      expect(alertSeverityToClass(15)).toBe('severity-default')
    })
  })
})

describe('shared alert route matching', () => {
  it.each([
    ['Green', 'Green-B', true],
    ['Green-B', 'Green', true],
    ['Green-B', 'Green-C', false],
    ['CR', 'CR-Lowell', true],
    ['CR-Lowell', 'CR', true],
    ['CR-Lowell', 'CR-Needham', false],
    ['Red', 'Blue', false]
  ])(
    'matches entity %s against route %s consistently',
    (entityRoute, route, expected) => {
      const entities = [{ route: entityRoute }]
      expect(alertAffectsRoute(entities, route)).toBe(expected)
      expect(
        getAlertsForRoute(
          [
            {
              ...mockAlerts[0],
              attributes: {
                ...mockAlerts[0].attributes,
                informed_entity: entities
              }
            }
          ],
          route
        )
      ).toHaveLength(expected ? 1 : 0)
    }
  )
  it('applies mode and network notices to popups as well as the modal', () => {
    const alerts = [
      {
        ...mockAlerts[0],
        attributes: {
          ...mockAlerts[0].attributes,
          informed_entity: [{ route_type: 2 }]
        }
      },
      {
        ...mockAlerts[1],
        attributes: { ...mockAlerts[1].attributes, informed_entity: [{}] }
      }
    ]
    expect(getAlertsForRoute(alerts, 'CR-Lowell')).toHaveLength(2)
    expect(getAlertsForRoute(alerts, 'Red')).toHaveLength(1)
    expect(getAlertsForRoute(alerts, '')).toEqual([])
  })
})
