import generatePayload from "promptpay-qr"
import { describe, expect, test } from "vitest"
import { createPaymentAccountRequest } from "@/features/payment-accounts/schema/public"

const account = {
  bankName: "KBank",
  accountNumber: "123-4-56789-0",
  accountName: "Shop",
}

describe("PromptPay on bank accounts", () => {
  test("keeps a phone or tax id as digits only", () => {
    for (const [typed, kept] of [
      ["089-999-9999", "0899999999"],
      ["1234567890123", "1234567890123"],
    ]) {
      expect(
        createPaymentAccountRequest.parse({ ...account, promptPayId: typed })
          .promptPayId,
      ).toBe(kept)
    }
  })

  test("refuses lengths that would pay someone else", () => {
    for (const promptPayId of ["08999999999", "899999999", "123456789012"]) {
      expect(
        createPaymentAccountRequest.safeParse({ ...account, promptPayId })
          .success,
      ).toBe(false)
    }
  })

  test("the QR carries the phone and the exact amount", () => {
    expect(generatePayload("0899999999", { amount: 4.22 })).toBe(
      "00020101021229370016A000000677010111011300668999999995802TH530376454044.2263049DF5",
    )
  })
})
