import { beforeEach, describe, expect, it } from 'vitest'

import { initDialogs } from '../dialogs'
import { createResumeTrackingModalController } from '../resume-tracking-modal'
import { getUiStoreState } from '../ui-store'

function mountModal(): void {
  document.body.innerHTML = `
    <dialog id="resume-tracking-modal" data-dialog-key="resumeTrackingOpen"></dialog>
    <p id="resume-tracking-message"></p>
    <button id="resume-tracking-continue" type="button">Continue</button>
    <button id="resume-tracking-cancel" type="button">Cancel</button>
  `
  initDialogs()
}

function makeController() {
  return createResumeTrackingModalController({
    modal: document.getElementById(
      'resume-tracking-modal'
    ) as HTMLDialogElement,
    messageEl: document.getElementById('resume-tracking-message'),
    continueButton: document.getElementById(
      'resume-tracking-continue'
    ) as HTMLButtonElement,
    cancelButton: document.getElementById(
      'resume-tracking-cancel'
    ) as HTMLButtonElement
  })
}

describe('resume tracking modal controller', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    getUiStoreState().modals.resumeTrackingOpen = false
  })

  it('opens modal with message and resolves true when continue is clicked', async () => {
    mountModal()
    const controller = makeController()

    const resultPromise = controller.prompt('Continue tracking Red -> Alewife?')

    const dialog = document.getElementById(
      'resume-tracking-modal'
    ) as HTMLDialogElement
    expect(
      document.getElementById('resume-tracking-message')?.textContent
    ).toBe('Continue tracking Red -> Alewife?')
    expect(dialog.open).toBe(true)
    expect(getUiStoreState().modals.resumeTrackingOpen).toBe(true)
    ;(
      document.getElementById('resume-tracking-continue') as HTMLButtonElement
    ).click()

    await expect(resultPromise).resolves.toBe(true)
    expect(dialog.open).toBe(false)
    expect(getUiStoreState().modals.resumeTrackingOpen).toBe(false)
  })

  it('resolves false when cancel button is clicked', async () => {
    mountModal()
    const controller = makeController()

    const resultPromise = controller.prompt('Continue tracking Red -> Alewife?')
    ;(
      document.getElementById('resume-tracking-cancel') as HTMLButtonElement
    ).click()

    await expect(resultPromise).resolves.toBe(false)
  })

  it('resolves false when the dialog is dismissed', async () => {
    mountModal()
    const controller = makeController()

    const resultPromise = controller.prompt('Continue tracking Red -> Alewife?')
    ;(
      document.getElementById('resume-tracking-modal') as HTMLDialogElement
    ).close()

    await expect(resultPromise).resolves.toBe(false)
  })

  it('resolves false when modal is not mounted', async () => {
    const controller = createResumeTrackingModalController({
      modal: null,
      messageEl: null,
      continueButton: null,
      cancelButton: null
    })

    await expect(
      controller.prompt('Continue tracking Red -> Alewife?')
    ).resolves.toBe(false)
  })
})
