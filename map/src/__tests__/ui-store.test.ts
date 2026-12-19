import { describe, expect, it } from 'vitest'

import {
  createUiStoreState,
  getUiStoreState,
  initUiStore,
  setAppThemeDisplayState,
  setClusteringToggleLabel,
  setMapStyleToggleLabel,
  setMapLoadingLabel,
  setMapLoadingOverlayVisible,
  setRandomTrackingState,
  setSseState,
  setTrackingDisplayState,
  setVehicleIconToggle,
  setVehicleIconToggleLabel
} from '../ui-store'

describe('ui store update guards', () => {
  it('does not update SSE state when unchanged', () => {
    const state = createUiStoreState()

    const first = setSseState(state, 'connecting')
    const second = setSseState(state, 'connecting')

    expect(first).toBe(false)
    expect(second).toBe(false)
  })

  it('updates vehicle identity when switching between vehicles on the same route', () => {
    const state = createUiStoreState()
    setTrackingDisplayState(state, { ...state.tracking, vehicleId: '1234' })
    expect(
      setTrackingDisplayState(state, { ...state.tracking, vehicleId: '5678' })
    ).toBe(true)
    expect(state.tracking.vehicleId).toBe('5678')
  })

  it('does not update tracking view when payload is unchanged', () => {
    const state = createUiStoreState()

    const changed = setTrackingDisplayState(state, {
      vehicleId: '1234',
      label: 'Tracking',
      labelClasses: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/20',
      statusText: 'In service',
      statusIcon: 'directions_transit',
      statusClass: 'transit',
      statusVisible: true,
      speedText: '33 mph',
      speedVisible: true,
      speedClasses: 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200',
      stopVisible: true
    })

    const unchanged = setTrackingDisplayState(state, {
      vehicleId: '1234',
      label: 'Tracking',
      labelClasses: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/20',
      statusText: 'In service',
      statusIcon: 'directions_transit',
      statusClass: 'transit',
      statusVisible: true,
      speedText: '33 mph',
      speedVisible: true,
      speedClasses: 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200',
      stopVisible: true
    })

    expect(changed).toBe(true)
    expect(unchanged).toBe(false)
  })

  it('updates the map loading label in the store', () => {
    const state = createUiStoreState()

    expect(state.mapLoadingLabel).toBe('Loading map')
    const changed = setMapLoadingLabel(state, 'Finding trains')
    const unchanged = setMapLoadingLabel(state, 'Finding trains')

    expect(changed).toBe(true)
    expect(unchanged).toBe(false)
    expect(state.mapLoadingLabel).toBe('Finding trains')
  })

  it('returns Alpine store proxy after init', () => {
    initUiStore()

    const alpine = (
      window as Window & { Alpine?: { store: (name: string) => unknown } }
    ).Alpine
    const store = alpine?.store('ui')

    expect(store).toBeTruthy()
    expect(getUiStoreState()).toBe(store)
  })

  it('updates toggle labels and preferences in store', () => {
    const state = createUiStoreState()

    setMapLoadingOverlayVisible(state, false)
    setMapStyleToggleLabel(state, 'Switch to Basic')
    setVehicleIconToggleLabel(state, 'Use Vehicle Icons')
    setClusteringToggleLabel(state, 'Enable Clustering')
    setRandomTrackingState(state, true)
    setAppThemeDisplayState(state, {
      selectedValue: 'preset:bus',
      activeLabel: 'Bus',
      activeColor: '#FFFF00',
      activeColors: ['#FFFF00'],
      activeForeground: '#000000',
      customColor: '#7B388C',
      customError: ''
    })

    expect(state.mapLoadingOverlayVisible).toBe(false)
    expect(state.mapStyleToggleLabel).toBe('Switch to Basic')
    expect(state.vehicleIconToggleLabel).toBe('Use Vehicle Icons')
    expect(state.clusteringToggleLabel).toBe('Enable Clustering')
    expect(state.randomTrackingActive).toBe(true)
    expect(state.randomTrackingToggleLabel).toBe('Random On')
    expect(state.appTheme.activeLabel).toBe('Bus')
  })

  it('reports the next vehicle icon style in the toggle', () => {
    const state = createUiStoreState()

    expect(state.vehicleIconToggleLabel).toBe('Use Direction Arrows')
    expect(state.vehicleIconToggleText).toBe('Arrows')

    expect(setVehicleIconToggle(state, 'triangle')).toBe(true)
    expect(state.vehicleIconToggleLabel).toBe('Use Rounded Rectangles')
    expect(state.vehicleIconToggleText).toBe('Rounded')

    expect(setVehicleIconToggle(state, 'rounded')).toBe(true)
    expect(state.vehicleIconToggleLabel).toBe('Use Vehicle Icons')
    expect(state.vehicleIconToggleText).toBe('Icons')

    expect(setVehicleIconToggle(state, 'vehicle')).toBe(true)
    expect(state.vehicleIconToggleLabel).toBe('Use Direction Arrows')
    expect(state.vehicleIconToggleText).toBe('Arrows')
    expect(setVehicleIconToggle(state, 'vehicle')).toBe(false)
  })
})
