import { getDomRefs } from './dom-refs'
import {
  getTrackedLabel,
  getTrackedSpeed,
  getTrackedSpeedTier,
  getTrackedStatus,
  getTrackedStatusType,
  trackedId
} from './tracking'
import {
  getUiStoreState,
  setFollowLocationActive,
  setModeConflictText,
  setSseState,
  setTrackingDisplayState,
  type SseState,
  type TrackingDisplayState
} from './ui-store'

const liveStreamingClasses = [
  'bg-emerald-500/20',
  'text-emerald-200',
  'border-emerald-400/40'
]
const liveOffClasses = [
  'bg-slate-500/20',
  'text-slate-200',
  'border-slate-400/40'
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

export const setFollowActiveState = (
  _group: HTMLElement | null,
  isActive: boolean
): void => {
  const state = getUiStoreState()
  setFollowLocationActive(state, isActive)

  const followButton = getDomRefs().followLocation
  if (!followButton) return
  followButton.dataset.followLocationActive = isActive ? 'true' : 'false'
  followButton.setAttribute('aria-pressed', isActive.toString())
  followButton.setAttribute(
    'aria-label',
    isActive ? 'Following location' : 'Follow location'
  )
  followButton.title = isActive ? 'Following location' : 'Follow location'
}

const setTrackingDisplay = (
  label: string,
  status: string | null,
  speed: string | null,
  speedTier: string | null,
  statusType: string | null
): void => {
  const state = getUiStoreState()
  let speedClasses = speedSlowClasses.join(' ')
  if (speedTier === 'moderate') speedClasses = speedModerateClasses.join(' ')
  if (speedTier === 'fast') speedClasses = speedFastClasses.join(' ')
  if (speedTier === 'very-fast') speedClasses = speedVeryFastClasses.join(' ')

  let statusIcon = 'place'
  let statusClass = ''
  if (statusType === 'STOPPED_AT') {
    statusIcon = 'stop_circle'
  } else if (statusType === 'IN_TRANSIT_TO' || statusType === 'INCOMING_AT') {
    statusIcon = 'play_circle'
    statusClass = 'transit'
  }

  const stopPrefix =
    statusType === 'STOPPED_AT'
      ? 'Stopped at'
      : statusType === 'INCOMING_AT'
        ? 'Arriving at'
        : 'Next stop'
  const next: TrackingDisplayState = {
    vehicleId: trackedId() || '',
    label,
    labelClasses: state.tracking.labelClasses,
    statusText: status ? `${stopPrefix} ${status}` : '',
    statusIcon,
    statusClass,
    statusVisible: Boolean(status),
    speedText: speed || '',
    speedVisible: Boolean(speed),
    speedClasses,
    stopVisible: state.tracking.stopVisible
  }
  setTrackingDisplayState(state, next)
}

export function updateTrackingStatusUI(): void {
  const refs = getDomRefs()
  const followGroup =
    (refs.followLocation?.closest('[data-control-group]') as HTMLElement) ||
    null
  const state = getUiStoreState()
  if (trackedId()) {
    const label = getTrackedLabel()
    setTrackingDisplay(
      label || 'Tracking',
      getTrackedStatus(),
      getTrackedSpeed(),
      getTrackedSpeedTier(),
      getTrackedStatusType()
    )
    const trackingNext = {
      ...state.tracking,
      labelClasses: liveStreamingClasses.join(' '),
      stopVisible: true
    }
    setTrackingDisplayState(state, trackingNext)
    // When tracking is on, warn if follow-location is also active.
    if (state.followLocationActive) {
      setModeConflictText(
        state,
        'Disabled Follow location while tracking a vehicle.'
      )
    } else if (
      !state.followLocationActive &&
      state.modeConflictText.includes('Disabled Follow')
    ) {
      setModeConflictText(state, '')
    }
    setFollowActiveState(followGroup, false)
  } else {
    setTrackingDisplay('Off', null, null, null, null)
    const trackingNext = {
      ...state.tracking,
      labelClasses: liveOffClasses.join(' '),
      stopVisible: false
    }
    setTrackingDisplayState(state, trackingNext)
    if (!state.followLocationActive) {
      setModeConflictText(state, '')
    }
    setFollowActiveState(followGroup, state.followLocationActive)
  }
}

export function updateSSEStatusUI(state: SseState): void {
  setSseState(getUiStoreState(), state)
}
