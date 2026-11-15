import { getUiStoreState, setModalState } from './ui-store'

export type DialogKey =
  | 'searchOpen'
  | 'infoOpen'
  | 'displayOpen'
  | 'themeOpen'
  | 'countsOpen'
  | 'alertsOpen'
  | 'nearbyOpen'
  | 'resumeTrackingOpen'

const registry = new Map<DialogKey, HTMLDialogElement>()

export function initDialogs(): void {
  registry.clear()

  document
    .querySelectorAll<HTMLDialogElement>('dialog[data-dialog-key]')
    .forEach((dialog) => {
      const key = dialog.dataset.dialogKey as DialogKey | undefined
      if (!key) return

      registry.set(key, dialog)
      dialog.addEventListener('close', () => {
        setModalState(getUiStoreState(), key, false)
      })
      dialog
        .querySelectorAll<HTMLButtonElement>('button[data-dialog-close]')
        .forEach((button) => {
          button.addEventListener('click', () => closeDialog(key))
        })
      dialog.addEventListener('click', (event: MouseEvent) => {
        if (event.target === dialog) dialog.close()
      })
    })
}

export function openDialog(key: DialogKey): void {
  const dialog = registry.get(key)
  if (!dialog || dialog.open) return

  dialog.showModal()
  setModalState(getUiStoreState(), key, true)
}

export function closeDialog(key: DialogKey): void {
  const dialog = registry.get(key)
  if (!dialog || !dialog.open) return

  dialog.close()
}

export function bindDialogTrigger(
  buttonId: string,
  key: DialogKey,
  onOpen?: () => void
): void {
  const button = document.getElementById(buttonId)
  if (!button) return

  button.addEventListener('click', () => {
    const dialog = registry.get(key)
    if (!dialog) return

    if (dialog.open) {
      dialog.close()
      return
    }

    const popover = button.closest('[popover]') as HTMLDialogElement | null
    popover?.hidePopover?.()

    openDialog(key)
    onOpen?.()
  })
}
