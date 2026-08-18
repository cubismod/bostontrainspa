interface StandaloneNavigator extends Navigator {
  standalone?: boolean
}

export function isStandalonePwa(
  navigatorValue: Navigator,
  displayModeStandalone: boolean
): boolean {
  return (
    displayModeStandalone ||
    (navigatorValue as StandaloneNavigator).standalone === true
  )
}

export function initStandalonePwaClass(): void {
  const displayModeStandalone = window.matchMedia(
    '(display-mode: standalone)'
  ).matches

  if (isStandalonePwa(navigator, displayModeStandalone)) {
    document.documentElement.classList.add('is-standalone')
  }
}
