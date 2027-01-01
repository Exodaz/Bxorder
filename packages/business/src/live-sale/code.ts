/** The polite words customers end a line with; they are not part of a code. */
const PARTICLES = /(?:\s*(?:ครับ|คับ|ค่ะ|คะ|ค้าบ|จ้า|จ้ะ))+\s*$/
const CF_PREFIX = /^cf\s*[:+]?\s*/
const QUANTITY =
  /^(?:\s*(?:x|\*|=|\+|จำนวน)\s*|\s+)(\d{1,3})(?:\s*(?:ชิ้น|ตัว|อัน))?$/

const normalize = (value: string) => value.normalize("NFC").trim().toLowerCase()

/** What is said before a quantity at the end of a line. */
const WITHOUT_QUANTITY =
  /^(.+?)(?:\s*(?:x|\*|=|\+|จำนวน)\s*|\s+)\d{1,3}(?:\s*(?:ชิ้น|ตัว|อัน))?$/

/** A code as it is stored and matched. */
export const normalizeLiveCode = (code: string) => normalize(code)

/** `said` as one of the codes, alone or with a quantity after it. */
const matchSaid = (said: string, codes: readonly string[]) => {
  if (codes.includes(said)) {
    return { code: said, quantity: 1 }
  }
  // Longest first, so `a1-2` is not read as `a1` with something after it.
  for (const code of [...codes].sort((a, b) => b.length - a.length)) {
    if (!said.startsWith(code)) {
      continue
    }
    const quantity = Number(QUANTITY.exec(said.slice(code.length))?.[1])
    if (quantity > 0) {
      return { code, quantity }
    }
  }
  return null
}

/**
 * The code a comment asks for: the code alone, or with `CF` before it or a
 * quantity after it. Anything else around it is not an order.
 */
export const matchLiveCode = (text: string, codes: readonly string[]) => {
  const said = normalize(text).replace(PARTICLES, "").trim()
  // As said first: a code may itself start with `CF`.
  return (
    matchSaid(said, codes) ??
    matchSaid(said.replace(CF_PREFIX, "").trim(), codes)
  )
}

/** Every string of `text` that could be a code, to look products up by. */
export const liveCodeCandidates = (text: string) => {
  const said = normalize(text).replace(PARTICLES, "").trim()
  const candidates = [said, said.replace(CF_PREFIX, "").trim()].flatMap(
    (each) => [each, WITHOUT_QUANTITY.exec(each)?.[1]?.trim() ?? ""],
  )
  // Longer than any SKU is chatter, not a code.
  return [...new Set(candidates)].filter(
    (each) => each.length > 0 && each.length <= 64,
  )
}
