import { existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { findThaiBank, THAI_BANKS } from "../lib/thai-banks"

describe("findThaiBank", () => {
  it.each(THAI_BANKS)("reads $code from its own name and code", (bank) => {
    expect(findThaiBank(bank.name)?.code).toBe(bank.code)
    expect(findThaiBank(bank.code.toUpperCase())?.code).toBe(bank.code)
  })

  it.each([
    ["ออมสิน", "gsb"],
    ["กสิกรไทย (KBank)", "kbank"],
    ["Siam Commercial Bank", "scb"],
    ["ธ.ก.ส.", "baac"],
  ])("reads %s", (typed, code) => {
    expect(findThaiBank(typed)?.code).toBe(code)
  })

  it("guesses nothing for a bank it does not know", () => {
    expect(findThaiBank("Some Bank")).toBeUndefined()
    expect(findThaiBank("")).toBeUndefined()
  })

  it.each(THAI_BANKS)("has a logo file for $code", (bank) => {
    const file = path.resolve(
      import.meta.dirname,
      `../../../../public/banks/${bank.code}.svg`,
    )
    expect(existsSync(file)).toBe(true)
  })
})
