import { describe, expect, test } from "vitest"
import { matchMasked, matchReceiver, problemsOf } from "../src/order-slip/judge"
import { askThunder } from "../src/order-slip/thunder"

const account = {
  bankName: "ธนาคารออมสิน",
  accountNumber: "020-2-52752-751",
  accountName: "A",
  promptPayId: "0812345678",
}
const slip = (receiverAccount: string | null, receiverBank = "GSB") => ({
  receiverAccount,
  receiverBank,
  receiverProxy: null,
})

describe("matching the receiving account", () => {
  test("compares only the digits the bank shows", () => {
    expect(matchMasked("xxx-x-x2752-xxx", account.accountNumber)).toBe("match")
    expect(matchMasked("xxx-x-x9999-xxx", account.accountNumber)).toBe(
      "mismatch",
    )
    expect(matchMasked("xxx-x-xx752-xxx", account.accountNumber)).toBe(
      "unknown",
    )
    expect(matchMasked("xx2752", account.accountNumber)).toBe("unknown")
  })

  test("needs the same bank as well as the digits", () => {
    expect(matchReceiver(slip("xxx-x-x2752-xxx"), account)).toBe("match")
    expect(matchReceiver(slip("xxx-x-x2752-xxx", "KBANK"), account)).toBe(
      "mismatch",
    )
    expect(
      matchReceiver(slip("xxx-x-x2752-xxx"), {
        ...account,
        bankName: "My bank",
      }),
    ).toBe("unknown")
    expect(matchReceiver(slip("xxx-x-x2752-xxx"), null)).toBe("unknown")
  })

  test("reads a PromptPay receiver", () => {
    expect(
      matchReceiver({ ...slip(null), receiverProxy: "xxx-xxx-5678" }, account),
    ).toBe("match")
  })
})

describe("problemsOf", () => {
  const order = { total: "100.00", createdAt: new Date("2026-12-29T10:00:00Z") }
  const good = {
    state: "verified" as const,
    checkedAt: "2026-12-29T10:06:00Z",
    amount: 100,
    transferredAt: "2026-12-29T10:05:00Z",
    receiverMatch: "match" as const,
    isDuplicate: false,
  }

  test("passes only when everything agrees", () => {
    expect(
      problemsOf({ verification: good, order, usedElsewhere: false }),
    ).toEqual([])
    expect(
      problemsOf({
        verification: {
          ...good,
          amount: 99,
          receiverMatch: "unknown",
          transferredAt: "2026-12-28T10:00:00Z",
        },
        order,
        usedElsewhere: true,
      }),
    ).toEqual(["amount", "receiverUnknown", "duplicate", "tooOld"])
  })
})

describe("askThunder", () => {
  const ask = (status: number, body: unknown) =>
    askThunder({
      apiKey: "key",
      bytes: new Uint8Array([1]),
      mimeType: "image/png",
      fetcher: async () => Response.json(body, { status }),
    })

  test("tells a bad image from a check that could not be made", async () => {
    const refused = (code: string) => ({ success: false, error: { code } })
    expect(await ask(404, refused("SLIP_NOT_FOUND"))).toEqual({
      state: "notSlip",
      errorCode: "SLIP_NOT_FOUND",
    })
    expect(await ask(400, refused("VALIDATION_ERROR"))).toMatchObject({
      state: "notSlip",
    })
    expect(await ask(403, refused("QUOTA_EXCEEDED"))).toEqual({
      state: "notChecked",
      errorCode: "QUOTA_EXCEEDED",
    })
    expect(await ask(200, { success: true, data: {} })).toMatchObject({
      state: "notChecked",
    })
  })
})
