import { ECOMMERCE_SETTINGS_DEFAULTS } from "@chatbotx.io/database/partials"
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  getFresh: vi.fn(),
  findForOrder: vi.fn(),
  findProductsByIds: vi.fn(),
  lockForStock: vi.fn(),
  takeInventory: vi.fn(),
  restoreInventory: vi.fn(),
  listStockedVariants: vi.fn(),
  adjustVariantStock: vi.fn(),
  nextOrderNumber: vi.fn(),
  findSettings: vi.fn(),
  insertOrder: vi.fn(),
  insertItems: vi.fn(),
  insertHistory: vi.fn(),
  findDetail: vi.fn(),
  findOrder: vi.fn(),
  transitionStatus: vi.fn(),
  markPaid: vi.fn(),
  listItems: vi.fn(),
  deleteOrder: vi.fn(),
  invalidate: vi.fn(),
  resolveContactInboxForSend: vi.fn(),
  createOutgoing: vi.fn(),
  warn: vi.fn(),
  getSettings: vi.fn(),
  queueAdd: vi.fn(),
  findContact: vi.fn(),
  findWorkspace: vi.fn(),
  integrationQueueAdd: vi.fn(),
  resolveDiscount: vi.fn(),
  redeemDiscount: vi.fn(),
  releaseDiscount: vi.fn(),
  emitOrderStatus: vi.fn(),
  emitProductOrdered: vi.fn(),
  settleForCancel: vi.fn(),
  assertDeletable: vi.fn(),
  enqueueRecount: vi.fn(),
  expireOpen: vi.fn(),
  deleteItems: vi.fn(),
  updateOrder: vi.fn(),
  listShipments: vi.fn(),
}))

vi.mock("../../ads-attribution/recount-enqueue", () => ({
  enqueueOrderRecount: (...args: unknown[]) => mocks.enqueueRecount(...args),
}))

vi.mock("../../order-payment/settle", () => ({
  expireOpenPayments: (...args: unknown[]) => mocks.expireOpen(...args),
  settlePaymentsForCancel: (...args: unknown[]) =>
    mocks.settleForCancel(...args),
  assertDeletableWithPayments: (...args: unknown[]) =>
    mocks.assertDeletable(...args),
}))

vi.mock("@chatbotx.io/events", () => ({
  emitOrderStatus: (...args: unknown[]) => mocks.emitOrderStatus(...args),
  emitProductOrdered: (...args: unknown[]) => mocks.emitProductOrdered(...args),
}))

vi.mock("../../discount-code/service", () => ({
  discountCodeService: {
    resolve: (...args: unknown[]) => mocks.resolveDiscount(...args),
    redeem: (...args: unknown[]) => mocks.redeemDiscount(...args),
    release: (...args: unknown[]) => mocks.releaseDiscount(...args),
  },
}))

const tx = { name: "tx" }

vi.mock("@chatbotx.io/database/client", () => ({
  db: { transaction: (...args: unknown[]) => mocks.transaction(...args) },
}))

vi.mock("@chatbotx.io/redis", () => ({
  invalidateCacheByTags: (...args: unknown[]) => mocks.invalidate(...args),
  withCache: (_key: string, fn: () => unknown) => fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  ecommerceSettingsRepository: {
    nextOrderNumber: (...args: unknown[]) => mocks.nextOrderNumber(...args),
    find: (...args: unknown[]) => mocks.findSettings(...args),
  },
  orderPaymentSlipRepository: { list: async () => [] },
  ishipRepository: {
    listShipments: (...args: unknown[]) => mocks.listShipments(...args),
  },
  orderRepository: {
    insert: (...args: unknown[]) => mocks.insertOrder(...args),
    insertItems: (...args: unknown[]) => mocks.insertItems(...args),
    insertHistory: (...args: unknown[]) => mocks.insertHistory(...args),
    findDetail: (...args: unknown[]) => mocks.findDetail(...args),
    find: (...args: unknown[]) => mocks.findOrder(...args),
    findForUpdate: (...args: unknown[]) => mocks.findOrder(...args),
    transitionStatus: (...args: unknown[]) => mocks.transitionStatus(...args),
    markPaid: (...args: unknown[]) => mocks.markPaid(...args),
    listItems: (...args: unknown[]) => mocks.listItems(...args),
    delete: (...args: unknown[]) => mocks.deleteOrder(...args),
    deleteItems: (...args: unknown[]) => mocks.deleteItems(...args),
    update: (...args: unknown[]) => mocks.updateOrder(...args),
  },
  productRepository: {
    findForOrder: (...args: unknown[]) => mocks.findForOrder(...args),
    findByIds: (...args: unknown[]) => mocks.findProductsByIds(...args),
    lockForStock: (...args: unknown[]) => mocks.lockForStock(...args),
    takeInventory: (...args: unknown[]) => mocks.takeInventory(...args),
    restoreInventory: (...args: unknown[]) => mocks.restoreInventory(...args),
    listStockedVariants: (...args: unknown[]) =>
      mocks.listStockedVariants(...args),
    adjustVariantStock: (...args: unknown[]) =>
      mocks.adjustVariantStock(...args),
  },
}))

vi.mock("../../ecommerce-settings/service", () => ({
  ecommerceSettingsService: {
    getFresh: (...args: unknown[]) => mocks.getFresh(...args),
    get: (...args: unknown[]) => mocks.getSettings(...args),
  },
}))

vi.mock("@chatbotx.io/worker-config", () => ({
  NotificationJobAction: { notifyNewOrder: "notifyNewOrder" },
  getNewOrderNotificationJobId: (orderId: string) => `new-order-${orderId}`,
  notificationQueue: { add: (...args: unknown[]) => mocks.queueAdd(...args) },
  IntegrationJobAction: { sendFlow: "sendFlow" },
  integrationQueue: {
    add: (...args: unknown[]) => mocks.integrationQueueAdd(...args),
  },
}))

vi.mock("../../contact/service", () => ({
  contactService: {
    findById: (...args: unknown[]) => mocks.findContact(...args),
  },
}))

vi.mock("../../workspace/service", () => ({
  workspaceService: {
    findById: (...args: unknown[]) => mocks.findWorkspace(...args),
  },
}))

// The ad signals (Meta, Google, TikTok) and the order confirmation templates
// (WhatsApp inbox, Zalo ZNS) load channel services whose dependencies (quota,
// analytics) are not part of these tests.
vi.mock("../../stockroom/service", () => ({
  stockroomService: {
    queueOrderEvent: vi.fn(),
    readOrderEvent: vi.fn(),
    sendOrderEvent: vi.fn(),
  },
}))
vi.mock("../../inbox/service", () => ({ inboxService: {} }))
vi.mock("../purchase-signal", () => ({
  sendOrderSignals: async () => ({
    purchase: { status: "skipped", reason: "notDue" },
    googleAds: { status: "skipped", reason: "notDue" },
    tiktok: { status: "skipped", reason: "notDue" },
  }),
}))
vi.mock("../zns-order-message", () => ({
  buildZnsOrderAttributes: async () => null,
  assertZnsEntry: async () => undefined,
}))
vi.mock("../../conversation/service", () => ({
  conversationService: {
    resolveContactInboxForSend: (...args: unknown[]) =>
      mocks.resolveContactInboxForSend(...args),
  },
}))

vi.mock("../../message/service", () => ({
  messageService: {
    createOutgoing: (...args: unknown[]) => mocks.createOutgoing(...args),
  },
}))

vi.mock("../../ads-conversion/service", () => ({
  adsConversionService: {
    recordOrderOccurrences: vi.fn().mockResolvedValue([]),
    enqueuePendingConversionEvents: vi.fn().mockResolvedValue(undefined),
  },
}))
vi.mock("../../logger", () => ({
  logger: {
    warn: (...args: unknown[]) => mocks.warn(...args),
    error: vi.fn(),
  },
}))

// Cards read the bill link, which needs the platform settings.
vi.mock("../card", () => ({ lineOrderCards: async () => null }))

const { orderService } = await import("../service")

const product = (overrides: Record<string, unknown> = {}) => ({
  id: "p1",
  name: "Shirt",
  price: 10,
  discount: 0,
  taxes: 0,
  sku: "SKU-1",
  images: [{ url: "https://img/1.jpg", type: "link" }],
  vendorId: "v1",
  vendor: {
    name: "Acme",
    isActive: true,
    discountPercent: 0,
    minimumOrderValue: 0,
  },
  categoryId: "c1",
  status: "active",
  variants: [],
  ...overrides,
})

const settings = (overrides: {
  payments?: Partial<typeof ECOMMERCE_SETTINGS_DEFAULTS.payments>
  shipping?: Partial<typeof ECOMMERCE_SETTINGS_DEFAULTS.shipping>
  checkout?: Partial<typeof ECOMMERCE_SETTINGS_DEFAULTS.checkout>
  general?: Partial<typeof ECOMMERCE_SETTINGS_DEFAULTS.general>
}) => ({
  general: { ...ECOMMERCE_SETTINGS_DEFAULTS.general, ...overrides.general },
  payments: { ...ECOMMERCE_SETTINGS_DEFAULTS.payments, ...overrides.payments },
  shipping: { ...ECOMMERCE_SETTINGS_DEFAULTS.shipping, ...overrides.shipping },
  checkout: { ...ECOMMERCE_SETTINGS_DEFAULTS.checkout, ...overrides.checkout },
})

/** A placed order as `getDetail` reads it back. */
const confirmedDetail = {
  id: "o1",
  number: 7,
  status: "pending",
  currency: "USD",
  subtotal: 30,
  discountTotal: 0,
  shippingTotal: 0,
  serviceFeeTotal: 0,
  taxTotal: 0,
  total: 30,
  customerName: "An",
  customerEmail: null,
  customerPhone: null,
  shippingType: null,
  shippingAddress: null,
  createdAt: new Date("2026-10-20T08:00:00Z"),
  items: [{ name: "Shirt", variantLabel: null, quantity: 3 }],
}

const placeInput = (overrides: Record<string, unknown> = {}) => ({
  workspaceId: "ws1",
  source: "api" as const,
  actor: { type: "apiToken" as const },
  items: [{ productId: "p1", quantity: 3 }],
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.settleForCancel.mockResolvedValue({ refunded: false })
  mocks.expireOpen.mockResolvedValue(undefined)
  mocks.listShipments.mockResolvedValue([])
  mocks.assertDeletable.mockResolvedValue(undefined)
  mocks.transaction.mockImplementation(
    async (callback: (client: typeof tx) => unknown) => await callback(tx),
  )
  mocks.getFresh.mockResolvedValue(settings({}))
  mocks.findForOrder.mockResolvedValue([product()])
  mocks.findProductsByIds.mockResolvedValue([])
  mocks.lockForStock.mockResolvedValue([
    {
      id: "p1",
      inventoryPolicy: "dont_track",
      inventoryQuantity: 0,
      allowOutOfStockPurchase: false,
    },
  ])
  mocks.nextOrderNumber.mockResolvedValue(7)
  mocks.insertOrder.mockImplementation(async (values: object) => ({
    id: "o1",
    status: "pending",
    ...values,
  }))
  mocks.findDetail.mockResolvedValue({ id: "o1" })
  mocks.getSettings.mockResolvedValue(
    settings({ general: { notifyOnCartStatusChange: false } }),
  )
  mocks.queueAdd.mockResolvedValue(undefined)
  mocks.findContact.mockResolvedValue({ id: "c1", locale: null })
  mocks.findWorkspace.mockResolvedValue({ id: "ws1", timezone: "UTC" })
  mocks.resolveDiscount.mockResolvedValue(null)
  mocks.listStockedVariants.mockResolvedValue([])
})

describe("orderService.place", () => {
  test("prices lines from the products and adds delivery and service fee", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({
        payments: { currency: "USD", serviceFeePercent: 10 },
        shipping: { shippingType: "delivery", deliveryCost: 5 },
      }),
    )
    mocks.findForOrder.mockResolvedValue([product({ discount: 10, taxes: 5 })])

    await orderService.place(placeInput())

    // gross 30, discount 3, tax 5% of 27 = 1.35, fee 10% of 27 = 2.7, ship 5
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "ws1",
        number: 7,
        source: "api",
        currency: "USD",
        subtotal: 30,
        discountTotal: 3,
        taxTotal: 1.35,
        serviceFeeTotal: 2.7,
        shippingTotal: 5,
        total: 36.05,
      }),
      tx,
    )
    expect(mocks.insertItems).toHaveBeenCalledWith(
      {
        workspaceId: "ws1",
        orderId: "o1",
        items: [
          expect.objectContaining({
            productId: "p1",
            name: "Shirt",
            vendorName: "Acme",
            unitPrice: 10,
            quantity: 3,
            lineTotal: 28.35,
          }),
        ],
      },
      tx,
    )
    expect(mocks.insertHistory).toHaveBeenCalledWith(
      expect.objectContaining({ fromStatus: null, toStatus: "pending" }),
      tx,
    )
  })

  test("merges two lines of the same product into one", async () => {
    await orderService.place(
      placeInput({
        items: [
          { productId: "p1", quantity: 1 },
          { productId: "p1", quantity: 2 },
        ],
      }),
    )
    const [{ items }] = mocks.insertItems.mock.calls[0] as [
      { items: Array<{ quantity: number }> },
    ]
    expect(items).toHaveLength(1)
    expect(items[0]?.quantity).toBe(3)
  })

  test("prices a variant line at the variant's price", async () => {
    mocks.findForOrder.mockResolvedValue([
      product({
        variants: [
          {
            id: "var1",
            price: 12,
            isEnabled: true,
            combination: { Size: "L", Color: "Red" },
          },
        ],
      }),
    ])

    await orderService.place(
      placeInput({
        items: [{ productId: "p1", variantId: "var1", quantity: 1 }],
      }),
    )

    expect(mocks.insertItems).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          expect.objectContaining({
            variantId: "var1",
            unitPrice: 12,
            variantLabel: "Size: L, Color: Red",
          }),
        ],
      }),
      tx,
    )
  })

  test("refuses a product with variants when no variant is chosen", async () => {
    mocks.findForOrder.mockResolvedValue([
      product({
        variants: [{ id: "var1", price: 12, isEnabled: true, combination: {} }],
      }),
    ])
    await expect(orderService.place(placeInput())).rejects.toMatchObject({
      code: "orderProductUnavailable",
    })
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })

  test("refuses a product that is inactive or from another workspace", async () => {
    mocks.findForOrder.mockResolvedValue([])
    await expect(orderService.place(placeInput())).rejects.toMatchObject({
      code: "orderProductUnavailable",
    })
  })

  test.each([
    "draft",
    "unlisted",
  ] as const)("refuses a %s product", async (status) => {
    mocks.findForOrder.mockResolvedValue([product({ status })])
    await expect(orderService.place(placeInput())).rejects.toMatchObject({
      code: "orderProductUnavailable",
    })
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })

  test("refuses an order below the store minimum", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ checkout: { minimumOrderValue: 50 } }),
    )
    await expect(orderService.place(placeInput())).rejects.toMatchObject({
      code: "orderBelowMinimum",
    })
  })

  test("refuses a tracked product that is out of stock and takes nothing", async () => {
    mocks.lockForStock.mockResolvedValue([
      {
        id: "p1",
        inventoryPolicy: "track",
        inventoryQuantity: 2,
        allowOutOfStockPurchase: false,
      },
    ])
    await expect(orderService.place(placeInput())).rejects.toMatchObject({
      code: "orderOutOfStock",
    })
    expect(mocks.takeInventory).not.toHaveBeenCalled()
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })

  test("takes stock from a tracked product", async () => {
    mocks.lockForStock.mockResolvedValue([
      {
        id: "p1",
        inventoryPolicy: "track",
        inventoryQuantity: 5,
        allowOutOfStockPurchase: false,
      },
    ])
    mocks.takeInventory.mockResolvedValue(3)
    await orderService.place(placeInput())
    expect(mocks.takeInventory).toHaveBeenCalledWith(
      { workspaceId: "ws1", productId: "p1", quantity: 3 },
      tx,
    )
    const [{ items }] = mocks.insertItems.mock.calls[0] as [
      { items: Array<{ stockTaken: number }> },
    ]
    expect(items[0]?.stockTaken).toBe(3)
  })

  test("records only the units an oversold order really took", async () => {
    mocks.lockForStock.mockResolvedValue([
      {
        id: "p1",
        inventoryPolicy: "track",
        inventoryQuantity: 2,
        allowOutOfStockPurchase: true,
      },
    ])
    mocks.takeInventory.mockResolvedValue(2)
    await orderService.place(placeInput())
    const [{ items }] = mocks.insertItems.mock.calls[0] as [
      { items: Array<{ quantity: number; stockTaken: number }> },
    ]
    // Ordered 3 of 2 in stock: the line records the 2 that were taken.
    expect(items[0]?.quantity).toBe(3)
    expect(items[0]?.stockTaken).toBe(2)
  })

  test("records nothing taken for a product that is not tracked", async () => {
    mocks.lockForStock.mockResolvedValue([
      {
        id: "p1",
        inventoryPolicy: "dont_track",
        inventoryQuantity: 0,
        allowOutOfStockPurchase: false,
      },
    ])
    await orderService.place(placeInput())
    expect(mocks.takeInventory).not.toHaveBeenCalled()
    const [{ items }] = mocks.insertItems.mock.calls[0] as [
      { items: Array<{ stockTaken: number }> },
    ]
    expect(items[0]?.stockTaken).toBe(0)
  })

  test("refuses a web shop order while ordering is turned off", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ general: { orderingAvailable: false } }),
    )
    await expect(
      orderService.place(placeInput({ source: "webshop" })),
    ).rejects.toMatchObject({ code: "orderingUnavailable" })
  })

  test("refuses an empty order", async () => {
    await expect(
      orderService.place(placeInput({ items: [] })),
    ).rejects.toMatchObject({ code: "orderEmpty" })
  })
})

describe("orderService.place — stock kept per variant", () => {
  const variant = (id: string, color: string) => ({
    id,
    combination: { Color: color },
    price: 10,
    sku: `SKU-${color}`,
    inventoryQuantity: 2,
    isEnabled: true,
  })

  beforeEach(() => {
    mocks.findForOrder.mockResolvedValue([
      product({
        source: "chatbotx",
        variants: [variant("v-red", "Red"), variant("v-blue", "Blue")],
      }),
    ])
    mocks.lockForStock.mockResolvedValue([
      {
        id: "p1",
        inventoryPolicy: "track",
        inventoryQuantity: 4,
        allowOutOfStockPurchase: false,
      },
    ])
    mocks.listStockedVariants.mockResolvedValue([
      { id: "v-red", productId: "p1", sku: "SKU-Red", inventoryQuantity: 2 },
      { id: "v-blue", productId: "p1", sku: "SKU-Blue", inventoryQuantity: 2 },
    ])
    mocks.takeInventory.mockImplementation(
      async ({ quantity }: { quantity: number }) => quantity,
    )
  })

  test("takes each colour from its own stock and the product total", async () => {
    await orderService.place(
      placeInput({
        items: [
          { productId: "p1", variantId: "v-red", quantity: 2 },
          { productId: "p1", variantId: "v-blue", quantity: 1 },
        ],
      }),
    )

    expect(mocks.adjustVariantStock).toHaveBeenCalledWith(
      { variantId: "v-red", delta: -2 },
      tx,
    )
    expect(mocks.adjustVariantStock).toHaveBeenCalledWith(
      { variantId: "v-blue", delta: -1 },
      tx,
    )
    expect(mocks.insertItems).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          expect.objectContaining({ sku: "SKU-Red", stockTaken: 2 }),
          expect.objectContaining({ sku: "SKU-Blue", stockTaken: 1 }),
        ],
      }),
      tx,
    )
  })

  test("refuses a line with no colour when every colour is off", async () => {
    mocks.findForOrder.mockResolvedValue([
      product({
        source: "chatbotx",
        variants: [{ ...variant("v-red", "Red"), isEnabled: false }],
      }),
    ])

    await expect(orderService.place(placeInput())).rejects.toThrow("Choose")
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })

  test("refuses a sold-out colour although the product still has stock", async () => {
    await expect(
      orderService.place(
        placeInput({
          items: [{ productId: "p1", variantId: "v-red", quantity: 3 }],
        }),
      ),
    ).rejects.toThrow()

    expect(mocks.adjustVariantStock).not.toHaveBeenCalled()
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })
})

describe("orderService — giving variant stock back", () => {
  const line = { productId: "p1", variantId: "v-old", sku: "SKU-Red" }

  beforeEach(() => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      number: 7,
      workspaceId: "ws1",
      source: "api",
      status: "pending",
      paymentMethod: "cod",
    })
    mocks.listItems.mockResolvedValue([{ ...line, stockTaken: 2 }])
    mocks.lockForStock.mockResolvedValue([{ id: "p1" }])
    // Saving the product gave the variant a new id; its SKU is the same.
    mocks.listStockedVariants.mockResolvedValue([
      { id: "v-new", productId: "p1", sku: "SKU-Red", inventoryQuantity: 0 },
    ])
    mocks.transitionStatus.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "cancelled",
    })
  })

  test("returns it to the same colour when the order is cancelled", async () => {
    await orderService.transition({
      workspaceId: "ws1",
      orderId: "o1",
      to: "cancelled",
      actor: { type: "system" },
    })

    expect(mocks.adjustVariantStock).toHaveBeenCalledWith(
      { variantId: "v-new", delta: 2 },
      tx,
    )
  })

  test("returns it when the order is deleted", async () => {
    await orderService.delete({ workspaceId: "ws1", orderId: "o1" })

    expect(mocks.adjustVariantStock).toHaveBeenCalledWith(
      { variantId: "v-new", delta: 2 },
      tx,
    )
  })
})

describe("orderService.transition", () => {
  const current = (overrides: Record<string, unknown> = {}) => ({
    id: "o1",
    workspaceId: "ws1",
    status: "accepted",
    paymentMethod: "cod",
    ...overrides,
  })

  test("marks a cash-on-delivery order paid when it is completed", async () => {
    mocks.findOrder.mockResolvedValue(current())
    mocks.transitionStatus.mockResolvedValue(current({ status: "concluded" }))

    await orderService.conclude({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "user", userId: "u1" },
    })

    expect(mocks.transitionStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        from: ["accepted", "shipped"],
        to: "concluded",
        values: expect.objectContaining({
          paymentStatus: "paid",
          concludedAt: expect.any(Date),
        }),
      }),
      tx,
    )
    expect(mocks.insertHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStatus: "accepted",
        toStatus: "concluded",
        actorType: "user",
        actorUserId: "u1",
      }),
      tx,
    )
  })

  test("refuses a move the current status does not allow", async () => {
    mocks.findOrder.mockResolvedValue(current({ status: "cancelled" }))
    mocks.transitionStatus.mockResolvedValue(undefined)

    await expect(
      orderService.accept({
        workspaceId: "ws1",
        orderId: "o1",
        actor: { type: "apiToken" },
      }),
    ).rejects.toMatchObject({ code: "orderInvalidStatusTransition" })
    expect(mocks.insertHistory).not.toHaveBeenCalled()
  })

  test("puts the stock back when an order is cancelled", async () => {
    mocks.findOrder.mockResolvedValue(current({ status: "pending" }))
    mocks.transitionStatus.mockResolvedValue(current({ status: "cancelled" }))
    mocks.listItems.mockResolvedValue([
      { productId: "p1", quantity: 5, stockTaken: 2 },
      { productId: "p1", quantity: 1, stockTaken: 1 },
      { productId: null, quantity: 5, stockTaken: 0 },
    ])
    mocks.lockForStock.mockResolvedValue([{ id: "p1" }])

    await orderService.cancel({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "user", userId: "u1" },
      message: "Customer changed mind",
    })

    expect(mocks.transitionStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.objectContaining({
          cancelReason: "Customer changed mind",
        }),
      }),
      tx,
    )
    // Ordered 6 but only 3 were taken: only 3 come back.
    expect(mocks.restoreInventory).toHaveBeenCalledWith(
      { workspaceId: "ws1", productId: "p1", quantity: 3 },
      tx,
    )
  })

  test("an order placed while untracked restores nothing on cancel", async () => {
    mocks.findOrder.mockResolvedValue(current({ status: "pending" }))
    mocks.transitionStatus.mockResolvedValue(current({ status: "cancelled" }))
    // Taken 0 when placed, even though the product is tracked now.
    mocks.listItems.mockResolvedValue([
      { productId: "p1", quantity: 4, stockTaken: 0 },
    ])
    mocks.lockForStock.mockResolvedValue([{ id: "p1" }])
    await orderService.cancel({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "user", userId: "u1" },
    })
    expect(mocks.restoreInventory).toHaveBeenCalledWith(
      { workspaceId: "ws1", productId: "p1", quantity: 0 },
      tx,
    )
  })

  test("restores taken units even when the product is untracked now", async () => {
    mocks.findOrder.mockResolvedValue(current({ status: "pending" }))
    mocks.transitionStatus.mockResolvedValue(current({ status: "cancelled" }))
    mocks.listItems.mockResolvedValue([
      { productId: "p1", quantity: 4, stockTaken: 4 },
    ])
    mocks.lockForStock.mockResolvedValue([
      { id: "p1", inventoryPolicy: "dont_track" },
    ])
    await orderService.cancel({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "user", userId: "u1" },
    })
    expect(mocks.restoreInventory).toHaveBeenCalledWith(
      { workspaceId: "ws1", productId: "p1", quantity: 4 },
      tx,
    )
  })

  test("is a 404 for an order of another workspace", async () => {
    mocks.findOrder.mockResolvedValue(undefined)
    await expect(
      orderService.ship({
        workspaceId: "ws1",
        orderId: "o1",
        actor: { type: "apiToken" },
      }),
    ).rejects.toMatchObject({ code: "notFound" })
  })
})

describe("orderService.place — vendor rules", () => {
  test("stacks the vendor discount on the product's own", async () => {
    mocks.findForOrder.mockResolvedValue([
      product({
        discount: 10,
        vendor: {
          name: "Acme",
          isActive: true,
          discountPercent: 20,
          minimumOrderValue: 0,
        },
      }),
    ])

    await orderService.place(
      placeInput({ items: [{ productId: "p1", quantity: 1 }] }),
    )

    // 10% then 20% is 28% off: 10 → 7.2
    expect(mocks.insertItems).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          expect.objectContaining({
            discountPercent: 28,
            discountTotal: 2.8,
            lineTotal: 7.2,
          }),
        ],
      }),
      tx,
    )
  })

  test("refuses the items of a vendor below its minimum order", async () => {
    mocks.findForOrder.mockResolvedValue([
      product({
        vendor: {
          name: "Acme",
          isActive: true,
          discountPercent: 0,
          minimumOrderValue: 50,
        },
      }),
    ])
    await expect(orderService.place(placeInput())).rejects.toMatchObject({
      code: "orderBelowVendorMinimum",
      data: { vendorName: "Acme", minimum: 50 },
    })
  })

  test("refuses a product whose vendor is turned off", async () => {
    mocks.findForOrder.mockResolvedValue([
      product({
        vendor: {
          name: "Acme",
          isActive: false,
          discountPercent: 0,
          minimumOrderValue: 0,
        },
      }),
    ])
    await expect(orderService.place(placeInput())).rejects.toMatchObject({
      code: "orderProductUnavailable",
    })
  })
})

describe("orderService.place — shipping", () => {
  test("has no shipping when the store ships nothing", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ shipping: { shippingType: "none", deliveryCost: 5 } }),
    )
    await orderService.place(placeInput())
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({ shippingType: null, shippingTotal: 0 }),
      tx,
    )
  })

  test("lets the customer pick pickup when the store offers both", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({
        shipping: {
          shippingType: "deliveryAndPickup",
          deliveryCost: 5,
          storeAddress: "1 Main St",
        },
      }),
    )
    await orderService.place(placeInput({ shippingType: "pickup" }))
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({ shippingType: "pickup", shippingTotal: 0 }),
      tx,
    )
  })

  test("refuses a shipping type the store does not offer", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ shipping: { shippingType: "delivery" } }),
    )
    await expect(
      orderService.place(placeInput({ shippingType: "pickup" })),
    ).rejects.toMatchObject({ code: "orderShippingTypeUnavailable" })
  })
})

describe("orderService — customer message and delete", () => {
  const order = {
    id: "o1",
    workspaceId: "ws1",
    status: "pending",
    paymentMethod: "cod",
    contactId: "c1",
    inboxId: "in1",
  }

  test("sends the status message to the customer's conversation", async () => {
    mocks.findOrder.mockResolvedValue(order)
    mocks.transitionStatus.mockResolvedValue({ ...order, status: "accepted" })
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1" },
    })

    await orderService.accept({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "user", userId: "u1" },
      message: "  We are preparing it  ",
    })

    expect(mocks.insertHistory).toHaveBeenCalledWith(
      expect.objectContaining({ note: "We are preparing it" }),
      tx,
    )
    expect(mocks.resolveContactInboxForSend).toHaveBeenCalledWith({
      workspaceId: "ws1",
      contactId: "c1",
      inboxId: "in1",
    })
    expect(mocks.createOutgoing).toHaveBeenCalledWith({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1" },
      input: {
        text: "The status of your order has been updated.\n\nStatus: Processing\n\nWe are preparing it",
      },
      // A system notification: a failed one is removed, not kept.
      sendFrom: "api",
    })
  })

  test("still moves the order when the message cannot be sent", async () => {
    mocks.findOrder.mockResolvedValue(order)
    mocks.transitionStatus.mockResolvedValue({ ...order, status: "accepted" })
    mocks.resolveContactInboxForSend.mockRejectedValue(new Error("no convo"))

    await expect(
      orderService.accept({
        workspaceId: "ws1",
        orderId: "o1",
        actor: { type: "apiToken" },
        message: "Hi",
      }),
    ).resolves.toEqual({ id: "o1" })
    expect(mocks.warn).toHaveBeenCalled()
  })

  test("sends the status in the workspace language, whatever the contact's", async () => {
    mocks.findOrder.mockResolvedValue({ ...order, status: "accepted" })
    mocks.transitionStatus.mockResolvedValue({ ...order, status: "concluded" })
    mocks.findContact.mockResolvedValue({ id: "c1", locale: "en_US" })
    mocks.findWorkspace.mockResolvedValue({
      id: "ws1",
      timezone: "UTC",
      language: "vi",
    })
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1" },
    })
    await orderService.conclude({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "apiToken" },
    })
    expect(mocks.createOutgoing).toHaveBeenCalledWith(
      expect.objectContaining({
        input: {
          text: "Trạng thái đơn hàng của bạn đã được cập nhật.\n\nTrạng thái: Hoàn thành",
        },
      }),
    )
  })

  test("sends every status when the store turns that on", async () => {
    mocks.getSettings.mockResolvedValue(
      settings({ general: { notifyOnCartStatusChange: true } }),
    )
    mocks.findOrder.mockResolvedValue(order)
    mocks.transitionStatus.mockResolvedValue({ ...order, status: "accepted" })
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1" },
    })
    await orderService.accept({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "apiToken" },
    })
    expect(mocks.createOutgoing).toHaveBeenCalledTimes(1)
  })

  test("sends nothing without a message", async () => {
    mocks.findOrder.mockResolvedValue(order)
    mocks.transitionStatus.mockResolvedValue({ ...order, status: "accepted" })
    await orderService.accept({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "apiToken" },
    })
    expect(mocks.createOutgoing).not.toHaveBeenCalled()
  })

  test("puts stock back when deleting an order that still holds it", async () => {
    mocks.findOrder.mockResolvedValue(order)
    mocks.listItems.mockResolvedValue([
      { productId: "p1", quantity: 2, stockTaken: 2 },
    ])
    mocks.lockForStock.mockResolvedValue([{ id: "p1" }])

    await orderService.delete({ workspaceId: "ws1", orderId: "o1" })

    expect(mocks.restoreInventory).toHaveBeenCalledWith(
      { workspaceId: "ws1", productId: "p1", quantity: 2 },
      tx,
    )
    expect(mocks.deleteOrder).toHaveBeenCalledWith(
      { workspaceId: "ws1", orderId: "o1" },
      tx,
    )
  })

  test("leaves stock alone when deleting a completed order", async () => {
    mocks.findOrder.mockResolvedValue({ ...order, status: "concluded" })
    await orderService.delete({ workspaceId: "ws1", orderId: "o1" })
    expect(mocks.listItems).not.toHaveBeenCalled()
    expect(mocks.deleteOrder).toHaveBeenCalled()
  })
})

describe("orderService.place — contact conversation", () => {
  test("ties an order for a contact to the contact's latest conversation", async () => {
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1", inboxId: "in1", channel: "webchat" },
    })
    await orderService.place(placeInput({ contact: { contactId: "c1" } }))
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        contactId: "c1",
        contactInboxId: "ci1",
        inboxId: "in1",
        conversationId: "conv1",
        channel: "webchat",
      }),
      tx,
    )
  })

  test("a shop order stays on the channel its link was sent on", async () => {
    // Sent on Messenger (ci-msg), but the contact wrote on WhatsApp last.
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: {
        id: "conv1",
        contactInboxes: [
          { id: "ci-wa", inboxId: "in-wa", channel: "whatsapp" },
          { id: "ci-msg", inboxId: "in-msg", channel: "messenger" },
        ],
      },
      contactInbox: { id: "ci-wa", inboxId: "in-wa", channel: "whatsapp" },
    })
    await orderService.place(
      placeInput({ contact: { contactId: "c1", contactInboxId: "ci-msg" } }),
    )
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        contactInboxId: "ci-msg",
        inboxId: "in-msg",
        conversationId: "conv1",
        channel: "messenger",
      }),
      tx,
    )
  })

  test("keeps only the contact when it has no conversation", async () => {
    const { notFoundException } = await import("../../errors")
    mocks.resolveContactInboxForSend.mockRejectedValue(
      notFoundException("Conversation not found"),
    )
    await orderService.place(placeInput({ contact: { contactId: "c1" } }))
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({ contactId: "c1", conversationId: null }),
      tx,
    )
  })
})

describe("orderService.place — after it is placed", () => {
  test("queues the members' new-order push once per order", async () => {
    await orderService.place(placeInput())
    expect(mocks.queueAdd).toHaveBeenCalledWith(
      "notifyNewOrder",
      {
        type: "notifyNewOrder",
        data: { workspaceId: "ws1", orderId: "o1" },
      },
      { jobId: "new-order-o1" },
    )
  })

  test("confirms the order to the customer", async () => {
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1", inboxId: "in1", channel: "webchat" },
    })
    mocks.findDetail.mockResolvedValue(confirmedDetail)
    await orderService.place(placeInput({ contact: { contactId: "c1" } }))
    const [{ input }] = mocks.createOutgoing.mock.calls[0] as [
      { input: { text: string } },
    ]
    expect(input.text).toContain("An, thank you for placing your order")
    expect(input.text).toContain("--- #7 ---")
    expect(input.text).toContain("3 X Shirt")
  })

  test("confirms in the workspace language, whatever the contact's", async () => {
    mocks.findContact.mockResolvedValue({ id: "c1", locale: "en_US" })
    mocks.findWorkspace.mockResolvedValue({
      id: "ws1",
      timezone: "UTC",
      language: "vi",
    })
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1", inboxId: "in1", channel: "webchat" },
    })
    mocks.findDetail.mockResolvedValue(confirmedDetail)
    await orderService.place(placeInput({ contact: { contactId: "c1" } }))
    const [{ input }] = mocks.createOutgoing.mock.calls[0] as [
      { input: { text: string } },
    ]
    expect(input.text).toContain("An, cảm ơn bạn đã đặt hàng")
    expect(input.text).toContain("3 X Shirt")
  })

  test("runs the store's flow instead when it chose one", async () => {
    mocks.getSettings.mockResolvedValue(
      settings({
        checkout: {
          orderConfirmationMode: "flow",
          orderConfirmationFlowId: "f9",
        },
      }),
    )
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1", inboxId: "in1", channel: "webchat" },
    })
    await orderService.place(placeInput({ contact: { contactId: "c1" } }))
    expect(mocks.integrationQueueAdd).toHaveBeenCalledWith(
      "sendFlow",
      {
        type: "sendFlow",
        data: { conversationId: "conv1", contactInboxId: "ci1", flowId: "f9" },
      },
      { jobId: "order-confirmation-flow-o1" },
    )
    expect(mocks.createOutgoing).not.toHaveBeenCalled()
  })

  test("sends nothing when the store turned the confirmation off", async () => {
    mocks.getSettings.mockResolvedValue(
      settings({ checkout: { orderConfirmationMode: "none" } }),
    )
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1", inboxId: "in1", channel: "webchat" },
    })
    await orderService.place(placeInput({ contact: { contactId: "c1" } }))
    expect(mocks.createOutgoing).not.toHaveBeenCalled()
    expect(mocks.integrationQueueAdd).not.toHaveBeenCalled()
  })

  test("a failed push does not fail the order", async () => {
    mocks.queueAdd.mockRejectedValue(new Error("redis down"))
    await expect(orderService.place(placeInput())).resolves.toEqual({
      id: "o1",
    })
    expect(mocks.warn).toHaveBeenCalled()
  })
})

describe("orderService — discount codes", () => {
  const code = (overrides: Record<string, unknown> = {}) => ({
    id: "dc1",
    code: "CODE20",
    discountType: "percentage",
    ...overrides,
  })

  test("takes the code off after the line discounts and counts the use", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({
        payments: { currency: "USD", serviceFeePercent: 10 },
        shipping: { shippingType: "delivery", deliveryCost: 5 },
      }),
    )
    mocks.resolveDiscount.mockResolvedValue({ discountCode: code(), amount: 6 })

    await orderService.place(
      placeInput({
        discountCode: "code20",
        contact: { contactId: "c1", conversationId: "conv1" },
      }),
    )

    // gross 30, fee 10% of (30 − 6) = 2.4, ship 5 → 30 + 2.4 + 5 − 6
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        subtotal: 30,
        couponDiscount: 6,
        serviceFeeTotal: 2.4,
        total: 31.4,
        discountCodeId: "dc1",
        discountCode: "CODE20",
      }),
      tx,
    )
    expect(mocks.resolveDiscount).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "code20",
        contactId: "c1",
        tx,
        lines: [
          expect.objectContaining({
            productId: "p1",
            categoryIds: ["c1"],
            amount: 30,
            quantity: 3,
          }),
        ],
      }),
    )
    expect(mocks.redeemDiscount).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: "o1", applied: expect.anything() }),
      tx,
    )
  })

  test("a free-shipping code does not lower the service fee", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({
        payments: { currency: "USD", serviceFeePercent: 10 },
        shipping: { shippingType: "delivery", deliveryCost: 5 },
      }),
    )
    mocks.resolveDiscount.mockResolvedValue({
      discountCode: code({ discountType: "freeShipping" }),
      amount: 5,
    })
    await orderService.place(placeInput({ discountCode: "SHIP" }))
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceFeeTotal: 3,
        shippingTotal: 5,
        couponDiscount: 5,
        total: 33,
      }),
      tx,
    )
  })

  test("accepts an order exactly at the minimum after rounding", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ checkout: { minimumOrderValue: 3.85 } }),
    )
    mocks.resolveDiscount.mockResolvedValue({
      discountCode: code(),
      amount: 6.15,
    })
    mocks.findForOrder.mockResolvedValue([product({ price: 10 })])
    // 10 - 6.15 is 3.8499999999999996 in floating point.
    await expect(
      orderService.place(
        placeInput({
          items: [{ productId: "p1", quantity: 1 }],
          discountCode: "CODE",
        }),
      ),
    ).resolves.toEqual({ id: "o1" })
  })

  test("the store minimum is read after the discount code", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ checkout: { minimumOrderValue: 25 } }),
    )
    mocks.resolveDiscount.mockResolvedValue({ discountCode: code(), amount: 6 })
    // 30 of goods − 6 off is 24, below the minimum of 25.
    await expect(
      orderService.place(placeInput({ discountCode: "CODE20" })),
    ).rejects.toMatchObject({ code: "orderBelowMinimum" })
  })

  test("a free-shipping code does not count against the store minimum", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({
        checkout: { minimumOrderValue: 30 },
        shipping: { shippingType: "delivery", deliveryCost: 5 },
      }),
    )
    mocks.resolveDiscount.mockResolvedValue({
      discountCode: code({ discountType: "freeShipping" }),
      amount: 5,
    })
    await expect(
      orderService.place(placeInput({ discountCode: "SHIP" })),
    ).resolves.toEqual({ id: "o1" })
  })

  test("an unusable code refuses the order", async () => {
    const { ChatbotXException } = await import("../../errors")
    mocks.resolveDiscount.mockRejectedValue(
      new ChatbotXException("expired", "discountCodeExpired"),
    )
    await expect(
      orderService.place(placeInput({ discountCode: "OLD" })),
    ).rejects.toMatchObject({ code: "discountCodeExpired" })
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })

  test("the quote reports an unusable typed code and prices without it", async () => {
    const { ChatbotXException } = await import("../../errors")
    mocks.resolveDiscount
      .mockRejectedValueOnce(
        new ChatbotXException("used", "discountCodeUsageLimitReached"),
      )
      .mockResolvedValueOnce(null)
    const quote = await orderService.quote({
      workspaceId: "ws1",
      items: [{ productId: "p1", quantity: 1 }],
      discountCode: "GONE",
    })
    expect(quote.discountError).toEqual({
      code: "discountCodeUsageLimitReached",
      data: undefined,
    })
    expect(quote.discount).toBeNull()
    // Products and settings are read once, even when it prices twice.
    expect(mocks.findForOrder).toHaveBeenCalledTimes(1)
    expect(mocks.getFresh).toHaveBeenCalledTimes(1)
  })

  test("cancelling gives the use back", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "pending",
      paymentMethod: "cod",
    })
    mocks.transitionStatus.mockResolvedValue({ id: "o1", status: "cancelled" })
    mocks.listItems.mockResolvedValue([])
    await orderService.cancel({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "apiToken" },
    })
    expect(mocks.releaseDiscount).toHaveBeenCalledWith(
      { workspaceId: "ws1", orderId: "o1" },
      tx,
    )
  })

  test("cancelling locks the code before the products, as placing does", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "pending",
      paymentMethod: "cod",
    })
    mocks.transitionStatus.mockResolvedValue({ id: "o1", status: "cancelled" })
    mocks.listItems.mockResolvedValue([
      { productId: "p1", quantity: 1, stockTaken: 1 },
    ])
    mocks.lockForStock.mockResolvedValue([{ id: "p1" }])
    await orderService.cancel({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "apiToken" },
    })
    const [releasedAt] = mocks.releaseDiscount.mock.invocationCallOrder
    const [stockLockedAt] = mocks.lockForStock.mock.invocationCallOrder
    expect(releasedAt).toBeLessThan(stockLockedAt as number)
  })
})

describe("orderService — trigger events", () => {
  const detail = {
    id: "o1",
    number: 7,
    status: "pending",
    source: "webshop",
    total: 30,
    currency: "USD",
    discountCode: null,
    channel: "webchat",
    conversationId: "conv1",
    items: [
      {
        productId: "p1",
        variantId: null,
        name: "Shirt",
        categoryId: "cat1",
        quantity: 3,
        lineTotal: 30,
      },
    ],
  }

  test("a placed order emits newOrder and productOrdered for its contact", async () => {
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1", inboxId: "in1", channel: "webchat" },
    })
    mocks.findDetail.mockResolvedValue(detail)
    mocks.findProductsByIds.mockResolvedValue([
      { id: "p1", categoryId: "cat1", subcategoryId: "sub1" },
    ])
    await orderService.place(placeInput({ contact: { contactId: "c1" } }))
    // The sub-category too, as the cart events list it.
    const metadata = expect.objectContaining({
      orderId: "o1",
      orderNumber: 7,
      products: [
        expect.objectContaining({
          productId: "p1",
          categoryIds: ["cat1", "sub1"],
        }),
      ],
    })
    expect(mocks.emitOrderStatus).toHaveBeenCalledWith(
      "newOrder",
      "ws1",
      "c1",
      metadata,
      "ci1",
    )
    expect(mocks.emitProductOrdered).toHaveBeenCalledWith(
      "ws1",
      "c1",
      metadata,
      "ci1",
    )
  })

  test("a move emits the event of the new status only", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "accepted",
      paymentMethod: "cod",
      contactId: "c1",
    })
    mocks.transitionStatus.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "shipped",
      contactId: "c1",
      contactInboxId: null,
    })
    mocks.findDetail.mockResolvedValue({ ...detail, status: "shipped" })
    await orderService.ship({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "apiToken" },
    })
    expect(mocks.emitOrderStatus).toHaveBeenCalledWith(
      "orderShipped",
      "ws1",
      "c1",
      expect.objectContaining({ status: "shipped" }),
      undefined,
    )
    expect(mocks.emitProductOrdered).not.toHaveBeenCalled()
  })

  test("an order without a contact emits nothing", async () => {
    await orderService.place(placeInput())
    expect(mocks.emitOrderStatus).not.toHaveBeenCalled()
  })
})

describe("orderService — online payment", () => {
  const onlineSettings = () =>
    settings({ payments: { paymentMethods: ["cod", "stripe"] } })
  const withContact = () => {
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: {
        id: "conv1",
        contactInboxes: [{ id: "ci1", inboxId: "i1", channel: "messenger" }],
      },
      contactInbox: { id: "ci1", inboxId: "i1", channel: "messenger" },
    })
    return { contact: { contactId: "c1" } }
  }

  test("an online order waits for its money: unpaid, a 30-minute deadline, nothing announced", async () => {
    mocks.getFresh.mockResolvedValue(onlineSettings())
    const before = Date.now()
    await orderService.place(
      placeInput({ paymentMethod: "stripe", ...withContact() }),
    )

    const [values] = mocks.insertOrder.mock.calls[0] as [
      { paymentMethod: string; paymentStatus: string; paymentExpiresAt: Date },
    ]
    expect(values).toMatchObject({
      paymentMethod: "stripe",
      paymentStatus: "unpaid",
      paidAt: null,
    })
    expect(values.paymentExpiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 30 * 60_000,
    )
    expect(values.paymentExpiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 30 * 60_000,
    )
    expect(mocks.queueAdd).not.toHaveBeenCalled()
    expect(mocks.emitOrderStatus).not.toHaveBeenCalled()
    expect(mocks.createOutgoing).not.toHaveBeenCalled()
  })

  test("a method the store does not offer refuses the order before any stock moves", async () => {
    await expect(
      orderService.place(
        placeInput({ paymentMethod: "paypal", ...withContact() }),
      ),
    ).rejects.toMatchObject({ code: "paymentMethodUnavailable" })
    expect(mocks.lockForStock).not.toHaveBeenCalled()
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })

  test("an online order needs a contact to send the payment back to", async () => {
    mocks.getFresh.mockResolvedValue(onlineSettings())
    await expect(
      orderService.place(placeInput({ paymentMethod: "stripe" })),
    ).rejects.toMatchObject({ code: "orderPaymentContactRequired" })
  })

  test("cash on delivery typed in through the API still works when the store lists only online methods", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ payments: { paymentMethods: ["stripe"] } }),
    )
    await orderService.place(placeInput())
    expect(mocks.insertOrder).toHaveBeenCalledWith(
      expect.objectContaining({ paymentMethod: "cod", paymentExpiresAt: null }),
      tx,
    )
  })

  test("an online order cannot be accepted before it is paid, and no money moves", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "pending",
      paymentMethod: "stripe",
      paymentStatus: "unpaid",
    })
    await expect(
      orderService.accept({
        workspaceId: "ws1",
        orderId: "o1",
        actor: { type: "user", userId: "u1" },
      }),
    ).rejects.toMatchObject({ code: "orderAwaitingPayment" })
    expect(mocks.transitionStatus).not.toHaveBeenCalled()
  })

  test("cancelling a paid online order refunds it and says so", async () => {
    const current = {
      id: "o1",
      workspaceId: "ws1",
      status: "accepted",
      paymentMethod: "stripe",
      paymentStatus: "paid",
      paidAt: new Date("2026-10-25T08:00:00Z"),
      contactId: "c1",
      contactInboxId: "ci1",
      inboxId: "i1",
    }
    mocks.findOrder.mockResolvedValue(current)
    mocks.settleForCancel.mockResolvedValue({ refunded: true })
    mocks.transitionStatus.mockImplementation(
      async (input: { values: object }) => ({
        ...current,
        ...input.values,
        status: "cancelled",
      }),
    )
    mocks.listItems.mockResolvedValue([])
    mocks.lockForStock.mockResolvedValue([])
    mocks.findDetail.mockResolvedValue({ ...current, items: [] })
    mocks.findWorkspace.mockResolvedValue({ id: "ws1", language: "en" })
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1" },
    })

    await orderService.cancel({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "user", userId: "u1" },
    })

    // A member's cancel refunds a payment that lands meanwhile; only the
    // expiry scan keeps it.
    expect(mocks.settleForCancel).toHaveBeenCalledWith(current, tx, {
      keepLatePayment: false,
    })
    expect(mocks.transitionStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "cancelled",
        values: expect.objectContaining({
          paymentStatus: "refunded",
          paymentExpiresAt: null,
        }),
      }),
      tx,
    )
    expect(mocks.emitOrderStatus).toHaveBeenCalledWith(
      "orderRefunded",
      "ws1",
      "c1",
      expect.anything(),
      "ci1",
    )
    expect(mocks.createOutgoing).toHaveBeenCalledWith(
      expect.objectContaining({
        input: {
          text: expect.stringContaining("Your payment has been refunded."),
        },
      }),
    )
  })

  test("a refund that fails leaves the order as it was", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "pending",
      paymentMethod: "stripe",
      paymentStatus: "paid",
    })
    mocks.settleForCancel.mockRejectedValue(
      Object.assign(new Error("refund failed"), { code: "orderRefundFailed" }),
    )
    await expect(
      orderService.cancel({
        workspaceId: "ws1",
        orderId: "o1",
        actor: { type: "user", userId: "u1" },
      }),
    ).rejects.toMatchObject({ code: "orderRefundFailed" })
    expect(mocks.transitionStatus).not.toHaveBeenCalled()
    expect(mocks.releaseDiscount).not.toHaveBeenCalled()
  })

  test("a move the status does not allow never touches the money", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "concluded",
      paymentMethod: "stripe",
      paymentStatus: "paid",
    })
    await expect(
      orderService.cancel({
        workspaceId: "ws1",
        orderId: "o1",
        actor: { type: "user", userId: "u1" },
      }),
    ).rejects.toMatchObject({ code: "orderInvalidStatusTransition" })
    expect(mocks.settleForCancel).not.toHaveBeenCalled()
  })

  test("once paid, the order is announced: orderPaid, newOrder, the push and the checkout flow", async () => {
    mocks.getSettings.mockResolvedValue(
      settings({
        checkout: {
          checkoutMode: "flow",
          checkoutFlowId: "f1",
          orderConfirmationMode: "none",
        },
      }),
    )
    mocks.findDetail.mockResolvedValue({ id: "o1", items: [] })
    await orderService.afterPaid(
      {
        id: "o1",
        workspaceId: "ws1",
        source: "webshop",
        status: "pending",
        paymentMethod: "stripe",
        paymentStatus: "paid",
        contactId: "c1",
        contactInboxId: "ci1",
        conversationId: "conv1",
      } as never,
      [],
    )

    expect(mocks.emitOrderStatus.mock.calls.map(([event]) => event)).toEqual([
      "orderPaid",
      "newOrder",
    ])
    expect(mocks.emitProductOrdered).toHaveBeenCalledTimes(1)
    expect(mocks.queueAdd).toHaveBeenCalledWith(
      "notifyNewOrder",
      expect.anything(),
      { jobId: "new-order-o1" },
    )
    expect(mocks.integrationQueueAdd).toHaveBeenCalledWith(
      "sendFlow",
      {
        type: "sendFlow",
        data: { conversationId: "conv1", contactInboxId: "ci1", flowId: "f1" },
      },
      { jobId: "webshop-checkout-flow-o1" },
    )
  })

  test("a cash-on-delivery web shop order runs the checkout flow once placed", async () => {
    mocks.getSettings.mockResolvedValue(
      settings({
        checkout: {
          checkoutMode: "flow",
          checkoutFlowId: "f1",
          orderConfirmationMode: "none",
        },
      }),
    )
    mocks.findDetail.mockResolvedValue({ id: "o2", items: [] })
    await orderService.announcePlaced({
      id: "o2",
      workspaceId: "ws1",
      source: "webshop",
      status: "pending",
      paymentMethod: "cod",
      paymentStatus: "unpaid",
      contactId: "c1",
      contactInboxId: "ci1",
      conversationId: "conv1",
    } as never)

    expect(mocks.integrationQueueAdd).toHaveBeenCalledWith(
      "sendFlow",
      {
        type: "sendFlow",
        data: { conversationId: "conv1", contactInboxId: "ci1", flowId: "f1" },
      },
      { jobId: "webshop-checkout-flow-o2" },
    )
  })
})

describe("orderService — an online order never paid", () => {
  const unpaid = {
    id: "o1",
    workspaceId: "ws1",
    status: "pending",
    paymentMethod: "stripe",
    paymentStatus: "unpaid",
    paidAt: null,
    contactId: "c1",
    contactInboxId: "ci1",
    inboxId: "i1",
  }

  beforeEach(() => {
    mocks.findOrder.mockResolvedValue(unpaid)
    mocks.transitionStatus.mockImplementation(
      async (input: { values: object }) => ({
        ...unpaid,
        ...input.values,
        status: "cancelled",
      }),
    )
    mocks.listItems.mockResolvedValue([])
    mocks.lockForStock.mockResolvedValue([])
    mocks.findWorkspace.mockResolvedValue({ id: "ws1", language: "en" })
    mocks.resolveContactInboxForSend.mockResolvedValue({
      conversation: { id: "conv1" },
      contactInbox: { id: "ci1" },
    })
  })

  test("cancelling it fires nothing: it was never announced", async () => {
    await orderService.cancel({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "system" },
    })
    expect(mocks.emitOrderStatus).not.toHaveBeenCalled()
    expect(mocks.createOutgoing).not.toHaveBeenCalled()
  })

  test("its time running out tells the customer why it is gone", async () => {
    await orderService.transition({
      workspaceId: "ws1",
      orderId: "o1",
      to: "cancelled",
      actor: { type: "system" },
      reason: "paymentExpired",
    })
    // A page paid at the deadline keeps the order instead of being refunded.
    expect(mocks.settleForCancel).toHaveBeenCalledWith(expect.anything(), tx, {
      keepLatePayment: true,
    })
    expect(mocks.emitOrderStatus).not.toHaveBeenCalled()
    expect(mocks.createOutgoing).toHaveBeenCalledWith(
      expect.objectContaining({
        input: {
          text: expect.stringContaining(
            "We did not receive your payment in time",
          ),
        },
      }),
    )
    expect(mocks.transitionStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.objectContaining({
          cancelReason: "Payment not received in time.",
        }),
      }),
      tx,
    )
  })
})

describe("orderService — typed terms and quotes", () => {
  test("a typed discount larger than the goods is refused, even when delivery would cover it", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ payments: { serviceFeePercent: 10 } }),
    )
    await expect(
      orderService.place(
        placeInput({ source: "manual", shippingTotal: 50, discountAmount: 40 }),
      ),
    ).rejects.toMatchObject({ code: "orderDiscountTooLarge" })
    expect(mocks.insertOrder).not.toHaveBeenCalled()
  })

  test("a typed discount equal to the goods is allowed and leaves no negative fee", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ payments: { serviceFeePercent: 10 } }),
    )
    const quote = await orderService.quote({
      workspaceId: "ws1",
      items: [{ productId: "p1", quantity: 3 }],
      discountAmount: 30,
    })
    expect(quote.totals.serviceFeeTotal).toBe(0)
    expect(quote.totals.couponDiscount).toBe(30)
  })

  test("the quote prices with the typed delivery cost and discount, as place does", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({
        shipping: { shippingType: "delivery", deliveryCost: 9 },
        payments: { serviceFeePercent: 10 },
      }),
    )
    const quote = await orderService.quote({
      workspaceId: "ws1",
      items: [{ productId: "p1", quantity: 3, unitPrice: 1.99 }],
      shippingTotal: 5,
      discountAmount: 0.97,
    })
    expect(quote.totals).toMatchObject({
      subtotal: 5.97,
      couponDiscount: 0.97,
      serviceFeeTotal: 0.5,
      shippingTotal: 5,
      total: 10.5,
    })
  })
})

describe("orderService — order scope", () => {
  const contactsScope = (canViewEmailAndPhone: boolean) =>
    ({
      kind: "contacts",
      contactAccess: { restrictToAssignedUserId: "u1" },
      canViewEmailAndPhone,
    }) as const

  test("an order of a contact in scope is read with the phone hidden when the member may not see it", async () => {
    mocks.findDetail.mockResolvedValue({
      id: "o1",
      contactId: "c1",
      customerEmail: "a@example.com",
      customerPhone: "+84901234567",
    })
    const order = await orderService.getDetail({
      workspaceId: "ws1",
      orderId: "o1",
      scope: contactsScope(false),
    })
    expect(mocks.findContact).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "c1",
        accessScope: { restrictToAssignedUserId: "u1" },
      }),
    )
    expect(order).toMatchObject({ customerEmail: null, customerPhone: null })
  })

  test.each([
    ["a contact outside the scope", "c9", null],
    ["no contact", null, { id: "c1" }],
  ])("an order of %s is the 404 a missing order gets", async (_, contactId, contact) => {
    mocks.findOrder.mockResolvedValue({ id: "o1", contactId })
    mocks.findContact.mockResolvedValue(contact)
    await expect(
      orderService.markPaid({
        workspaceId: "ws1",
        orderId: "o1",
        scope: contactsScope(true),
      }),
    ).rejects.toMatchObject({ code: "notFound" })
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  test("a pending order is confirmed before it is marked paid", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      contactId: null,
      source: "manual",
      paymentMethod: "cod",
      paymentStatus: "unpaid",
      status: "pending",
    })
    await expect(
      orderService.markPaid({ workspaceId: "ws1", orderId: "o1" }),
    ).rejects.toMatchObject({ code: "orderNotConfirmed" })
    expect(mocks.markPaid).not.toHaveBeenCalled()
  })

  test("workspace-wide actions need every order", async () => {
    await expect(
      orderService.delete({
        workspaceId: "ws1",
        orderId: "o1",
        scope: contactsScope(true),
      }),
    ).rejects.toMatchObject({ code: "permissionRequired" })
    await expect(
      orderService.list({
        workspaceId: "ws1",
        page: 1,
        perPage: 10,
        scope: contactsScope(true),
      }),
    ).rejects.toMatchObject({ code: "permissionRequired" })
    expect(mocks.deleteOrder).not.toHaveBeenCalled()
  })

  test("the phone lookup tells nothing to a member who may not see phones", async () => {
    expect(
      await orderService.findLatestByPhone({
        workspaceId: "ws1",
        phone: "0901234567",
        scope: contactsScope(false),
      }),
    ).toBeNull()
  })
})

describe("orderService — ad attribution recount", () => {
  const recountOf = { workspaceId: "ws1", orderId: "o1" }

  test("a placed order is queued for a recount once it is committed", async () => {
    await orderService.place(placeInput())

    expect(mocks.enqueueRecount).toHaveBeenCalledExactlyOnceWith(recountOf)
    expect(mocks.transaction.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.enqueueRecount.mock.invocationCallOrder[0] ?? 0,
    )
  })

  test("a status move is queued for a recount", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "pending",
      paymentMethod: "cod",
    })
    mocks.transitionStatus.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "accepted",
      paymentMethod: "cod",
    })

    await orderService.accept({
      workspaceId: "ws1",
      orderId: "o1",
      actor: { type: "user", userId: "u1" },
    })

    expect(mocks.enqueueRecount).toHaveBeenCalledExactlyOnceWith(recountOf)
  })

  test("a refused move queues nothing", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "concluded",
      paymentMethod: "cod",
    })

    await expect(
      orderService.accept({
        workspaceId: "ws1",
        orderId: "o1",
        actor: { type: "user", userId: "u1" },
      }),
    ).rejects.toBeDefined()

    expect(mocks.enqueueRecount).not.toHaveBeenCalled()
  })

  test("a payment that comes in online is queued before the order is announced", async () => {
    mocks.findDetail.mockResolvedValue({ id: "o1", items: [] })

    await orderService.afterPaid(
      {
        id: "o1",
        workspaceId: "ws1",
        source: "webshop",
        status: "pending",
        paymentMethod: "stripe",
        paymentStatus: "paid",
        contactId: "c1",
        contactInboxId: "ci1",
        conversationId: "conv1",
      } as never,
      [],
    )

    expect(mocks.enqueueRecount).toHaveBeenCalledExactlyOnceWith(recountOf)
  })

  test("a manual payment is queued, though the status stays", async () => {
    const paid = {
      id: "o1",
      workspaceId: "ws1",
      contactId: null,
      source: "manual",
      status: "accepted",
      paymentMethod: "cod",
      paymentStatus: "paid",
    }
    mocks.findOrder.mockResolvedValue({ ...paid, paymentStatus: "unpaid" })
    mocks.markPaid.mockResolvedValue(paid)

    await orderService.markPaid({ workspaceId: "ws1", orderId: "o1" })

    expect(mocks.enqueueRecount).toHaveBeenCalledExactlyOnceWith(recountOf)
  })

  test("a deleted order is queued, so its fact is retracted", async () => {
    mocks.findOrder.mockResolvedValue({
      id: "o1",
      workspaceId: "ws1",
      status: "concluded",
      source: "manual",
    })

    await orderService.delete({ workspaceId: "ws1", orderId: "o1" })

    expect(mocks.enqueueRecount).toHaveBeenCalledExactlyOnceWith(recountOf)
  })

  test("an order that was not deleted queues nothing", async () => {
    mocks.findOrder.mockResolvedValue(undefined)

    await expect(
      orderService.delete({ workspaceId: "ws1", orderId: "o1" }),
    ).rejects.toBeDefined()

    expect(mocks.enqueueRecount).not.toHaveBeenCalled()
  })
})

describe("orderService.updateItems", () => {
  const unpaid = {
    id: "o1",
    workspaceId: "ws1",
    number: 7,
    source: "api",
    status: "pending",
    paymentStatus: "unpaid",
    paymentMethod: "bankTransfer",
    currency: "USD",
    shippingType: "delivery",
    shippingTotal: 5,
    couponDiscount: 7,
    discountCode: "SAVE",
    contactId: "c1",
    total: 28,
  }
  const edit = (overrides: Record<string, unknown> = {}) =>
    orderService.updateItems({
      workspaceId: "ws1",
      orderId: "o1",
      items: [{ productId: "p1", quantity: 2 }],
      actor: { type: "apiToken" },
      ...overrides,
    })

  beforeEach(() => {
    mocks.findOrder.mockResolvedValue(unpaid)
    mocks.listItems.mockResolvedValue([
      { productId: "p1", variantId: null, sku: "SKU-1", stockTaken: 3 },
    ])
    mocks.lockForStock.mockResolvedValue([
      {
        id: "p1",
        inventoryPolicy: "track",
        inventoryQuantity: 10,
        allowOutOfStockPurchase: false,
      },
    ])
    mocks.takeInventory.mockImplementation(
      async ({ quantity }: { quantity: number }) => quantity,
    )
    mocks.releaseDiscount.mockResolvedValue({ amount: 4 })
    mocks.resolveDiscount.mockResolvedValue({
      discountCode: { id: "d1", code: "SAVE", discountType: "fixedAmount" },
      amount: 4,
    })
  })

  test("swaps the stock and keeps the code, the typed discount and delivery", async () => {
    await edit()

    expect(mocks.restoreInventory).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "p1", quantity: 3 }),
      tx,
    )
    expect(mocks.takeInventory).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "p1", quantity: 2 }),
      tx,
    )
    // 20 of goods, 4 by the code and 3 typed in before, plus 5 delivery.
    expect(mocks.updateOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.objectContaining({
          discountCode: "SAVE",
          couponDiscount: 7,
          shippingTotal: 5,
          total: 18,
          packedAt: null,
        }),
      }),
      tx,
    )
    expect(mocks.releaseDiscount.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.lockForStock.mock.invocationCallOrder[0] as number,
    )
    expect(mocks.redeemDiscount).toHaveBeenCalled()
    expect(mocks.expireOpen).toHaveBeenCalledWith(unpaid, tx)
  })

  test("`null` removes the code and the typed discount", async () => {
    mocks.resolveDiscount.mockResolvedValue(null)

    await edit({ discountCode: null, discountAmount: null })

    expect(mocks.updateOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.objectContaining({
          discountCode: null,
          couponDiscount: 0,
          total: 25,
        }),
      }),
      tx,
    )
  })

  test("keeps the order's shipping type whatever the store offers now", async () => {
    mocks.getFresh.mockResolvedValue(
      settings({ shipping: { shippingType: "pickup" } }),
    )

    await edit()

    expect(mocks.updateOrder.mock.calls[0]?.[0].values.shippingTotal).toBe(5)
  })

  test("leaves payment pages open when the stock is not there", async () => {
    mocks.lockForStock.mockResolvedValue([
      {
        id: "p1",
        inventoryPolicy: "track",
        inventoryQuantity: 1,
        allowOutOfStockPurchase: false,
      },
    ])

    await expect(edit()).rejects.toMatchObject({ code: "orderOutOfStock" })

    expect(mocks.expireOpen).not.toHaveBeenCalled()
  })

  test.each([
    ["paid", { paymentStatus: "paid" }, "orderNotEditable"],
    ["shipped", { status: "shipped" }, "orderNotEditable"],
    ["mirrored", { source: "shopify" }, "externalStoreManaged"],
  ])("refuses a %s order", async (_name, overrides, code) => {
    mocks.findOrder.mockResolvedValue({ ...unpaid, ...overrides })

    await expect(edit()).rejects.toMatchObject({ code })

    expect(mocks.deleteItems).not.toHaveBeenCalled()
  })

  test("refuses while a parcel is booked", async () => {
    mocks.listShipments.mockResolvedValue([{ status: "created" }])

    await expect(edit()).rejects.toMatchObject({
      code: "orderFulfillmentRefused",
    })
  })
})

describe("orderService.updateCustomerDetails, confirming the address", () => {
  const address = {
    line1: "1 Main Road",
    line2: "สีลม",
    city: "บางรัก",
    state: "กรุงเทพมหานคร",
    zip: "10500",
    country: "TH",
  }
  const order = {
    id: "o1",
    source: "api",
    status: "pending",
    shippingType: null,
    customerName: "An",
    customerPhone: "0812345678",
    shippingAddress: address,
  }
  const save = (details: Record<string, unknown>) =>
    orderService.updateCustomerDetails({
      workspaceId: "ws1",
      orderId: "o1",
      confirmAddress: true,
      ...details,
    })
  const saved = () => mocks.updateOrder.mock.calls[0]?.[0].values

  test("a complete address is confirmed and the order is for delivery", async () => {
    mocks.findOrder.mockResolvedValue(order)

    await save({})

    expect(saved()).toEqual({
      addressConfirmedAt: expect.any(Date),
      shippingType: "delivery",
    })
  })

  test("a cleared name stops it counting as confirmed", async () => {
    mocks.findOrder.mockResolvedValue(order)

    await save({ customerName: null })

    expect(saved().addressConfirmedAt).toBeNull()
  })

  test("a name alone does not make an order a delivery", async () => {
    mocks.findOrder.mockResolvedValue({ ...order, shippingAddress: null })

    await save({ customerName: "Bo" })

    expect(saved()).toEqual({ customerName: "Bo", addressConfirmedAt: null })
  })

  test("a pickup order gets no address", async () => {
    mocks.findOrder.mockResolvedValue({ ...order, shippingType: "pickup" })

    await save({ shippingAddress: address })

    expect(saved()).toEqual({ shippingAddress: null })
  })
})

describe("corrections of an open order", () => {
  const actor = { type: "user" as const, userId: "u1" }
  const ref = { workspaceId: "ws1", orderId: "o1", actor }
  const order = {
    ...confirmedDetail,
    status: "shipped",
    source: "manual",
    paymentMethod: "cod",
    paymentStatus: "paid",
    paymentAccount: null,
    shippingType: "delivery",
    shippingAddress: null,
    contactId: null,
    conversationId: null,
    history: [],
  }
  const stored = (value: Record<string, unknown> = {}) => {
    mocks.findOrder.mockResolvedValue({ ...order, ...value })
    mocks.findDetail.mockResolvedValue({ ...order, ...value })
  }
  const written = () => mocks.updateOrder.mock.calls.at(-1)?.[0].values

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.transaction.mockImplementation((run: (client: unknown) => unknown) =>
      run(tx),
    )
    mocks.listShipments.mockResolvedValue([])
    stored()
  })

  test("undoing a payment makes the order unpaid and notes it", async () => {
    await orderService.undoPayment(ref)

    expect(written()).toEqual({ paymentStatus: "unpaid", paidAt: null })
    expect(mocks.insertHistory.mock.calls[0]?.[0]).toMatchObject({
      fromStatus: "shipped",
      toStatus: "shipped",
      note: "Payment undone",
    })
  })

  test.each([
    [{ paymentMethod: "stripe" }, "orderPaymentNotManual"],
    [{ paymentStatus: "unpaid" }, "orderCorrectionRefused"],
    [{ status: "concluded" }, "orderNotEditable"],
    [{ status: "cancelled" }, "orderNotEditable"],
  ])("undo is refused for %o", async (value, code) => {
    stored(value)

    await expect(orderService.undoPayment(ref)).rejects.toMatchObject({ code })
    expect(mocks.updateOrder).not.toHaveBeenCalled()
  })

  test("a shipped order goes back to accepted", async () => {
    await orderService.reopen(ref)

    expect(written()).toEqual({ status: "accepted", shippedAt: null })
  })

  test("only a shipped order goes back", async () => {
    stored({ status: "accepted" })

    await expect(orderService.reopen(ref)).rejects.toMatchObject({
      code: "orderInvalidStatusTransition",
    })
  })

  test("a booked parcel holds the order shipped and its payment method", async () => {
    mocks.listShipments.mockResolvedValue([{ status: "created" }])

    await expect(orderService.reopen(ref)).rejects.toMatchObject({
      code: "orderFulfillmentRefused",
    })
    stored({ status: "accepted", paymentStatus: "unpaid" })
    await expect(
      orderService.setPaymentMethod({ ...ref, paymentMethod: "cod" }),
    ).rejects.toMatchObject({ code: "orderFulfillmentRefused" })
    expect(mocks.updateOrder).not.toHaveBeenCalled()
  })

  test("a paid order keeps its payment method", async () => {
    await expect(
      orderService.setPaymentMethod({ ...ref, paymentMethod: "cod" }),
    ).rejects.toMatchObject({ code: "orderCorrectionRefused" })
  })

  test("switching to cash drops the bank account", async () => {
    stored({
      paymentStatus: "unpaid",
      paymentMethod: "bankTransfer",
      paymentAccount: {
        bankName: "GSB",
        accountName: "Shop",
        accountNumber: "0001112222",
      },
    })

    await orderService.setPaymentMethod({ ...ref, paymentMethod: "cod" })

    expect(written()).toEqual({ paymentMethod: "cod", paymentAccount: null })
  })

  test("switching to pickup is stored", async () => {
    stored({ status: "accepted" })

    await orderService.updateCustomerDetails({
      workspaceId: "ws1",
      orderId: "o1",
      shippingType: "pickup",
    })

    expect(written()).toEqual({ shippingType: "pickup" })
  })

  const markPaid = async (history: { note: string }[]) => {
    stored({ status: "accepted", contactId: "c1", history })
    mocks.markPaid.mockResolvedValue({
      ...order,
      status: "accepted",
      contactId: "c1",
    })
    stored({
      status: "accepted",
      paymentStatus: "unpaid",
      contactId: "c1",
      history,
    })
    await orderService.markPaid({ workspaceId: "ws1", orderId: "o1" })
  }

  test("paid the first time fires the order's triggers", async () => {
    await markPaid([])

    expect(mocks.emitOrderStatus).toHaveBeenCalled()
  })

  test("paid again after an undo does not fire them twice", async () => {
    await markPaid([{ note: "Payment undone" }])

    expect(mocks.emitOrderStatus).not.toHaveBeenCalled()
  })
})

describe("custom lines", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getFresh.mockResolvedValue(settings({}))
    mocks.findForOrder.mockResolvedValue([])
  })

  test("is priced as typed, with no product or stock", async () => {
    const quote = await orderService.quote({
      workspaceId: "ws1",
      items: [{ name: "Gift wrap", unitPrice: 20, quantity: 2 }],
    })

    expect(quote.lines).toMatchObject([
      { productId: null, name: "Gift wrap", unitPrice: 20, lineTotal: 40 },
    ])
    expect(quote.unavailable).toEqual([])
    expect(mocks.findForOrder.mock.calls[0]?.[0].productIds).toEqual([])
  })

  test("without a price is left out", async () => {
    const quote = await orderService.quote({
      workspaceId: "ws1",
      items: [{ name: "Gift wrap", quantity: 1 }],
    })

    expect(quote.lines).toEqual([])
    expect(quote.unavailable).toMatchObject([{ name: "Gift wrap" }])
  })
})
