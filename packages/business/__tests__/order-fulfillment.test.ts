import { orderStageOf } from "@chatbotx.io/database/partials"
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  update: vi.fn(),
  transition: vi.fn(),
  send: vi.fn(),
  shipments: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  orderRepository: { find: mocks.find, update: mocks.update },
  ishipRepository: { listShipments: mocks.shipments },
}))
vi.mock("../src/order/service", () => ({
  orderService: {
    getDetail: async () => ({}),
    transition: mocks.transition,
  },
}))
vi.mock("../src/conversation/service", () => ({
  conversationService: {
    resolveContactInboxForSend: async () => ({
      conversation: {},
      contactInbox: {},
    }),
  },
}))
vi.mock("../src/message/service", () => ({
  messageService: { createOutgoing: mocks.send },
}))

const { orderFulfillmentService } = await import("../src/order/fulfillment")

const paid = {
  id: "9",
  workspaceId: "1",
  status: "pending",
  paymentMethod: "bankTransfer",
  paymentStatus: "paid",
  shippingType: "delivery",
  addressConfirmedAt: new Date(),
  packedAt: null,
  contactId: "2",
  inboxId: "3",
  currency: "THB",
}
const input = {
  workspaceId: "1",
  orderId: "9",
  actor: { type: "user" as const, userId: "u1" },
}
const moves = () => mocks.transition.mock.calls.map(([call]) => call.to)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.find.mockResolvedValue(paid)
  mocks.shipments.mockResolvedValue([])
})

describe("orderStageOf", () => {
  test.each([
    [{ paymentStatus: "unpaid" }, "awaitingPayment"],
    [{ addressConfirmedAt: null }, "paid"],
    [{}, "readyToPack"],
    [{ paymentStatus: "unpaid", paymentMethod: "cod" }, "awaitingConfirmation"],
    [
      { paymentStatus: "unpaid", paymentMethod: "cod", status: "accepted" },
      "readyToPack",
    ],
    [{ packedAt: new Date() }, "packed"],
    [{ status: "shipped", packedAt: new Date() }, "shipped"],
    [{ status: "cancelled" }, "cancelled"],
  ])("%o is %s", (change, stage) => {
    expect(orderStageOf({ ...paid, ...change })).toBe(stage)
  })
})

describe("orderFulfillmentService", () => {
  test("packing a paid pending order accepts it and tells the customer", async () => {
    await orderFulfillmentService.markPacked(input)

    expect(moves()).toEqual(["accepted"])
    expect(mocks.update.mock.calls[0]?.[0].values.packedAt).toBeInstanceOf(Date)
    expect(mocks.send).toHaveBeenCalledOnce()
  })

  test("an unpaid order is neither packed nor sent", async () => {
    mocks.find.mockResolvedValue({ ...paid, paymentStatus: "unpaid" })

    await expect(orderFulfillmentService.markPacked(input)).rejects.toThrow()
    await expect(
      orderFulfillmentService.ship({ ...input, trackingNumber: "TH1" }),
    ).rejects.toThrow()
    expect(mocks.update).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
  })

  test("sending tells the number once, with the status move", async () => {
    mocks.find.mockResolvedValue({
      ...paid,
      status: "accepted",
      packedAt: new Date(),
    })

    await orderFulfillmentService.ship({
      ...input,
      trackingCompany: "Kerry",
      trackingNumber: " TH123 ",
    })

    expect(mocks.transition.mock.calls[0]?.[0]).toMatchObject({
      to: "shipped",
      message: "เลขพัสดุ: Kerry TH123",
    })
    expect(mocks.send).not.toHaveBeenCalled()
  })

  test("correcting the number of a sent order messages again", async () => {
    mocks.find.mockResolvedValue({ ...paid, status: "shipped" })

    await orderFulfillmentService.ship({ ...input, trackingNumber: "TH9" })

    expect(mocks.transition).not.toHaveBeenCalled()
    expect(mocks.send).toHaveBeenCalledOnce()
  })
})

describe("correcting a tracking number", () => {
  const shipped = { ...paid, status: "shipped", trackingNumber: "TH1" }

  test("can leave the customer alone", async () => {
    mocks.find.mockResolvedValue(shipped)

    await orderFulfillmentService.ship({
      ...input,
      trackingNumber: "TH2",
      notify: false,
    })

    expect(mocks.send).not.toHaveBeenCalled()
    expect(mocks.update.mock.calls[0]?.[0].values).toMatchObject({
      trackingNumber: "TH2",
      trackingUrl: null,
    })
  })

  test("removing it clears the carrier and link, and tells nobody", async () => {
    mocks.find.mockResolvedValue(shipped)

    await orderFulfillmentService.removeTracking(input)

    expect(mocks.update.mock.calls[0]?.[0].values).toEqual({
      trackingCompany: null,
      trackingNumber: null,
      trackingUrl: null,
    })
    expect(mocks.send).not.toHaveBeenCalled()
  })

  test("is not removed from under a booked parcel", async () => {
    mocks.find.mockResolvedValue(shipped)
    mocks.shipments.mockResolvedValue([{ status: "created" }])

    await expect(
      orderFulfillmentService.removeTracking(input),
    ).rejects.toMatchObject({ code: "orderFulfillmentRefused" })
  })
})
