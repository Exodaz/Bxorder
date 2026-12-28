/// <reference path="./data.d.ts" />
import { searchAddressByZipcode } from "thai-address-database"

/** One ตำบล with its อำเภอ, จังหวัด and postcode. */
export type ThaiAddress = {
  subdistrict: string
  district: string
  province: string
  zip: string
}

export type ParsedThaiAddress = Partial<ThaiAddress> & {
  name?: string
  phone?: string
  line1?: string
}

const SEARCH_LIMIT = 10
const BANGKOK = "กรุงเทพมหานคร"
const PHONE_PATTERN = /(?:\+?66|0)(?:[\s.-]?\d){8,9}(?!\d)/
const ZIP_PATTERN = /(?<!\d)\d{5}(?!\d)/g
const BANGKOK_PATTERN = /กทม\.?|กรุงเทพ(?:ฯ|มหานคร)?/g
const LABEL_PATTERN =
  /(?:ชื่อ(?:ผู้รับ)?|เบอร์(?:โทร(?:ศัพท์)?)?|โทร\.?|ที่อยู่|รหัสไปรษณีย์)\s*[:：]?/g
const SUBDISTRICT_PREFIX = "(?:ตำบล|ต\\.|แขวง)"
const DISTRICT_PREFIX = "(?:อำเภอ|อ\\.|เขต)"
const PROVINCE_PREFIX = "(?:จังหวัด|จ\\.)"
const ADDRESS_HINT = /\d|หมู่|ซอย|ซ\.|ถนน|ถ\.|บ้าน|อาคาร|ตำบล|แขวง|ต\./
const EDGE_JUNK = /^[\s,/|:-]+|[\s,/|:-]+$/g
const SPACES = /\s+/g
const NON_DIGIT = /\D/g

let cache: ThaiAddress[] | undefined

/** Every ตำบล, read once: the library only searches by one field at a time. */
const all = (): ThaiAddress[] => {
  if (!cache) {
    const seen = new Map<string, ThaiAddress>()
    for (let digit = 1; digit <= 9; digit++) {
      for (const row of searchAddressByZipcode(String(digit), 100_000)) {
        const address = {
          subdistrict: row.district,
          district: row.amphoe,
          province: row.province,
          zip: String(row.zipcode),
        }
        seen.set(Object.values(address).join("|"), address)
      }
    }
    cache = [...seen.values()]
  }
  return cache
}

/** `อ.เมือง` is how people write `เมืองเชียงใหม่`. */
const districtForms = (district: string) =>
  district.startsWith("เมือง") ? [district, "เมือง"] : [district]

/** A street is often named after a subdistrict it does not run in. */
const ROAD_PREFIX = "(?:ถนน|ถ\\.|ซอย|ซ\\.)"

/** Takes one of `names` out of the text: the prefixed one, else the last. */
const remove = (text: string, names: string[], prefix: string) => {
  const prefixed = new RegExp(`${prefix}\\s*(?:${names.join("|")})`)
  if (prefixed.test(text)) {
    return text.replace(prefixed, " ")
  }
  for (const name of names) {
    const at = text.lastIndexOf(name)
    if (at >= 0) {
      return `${text.slice(0, at)} ${text.slice(at + name.length)}`
    }
  }
  return text
}

const withoutDistrict = (text: string, address: ThaiAddress) =>
  remove(
    remove(text, [address.province], PROVINCE_PREFIX),
    districtForms(address.district),
    DISTRICT_PREFIX,
  )

/** Takes the matched names out of the street line. */
const without = (text: string, address: ThaiAddress) =>
  remove(
    withoutDistrict(text, address),
    [address.subdistrict],
    SUBDISTRICT_PREFIX,
  )

/** How strongly the text names this entry; a prefixed name counts double. */
const scoreOf = (text: string, address: ThaiAddress) => {
  const found = (names: string[], prefix: string, within = text) => {
    if (names.some((name) => new RegExp(`${prefix}\\s*${name}`).test(within))) {
      return 3
    }
    // Longer names are less likely to be there by chance.
    const name = names.find((candidate) => within.includes(candidate))
    return name ? 1 + name.length / 100 : 0
  }
  const district = found(districtForms(address.district), DISTRICT_PREFIX)
  const province = found([address.province], PROVINCE_PREFIX)
  // One word cannot name two places: the subdistrict is looked for in what
  // the district and province leave, and a road of that name does not count.
  const prefixed = new RegExp(
    `${SUBDISTRICT_PREFIX}\\s*${address.subdistrict}`,
  ).test(text)
  const subdistrict = prefixed
    ? 3
    : found(
        [address.subdistrict],
        SUBDISTRICT_PREFIX,
        withoutDistrict(text, address).replace(
          new RegExp(`${ROAD_PREFIX}\\s*${address.subdistrict}`, "g"),
          " ",
        ),
      )
  const named = [subdistrict, district, province].filter(Boolean).length
  // Written once, `บางรัก` is still the likeliest subdistrict of บางรัก.
  const sameName =
    !subdistrict && district && address.subdistrict === address.district
      ? 0.01
      : 0
  return { named, score: subdistrict + district + province + sameName }
}

const bestMatch = (text: string, zip: string | undefined) => {
  const inZip = zip ? all().filter((address) => address.zip === zip) : []
  let best: ThaiAddress | undefined
  let bestScore = 0
  for (const address of inZip.length > 0 ? inZip : all()) {
    const { named, score } = scoreOf(text, address)
    // Without a postcode one shared word is not enough to guess from.
    if (named >= (inZip.length > 0 ? 1 : 2) && score > bestScore) {
      best = address
      bestScore = score
    }
  }
  return best
}

const tidy = (text: string) =>
  text.replace(SPACES, " ").replace(EDGE_JUNK, "").trim()

class ThaiAddressService {
  /** ตำบล, อำเภอ, จังหวัด or postcodes starting with, then containing, `query`. */
  search(query: string): ThaiAddress[] {
    const term = query.trim()
    if (term.length < 2) {
      return []
    }
    const fields = (address: ThaiAddress) => Object.values(address)
    const starts = all().filter((address) =>
      fields(address).some((value) => value.startsWith(term)),
    )
    const contains = all().filter(
      (address) =>
        !starts.includes(address) &&
        fields(address).some((value) => value.includes(term)),
    )
    return [...starts, ...contains].slice(0, SEARCH_LIMIT)
  }

  isValid(address: ThaiAddress): boolean {
    return all().some(
      (row) =>
        row.subdistrict === address.subdistrict &&
        row.district === address.district &&
        row.province === address.province &&
        row.zip === address.zip,
    )
  }

  /**
   * Splits a pasted "name phone address" into fields. A best guess for the
   * customer to check, never stored as it is.
   */
  parse(input: string): ParsedThaiAddress {
    const phoneMatch = input.match(PHONE_PATTERN)?.[0]
    const digits = phoneMatch?.replace(NON_DIGIT, "")
    const phone = digits?.startsWith("66") ? `0${digits.slice(2)}` : digits
    let text = (phoneMatch ? input.replace(phoneMatch, "\n") : input)
      .replace(LABEL_PATTERN, " ")
      .replace(BANGKOK_PATTERN, BANGKOK)
    const zip = [...text.matchAll(ZIP_PATTERN)].at(-1)?.[0]
    if (zip) {
      text = text.replace(zip, " ")
    }
    const address = bestMatch(text, zip)
    if (address) {
      text = without(text, address)
    }

    // The name is what comes before anything that reads like an address.
    const lines = text.split("\n").map(tidy).filter(Boolean)
    let name: string | undefined
    const first = lines[0]
    if (first) {
      const at = first.search(ADDRESS_HINT)
      const head = tidy(at < 0 ? first : first.slice(0, at))
      if (head && (at !== 0 || lines.length === 1)) {
        name = head
        lines[0] = at < 0 ? "" : first.slice(at)
      }
    }

    return {
      name,
      phone,
      line1: tidy(lines.join(" ")) || undefined,
      zip,
      ...address,
    }
  }
}

export const thaiAddressService = new ThaiAddressService()
