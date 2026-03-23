import { describe, expect, it } from 'vitest'

import {
  createUiStoreState,
  getUiStoreState,
  initUiStore,
  setSseState,
  setTrackingDisplayState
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

    const alpine = (window as Window & { Alpine?: { store: (name: string) => unknown } }).Alpine
    const store = alpine?.store('ui')

    expect(store).toBeTruthy()
    expect(getUiStoreState()).toBe(store)
  })
})
