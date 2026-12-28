import { describe, expect, test } from "vitest"
import { dayRange, shiftDay } from "@/features/orders/lib/day-range"

describe("dayRange", () => {
  test("takes whole days of the workspace's time zone", () => {
    const range = dayRange("2026-12-28", "2026-12-28", "Asia/Bangkok")

    expect(range.from?.toISOString()).toBe("2026-12-27T17:00:00.000Z")
    expect(range.to?.toISOString()).toBe("2026-12-28T17:00:00.000Z")
  })

  test("leaves a missing or malformed day open", () => {
    expect(dayRange(null, "yesterday", "UTC")).toEqual({
      from: undefined,
      to: undefined,
    })
    expect(shiftDay("2027-01-01", -1)).toBe("2026-12-31")
  })
})
