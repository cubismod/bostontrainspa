export type NoticeKind = 'info' | 'success' | 'warning' | 'error'

const icons: Record<NoticeKind, string> = {
  info: 'info',
  success: 'check_circle',
  warning: 'warning',
  error: 'error'
}

/** Render feedback in place, preserving existing controls such as Retry. */
export function setInlineNotice(
  container: HTMLElement,
  message: string,
  kind: NoticeKind = 'info',
  icon = icons[kind]
): void {
  container.classList.add('app-notice')
  container.dataset.kind = kind
  container.hidden = !message
  let content = container.querySelector<HTMLElement>('[data-notice-message]')
  if (!content) {
    container.replaceChildren()
    const symbol = document.createElement('span')
    symbol.className = 'material-symbols-rounded'
    symbol.setAttribute('aria-hidden', 'true')
    symbol.dataset.noticeIcon = ''
    content = document.createElement('span')
    content.dataset.noticeMessage = ''
    container.append(symbol, content)
  }
  content.textContent = message
  const symbol = container.querySelector<HTMLElement>('[data-notice-icon]')
  if (symbol) symbol.textContent = icon
}

interface Notification {
  id: string
  message: string
  kind?: NoticeKind
  /** Visible reading time; zero keeps the notice until explicitly dismissed. */
  durationMs?: number
}

interface Toast extends Notification {
  element: HTMLElement
  previousFocus: HTMLElement | null
  announced: boolean
  durationMs: number
  hovered: boolean
  timer?: ReturnType<typeof setTimeout>
  fadeTimer?: ReturnType<typeof setTimeout>
}

let center: ReturnType<typeof createNotificationCenter> | undefined

function createNotificationCenter() {
  const lifetime = new AbortController()
  const region = document.createElement('section')
  region.id = 'app-notifications'
  region.className = 'app-notifications'
  region.setAttribute('aria-label', 'Notifications')
  region.setAttribute('popover', 'manual')
  region.hidden = true
  const announcer = document.createElement('div')
  announcer.className = 'sr-only'
  announcer.setAttribute('role', 'status')
  announcer.setAttribute('aria-atomic', 'true')
  document.body.append(region, announcer)
  const toasts = new Map<string, Toast>()
  let sequence = 0
  let nativePopover =
    'popover' in HTMLElement.prototype &&
    typeof region.showPopover === 'function'
  if (!nativePopover) region.removeAttribute('popover')
  let visible = false

  function announce(message: string): void {
    const doc = document as Document & {
      ariaNotify?: (text: string, options: { priority: 'normal' }) => void
    }
    if (typeof doc.ariaNotify === 'function') {
      doc.ariaNotify(message, { priority: 'normal' })
    } else {
      // This region exists before messages arrive, including on older browsers.
      announcer.textContent = message
    }
  }

  function stopTimers(toast: Toast): void {
    clearTimeout(toast.timer)
    clearTimeout(toast.fadeTimer)
    toast.timer = toast.fadeTimer = undefined
    toast.element.classList.remove('is-leaving')
  }

  function canAutoDismiss(toast: Toast): boolean {
    return (
      visible &&
      !document.hidden &&
      !document.querySelector('dialog[open]') &&
      !toast.hovered &&
      !toast.element.contains(document.activeElement) &&
      toast.durationMs > 0 &&
      toasts.get(toast.id) === toast
    )
  }

  function startTimer(toast: Toast): void {
    if (!canAutoDismiss(toast)) {
      stopTimers(toast)
      return
    }
    if (toast.timer !== undefined || toast.fadeTimer !== undefined) return
    toast.timer = setTimeout(() => {
      toast.timer = undefined
      if (!canAutoDismiss(toast)) return
      toast.element.classList.add('is-leaving')
      // CSS supplies zero duration for reduced motion. A timer also guarantees
      // cleanup when transitionend isn't emitted (or animations are disabled).
      const fadeMs = Math.max(
        0,
        ...getComputedStyle(toast.element)
          .transitionDuration.split(',')
          .map(
            (value) =>
              (parseFloat(value) || 0) *
              (value.trim().endsWith('ms') ? 1 : 1000)
          )
      )
      if (!fadeMs) dismiss(toast.id)
      else
        toast.fadeTimer = setTimeout(() => {
          toast.fadeTimer = undefined
          if (canAutoDismiss(toast)) dismiss(toast.id)
          else stopTimers(toast)
        }, fadeMs)
    }, toast.durationMs)
  }

  function sync(): void {
    const blocked = !!document.querySelector('dialog[open]')
    const shouldShow = toasts.size > 0 && !blocked && !document.hidden
    if (!shouldShow && visible && nativePopover) region.hidePopover()
    region.hidden = !shouldShow
    if (shouldShow && !visible && nativePopover) {
      try {
        region.showPopover()
      } catch {
        // A fixed-position stack also works without top-layer support.
        nativePopover = false
        region.removeAttribute('popover')
      }
    }
    visible = shouldShow
    for (const toast of toasts.values()) {
      if (!shouldShow) toast.hovered = false
      startTimer(toast)
    }
    if (!shouldShow) return
    const messages: string[] = []
    for (const toast of toasts.values()) {
      if (!toast.announced) {
        messages.push(toast.message)
        toast.announced = true
      }
    }
    if (messages.length) announce(messages.join(' '))
  }

  function dismiss(id: string): void {
    const toast = toasts.get(id)
    if (!toast) return
    const hadFocus = toast.element.contains(document.activeElement)
    stopTimers(toast)
    toasts.delete(id)
    toast.element.remove()
    sync()
    if (hadFocus) {
      const next = [...toasts.values()][0]?.element.querySelector('button')
      if (next && visible) next.focus()
      else if (toast.previousFocus?.isConnected) toast.previousFocus.focus()
    }
    if (!toasts.size) announcer.textContent = ''
  }

  function show(notification: Notification): void {
    const durationMs = Number.isFinite(notification.durationMs)
      ? Math.max(0, notification.durationMs ?? 0)
      : 5000
    const existing = toasts.get(notification.id)
    if (
      existing?.message === notification.message &&
      existing.kind === notification.kind &&
      existing.durationMs === durationMs
    )
      return
    let toast = existing
    if (!toast) {
      const element = document.createElement('div')
      element.className = 'app-notice app-toast'
      element.dataset.notificationId = notification.id
      const icon = document.createElement('span')
      icon.className = 'material-symbols-rounded'
      icon.setAttribute('aria-hidden', 'true')
      icon.dataset.noticeIcon = ''
      const message = document.createElement('p')
      message.id = `app-notification-message-${++sequence}`
      message.dataset.noticeMessage = ''
      const close = document.createElement('button')
      close.className = 'app-chrome-button app-notice-close'
      close.type = 'button'
      close.setAttribute('aria-label', 'Dismiss notification')
      close.setAttribute('aria-describedby', message.id)
      const symbol = document.createElement('span')
      symbol.className = 'material-symbols-rounded'
      symbol.setAttribute('aria-hidden', 'true')
      symbol.textContent = 'close'
      close.append(symbol)
      close.addEventListener('click', () => dismiss(notification.id), {
        signal: lifetime.signal
      })
      element.append(icon, message, close)
      toast = {
        ...notification,
        element,
        previousFocus: region.contains(document.activeElement)
          ? ([...toasts.values()].find((entry) =>
              entry.element.contains(document.activeElement)
            )?.previousFocus ?? null)
          : (document.activeElement as HTMLElement | null),
        announced: false,
        durationMs,
        hovered: false
      }
      const entry = toast
      element.addEventListener(
        'pointerenter',
        () => {
          entry.hovered = true
          stopTimers(entry)
        },
        { signal: lifetime.signal }
      )
      element.addEventListener(
        'pointerleave',
        () => {
          entry.hovered = false
          startTimer(entry)
        },
        { signal: lifetime.signal }
      )
      element.addEventListener('focusin', () => stopTimers(entry), {
        signal: lifetime.signal
      })
      element.addEventListener(
        'focusout',
        () => {
          // focusout precedes the browser updating activeElement.
          queueMicrotask(() => {
            if (!lifetime.signal.aborted) startTimer(entry)
          })
        },
        { signal: lifetime.signal }
      )
      toasts.set(notification.id, toast)
      region.append(element)
    }
    stopTimers(toast)
    Object.assign(toast, notification, { announced: false, durationMs })
    setInlineNotice(toast.element, toast.message, toast.kind)
    sync()
  }

  document.addEventListener('close', sync, {
    capture: true,
    signal: lifetime.signal
  })
  document.addEventListener('visibilitychange', sync, {
    signal: lifetime.signal
  })
  const observer = new MutationObserver((changes) => {
    if (!region.isConnected) {
      dispose()
      return
    }
    if (
      changes.some(
        (change) =>
          change.type === 'attributes' ||
          [...change.addedNodes, ...change.removedNodes].some(
            (node) =>
              node instanceof Element &&
              (node.matches('dialog') || node.querySelector('dialog'))
          )
      )
    )
      sync()
  })
  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['open'],
    childList: true
  })

  function dispose(): void {
    for (const toast of toasts.values()) stopTimers(toast)
    lifetime.abort()
    observer.disconnect()
    region.remove()
    announcer.remove()
    toasts.clear()
  }
  return { region, show, dismiss, dispose }
}

/** Initialize the shared notification region before asynchronous work starts. */
export function initNotifications(): void {
  if (center?.region.isConnected) return
  center?.dispose()
  center = createNotificationCenter()
}

/** Keyed notifications: repeat events update rather than stack, then fade away. */
export function showNotification(notification: Notification): void {
  initNotifications()
  center!.show(notification)
}

export function dismissNotification(id: string): void {
  center?.dismiss(id)
}

export function disposeNotifications(): void {
  center?.dispose()
  center = undefined
}
