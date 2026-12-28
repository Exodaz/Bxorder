import { describe, expect, test } from "vitest"
import { code128Bars } from "@/features/orders/lib/code128"

/** Every symbol is 11 modules wide; the stop symbol is 13. */
const widthOf = (characters: number) => (characters + 2) * 11 + 13

describe("code128Bars", () => {
  test("frames the text with start, check and stop symbols", () => {
    const code = code128Bars("TH0123456789A")

    expect(code?.width).toBe(widthOf(13))
    // Three bars a symbol, four in the stop.
    expect(code?.bars).toHaveLength((13 + 2) * 3 + 4)
  })

  test("adds the weighted checksum", () => {
    // Start B (104) + "A" (33 × 1) = 137, mod 103 = 34, which draws as "B".
    const single = code128Bars("A")?.bars.slice(6, 9)
    const asB = code128Bars("B")?.bars.slice(3, 6)

    expect(single?.map((bar) => bar.width)).toEqual(
      asB?.map((bar) => bar.width),
    )
  })

  test.each(["", "ไทย"])("cannot spell %o", (text) => {
    expect(code128Bars(text)).toBeNull()
  })
})
