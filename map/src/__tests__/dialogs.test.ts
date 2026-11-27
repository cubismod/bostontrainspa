import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { beforeEach, describe, expect, it } from 'vitest'

import {
  bindDialogTrigger,
  closeDialog,
  initDialogs,
  openDialog
} from '../dialogs'
import type { DialogKey } from '../dialogs'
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

  it.each([
    ['search', 'searchOpen'],
    ['info', 'infoOpen'],
    ['display', 'displayOpen'],
    ['theme', 'themeOpen'],
    ['counts', 'countsOpen'],
    ['alerts', 'alertsOpen'],
    ['nearby', 'nearbyOpen']
  ] as const)(
    'closes the %s modal using its actual close button',
    (name, key) => {
      const template = readFileSync(
        resolve(process.cwd(), '../layouts/index.html'),
        'utf8'
      )
      const expanded = template.replace(
        '{{ partial "app-theme-dialog.html" . }}',
        readFileSync(
          resolve(process.cwd(), '../layouts/partials/app-theme-dialog.html'),
          'utf8'
        )
      )
      const parsed = new DOMParser().parseFromString(expanded, 'text/html')
      const dialog = parsed.getElementById(`${name}-modal`) as HTMLDialogElement
      document.body.appendChild(document.importNode(dialog, true))
      initDialogs()
      openDialog(key as DialogKey)

      expect(getUiStoreState().modals[key]).toBe(true)
      // Click the icon so a nested click must also reach the button's handler.
      document.querySelector<HTMLElement>(`#${name}-modal-close span`)!.click()

      expect(document.querySelector<HTMLDialogElement>('dialog')!.open).toBe(
        false
      )
      expect(getUiStoreState().modals[key]).toBe(false)
    }
  )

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
