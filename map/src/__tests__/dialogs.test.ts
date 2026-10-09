import { beforeEach, describe, expect, it } from 'vitest'

import {
  bindDialogTrigger,
  closeDialog,
  initDialogs,
  openDialog
} from '../dialogs'
import { getUiStoreState } from '../ui-store'

function mountDialog(key = 'infoOpen'): HTMLDialogElement {
  document.body.innerHTML = `
    <button id="info-button">open</button>
    <dialog id="info-modal" data-dialog-key="${key}">
      <button id="inner">inner</button>
    </dialog>
  `
  initDialogs()
  return document.getElementById('info-modal') as HTMLDialogElement
}

describe('dialogs', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    const store = getUiStoreState()
    store.modals.infoOpen = false
  })

  it('opens a dialog and syncs the store', () => {
    const dialog = mountDialog()

    openDialog('infoOpen')

    expect(dialog.open).toBe(true)
    expect(getUiStoreState().modals.infoOpen).toBe(true)
  })

  it('clears the store when the dialog closes', () => {
    const dialog = mountDialog()

    openDialog('infoOpen')
    dialog.close()

    expect(getUiStoreState().modals.infoOpen).toBe(false)
  })

  it('does not reopen an already open dialog', () => {
    const dialog = mountDialog()

    openDialog('infoOpen')
    openDialog('infoOpen')

    expect(dialog.open).toBe(true)
  })

  it('closes when the backdrop is clicked', () => {
    const dialog = mountDialog()

    openDialog('infoOpen')
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(dialog.open).toBe(false)
  })

  it('stays open when inner content is clicked', () => {
    const dialog = mountDialog()

    openDialog('infoOpen')
    document.getElementById('inner')?.click()

    expect(dialog.open).toBe(true)
  })

  it('binds a trigger button and runs the open callback', () => {
    const dialog = mountDialog()
    let opened = 0

    bindDialogTrigger('info-button', 'infoOpen', () => {
      opened += 1
    })
    document.getElementById('info-button')?.click()

    expect(dialog.open).toBe(true)
    expect(opened).toBe(1)

    document.getElementById('info-button')?.click()
    expect(dialog.open).toBe(false)
  })

  it('ignores unknown keys and missing buttons', () => {
    mountDialog()

    expect(() => openDialog('nearbyOpen')).not.toThrow()
    expect(() => bindDialogTrigger('missing-button', 'themeOpen')).not.toThrow()
  })

  it('closeDialog is a no-op on a closed dialog', () => {
    const dialog = mountDialog()

    expect(() => closeDialog('infoOpen')).not.toThrow()
    expect(dialog.open).toBe(false)
  })
})
