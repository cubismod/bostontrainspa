import { describe, expect, it } from 'vitest'
import {
  getActiveStopAlerts,
  getStopAlerts,
  isHighSeverityStopAlert
} from '../stop-alerts'
import { buildStopPopup } from '../stops'
import type { Alert } from '../alerts'

const stop = {
  id: 'place-test',
  attributes: { name: 'Test Station', latitude: 42.36, longitude: -71.06 },
  routes: ['Red']
}
function alert(id: string, severity = 7, stopId = 'platform'): Alert {
  return {
    id,
    attributes: {
      header: '<img src=x onerror=alert(1)> Service suspended',
      severity,
      effect: 'SUSPENSION',
      informed_entity: [{ stop: stopId }]
    }
  }
}

describe('stop alerts', () => {
  it('selects active stop alerts of every severity', () => {
    const routeOnly = alert('route-only')
    routeOnly.attributes.informed_entity = [{ route: 'Red' }]
    const future = alert('future')
    future.attributes.active_period = [{ start: '2030-01-01' }]
    const expired = alert('expired')
    expired.attributes.active_period = [{ end: '2020-01-01' }]
    expect(
      getActiveStopAlerts(
        [
          alert('low', 6),
          alert('high'),
          alert('highest', 9),
          alert('invalid', 10),
          routeOnly,
          future,
          expired
        ],
        Date.parse('2026-11-20')
      ).map((a) => a.id)
    ).toEqual(['low', 'high', 'highest', 'invalid'])
  })

  it('uses warning icons only for high severity alerts', () => {
    expect(
      [0, 3, 6, 7, 8, 9, 10].map((severity) =>
        isHighSeverityStopAlert(alert('test', severity))
      )
    ).toEqual([false, false, false, true, true, true, false])
  })

  it('does not use warning icons for premium parking alerts', () => {
    const premiumParking = alert('premium-parking', 8)
    premiumParking.attributes.header =
      'Oak Grove Station notice: Premium parking is available at this location.'

    expect(isHighSeverityStopAlert(premiumParking)).toBe(false)
    expect(isHighSeverityStopAlert(alert('service-disruption', 8))).toBe(true)
  })

  it('includes lower severity stop alerts in popups without extra icons', () => {
    const low = alert('low', 3, stop.id)
    low.attributes.header = 'Boarding location has changed.'
    const root = buildStopPopup(stop, [], undefined, [low])
    expect(root.textContent).toContain('Boarding location has changed.')
    expect(
      root.querySelector('.alert-stop-popup-item--high, .stop-marker-warning')
    ).toBeNull()
  })

  it('renders alert and stop feed content as text', () => {
    const root = buildStopPopup(
      {
        ...stop,
        attributes: { ...stop.attributes, name: '<script>bad()</script>' }
      },
      [],
      undefined,
      [alert('test', 7, 'place-test')]
    )
    expect(root.querySelector('script, img')).toBeNull()
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>')
    expect(root.textContent).toContain('<script>bad()</script>')
  })

  it('deduplicates station and platform matches and excludes hidden routes', () => {
    const item = alert('one', 8, stop.id)
    item.attributes.informed_entity.push({ stop: 'platform', route: 'Red' })
    const hidden = alert('hidden', 8, stop.id)
    hidden.attributes.informed_entity[0].route = 'Blue'
    expect(getStopAlerts(stop, [item, hidden], [])).toEqual([item])
  })
})
