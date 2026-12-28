import { describe, expect, test } from "vitest"
import { orderCardMessage } from "../src/handlers/message/outgoing-message/order-card"

const card = {
  title: "โอนเงินเข้าบัญชี",
  subtitle: "#10001",
  rows: [{ label: "GSB", value: "000123", strong: true }],
  buttons: [
    { label: "คัดลอกเลขบัญชี", copy: "000123" },
    { label: "ดูบิล", url: "https://shop.example/bill/abc" },
  ],
}

describe("orderCardMessage", () => {
  test("draws one card as a bubble with copy and link buttons", () => {
    const message = orderCardMessage({ orderCard: [card] }, "บิล #10001")

    expect(message).toMatchObject({
      type: "flex",
      altText: "บิล #10001",
      contents: {
        type: "bubble",
        footer: {
          contents: [
            { action: { type: "clipboard", clipboardText: "000123" } },
            { action: { type: "uri", uri: "https://shop.example/bill/abc" } },
          ],
        },
      },
    })
  })

  test("draws several cards as a carousel", () => {
    const message = orderCardMessage({ orderCard: [card, card] }, "x")

    expect(message?.contents).toMatchObject({ type: "carousel" })
  })

  test.each([
    null,
    {},
    { orderCard: [] },
    { orderCard: [{ rows: [] }] },
  ])("leaves %o as text", (attributes) => {
    expect(orderCardMessage(attributes, "x")).toBeNull()
  })
})
