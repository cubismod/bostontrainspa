import { closeDialog, openDialog } from './dialogs'

type ResumeTrackingModalController = {
  prompt: (message: string) => Promise<boolean>
}

type ResumeTrackingModalElements = {
  modal: HTMLDialogElement | null
  messageEl: HTMLElement | null
  continueButton: HTMLButtonElement | null
  cancelButton: HTMLButtonElement | null
}

export function createResumeTrackingModalController({
  modal,
  messageEl,
  continueButton,
  cancelButton
}: ResumeTrackingModalElements): ResumeTrackingModalController {
  const isMounted =
    Boolean(modal) &&
    Boolean(messageEl) &&
    Boolean(continueButton) &&
    Boolean(cancelButton)

  let pendingResolver: ((value: boolean) => void) | null = null

  const finish = (result: boolean): void => {
    if (!pendingResolver) return
    const resolver = pendingResolver
    pendingResolver = null
    closeDialog('resumeTrackingOpen')
    resolver(result)
  }

  if (isMounted) {
    continueButton!.addEventListener('click', () => finish(true))
    cancelButton!.addEventListener('click', () => finish(false))
    modal!.addEventListener('close', () => finish(false))
  }

  const prompt = async (message: string): Promise<boolean> => {
    if (!isMounted) return false

    if (pendingResolver) {
      finish(false)
    }

    messageEl!.textContent = message
    openDialog('resumeTrackingOpen')
    continueButton!.focus()

    return await new Promise<boolean>((resolve) => {
      pendingResolver = resolve
    })
  }

  return { prompt }
}
