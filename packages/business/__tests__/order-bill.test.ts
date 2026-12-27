import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  update: vi.fn(),
  findByBillToken: vi.fn(),
  send: vi.fn(),
  sourceId: { current: null as string | null },
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  orderRepository: {
    find: mocks.find,
    update: mocks.update,
    findByBillToken: mocks.findByBillToken,
  },
}))
vi.mock("../src/conversation/service", () => ({
  conversationService: {
    resolveContactInboxForSend: async () => ({
      conversation: { sourceId: mocks.sourceId.current },
      contactInbox: {},
    }),
  },
}))
vi.mock("../src/message/service", () => ({
  messageService: { createOutgoing: mocks.send },
}))
vi.mock("../src/ecommerce-settings/service", () => ({
  ecommerceSettingsService: { get: async () => ({}) },
}))
vi.mock("../src/platform/settings", () => ({
  resolveWorkspaceAppUrl: async () => "https://shop.example",
}))

const { orderBillService } = await import("../src/order/bill")

const BILL_URL = /^https:\/\/shop\.example\/bill\/[0-9A-Za-z]{12}$/

const order = {
  workspaceId: "1",
  number: 7,
  status: "pending",
  contactId: "2",
  inboxId: "3",
  billToken: null,
  currency: "THB",
  total: 590,
  paymentStatus: "unpaid",
  paymentAccount: {
    bankName: "KBank",
    accountNumber: "123-4-56789-0",
    accountName: "Shop",
    promptPayId: null,
  },
}
const send = () => orderBillService.send({ workspaceId: "1", orderId: "9" })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.find.mockResolvedValue(order)
  mocks.sourceId.current = null
})

describe("orderBillService", () => {
  test("sends the amount, the account and a link with a fresh token", async () => {
    const { url } = await send()

    expect(url).toMatch(BILL_URL)
    const text = mocks.send.mock.calls[0]?.[0]?.input.text as string
    expect(text).toContain("#7")
    expect(text).toContain("590.00 THB")
    expect(text).toContain("123-4-56789-0")
    expect(text).toContain(url)
    // The token is stored before the customer can follow the link.
    expect(mocks.update.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.send.mock.invocationCallOrder[0] as number,
    )
  })

  test("sends nothing for a cancelled order or one without a customer", async () => {
    mocks.find.mockResolvedValue({ ...order, status: "cancelled" })
    await expect(send()).rejects.toThrow("cancelled")
    mocks.find.mockResolvedValue({ ...order, contactId: null })
    await expect(send()).rejects.toThrow("no customer")

    expect(mocks.send).not.toHaveBeenCalled()
  })

  test("keeps a refused bill visible in the Inbox", async () => {
    await send()

    expect(mocks.send.mock.calls[0]?.[0]?.sendFrom).toBe("inbox")
  })

  test("never posts a bill as a reply to a public comment", async () => {
    mocks.sourceId.current = "123_456"

    await expect(send()).rejects.toThrow("only commented")
    expect(mocks.update).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
  })

  test("still opens a link sent with the longer token", async () => {
    mocks.findByBillToken.mockResolvedValue(undefined)
    await orderBillService.findByToken("a".repeat(48))

    expect(mocks.findByBillToken).toHaveBeenCalledWith("a".repeat(48))
  })

  test("a malformed token reads nothing", async () => {
    expect(await orderBillService.findByToken("../etc")).toBeNull()
    expect(mocks.findByBillToken).not.toHaveBeenCalled()
  })
})
