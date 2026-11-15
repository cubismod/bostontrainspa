/** Allow one insertion, deletion, substitution, or adjacent transposition. */
function isCloseWord(query: string, word: string): boolean {
  if (Math.abs(query.length - word.length) > 1) return false
  let index = 0
  while (index < query.length && query[index] === word[index]) index++
  if (index === query.length && index === word.length) return true
  if (query.length < word.length)
    return query.slice(index) === word.slice(index + 1)
  if (query.length > word.length)
    return query.slice(index + 1) === word.slice(index)
  return (
    query.slice(index + 1) === word.slice(index + 1) ||
    (query[index] === word[index + 1] &&
      query[index + 1] === word[index] &&
      query.slice(index + 2) === word.slice(index + 2))
  )
}

/** Rank literal matches first; require each fuzzy term to match a nearby word. */
export function fuzzyScore(query: string, value: string): number | null {
  const q = query.toLocaleLowerCase().trim()
  const text = value.toLocaleLowerCase()
  if (!q) return null
  const exact = text.indexOf(q)
  if (exact >= 0) return exact === 0 ? 0 : 1 + exact / (text.length + 1)
  const terms: string[] = q.match(/[\p{L}\p{N}]+/gu) || []
  const words: string[] = text.match(/[\p{L}\p{N}]+/gu) || []
  if (!terms.length) return null
  let score = 2
  for (const term of terms) {
    if (words.includes(term)) continue
    if (words.some((word) => word.startsWith(term))) {
      score += 0.25
      continue
    }
    // Short names and IDs need literal matches; typos only apply to words.
    if (term.length < 4 || /\d/.test(term)) return null
    if (!words.some((word) => isCloseWord(term, word))) return null
    score += 1
  }
  return score
}
