import { PDFDocument } from "pdf-lib"
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  order: vi.fn(),
  integration: vi.fn(),
  list: vi.fn(),
  insert: vi.fn(),
  updateShipment: vi.fn(),
  deleteShipment: vi.fn(),
  announce: vi.fn(),
  transition: vi.fn(),
  findOrder: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  ishipRepository: {
    findIntegration: mocks.integration,
    listShipments: mocks.list,
    insertShipment: mocks.insert,
    updateShipment: mocks.updateShipment,
    deleteShipment: mocks.deleteShipment,
  },
  orderRepository: { find: mocks.findOrder, update: vi.fn() },
}))
vi.mock("@chatbotx.io/encryption", () => ({
  encryptUtils: { decryptObject: async () => ({ accessToken: "t" }) },
}))
vi.mock("../src/order/service", () => ({
  orderService: { getDetail: mocks.order, transition: mocks.transition },
}))
vi.mock("../src/order/fulfillment", () => ({
  orderFulfillmentService: { announceTracking: mocks.announce },
}))

const { ishipService } = await import("../src/iship/service")
const { assertNoBookedParcel } = await import("../src/iship/guard")

const order = {
  number: 7,
  status: "pending",
  paymentStatus: "paid",
  paymentMethod: "bankTransfer",
  shippingType: "delivery",
  addressConfirmedAt: new Date(),
  packedAt: null,
  currency: "THB",
  total: 590,
  customerName: "A",
  customerPhone: "0812345678",
  shippingAddress: {
    line1: "99/1",
    line2: "คลองตัน",
    city: "คลองเตย",
    state: "กรุงเทพมหานคร",
    zip: "10110",
  },
  items: [{ name: "Tote", variantLabel: "Gray", quantity: 1, unitPrice: 590 }],
}
const row = {
  senderName: "Shop",
  senderPhone: "0800000000",
  senderAddress: "1",
  senderSubdistrict: "ประเวศ",
  senderDistrict: "ประเวศ",
  senderProvince: "กรุงเทพมหานคร",
  senderZip: "10250",
  courierCode: "FlashLive",
  categoryId: 7,
  weightGrams: 500,
  widthCm: 1,
  lengthCm: 1,
  heightCm: 1,
  encryptedAuth: {},
}

const answer = (body: unknown, status = 200) =>
  Response.json(body as object, { status })
const couriers = { data: [{ code: "FlashLive", name: "Flash" }] }
const booked: Record<string, unknown>[] = []
const iship = (create: () => Response | Promise<Response>) =>
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.endsWith("/api/courier_code")) {
      return answer(couriers)
    }
    booked.push(JSON.parse(String(init?.body)))
    return await create()
  })

const create = () =>
  ishipService.createParcel({ workspaceId: "1", orderId: "9" })

beforeEach(() => {
  vi.clearAllMocks()
  booked.length = 0
  mocks.order.mockResolvedValue(order)
  mocks.integration.mockResolvedValue(row)
  mocks.list.mockResolvedValue([])
  mocks.insert.mockImplementation(async (values) => ({ id: "5", ...values }))
})

describe("ishipService.createParcel", () => {
  test("books the parcel and tells the customer the number", async () => {
    iship(() => answer({ data: { tracking_number: "TH1", ref: "R1" } }))

    await create()

    expect(booked[0]).toMatchObject({
      custom_order_id: "cbx-9-5",
      dst_district: "คลองตัน",
      dst_amphure: "คลองเตย",
      dst_province: "กรุงเทพ",
      cod_amount: 0,
      weight: 0.5,
    })
    expect(mocks.announce).toHaveBeenCalledWith(
      expect.objectContaining({ trackingNumber: "TH1" }),
    )
  })

  test("collects the total on an unpaid cash on delivery order", async () => {
    mocks.order.mockResolvedValue({
      ...order,
      status: "accepted",
      paymentMethod: "cod",
      paymentStatus: "unpaid",
    })
    iship(() => answer({ data: { tracking_number: "TH1" } }))

    await create()

    expect(booked[0]?.cod_amount).toBe(590)
  })

  test("forgets a booking iShip refused", async () => {
    iship(() => answer({ status: false, message: "no credit" }))

    await expect(create()).rejects.toThrow("no credit")
    expect(mocks.deleteShipment).toHaveBeenCalled()
  })

  test("keeps a booking whose answer was lost, so none is booked twice", async () => {
    iship(() => answer({}, 502))

    await create()

    expect(mocks.deleteShipment).not.toHaveBeenCalled()
    expect(mocks.updateShipment).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.objectContaining({ status: "unknown" }),
      }),
    )
  })

  test("keeps a success answer that lacks a tracking number", async () => {
    iship(() => answer({ status: true, code: "0000", data: {} }))

    await create()

    expect(mocks.deleteShipment).not.toHaveBeenCalled()
  })

  test("books nothing for an unpaid, foreign or half-addressed order", async () => {
    iship(() => answer({}))
    for (const [change, reason] of [
      [{ paymentStatus: "unpaid" }, "paid"],
      [{ currency: "USD" }, "baht"],
      [{ shippingAddress: { line1: "1" } }, "missing"],
    ] as const) {
      mocks.order.mockResolvedValue({ ...order, ...change })
      await expect(create()).rejects.toThrow(reason)
    }
    expect(mocks.insert).not.toHaveBeenCalled()
  })

  test("books nothing while the order already has a parcel", async () => {
    iship(() => answer({}))
    mocks.insert.mockResolvedValue(undefined)

    await expect(create()).rejects.toThrow("already")
    expect(booked).toHaveLength(0)
  })
})

describe("parcel status", () => {
  test("a collected parcel marks the order sent", async () => {
    mocks.list.mockResolvedValue([
      {
        id: "5",
        status: "created",
        trackingNumber: "TH1",
        createdAt: new Date("2026-01-01"),
      },
    ])
    mocks.findOrder.mockResolvedValue({ status: "accepted" })
    vi.stubGlobal("fetch", async () =>
      answer({ data: { trace_routes: [{ status: "picked_up" }] } }),
    )

    await ishipService.refreshParcel({ workspaceId: "1", orderId: "9" })

    expect(mocks.transition).toHaveBeenCalledWith(
      expect.objectContaining({ to: "shipped" }),
    )
  })

  test("a booked parcel blocks cancelling its order", async () => {
    mocks.list.mockResolvedValue([{ status: "created" }])

    await expect(
      assertNoBookedParcel({ workspaceId: "1", orderId: "9" }),
    ).rejects.toThrow("parcel first")
  })
})

const ref = { workspaceId: "1", orderId: "9" }
const parcel = (values: object) => ({
  id: "5",
  orderId: "9",
  courierCode: "FlashLive",
  status: "created",
  trackingNumber: "TH1",
  refCode: null,
  createdAt: new Date("2026-01-01"),
  ...values,
})

describe("cancelling a parcel", () => {
  const calls: string[] = []
  const answers = (rows: object[]) =>
    vi.stubGlobal("fetch", (url: string) => {
      calls.push(new URL(url).pathname)
      return Promise.resolve(
        url.includes("query_orders")
          ? answer({ data: rows })
          : answer({ status: 1 }),
      )
    })
  beforeEach(() => {
    calls.length = 0
    mocks.list.mockResolvedValue([parcel({})])
  })

  test("finds the reference at iShip before cancelling", async () => {
    answers([{ custom_order_id: "cbx-9-5", ref_code: "R1", track_no: "TH1" }])

    await ishipService.cancelParcel(ref)

    expect(calls).toContain("/api/cancel_order")
  })

  test("is not forgotten unless a member says they checked iShip", async () => {
    answers([])
    await expect(ishipService.cancelParcel(ref)).rejects.toThrow("checked")
    expect(mocks.updateShipment).not.toHaveBeenCalled()

    await ishipService.cancelParcel({ ...ref, forget: true })
    expect(mocks.updateShipment).toHaveBeenCalled()
  })
})

describe("scans that are not a collection", () => {
  for (const status of ["no_courier", "payment_success", "cannot_pickup"]) {
    test(`${status} does not mark the order sent`, async () => {
      mocks.list.mockResolvedValue([parcel({})])
      mocks.findOrder.mockResolvedValue({ status: "accepted" })
      vi.stubGlobal("fetch", async () =>
        answer({ data: { trace_routes: [{ status }] } }),
      )

      await ishipService.refreshParcel(ref)

      expect(mocks.transition).not.toHaveBeenCalled()
    })
  }

  test("a problem parcel is still checked and can recover", async () => {
    mocks.list.mockResolvedValue([parcel({ status: "problem" })])
    mocks.findOrder.mockResolvedValue({ status: "accepted" })
    vi.stubGlobal("fetch", async () =>
      answer({ data: { trace_routes: [{ status: "in_transit" }] } }),
    )

    await ishipService.refreshParcel(ref)

    expect(mocks.transition).toHaveBeenCalled()
  })
})

describe("ishipService.labels", () => {
  const shipmentOf = (orderId: string) => ({
    id: `s${orderId}`,
    status: "created",
    trackingNumber: `TH${orderId}`,
  })
  const pdf = async () => {
    const document = await PDFDocument.create()
    document.addPage([298, 420])
    return await document.save()
  }
  const print = (orderIds: string[]) =>
    ishipService.labels({ workspaceId: "1", orderIds })
  const printedIds = () =>
    mocks.updateShipment.mock.calls
      .filter(([call]) => call.values.labelPrintedAt)
      .map(([call]) => call.id)

  beforeEach(() => {
    mocks.list.mockImplementation(async ({ orderId }) =>
      orderId === "3" ? [] : [shipmentOf(orderId)],
    )
  })

  test("merges the labels and marks only those printed", async () => {
    const file = await pdf()
    vi.stubGlobal("fetch", async () => new Response(file.slice()))

    const result = await print(["1", "2", "3"])

    expect((await PDFDocument.load(result.bytes)).getPageCount()).toBe(2)
    expect(result.skipped).toEqual(["3"])
    expect(printedIds()).toEqual(["s1", "s2"])
  })

  test("hands one label on exactly as iShip made it", async () => {
    const raw = new TextEncoder().encode("%PDF-not-parsed")
    vi.stubGlobal("fetch", async () => new Response(raw.slice()))

    const result = await print(["1"])

    expect(result.bytes).toEqual(raw)
  })

  test("says what iShip said when nothing could be printed", async () => {
    vi.stubGlobal("fetch", async () => answer({ message: "expired" }, 401))

    await expect(print(["1"])).rejects.not.toThrow("None of these orders")
    expect(printedIds()).toEqual([])
  })
})
