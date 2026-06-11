import { describe, it, expect, beforeEach, vi } from 'vitest'

import { getConfig, resetConfigCache } from '../config'

describe('getConfig', () => {
  beforeEach(() => {
    resetConfigCache()
    ;(window as any).__CONFIG__ = undefined
    vi.stubEnv('VEHICLES_URL', '')
    vi.stubEnv('BOS_URL', '')
    vi.stubEnv('MT_KEY', '')
    vi.stubEnv('PRIDE_VEHICLE_IDS', '')
  })

  it('returns an object with vehiclesUrl, bosUrl, and mtKey strings', () => {
    const cfg = getConfig()
    expect(cfg).toHaveProperty('vehiclesUrl')
    expect(cfg).toHaveProperty('bosUrl')
    expect(cfg).toHaveProperty('mtKey')
    expect(cfg).toHaveProperty('prideVehicleIds')
    expect(typeof cfg.vehiclesUrl).toBe('string')
    expect(typeof cfg.bosUrl).toBe('string')
    expect(typeof cfg.mtKey).toBe('string')
    expect(Array.isArray(cfg.prideVehicleIds)).toBe(true)
  })

  it('returns default URLs when no config is set', () => {
    const cfg = getConfig()
    expect(cfg.vehiclesUrl).toBe('https://api.bostontraintracker.com')
    expect(cfg.bosUrl).toBe('https://bos.ryanwallace.cloud')
    expect(cfg.mtKey).toBe('')
    expect(cfg.prideVehicleIds).toEqual(['3706', '3865'])
  })

  it('prefers window.__CONFIG__ values', () => {
    ;(window as any).__CONFIG__ = {
      vehiclesUrl: 'https://custom-vehicles.example.com',
      bosUrl: 'https://custom-bos.example.com',
      mtKey: 'custom-key',
      prideVehicleIds: '3890, 3706, 3900'
    }
    const cfg = getConfig()
    expect(cfg.vehiclesUrl).toBe('https://custom-vehicles.example.com')
    expect(cfg.bosUrl).toBe('https://custom-bos.example.com')
    expect(cfg.mtKey).toBe('custom-key')
    expect(cfg.prideVehicleIds).toEqual(['3890', '3706', '3900'])
  })

  it('accepts array pride vehicle ids from window config', () => {
    ;(window as any).__CONFIG__ = {
      vehiclesUrl: 'https://custom-vehicles.example.com',
      bosUrl: 'https://custom-bos.example.com',
      mtKey: 'custom-key',
      prideVehicleIds: ['3890', ' 3706 ', 3900]
    }
    const cfg = getConfig()
    expect(cfg.prideVehicleIds).toEqual(['3890', '3706', '3900'])
  })

  it('caches the result on subsequent calls', () => {
    const first = getConfig()
    ;(window as any).__CONFIG__ = {
      vehiclesUrl: 'https://changed.example.com',
      bosUrl: 'https://changed.example.com',
      mtKey: 'changed'
    }
    const second = getConfig()
    expect(second).toBe(first)
  })
})
