import { describe, expect, it } from "vitest"
import { liveCodeCandidates, matchLiveCode } from "../src/live-sale/code"

const codes = ["a1", "a12", "a1-2", "cf01"]

describe("matchLiveCode", () => {
  it.each([
    ["A1", "a1", 1],
    ["cf a12", "a12", 1],
    ["CF:A1 ค่ะ", "a1", 1],
    ["a1 2", "a1", 2],
    ["A1x3 ครับ", "a1", 3],
    ["a1 จำนวน 2 ตัว", "a1", 2],
    ["a1-2", "a1-2", 1],
    ["CF01", "cf01", 1],
    ["cf cf01", "cf01", 1],
    ["a1+2", "a1", 2],
  ])("reads %s", (text, code, quantity) => {
    expect(matchLiveCode(text, codes)).toEqual({ code, quantity })
  })

  it.each([
    "a13",
    "a1 ราคาเท่าไหร่",
    "สนใจ a1",
    "a1 0",
    "b1",
    "",
  ])("leaves %s alone", (text) => {
    expect(matchLiveCode(text, codes)).toBeNull()
  })
})

describe("liveCodeCandidates", () => {
  it("offers the line with and without its quantity and CF", () => {
    expect(liveCodeCandidates("CF LGB-Red 2 ครับ")).toEqual(
      expect.arrayContaining(["lgb-red", "lgb-red 2"]),
    )
  })

  it("offers nothing for a long sentence", () => {
    expect(liveCodeCandidates("ก".repeat(100))).toEqual([])
  })
})
