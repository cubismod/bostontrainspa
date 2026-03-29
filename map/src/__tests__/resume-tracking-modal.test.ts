import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createResumeTrackingModalController } from '../resume-tracking-modal'

describe('resume tracking modal controller', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('opens modal with message and resolves true when continue is clicked', async () => {
    document.body.innerHTML = `
      <div id="resume-tracking-modal-backdrop"></div>
      <div id="resume-tracking-modal"></div>
      <p id="resume-tracking-message"></p>
      <button id="resume-tracking-continue" type="button">Continue</button>
      <button id="resume-tracking-cancel" type="button">Cancel</button>
    `

    const setOpen = vi.fn()
    const controller = createResumeTrackingModalController({
      backdrop: document.getElementById('resume-tracking-modal-backdrop'),
      modal: document.getElementById('resume-tracking-modal'),
      messageEl: document.getElementById('resume-tracking-message'),
      continueButton: document.getElementById(
        'resume-tracking-continue'
      ) as HTMLButtonElement,
      cancelButton: document.getElementById(
        'resume-tracking-cancel'
      ) as HTMLButtonElement,
      setOpen
    })

    const resultPromise = controller.prompt('Continue tracking Red -> Alewife?')

    expect(
      document.getElementById('resume-tracking-message')?.textContent
    ).toBe('Continue tracking Red -> Alewife?')
    expect(setOpen).toHaveBeenCalledWith(true)
    ;(
      document.getElementById('resume-tracking-continue') as HTMLButtonElement
    ).click()

    await expect(resultPromise).resolves.toBe(true)
    expect(setOpen).toHaveBeenLastCalledWith(false)
  })

  it('resolves false when cancel button is clicked', async () => {
    document.body.innerHTML = `
      <div id="resume-tracking-modal-backdrop"></div>
      <div id="resume-tracking-modal"></div>
      <p id="resume-tracking-message"></p>
      <button id="resume-tracking-continue" type="button">Continue</button>
      <button id="resume-tracking-cancel" type="button">Cancel</button>
    `

    const controller = createResumeTrackingModalController({
      backdrop: document.getElementById('resume-tracking-modal-backdrop'),
      modal: document.getElementById('resume-tracking-modal'),
      messageEl: document.getElementById('resume-tracking-message'),
      continueButton: document.getElementById(
        'resume-tracking-continue'
      ) as HTMLButtonElement,
      cancelButton: document.getElementById(
        'resume-tracking-cancel'
      ) as HTMLButtonElement,
      setOpen: () => {}
    })

    const resultPromise = controller.prompt('Continue tracking Red -> Alewife?')
    ;(
      document.getElementById('resume-tracking-cancel') as HTMLButtonElement
    ).click()

    await expect(resultPromise).resolves.toBe(false)
  })

  it('resolves false when modal is not mounted', async () => {
    const controller = createResumeTrackingModalController({
      backdrop: null,
      modal: null,
      messageEl: null,
      continueButton: null,
      cancelButton: null,
      setOpen: () => {}
    })

    await expect(
      controller.prompt('Continue tracking Red -> Alewife?')
    ).resolves.toBe(false)
  })
})
