import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  detail: vi.fn(),
  accept: vi.fn(),
  ship: vi.fn(),
  conclude: vi.fn(),
  cancel: vi.fn(),
  markPacked: vi.fn(),
  fulfill: vi.fn(),
  notify: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  orderRepository: { find: mocks.find },
}))
vi.mock("../src/order/service", () => ({
  orderService: {
    getDetail: mocks.detail,
    accept: mocks.accept,
    ship: mocks.ship,
    conclude: mocks.conclude,
    cancel: mocks.cancel,
  },
}))
vi.mock("../src/order/fulfillment", () => ({
  orderFulfillmentService: {
    markPacked: mocks.markPacked,
    ship: mocks.fulfill,
    notifyTracking: mocks.notify,
  },
}))
vi.mock("../src/logger", () => ({ logger: { error: vi.fn() } }))

const { orderBulkService } = await import("../src/order/bulk")
const { ChatbotXException } = await import("../src/errors")

const input = { workspaceId: "1", actor: { type: "system" as const } }
const order = {
  status: "accepted",
  paymentStatus: "paid",
  paymentMethod: "bankTransfer",
  shippingType: "delivery",
  addressConfirmedAt: new Date(),
  packedAt: null,
  trackingNumber: null as string | null,
  trackingCompany: null,
  trackingUrl: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.find.mockImplementation(async ({ orderId }) => ({
    number: 10_000 + Number(orderId),
  }))
  mocks.detail.mockResolvedValue(order)
})

describe("orderBulkService", () => {
  test("one refused order stops nothing", async () => {
    mocks.accept.mockRejectedValueOnce(
      new ChatbotXException("No phone number", "orderPhoneRequired", 422),
    )

    const results = await orderBulkService.changeStatus({
      ...input,
      orderIds: ["1", "2"],
      to: "accept",
    })

    expect(results).toEqual([
      { orderId: "1", number: 10_001, ok: false, message: "No phone number" },
      { orderId: "2", number: 10_002, ok: true, message: null },
    ])
  })

  test("ships a kept tracking number with the customer told", async () => {
    mocks.detail.mockResolvedValue({ ...order, trackingNumber: "TH1" })

    await orderBulkService.changeStatus({
      ...input,
      orderIds: ["1"],
      to: "ship",
    })

    expect(mocks.fulfill).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: "1", trackingNumber: "TH1" }),
    )
    expect(mocks.ship).not.toHaveBeenCalled()
  })

  test("confirms a paid pending order before shipping it", async () => {
    mocks.detail.mockResolvedValue({ ...order, status: "pending" })

    await orderBulkService.changeStatus({
      ...input,
      orderIds: ["1"],
      to: "ship",
    })

    expect(mocks.accept).toHaveBeenCalledOnce()
    expect(mocks.ship).toHaveBeenCalledOnce()
  })

  test("reports an order whose customer could not be told", async () => {
    mocks.notify.mockResolvedValue(false)

    const [result] = await orderBulkService.notifyTracking({
      ...input,
      orderIds: ["1"],
    })

    expect(result?.ok).toBe(false)
    expect(result?.message).toContain("tracking number")
  })
})
