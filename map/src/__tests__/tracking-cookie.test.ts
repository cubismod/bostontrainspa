import { beforeEach, describe, expect, it } from 'vitest'

import type { VehicleFeature } from '../types'
import {
  buildResumeTrackingPrompt,
  clearSavedTrackedVehicleId,
  createRequestedVehicleTracking,
  findActiveSavedTrackedVehicle,
  getSavedTrackedVehicleId,
  maybeResumeSavedTracking,
  saveTrackedVehicleId
} from '../tracking-cookie'

describe('tracking cookie persistence', () => {
  beforeEach(() => {
    document.cookie = ''
  })

  it('saves and reads tracked vehicle id from cookie', () => {
    saveTrackedVehicleId('vehicle-123')

    expect(getSavedTrackedVehicleId()).toBe('vehicle-123')
  })

  it('clears saved tracked vehicle id cookie', () => {
    saveTrackedVehicleId('vehicle-123')
    clearSavedTrackedVehicleId()

    expect(getSavedTrackedVehicleId()).toBeNull()
  })

  it('returns null when saved tracked vehicle id is blank', () => {
    document.cookie = 'tracked-vehicle-id=   '

    expect(getSavedTrackedVehicleId()).toBeNull()
  })

  it('finds saved tracked vehicle when it is active in current features', () => {
    const features = [
      { id: 'vehicle-1', properties: { route: 'Red' } },
      { id: 'vehicle-2', properties: { route: 'Blue' } }
    ] as VehicleFeature[]

    const active = findActiveSavedTrackedVehicle('vehicle-2', features)
    expect(active?.id).toBe('vehicle-2')
  })

  it('returns null when saved tracked vehicle is not active', () => {
    const features = [
      { id: 'vehicle-1', properties: { route: 'Red' } }
    ] as VehicleFeature[]

    const active = findActiveSavedTrackedVehicle('vehicle-2', features)
    expect(active).toBeNull()
  })

  it('builds a resume prompt with route and headsign when available', () => {
    const prompt = buildResumeTrackingPrompt({
      id: 'vehicle-2',
      properties: {
        route: 'Red',
        headsign: 'Alewife'
      }
    } as VehicleFeature)

    expect(prompt).toContain('Red -> Alewife')
    expect(prompt).toContain('Continue tracking')
  })

  it('resumes tracking when saved vehicle is active and user confirms', async () => {
    const resumed: string[] = []
    let declinedCalled = false

    const handled = await maybeResumeSavedTracking({
      savedVehicleId: 'vehicle-2',
      features: [
        { id: 'vehicle-2', properties: { route: 'Red' } }
      ] as VehicleFeature[],
      isTrackingActive: false,
      confirmContinue: () => true,
      onResume: (id) => resumed.push(id),
      onDecline: () => {
        declinedCalled = true
      }
    })

    expect(handled).toBe(true)
    expect(resumed).toEqual(['vehicle-2'])
    expect(declinedCalled).toBe(false)
  })

  it('supports async confirmation callbacks for modal prompts', async () => {
    const resumed: string[] = []

    const handled = await maybeResumeSavedTracking({
      savedVehicleId: 'vehicle-2',
      features: [
        { id: 'vehicle-2', properties: { route: 'Red' } }
      ] as VehicleFeature[],
      isTrackingActive: false,
      confirmContinue: async () => true,
      onResume: (id) => resumed.push(id),
      onDecline: () => {}
    })

    expect(handled).toBe(true)
    expect(resumed).toEqual(['vehicle-2'])
  })

  it('clears saved id when user declines resume prompt', async () => {
    const resumed: string[] = []
    let declinedCalled = false

    const handled = await maybeResumeSavedTracking({
      savedVehicleId: 'vehicle-2',
      features: [
        { id: 'vehicle-2', properties: { route: 'Red' } }
      ] as VehicleFeature[],
      isTrackingActive: false,
      confirmContinue: () => false,
      onResume: (id) => resumed.push(id),
      onDecline: () => {
        declinedCalled = true
      }
    })

    expect(handled).toBe(true)
    expect(resumed).toEqual([])
    expect(declinedCalled).toBe(true)
  })

  it('does nothing when tracking is already active', async () => {
    const resumed: string[] = []
    let declinedCalled = false

    const handled = await maybeResumeSavedTracking({
      savedVehicleId: 'vehicle-2',
      features: [
        { id: 'vehicle-2', properties: { route: 'Red' } }
      ] as VehicleFeature[],
      isTrackingActive: true,
      confirmContinue: () => true,
      onResume: (id) => resumed.push(id),
      onDecline: () => {
        declinedCalled = true
      }
    })

    expect(handled).toBe(false)
    expect(resumed).toEqual([])
    expect(declinedCalled).toBe(false)
  })

  it('does nothing when saved vehicle is not active in current features', async () => {
    const resumed: string[] = []
    let declinedCalled = false

    const handled = await maybeResumeSavedTracking({
      savedVehicleId: 'vehicle-2',
      features: [
        { id: 'vehicle-1', properties: { route: 'Red' } }
      ] as VehicleFeature[],
      isTrackingActive: false,
      confirmContinue: () => true,
      onResume: (id) => resumed.push(id),
      onDecline: () => {
        declinedCalled = true
      }
    })

    expect(handled).toBe(false)
    expect(resumed).toEqual([])
    expect(declinedCalled).toBe(false)
  })
})

describe('shared vehicle link tracking', () => {
  it('releases an unavailable request after three feeds so saved tracking can resume', () => {
    const request = createRequestedVehicleTracking('missing')
    expect(request.resolve([])).toEqual({ id: null, pending: true })
    expect(request.resolve([])).toEqual({ id: null, pending: true })
    expect(request.resolve([])).toEqual({ id: null, pending: false })
    expect(request.resolve([])).toEqual({ id: null, pending: false })
  })
  it('tracks an available shared vehicle once, including on the final attempt', () => {
    const request = createRequestedVehicleTracking('123')
    request.resolve([])
    request.resolve([])
    expect(request.resolve([{ id: 123 } as VehicleFeature])).toEqual({
      id: '123',
      pending: false
    })
    expect(request.resolve([{ id: 123 } as VehicleFeature])).toEqual({
      id: null,
      pending: false
    })
    expect(createRequestedVehicleTracking(null).resolve([]).pending).toBe(false)
  })
})
