import { beforeEach, describe, expect, it, vi } from "vitest"

const repo = vi.hoisted(() => ({
  find: vi.fn(),
  findComment: vi.fn(),
  listItems: vi.fn(),
  listOrders: vi.fn(),
  updateUnbilledComment: vi.fn(),
  setSendError: vi.fn(),
  findBySkus: vi.fn(),
  insertItem: vi.fn(),
  updateItem: vi.fn(),
}))
const orders = vi.hoisted(() => ({
  place: vi.fn(),
  updateItems: vi.fn(),
  getDetail: vi.fn(),
}))
const createOutgoing = vi.hoisted(() => vi.fn())

vi.mock("@chatbotx.io/database/repositories", () => ({
  liveSaleRepository: repo,
  productRepository: {},
}))
vi.mock("@chatbotx.io/redis", () => ({
  distributedLock: {
    runExclusive: ({ fn }: { fn: () => Promise<unknown> }) => fn(),
  },
}))
vi.mock("@chatbotx.io/worker-config", () => ({
  IntegrationJobAction: { captureLiveComment: "captureLiveComment" },
  integrationQueue: { add: vi.fn() },
}))
vi.mock("../src/activity-log/service", () => ({
  activityLogService: { record: vi.fn() },
}))
vi.mock("../src/contact-inbox/service", () => ({
  contactInboxService: {
    findByIdForWorkspace: vi.fn(async () => ({ channel: "messenger" })),
  },
}))
vi.mock("../src/conversation/service", () => ({
  conversationService: { findByOrFail: vi.fn(async () => ({ id: "c1" })) },
}))
vi.mock("../src/message/service", () => ({
  messageService: { createOutgoing },
}))
vi.mock("../src/ecommerce-settings/service", () => ({
  ecommerceSettingsService: {
    get: vi.fn(async () => ({ payments: { currency: "THB" } })),
  },
}))
vi.mock("../src/platform/realtime-broadcast", () => ({
  queueWorkspaceRealtimeEvent: vi.fn(),
}))
vi.mock("../src/order/bill", () => ({
  buildBillText: () => "bill",
  orderBillService: { getLink: vi.fn(async () => ({ url: "u" })) },
}))
vi.mock("../src/order/bill-strings", () => ({ billStrings: () => ({}) }))
vi.mock("../src/order/service", () => ({ orderService: orders }))
vi.mock("../src/store-payment-account/service", () => ({
  storePaymentAccountService: {},
}))

const { liveSaleService } = await import("../src/live-sale/service")

const sale = {
  id: "s1",
  workspaceId: "w1",
  title: "Live",
  autoCapture: true,
  paymentMethod: "cod",
  paymentAccountId: null,
  shippingTotal: 0,
}
const item = {
  id: "i1",
  code: "a1",
  price: 100,
  productId: "p1",
  variantId: null,
  inventoryPolicy: "track",
  productQuantity: 1,
  variantQuantity: null,
}
const comment = {
  id: "m1",
  liveSaleId: "s1",
  contactId: "k1",
  contactInboxId: "ci1",
  inboxId: "b1",
  conversationId: "c1",
  messageId: "9",
  messageCreatedAt: new Date(),
  text: "A1",
  state: "new",
  orderId: null as string | null,
  itemId: null as string | null,
  quantity: null as number | null,
}
const openBill = {
  id: "o1",
  number: 10_001,
  status: "pending",
  paymentStatus: "unpaid",
}
const ref = { workspaceId: "w1", commentId: "m1" }
const actor = { type: "apiToken" as const }

const waiting = {
  ...comment,
  state: "waitingMerge",
  itemId: "i1",
  quantity: 1,
}

beforeEach(() => {
  vi.clearAllMocks()
  repo.find.mockResolvedValue(sale)
  repo.findComment.mockResolvedValue(comment)
  repo.listItems.mockResolvedValue([item])
  repo.listOrders.mockResolvedValue([])
  repo.updateUnbilledComment.mockResolvedValue(true)
  orders.place.mockImplementation(async ({ onPlaced }) => {
    await onPlaced({ id: "o1", number: 10_001 }, {})
    return { id: "o1", number: 10_001 }
  })
  orders.updateItems.mockImplementation(async ({ onUpdated }) => {
    await onUpdated({})
  })
  orders.getDetail.mockResolvedValue({ currency: "THB", number: 10_001 })
  createOutgoing.mockResolvedValue({})
})

describe("liveSaleService billing", () => {
  it("bills a matching comment and answers it privately", async () => {
    await liveSaleService.capture(ref)

    expect(orders.place).toHaveBeenCalledTimes(1)
    expect(createOutgoing.mock.calls[0][0].input).toMatchObject({
      isPrivateReply: true,
      replyToMessageId: "9",
      contentAttributes: { liveSaleCommentId: "m1" },
    })
  })

  it("does nothing for a comment already handled", async () => {
    repo.findComment.mockResolvedValue({ ...comment, state: "ordered" })

    await liveSaleService.capture(ref)

    expect(orders.place).not.toHaveBeenCalled()
  })

  it("holds a second purchase for a member to merge", async () => {
    repo.listOrders.mockResolvedValue([openBill])

    await liveSaleService.capture(ref)

    expect(orders.place).not.toHaveBeenCalled()
    expect(repo.updateUnbilledComment).toHaveBeenCalledWith(
      ref,
      expect.objectContaining({ state: "waitingMerge" }),
    )
  })

  it("drafts a comment for more than is left", async () => {
    repo.findComment.mockResolvedValue({ ...comment, text: "A1 2" })

    await liveSaleService.capture(ref)

    expect(orders.place).not.toHaveBeenCalled()
    expect(repo.updateUnbilledComment).toHaveBeenCalledWith(
      ref,
      expect.objectContaining({ state: "draft" }),
    )
  })

  it("keeps the order and notes the failure when the bill cannot be sent", async () => {
    createOutgoing.mockRejectedValue(new Error("window closed"))

    await liveSaleService.capture(ref)

    expect(orders.place).toHaveBeenCalledTimes(1)
    expect(repo.setSendError).toHaveBeenCalledWith({
      ...ref,
      sendError: "window closed",
    })
  })

  it("merges a waiting comment into the open bill", async () => {
    repo.findComment.mockResolvedValue(waiting)
    repo.listOrders.mockResolvedValue([openBill])

    await liveSaleService.resolve({ ...ref, decision: "merge", actor })

    expect(orders.updateItems).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: "o1",
        append: [expect.objectContaining({ quantity: 1, unitPrice: 100 })],
      }),
    )
    expect(orders.place).not.toHaveBeenCalled()
  })

  it("refuses to merge a comment that already has a bill", async () => {
    repo.findComment.mockResolvedValue({ ...waiting, orderId: "o1" })

    await expect(
      liveSaleService.resolve({ ...ref, decision: "merge", actor }),
    ).rejects.toThrow("already has a bill")
    expect(orders.updateItems).not.toHaveBeenCalled()
  })

  it("makes a new bill when the open one was paid meanwhile", async () => {
    repo.findComment.mockResolvedValue(waiting)
    repo.listOrders.mockResolvedValue([{ ...openBill, paymentStatus: "paid" }])

    await liveSaleService.resolve({ ...ref, decision: "merge", actor })

    expect(orders.updateItems).not.toHaveBeenCalled()
    expect(orders.place).toHaveBeenCalledTimes(1)
  })
})

describe("liveSaleService SKU codes", () => {
  const skuSale = { ...sale, useSkuCodes: true }
  const product = {
    sku: "lgb-red",
    productId: "p2",
    variantId: "v2",
    price: 0,
    variantPrice: 250,
    discount: 0,
    sellable: true,
  }
  const added = {
    ...item,
    id: "i2",
    code: "lgb-red",
    price: 250,
    productId: "p2",
    variantId: "v2",
    productQuantity: 5,
  }
  const says = (text: string) =>
    repo.findComment.mockResolvedValue({ ...comment, text })

  beforeEach(() => {
    repo.find.mockResolvedValue(skuSale)
    repo.findBySkus.mockResolvedValue([product])
    repo.listItems
      .mockResolvedValueOnce([item])
      .mockResolvedValue([item, added])
  })

  it("puts the product on the sale and bills it at its price", async () => {
    says("CF LGB-RED 2")

    await liveSaleService.capture(ref)

    expect(repo.insertItem).toHaveBeenCalledWith(
      expect.objectContaining({ code: "lgb-red", price: 250 }),
    )
    expect(orders.place).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          { productId: "p2", variantId: "v2", quantity: 2, unitPrice: 250 },
        ],
      }),
    )
  })

  it("keeps the sale's own price for a product already on it", async () => {
    repo.listItems.mockReset()
    repo.listItems.mockResolvedValue([{ ...added, code: "a9", price: 199 }])
    says("lgb-red")

    await liveSaleService.capture(ref)

    expect(repo.insertItem).not.toHaveBeenCalled()
    expect(orders.place).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ unitPrice: 199 })],
      }),
    )
  })

  it.each([
    ["a product sold by its variants", [{ ...product, sellable: false }]],
    ["a SKU two things share", [product, { ...product, productId: "p3" }]],
  ])("leaves %s for a member", async (_name, found) => {
    repo.findBySkus.mockResolvedValue(found)
    says("lgb-red")

    await liveSaleService.capture(ref)

    expect(repo.insertItem).not.toHaveBeenCalled()
    expect(orders.place).not.toHaveBeenCalled()
    expect(repo.updateUnbilledComment).toHaveBeenCalledWith(ref, {
      state: "unmatched",
    })
  })

  it("drafts a product that has no price", async () => {
    repo.findBySkus.mockResolvedValue([{ ...product, variantPrice: 0 }])
    repo.listItems.mockReset()
    repo.listItems
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ ...added, price: 0 }])
    says("lgb-red")

    await liveSaleService.capture(ref)

    expect(orders.place).not.toHaveBeenCalled()
    expect(repo.updateUnbilledComment).toHaveBeenCalledWith(
      ref,
      expect.objectContaining({ state: "draft", reason: "orderNoPrice" }),
    )
  })

  it("does not look up SKUs when the sale has them off", async () => {
    repo.find.mockResolvedValue(sale)
    says("lgb-red")

    await liveSaleService.capture(ref)

    expect(repo.findBySkus).not.toHaveBeenCalled()
    expect(orders.place).not.toHaveBeenCalled()
  })

  it("bills the code a member types for a comment", async () => {
    says("lgb redd")

    await liveSaleService.assign({ ...ref, code: "lgb-red 2", actor })

    expect(orders.place).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [expect.objectContaining({ productId: "p2", quantity: 2 })],
      }),
    )
  })

  it("refuses a typed code nothing has", async () => {
    repo.findBySkus.mockResolvedValue([])

    await expect(
      liveSaleService.assign({ ...ref, code: "nope", actor }),
    ).rejects.toThrow("No item or product has this code.")
    expect(orders.place).not.toHaveBeenCalled()
  })
})
