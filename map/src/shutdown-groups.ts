/** Minimal shape of a shutdown notice, kept local to avoid an import cycle. */
export interface ShutdownNotice {
  id: string
  message: string
  start: string
  end: string
  link?: string
}

export interface ShutdownLineNotice extends ShutdownNotice {
  /** The notice text with the leading line name removed, since the group heading shows it. */
  detail: string
}

export interface ShutdownLineGroup {
  line: string
  notices: ShutdownLineNotice[]
}

export const OTHER_SHUTDOWN_GROUP_LABEL = 'Other service changes'

/** Longest prefix treated as a line name; longer text is a sentence, not a label. */
const MAX_LINE_NAME_LENGTH = 60

const LINE_PREFIX = /^([^:]+):\s*([\s\S]+)$/

/**
 * Splits a notice like "Green Line: All branches suspended..." into its line
 * name and remaining detail. Messages with no usable prefix return null.
 */
export function parseShutdownLine(
  message: string
): { line: string; detail: string } | null {
  const match = LINE_PREFIX.exec(message.trim())
  if (!match) return null
  const line = match[1].trim()
  const detail = match[2].trim()
  if (!line || !detail || line.length > MAX_LINE_NAME_LENGTH) return null
  return { line, detail }
}

/**
 * Groups notices by line, keeping notices in their input order (already sorted
 * by start). Groups appear in order of their earliest notice, and notices that
 * name no line collect into a final "Other service changes" group.
 */
export function groupShutdownsByLine(
  notices: readonly ShutdownNotice[]
): ShutdownLineGroup[] {
  const groups = new Map<string, ShutdownLineGroup>()
  const other: ShutdownLineGroup = {
    line: OTHER_SHUTDOWN_GROUP_LABEL,
    notices: []
  }

  for (const notice of notices) {
    const parsed = parseShutdownLine(notice.message)
    if (!parsed) {
      other.notices.push({ ...notice, detail: notice.message })
      continue
    }
    let group = groups.get(parsed.line)
    if (!group) {
      group = { line: parsed.line, notices: [] }
      groups.set(parsed.line, group)
    }
    group.notices.push({ ...notice, detail: parsed.detail })
  }

  const ordered = [...groups.values()]
  if (other.notices.length > 0) ordered.push(other)
  return ordered
}
