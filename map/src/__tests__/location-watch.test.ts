import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLocationWatch } from '../location-watch'

afterEach(() => vi.unstubAllGlobals())

describe('location watch lifecycle', () => {
  it('rejects old success and error callbacks after stopping, restarting and replacing a watch', () => {
    const callbacks: Array<{
      success: PositionCallback
      error: PositionErrorCallback
    }> = []
    const clearWatch = vi.fn()
    vi.stubGlobal('navigator', {
      geolocation: {
        watchPosition: vi.fn(
          (success: PositionCallback, error: PositionErrorCallback) => {
            callbacks.push({ success, error })
            return callbacks.length - 1
          }
        ),
        clearWatch
      }
    })
    const onPosition = vi.fn()
    const onError = vi.fn()
    const watch = createLocationWatch(onPosition, onError)
    const position = {
      coords: { latitude: 42, longitude: -71 }
    } as GeolocationPosition
    const error = { message: 'Denied' } as GeolocationPositionError
    watch.start()
    callbacks[0].success(position)
    expect(onPosition).toHaveBeenCalledOnce()
    onPosition.mockClear()
    watch.stop()
    callbacks[0].success(position)
    callbacks[0].error(error)
    watch.start()
    callbacks[0].success(position)
    callbacks[0].error(error)
    watch.start()
    callbacks[1].success(position)
    callbacks[1].error(error)
    expect(onPosition).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
    callbacks[2].success(position)
    callbacks[2].error(error)
    expect(onPosition).toHaveBeenCalledWith(position)
    expect(onError).toHaveBeenCalledWith(error)
    expect(clearWatch.mock.calls).toEqual([[0], [1]])
    watch.stop()
    watch.stop()
    expect(clearWatch.mock.calls).toEqual([[0], [1], [2]])
  })
})
