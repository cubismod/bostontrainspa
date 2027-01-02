import { describe, it, expect, beforeEach, vi } from 'vitest'

import { getConfig, resetConfigCache } from '../config'

describe('getConfig', () => {
  beforeEach(() => {
    resetConfigCache()
    ;(window as any).__CONFIG__ = undefined
    vi.stubEnv('VEHICLES_URL', '')
    vi.stubEnv('TIMELAPSE_URL', '')
    vi.stubEnv('BOS_URL', '')
    vi.stubEnv('STADIA_KEY', '')
    vi.stubEnv('PRIDE_VEHICLE_IDS', '')
    document.cookie = 'beta=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'
  })

  it('returns an object with vehiclesUrl, bosUrl, and stadiaKey strings', () => {
    const cfg = getConfig()
    expect(cfg).toHaveProperty('vehiclesUrl')
    expect(cfg).toHaveProperty('bosUrl')
    expect(cfg).toHaveProperty('stadiaKey')
    expect(cfg).toHaveProperty('prideVehicleIds')
    expect(typeof cfg.vehiclesUrl).toBe('string')
    expect(typeof cfg.bosUrl).toBe('string')
    expect(typeof cfg.stadiaKey).toBe('string')
    expect(Array.isArray(cfg.prideVehicleIds)).toBe(true)
  })

  it('returns default URLs when no config is set', () => {
    const cfg = getConfig()
    expect(cfg.vehiclesUrl).toBe('https://api.bostontraintracker.com')
    expect(cfg.timelapseUrl).toBe(cfg.vehiclesUrl)
    expect(cfg.bosUrl).toBe('https://bos.ryanwallace.cloud')
    expect(cfg.stadiaKey).toBe('')
    expect(cfg.prideVehicleIds).toEqual(['3706', '3865'])
  })

  it('allows a separate local history server without overriding the live tracker', () => {
    vi.stubEnv('TIMELAPSE_URL', 'http://localhost:8000')
    expect(getConfig().timelapseUrl).toBe('http://localhost:8000')
    expect(getConfig().vehiclesUrl).toBe('https://api.bostontraintracker.com')
  })

  it('prefers window.__CONFIG__ values', () => {
    ;(window as any).__CONFIG__ = {
      vehiclesUrl: 'https://custom-vehicles.example.com',
      bosUrl: 'https://custom-bos.example.com',
      stadiaKey: 'custom-key',
      prideVehicleIds: '3890, 3706, 3900'
    }
    const cfg = getConfig()
    expect(cfg.vehiclesUrl).toBe('https://custom-vehicles.example.com')
    expect(cfg.bosUrl).toBe('https://custom-bos.example.com')
    expect(cfg.stadiaKey).toBe('custom-key')
    expect(cfg.prideVehicleIds).toEqual(['3890', '3706', '3900'])
  })

  it('accepts array pride vehicle ids from window config', () => {
    ;(window as any).__CONFIG__ = {
      vehiclesUrl: 'https://custom-vehicles.example.com',
      bosUrl: 'https://custom-bos.example.com',
      stadiaKey: 'custom-key',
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
      stadiaKey: 'changed'
    }
    const second = getConfig()
    expect(second).toBe(first)
  })

  it('uses the beta dev endpoint and enables compression when beta cookie is true', () => {
    document.cookie = 'beta=true;path=/'
    const cfg = getConfig()
    expect(cfg.vehiclesUrl).toBe('https://dev.bostontraintracker.com')
    expect(cfg.compressionEnabled).toBe(true)
  })

  it('respects a false beta cookie as disabled', () => {
    document.cookie = 'beta=false;path=/'
    const cfg = getConfig()
    expect(cfg.vehiclesUrl).toBe('https://api.bostontraintracker.com')
    expect(cfg.compressionEnabled).toBe(false)
  })

  it('overrides window.__CONFIG__ for vehiclesUrl and compression when beta cookie is true', () => {
    document.cookie = 'beta=true;path=/'
    ;(window as any).__CONFIG__ = {
      vehiclesUrl: 'https://custom-vehicles.example.com',
      bosUrl: 'https://custom-bos.example.com',
      stadiaKey: 'custom-key',
      compressionEnabled: false
    }
    const cfg = getConfig()
    expect(cfg.vehiclesUrl).toBe('https://dev.bostontraintracker.com')
    expect(cfg.compressionEnabled).toBe(true)
    expect(cfg.bosUrl).toBe('https://custom-bos.example.com')
    expect(cfg.stadiaKey).toBe('custom-key')
  })
})
