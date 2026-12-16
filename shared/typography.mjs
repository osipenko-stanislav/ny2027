const NBSP = '\u00a0'

// Milchin's NBSP rules only. The short-word list also covers common multi-letter
// prepositions/conjunctions requested for the drawers. No punctuation is rewritten.
const shortWords = 'из-за|из-под|без|для|над|под|при|про|или|что|как|обо|изо|подо|во|ко|со|об|на|по|от|до|за|из|но|да|не|ни|а|и|о|в|к|с|у|я'
const joins = [
  new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${shortWords}) +(?=[\\p{L}\\p{N}«„“"(\\[@#])`, 'giu'),
  /(?<=\d) +(?=(?:кг|км|см|мм|мл|мин|млн|млрд|трлн|тыс|гг|г|м|т|л|ч|с|₽|€|\$)(?![\p{L}\p{N}_]))/gu,
  /[№§] +(?=\d)/gu,
  /(?<=\S) +(?=—(?:[ \u00a0]|$))/gu,
  /(?<![\p{L}\p{N}_])(?:[А-ЯЁ]\. +){1,2}(?=[А-ЯЁ][а-яё])/gu,
  /(?<![\p{L}\p{N}_])(?:т\. +е\.|и +т\. +[дп]\.|в +т\. +ч\.)/giu,
]
const protectedText = /```[\s\S]*?```|`[^`\r\n]*`|(?:https?:\/\/|www\.)[^\s<>]+|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|[@#][\p{L}\p{N}_.-]+/gu

export function nonBreakingText(text) {
  if (!text.includes(' ')) return text
  const protectedRanges = [...text.matchAll(protectedText)].map(match => [match.index, match.index + match[0].length])
  const spaces = new Set()
  for (const rule of joins) {
    for (const match of text.matchAll(rule)) {
      const start = match.index - (match[0].startsWith(' ') ? 1 : 0)
      if (protectedRanges.some(([left, right]) => start < right && match.index + match[0].length > left)) continue
      for (let i = 0; i < match[0].length; i++) {
        const index = match.index + i
        if (match[0][i] === ' ' && !protectedRanges.some(([start, end]) => index >= start && index < end)) spaces.add(index)
      }
    }
  }
  return text.replace(/ /g, (space, index) => spaces.has(index) ? NBSP : space)
}
