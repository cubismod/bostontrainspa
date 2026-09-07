export const LINE_LABELS: Record<string, string> = {
  MT: 'Mattapan'
}

export function lineLabel(key: string): string {
  return LINE_LABELS[key] ?? key
}
