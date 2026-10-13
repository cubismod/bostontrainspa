import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initNearbyAnimations } from '../nearby-animations'

describe('Nearby refresh animations', () => {
  let modal: HTMLDialogElement
  let controls: ReturnType<typeof initNearbyAnimations>
  let reducedMotion: boolean
  let frames: Map<number, FrameRequestCallback>
  let nextFrame: number
  let played: Array<{
    element: HTMLElement
    keyframes: Keyframe[]
    cancel: ReturnType<typeof vi.fn>
  }>
  const originalAnimate = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'animate'
  )

  beforeEach(() => {
    reducedMotion = false
    frames = new Map()
    nextFrame = 0
    played = []
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return reducedMotion
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++nextFrame, callback)
      return nextFrame
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      value: function (this: HTMLElement, keyframes: Keyframe[]) {
        const cancel = vi.fn()
        played.push({ element: this, keyframes, cancel })
        return { cancel, finished: new Promise(() => {}) }
      }
    })
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([
      {}
    ] as unknown as DOMRectList)
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(
      function (this: HTMLElement) {
        const rows = [...document.querySelectorAll('[data-vehicle-key]')]
        return rows.indexOf(this) * 50
      }
    )
    document.body.innerHTML = `<dialog open><div id="nearby-list">
      <button data-vehicle-key="one"><span data-nearby-field="arrival" data-nearby-value="3 min"></span><span data-nearby-field="stop" data-nearby-value="To Park Street"></span></button>
      <button data-vehicle-key="two"><span data-nearby-field="arrival" data-nearby-value="2 min"></span></button>
    </div></dialog>`
    modal = document.querySelector('dialog')!
    controls = initNearbyAnimations(modal)
    controls.start()
  })

  afterEach(() => {
    controls.stop()
    if (originalAnimate)
      Object.defineProperty(HTMLElement.prototype, 'animate', originalAnimate)
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  async function flush(): Promise<void> {
    await Promise.resolve()
    for (const [id, callback] of frames) {
      frames.delete(id)
      callback(0)
    }
  }

  it('animates only the changed arrival field and leaves unchanged refreshes steady', async () => {
    const arrival = modal.querySelector<HTMLElement>(
      '[data-nearby-field="arrival"]'
    )!
    arrival.dataset.nearbyValue = '3 min'
    await flush()
    expect(played).toHaveLength(0)
    arrival.dataset.nearbyValue = 'Arriving'
    await flush()
    expect(played).toHaveLength(1)
    expect(played[0].element).toBe(arrival)
    expect(played[0].keyframes).toEqual([{ opacity: 0.85 }, { opacity: 1 }])
  })

  it('slides existing rows to their new order', async () => {
    const list = modal.querySelector('#nearby-list')!
    list.prepend(list.lastElementChild!)
    await flush()
    expect(played.map((animation) => animation.keyframes[0].transform)).toEqual(
      ['translateY(50px)', 'translateY(-50px)']
    )
  })

  it('eases new vehicles into the list', async () => {
    const row = document.createElement('button')
    row.dataset.vehicleKey = 'three'
    modal.querySelector('#nearby-list')!.append(row)
    await flush()
    expect(played).toHaveLength(1)
    expect(played[0].element).toBe(row)
    expect(played[0].keyframes[0]).toEqual({
      opacity: 0.75,
      transform: 'translateY(3px)'
    })
  })

  it('respects reduced motion', async () => {
    reducedMotion = true
    modal.querySelector<HTMLElement>(
      '[data-nearby-field="arrival"]'
    )!.dataset.nearbyValue = 'Boarding'
    await flush()
    expect(played).toHaveLength(0)
  })

  it('does not interrupt or restart a fade during rapid refreshes', async () => {
    const arrival = modal.querySelector<HTMLElement>(
      '[data-nearby-field="arrival"]'
    )!
    arrival.dataset.nearbyValue = 'Arriving'
    await flush()
    arrival.dataset.nearbyValue = 'Arriving'
    await flush()
    arrival.dataset.nearbyValue = '1 min'
    await flush()
    expect(played).toHaveLength(1)
    expect(played[0].cancel).not.toHaveBeenCalled()
  })

  it('keeps frequent distance and speed updates steady', async () => {
    const measures = document.createElement('span')
    measures.dataset.nearbyField = 'measures'
    measures.dataset.nearbyValue = '0.2|18'
    modal.querySelector('[data-vehicle-key]')!.append(measures)
    await flush()
    played = []
    measures.dataset.nearbyValue = '0.1|20'
    await flush()
    expect(played).toHaveLength(0)
  })

  it('cancels active animations and queued frames on stop', async () => {
    const arrival = modal.querySelector<HTMLElement>(
      '[data-nearby-field="arrival"]'
    )!
    arrival.dataset.nearbyValue = 'Arriving'
    await flush()
    arrival.dataset.nearbyValue = 'Boarding'
    await Promise.resolve()
    expect(frames.size).toBe(1)
    controls.stop()
    expect(frames.size).toBe(0)
    expect(played[0].cancel).toHaveBeenCalledOnce()
    arrival.dataset.nearbyValue = '1 min'
    await flush()
    expect(played).toHaveLength(1)
  })
})
