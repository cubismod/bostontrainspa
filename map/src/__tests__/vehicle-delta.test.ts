import { describe, it, expect, beforeEach } from 'vitest'

import type { VehicleFeature } from '../types'
import { applyDelta, isDeltaResponse } from '../vehicle-delta'

const makeFeature = (id: string, lat: number): VehicleFeature => ({
  id,
  geometry: { type: 'Point', coordinates: [lat, 42.0] },
  properties: { route: 'Red' }
})

describe('isDeltaResponse', () => {
  it('returns true when object has updated and removed keys', () => {
    expect(isDeltaResponse({ updated: {}, removed: [] })).toBe(true)
  })

  it('returns false for a full snapshot payload', () => {
    expect(isDeltaResponse({ type: 'FeatureCollection', features: [] })).toBe(
      false
    )
  })

  it('returns false for null', () => {
    expect(isDeltaResponse(null)).toBe(false)
  })

  it('returns false when only updated is present', () => {
    expect(isDeltaResponse({ updated: {} })).toBe(false)
  })

  it('returns false when only removed is present', () => {
    expect(isDeltaResponse({ removed: [] })).toBe(false)
  })
})

describe('applyDelta', () => {
  let state: Map<string, VehicleFeature>

  beforeEach(() => {
    state = new Map()
  })

  it('populates an empty map from the first delta (initial snapshot)', () => {
    const f1 = makeFeature('v1', -71.0)
    const f2 = makeFeature('v2', -71.1)
    applyDelta(state, { updated: { v1: f1, v2: f2 }, removed: [] })
    expect(state.size).toBe(2)
    expect(state.get('v1')).toBe(f1)
    expect(state.get('v2')).toBe(f2)
  })

  it('updates existing vehicles in place', () => {
    state.set('v1', makeFeature('v1', -71.0))
    const updated = makeFeature('v1', -71.5)
    applyDelta(state, { updated: { v1: updated }, removed: [] })
    expect(state.get('v1')).toBe(updated)
    expect(state.size).toBe(1)
  })

  it('adds new vehicles without disturbing existing ones', () => {
    const existing = makeFeature('v1', -71.0)
    state.set('v1', existing)
    const newVehicle = makeFeature('v2', -71.1)
    applyDelta(state, { updated: { v2: newVehicle }, removed: [] })
    expect(state.size).toBe(2)
    expect(state.get('v1')).toBe(existing)
    expect(state.get('v2')).toBe(newVehicle)
  })

  it('removes vehicles listed in removed', () => {
    state.set('v1', makeFeature('v1', -71.0))
    state.set('v2', makeFeature('v2', -71.1))
    applyDelta(state, { updated: {}, removed: ['v1'] })
    expect(state.has('v1')).toBe(false)
    expect(state.has('v2')).toBe(true)
  })

  it('handles simultaneous additions and removals', () => {
    state.set('old', makeFeature('old', -71.0))
    const newVehicle = makeFeature('new', -71.2)
    applyDelta(state, { updated: { new: newVehicle }, removed: ['old'] })
    expect(state.has('old')).toBe(false)
    expect(state.get('new')).toBe(newVehicle)
  })

  it('returns the current state values as an array', () => {
    const f1 = makeFeature('v1', -71.0)
    const f2 = makeFeature('v2', -71.1)
    state.set('v1', f1)
    state.set('v2', f2)
    const result = applyDelta(state, { updated: {}, removed: [] })
    expect(result).toHaveLength(2)
    expect(result).toContain(f1)
    expect(result).toContain(f2)
  })

  it('ignores removal of vehicle IDs that do not exist', () => {
    state.set('v1', makeFeature('v1', -71.0))
    applyDelta(state, { updated: {}, removed: ['nonexistent'] })
    expect(state.size).toBe(1)
  })
})
