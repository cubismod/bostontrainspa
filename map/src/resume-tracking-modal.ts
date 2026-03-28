type SetOpenFn = (isOpen: boolean) => void

type ResumeTrackingModalController = {
  prompt: (message: string) => Promise<boolean>
}

type ResumeTrackingModalElements = {
  backdrop: HTMLElement | null
  modal: HTMLElement | null
  messageEl: HTMLElement | null
  continueButton: HTMLButtonElement | null
  cancelButton: HTMLButtonElement | null
  setOpen: SetOpenFn
}

export function createResumeTrackingModalController({
  backdrop,
  modal,
  messageEl,
  continueButton,
  cancelButton,
  setOpen
}: ResumeTrackingModalElements): ResumeTrackingModalController {
  const isMounted =
    Boolean(backdrop) &&
    Boolean(modal) &&
    Boolean(messageEl) &&
    Boolean(continueButton) &&
    Boolean(cancelButton)

  let pendingResolver: ((value: boolean) => void) | null = null

  const finish = (result: boolean): void => {
    setOpen(false)
    const resolver = pendingResolver
    pendingResolver = null
    if (resolver) resolver(result)
  }

  if (isMounted) {
    continueButton!.addEventListener('click', () => finish(true))
    cancelButton!.addEventListener('click', () => finish(false))
    backdrop!.addEventListener('click', () => finish(false))
    document.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Escape') finish(false)
    })
  }

  const prompt = async (message: string): Promise<boolean> => {
    if (!isMounted) return false

    if (pendingResolver) {
      finish(false)
    }

    messageEl!.textContent = message
    setOpen(true)
    continueButton!.focus()

    return await new Promise<boolean>((resolve) => {
      pendingResolver = resolve
    })
  }

  return { prompt }
}
