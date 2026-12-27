import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({ findByCfCodes: vi.fn(), insert: vi.fn() }))

vi.mock("@chatbotx.io/database/repositories", () => ({
  productRepository: { findByCfCodes: mocks.findByCfCodes },
  cfDraftRepository: { insert: mocks.insert },
}))

const { orderCfService, parseCfRequests } = await import(
  "../src/order-cf/service"
)

const record = (text: string) =>
  orderCfService.record({
    workspaceId: "1",
    contactId: "2",
    messageId: "3",
    text,
  })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.findByCfCodes.mockResolvedValue([
    { code: "a1", productId: "p1", variantId: null },
  ])
})

describe("parseCfRequests", () => {
  test.each([
    ["CF A1", [{ code: "a1", quantity: 1 }]],
    ["cf a1 x3", [{ code: "a1", quantity: 3 }]],
    ["CF: A1 จำนวน 2 ค่ะ", [{ code: "a1", quantity: 2 }]],
    [
      "CF A1 2, CF B-2",
      [
        { code: "a1", quantity: 2 },
        { code: "b-2", quantity: 1 },
      ],
    ],
    ["CF เสื้อ01", [{ code: "เสื้อ01", quantity: 1 }]],
    ["สนใจ CF A1", []],
    ["ราคาเท่าไหร่", []],
  ])("%s", (text, expected) => {
    expect(parseCfRequests(text)).toEqual(expected)
  })
})

describe("orderCfService.record", () => {
  test("keeps only codes the store has", async () => {
    await record("CF A1 2, CF NOPE")

    expect(mocks.insert).toHaveBeenCalledWith([
      {
        workspaceId: "1",
        contactId: "2",
        messageId: "3",
        productId: "p1",
        variantId: null,
        code: "a1",
        quantity: 2,
      },
    ])
  })

  test("reads nothing for an ordinary message", async () => {
    await record("สวัสดีค่ะ")
    expect(mocks.findByCfCodes).not.toHaveBeenCalled()
  })
})
