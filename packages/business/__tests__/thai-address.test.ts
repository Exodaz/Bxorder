import { describe, expect, test } from "vitest"
import { thaiAddressService } from "../src/thai-address/service"

const khlongTan = {
  subdistrict: "คลองตัน",
  district: "คลองเตย",
  province: "กรุงเทพมหานคร",
  zip: "10110",
}

describe("thaiAddressService", () => {
  test("splits a pasted name, phone and address", () => {
    expect(
      thaiAddressService.parse(
        "สมชาย ใจดี 081-234-5678\n99/1 หมู่ 2 ซอยสุขุมวิท 26 แขวงคลองตัน เขตคลองเตย กทม. 10110",
      ),
    ).toEqual({
      ...khlongTan,
      name: "สมชาย ใจดี",
      phone: "0812345678",
      line1: "99/1 หมู่ 2 ซอยสุขุมวิท 26",
    })
  })

  test("reads it all on one line, with +66 and labels", () => {
    expect(
      thaiAddressService.parse(
        "ชื่อ: สมหญิง โทร +66 81 234 5678 ที่อยู่ 5 ถ.นิมมาน ต.สุเทพ อ.เมือง จ.เชียงใหม่ 50200",
      ),
    ).toEqual({
      name: "สมหญิง",
      phone: "0812345678",
      line1: "5 ถ.นิมมาน",
      subdistrict: "สุเทพ",
      district: "เมืองเชียงใหม่",
      province: "เชียงใหม่",
      zip: "50200",
    })
  })

  test("guesses no place from text that names none", () => {
    const parsed = thaiAddressService.parse("สนใจสินค้าค่ะ")
    expect(parsed.province).toBeUndefined()
    expect(parsed.zip).toBeUndefined()
  })

  test("searches and validates the four fields together", () => {
    expect(thaiAddressService.search("คลองตัน")).toContainEqual(khlongTan)
    expect(thaiAddressService.search("ค")).toEqual([])
    expect(thaiAddressService.isValid(khlongTan)).toBe(true)
    expect(thaiAddressService.isValid({ ...khlongTan, zip: "50200" })).toBe(
      false,
    )
  })
})

describe("thaiAddressService.parse, names that repeat", () => {
  test.each([
    ["1 ถนนสีลม สีลม บางรัก กรุงเทพ 10500", "สีลม"],
    ["1 ถนนสีลม สุริยวงศ์ บางรัก กรุงเทพ 10500", "สุริยวงศ์"],
    ["1 ถนนสีลม บางรัก กรุงเทพ 10500", "บางรัก"],
    ["1 แขวงบางรัก เขตบางรัก กรุงเทพ 10500", "บางรัก"],
  ])("%s is in %s", (text, subdistrict) => {
    expect(thaiAddressService.parse(text)).toMatchObject({
      subdistrict,
      district: "บางรัก",
      zip: "10500",
    })
  })
})
