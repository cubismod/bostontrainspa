interface DomRefs {
  trackingLabel: HTMLSpanElement | null
  trackingStatusText: HTMLSpanElement | null
  trackingSpeedText: HTMLSpanElement | null
  trackingStatus: HTMLElement | null
  trackingStopBtn: HTMLButtonElement | null
  modeConflict: HTMLSpanElement | null
  followLocation: HTMLButtonElement | null
  sseStatus: HTMLElement | null
  mapEl: HTMLElement | null
  mapLoadingOverlay: HTMLElement | null
  toggleMapStyle: HTMLButtonElement | null
  useOpenStreetMap: HTMLButtonElement | null
  useHybrid: HTMLButtonElement | null
  useOutdoor: HTMLButtonElement | null
  useVehicleIcons: HTMLButtonElement | null
  useDirectionArrows: HTMLButtonElement | null
  useRoundedRectangles: HTMLButtonElement | null
  useSmallVehicles: HTMLButtonElement | null
  useMediumVehicles: HTMLButtonElement | null
  useLargeVehicles: HTMLButtonElement | null
  toggleVehicleZoomSizing: HTMLButtonElement | null
  toggleClustering: HTMLButtonElement | null
  toggleBeta: HTMLButtonElement | null
  toggleRandomTracking: HTMLButtonElement | null
  themeButton: HTMLButtonElement | null
  themeModalBackdrop: HTMLElement | null
  themeModal: HTMLElement | null
  themeModalClose: HTMLButtonElement | null
  themeCustomColor: HTMLInputElement | null
  themeCustomApply: HTMLButtonElement | null
  resumeTrackingModal: HTMLElement | null
  resumeTrackingMessage: HTMLElement | null
  resumeTrackingContinue: HTMLButtonElement | null
  resumeTrackingCancel: HTMLButtonElement | null
}

let cached: DomRefs | null = null

export function getDomRefs(): DomRefs {
  if (cached) return cached
  cached = {
    trackingLabel: document.getElementById(
      'tracking-label'
    ) as HTMLSpanElement | null,
    trackingStatusText: document.getElementById(
      'tracking-status-text'
    ) as HTMLSpanElement | null,
    trackingSpeedText: document.getElementById(
      'tracking-speed-text'
    ) as HTMLSpanElement | null,
    trackingStatus: document.getElementById('tracking-status'),
    trackingStopBtn: document.getElementById(
      'tracking-stop-btn'
    ) as HTMLButtonElement | null,
    modeConflict: document.getElementById(
      'mode-conflict'
    ) as HTMLSpanElement | null,
    followLocation: document.getElementById(
      'follow-location'
    ) as HTMLButtonElement | null,
    sseStatus: document.getElementById('sse-status'),
    mapEl: document.getElementById('map'),
    mapLoadingOverlay: document.getElementById('map-loading-overlay'),
    toggleMapStyle: document.getElementById(
      'toggle-map-style'
    ) as HTMLButtonElement | null,
    useOpenStreetMap: document.getElementById(
      'use-openstreetmap'
    ) as HTMLButtonElement | null,
    useHybrid: document.getElementById(
      'use-hybrid'
    ) as HTMLButtonElement | null,
    useOutdoor: document.getElementById(
      'use-outdoor'
    ) as HTMLButtonElement | null,
    useVehicleIcons: document.getElementById(
      'use-vehicle-icons'
    ) as HTMLButtonElement | null,
    useDirectionArrows: document.getElementById(
      'use-direction-arrows'
    ) as HTMLButtonElement | null,
    useRoundedRectangles: document.getElementById(
      'use-rounded-rectangles'
    ) as HTMLButtonElement | null,
    useSmallVehicles: document.getElementById(
      'use-small-vehicles'
    ) as HTMLButtonElement | null,
    useMediumVehicles: document.getElementById(
      'use-medium-vehicles'
    ) as HTMLButtonElement | null,
    useLargeVehicles: document.getElementById(
      'use-large-vehicles'
    ) as HTMLButtonElement | null,
    toggleVehicleZoomSizing: document.getElementById(
      'toggle-vehicle-zoom-sizing'
    ) as HTMLButtonElement | null,
    toggleClustering: document.getElementById(
      'toggle-clustering'
    ) as HTMLButtonElement | null,
    toggleBeta: document.getElementById(
      'toggle-beta'
    ) as HTMLButtonElement | null,
    toggleRandomTracking: document.getElementById(
      'toggle-random-tracking'
    ) as HTMLButtonElement | null,
    themeButton: document.getElementById(
      'theme-button'
    ) as HTMLButtonElement | null,
    themeModalBackdrop: document.getElementById('theme-modal-backdrop'),
    themeModal: document.getElementById('theme-modal'),
    themeModalClose: document.getElementById(
      'theme-modal-close'
    ) as HTMLButtonElement | null,
    themeCustomColor: document.getElementById(
      'theme-custom-color'
    ) as HTMLInputElement | null,
    themeCustomApply: document.getElementById(
      'theme-custom-apply'
    ) as HTMLButtonElement | null,
    resumeTrackingModal: document.getElementById('resume-tracking-modal'),
    resumeTrackingMessage: document.getElementById('resume-tracking-message'),
    resumeTrackingContinue: document.getElementById(
      'resume-tracking-continue'
    ) as HTMLButtonElement | null,
    resumeTrackingCancel: document.getElementById(
      'resume-tracking-cancel'
    ) as HTMLButtonElement | null
  }
  return cached
}
