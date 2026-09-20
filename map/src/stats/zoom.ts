export interface CategoryZoomOptions {
  plugins: {
    zoom: {
      pan: { enabled: boolean; mode: 'x'; modifierKey: 'ctrl' }
      zoom: { drag: { enabled: boolean }; mode: 'x' }
    }
  }
}

export function getCategoryZoomOptions(): CategoryZoomOptions {
  return {
    plugins: {
      zoom: {
        pan: {
          enabled: true,
          mode: 'x',
          modifierKey: 'ctrl'
        },
        zoom: {
          drag: {
            enabled: true
          },
          mode: 'x'
        }
      }
    }
  }
}
