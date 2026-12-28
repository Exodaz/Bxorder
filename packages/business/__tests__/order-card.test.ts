import { orderCardsSchema } from "@chatbotx.io/utils/order-card"
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({ findDetail: vi.fn(), update: vi.fn() }))

vi.mock("@chatbotx.io/database/repositories", () => ({
  orderRepository: mocks,
}))
vi.mock("../src/order/bill-link", () => ({
  newBillToken: () => "t0ken",
  billUrlOf: async (_workspaceId: string, token: string) =>
    `https://shop.example/bill/${token}`,
}))

const { lineOrderCards } = await import("../src/order/card")

const order = {
  id: "9",
  number: 10_001,
  status: "pending",
  currency: "THB",
  total: 150,
  discountTotal: 0,
  couponDiscount: 0,
  shippingTotal: 50,
  paymentMethod: "bankTransfer",
  paymentStatus: "unpaid",
  paymentAccount: {
    bankName: "GSB",
    accountName: "Shop",
    accountNumber: "000123",
  },
  billToken: null,
  shippingType: "delivery",
  shippingAddress: null,
  addressConfirmedAt: null,
  packedAt: null,
  trackingNumber: null,
  trackingCompany: null,
  trackingUrl: null,
  customerName: "Ann",
  customerPhone: null,
  items: [
    {
      name: "Ball",
      variantLabel: null,
      quantity: 2,
      unitPrice: 50,
      imageUrl: "https://cdn.example/a.webp",
    },
  ],
}
const ref = { workspaceId: "1", id: "9", channel: "line" }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.findDetail.mockResolvedValue(order)
})

describe("lineOrderCards", () => {
  test("builds the order and transfer cards and keeps the bill link", async () => {
    const result = await lineOrderCards(ref, ["order", "transfer"])

    const cards = orderCardsSchema.parse(result?.orderCard)
    expect(cards).toHaveLength(2)
    // LINE cannot draw WebP.
    expect(cards[0]?.items?.[0]).toEqual({
      name: "Ball × 2",
      amount: "100.00 THB",
    })
    expect(cards[1]?.buttons?.slice(0, 2)).toEqual([
      { label: "คัดลอกเลขบัญชี", copy: "000123" },
      { label: "คัดลอกยอดเงิน", copy: "150.00" },
    ])
    expect(mocks.update).toHaveBeenCalledOnce()
  })

  test("a paid order has nothing to transfer", async () => {
    mocks.findDetail.mockResolvedValue({ ...order, paymentStatus: "paid" })

    expect(await lineOrderCards(ref, ["transfer"])).toBeNull()
  })

  test("other channels keep the text", async () => {
    const result = await lineOrderCards({ ...ref, channel: "messenger" }, [
      "status",
    ])

    expect(result).toBeNull()
    expect(mocks.findDetail).not.toHaveBeenCalled()
  })
})
