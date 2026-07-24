import { describe, expect, it } from 'vitest'

import {
  createUiStoreState,
  getUiStoreState,
  initUiStore,
setAppThemeDisplayState,
  setClusteringToggleLabel,
  setFrequentBusLoading,
  setLayersHiddenWarningVisible,
  setMapStyleToggleLabel,
  setMapLoadingOverlayVisible,
  setOffHoursWarningVisible,
  setRandomTrackingState,
  setSseState,
  setTrackingDisplayState,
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

  it('does not update tracking view when payload is unchanged', () => {
    const state = createUiStoreState()

    const changed = setTrackingDisplayState(state, {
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

  it('returns Alpine store proxy after init', () => {
    initUiStore()

    const alpine = (
      window as Window & { Alpine?: { store: (name: string) => unknown } }
    ).Alpine
    const store = alpine?.store('ui')

    expect(store).toBeTruthy()
    expect(getUiStoreState()).toBe(store)
  })

  it('updates warning visibility and toggle labels in store', () => {
    const state = createUiStoreState()

    setMapLoadingOverlayVisible(state, false)
    setOffHoursWarningVisible(state, true)
    setLayersHiddenWarningVisible(state, true)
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
    expect(state.offHoursWarningVisible).toBe(true)
    expect(state.layersHiddenWarningVisible).toBe(true)
    expect(state.mapStyleToggleLabel).toBe('Switch to Basic')
    expect(state.vehicleIconToggleLabel).toBe('Use Vehicle Icons')
    expect(state.clusteringToggleLabel).toBe('Enable Clustering')
    expect(state.randomTrackingActive).toBe(true)
    expect(state.randomTrackingToggleLabel).toBe('Random On')
    expect(state.appTheme.activeLabel).toBe('Bus')
  })

  it('updates frequent bus loading state', () => {
    const state = createUiStoreState()

    expect(state.frequentBusLoading).toBe(false)

    const changed = setFrequentBusLoading(state, true)
    expect(changed).toBe(true)
    expect(state.frequentBusLoading).toBe(true)

    const unchanged = setFrequentBusLoading(state, true)
    expect(unchanged).toBe(false)

    const changedBack = setFrequentBusLoading(state, false)
    expect(changedBack).toBe(true)
    expect(state.frequentBusLoading).toBe(false)
  })
})
