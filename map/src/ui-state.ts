import { getDomRefs } from './dom-refs'
import {
  getTrackedLabel,
  getTrackedSpeed,
  getTrackedSpeedTier,
  getTrackedStatus,
  trackedId
} from './tracking'

const liveStreamingClasses = [
  'bg-emerald-500/20',
  'text-emerald-200',
  'border-emerald-400/40'
]
const liveConnectingClasses = [
  'bg-sky-500/20',
  'text-sky-200',
  'border-sky-400/40'
]
const liveOffClasses = [
  'bg-slate-500/20',
  'text-slate-200',
  'border-slate-400/40'
]
const liveStatusClasses = [
  ...liveStreamingClasses,
  ...liveConnectingClasses,
  ...liveOffClasses
]

const followActiveGroupClasses = [
  'rounded-md',
  'border',
  'border-emerald-400/40',
  'bg-emerald-500/10',
  'px-1.5',
  'py-1'
]
const followActiveLabelClasses = ['text-emerald-200', 'font-semibold']

const speedBadgeClasses = [
  'border-slate-400/40',
  'bg-slate-500/20',
  'text-slate-200',
  'border-amber-400/40',
  'bg-amber-500/20',
  'text-amber-200',
  'border-emerald-400/40',
  'bg-emerald-500/20',
  'text-emerald-200',
  'border-rose-400/40',
  'bg-rose-500/20',
  'text-rose-200'
]

const speedSlowClasses = [
  'border-slate-400/40',
  'bg-slate-500/20',
  'text-slate-200'
]
const speedModerateClasses = [
  'border-amber-400/40',
  'bg-amber-500/20',
  'text-amber-200'
]
const speedFastClasses = [
  'border-emerald-400/40',
  'bg-emerald-500/20',
  'text-emerald-200'
]
const speedVeryFastClasses = [
  'border-rose-400/40',
  'bg-rose-500/20',
  'text-rose-200'
]

const setLiveStatusClasses = (
  el: HTMLElement | null,
  stateClasses: string[]
): void => {
  if (!el) return
  el.classList.remove(...liveStatusClasses)
  el.classList.add(...stateClasses)
}

export const setFollowActiveState = (
  group: HTMLElement | null,
  isActive: boolean
): void => {
  if (!group) return
  const label = group.querySelector(
    "label[for='follow-location']"
  ) as HTMLLabelElement | null
  if (isActive) {
    group.classList.add(...followActiveGroupClasses)
    label?.classList.add(...followActiveLabelClasses)
  } else {
    group.classList.remove(...followActiveGroupClasses)
    label?.classList.remove(...followActiveLabelClasses)
  }
}

const setSpeedBadgeClasses = (
  speedEl: HTMLElement | null,
  speedTier: string | null
): void => {
  if (!speedEl) return
  speedEl.classList.remove(...speedBadgeClasses)
  if (speedTier === 'slow') {
    speedEl.classList.add(...speedSlowClasses)
    return
  }
  if (speedTier === 'moderate') {
    speedEl.classList.add(...speedModerateClasses)
    return
  }
  if (speedTier === 'fast') {
    speedEl.classList.add(...speedFastClasses)
    return
  }
  if (speedTier === 'very-fast') {
    speedEl.classList.add(...speedVeryFastClasses)
    return
  }
  speedEl.classList.add(...speedSlowClasses)
}

const setTrackingDisplay = (
  label: string,
  status: string | null,
  speed: string | null,
  speedTier: string | null
): void => {
  const refs = getDomRefs()
  const labelEl = refs.trackingLabel
  const statusEl = refs.trackingStatusText
  const speedEl = refs.trackingSpeedText

  if (labelEl) labelEl.textContent = label

  if (statusEl) {
    if (status) {
      statusEl.textContent = status
      statusEl.style.display = 'inline-flex'
    } else {
      statusEl.textContent = ''
      statusEl.style.display = 'none'
    }
  }

  if (speedEl) {
    if (speed) {
      speedEl.textContent = speed
      setSpeedBadgeClasses(speedEl, speedTier)
      speedEl.style.display = 'inline-flex'
    } else {
      speedEl.textContent = ''
      speedEl.style.display = 'none'
    }
  }
}

export function updateTrackingStatusUI(): void {
  const refs = getDomRefs()
  const el = refs.trackingStatus
  const trackingLabelEl = refs.trackingLabel
  const stopBtn = refs.trackingStopBtn
  const note = refs.modeConflict
  const followGroup =
    (refs.followLocation?.closest('[data-control-group]') as HTMLElement) ||
    null
  if (!el) return
  if (trackedId()) {
    const label = getTrackedLabel()
    setTrackingDisplay(
      label || 'Tracking',
      getTrackedStatus(),
      getTrackedSpeed(),
      getTrackedSpeedTier()
    )
    setLiveStatusClasses(trackingLabelEl, liveStreamingClasses)
    if (stopBtn) stopBtn.style.display = 'inline-flex'
    // When tracking is on, warn if follow-location is also checked
    const fl = refs.followLocation
    if (note) {
      if (fl?.checked) {
        note.textContent = 'Disabled Follow location while tracking a vehicle.'
        note.style.display = 'inline'
      } else if (!fl?.checked) {
        note.textContent = note.textContent?.includes('Disabled Follow')
          ? ''
          : note.textContent || ''
        if (!note.textContent) note.style.display = 'none'
      }
    }
    setFollowActiveState(followGroup, false)
  } else {
    setTrackingDisplay('Off', null, null, null)
    setLiveStatusClasses(trackingLabelEl, liveOffClasses)
    if (stopBtn) stopBtn.style.display = 'none'
    const fl = refs.followLocation
    if (note && fl && !fl.checked) {
      note.textContent = ''
      note.style.display = 'none'
    }
    setFollowActiveState(followGroup, !!fl?.checked)
  }
}

export function updateSSEStatusUI(
  state: 'streaming' | 'connecting' | 'offline'
): void {
  const el = getDomRefs().sseStatus
  if (!el) return
  if (state === 'streaming') {
    el.textContent = 'Streaming'
    setLiveStatusClasses(el, liveStreamingClasses)
  } else if (state === 'connecting') {
    el.textContent = 'Connecting\u2026'
    setLiveStatusClasses(el, liveConnectingClasses)
  } else {
    el.textContent = 'Offline'
    setLiveStatusClasses(el, liveOffClasses)
  }
}
