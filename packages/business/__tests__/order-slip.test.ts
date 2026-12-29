import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  findOrder: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  putObject: vi.fn(),
  getObject: vi.fn(),
  findMessage: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  orderRepository: { find: mocks.findOrder },
  orderPaymentSlipRepository: { list: mocks.list, create: mocks.create },
}))
vi.mock("@chatbotx.io/filesystem", () => ({
  uploader: { putObject: mocks.putObject, getObject: mocks.getObject },
}))
vi.mock("../src/message/service", () => ({
  messageService: { findWithAttachments: mocks.findMessage },
}))

vi.mock("../src/order/service", () => ({ orderService: {} }))
vi.mock("@chatbotx.io/redis", () => ({ distributedLock: {} }))
vi.mock("../src/keys", () => ({ keys: () => ({}) }))

const { orderSlipService, SLIP_MAX_BYTES } = await import(
  "../src/order-slip/service"
)

const PRIVATE_KEY = /^private\/1\/order-slips\/[0-9a-f]{32}\.jpg$/
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const order = {
  status: "pending",
  paymentStatus: "unpaid",
  paymentMethod: "bankTransfer",
  conversationId: "c1",
}
const readQr = async () => "qr-text"
const fitImage = async (bytes: Uint8Array) => bytes
const add = (bytes: Uint8Array = jpeg) =>
  orderSlipService.add({
    workspaceId: "1",
    orderId: "9",
    bytes,
    source: "bill",
    readQr,
    fitImage,
  })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.findOrder.mockResolvedValue(order)
  mocks.list.mockResolvedValue([])
  mocks.create.mockResolvedValue({ id: "5" })
})

describe("orderSlipService", () => {
  test("stores an image privately under an unguessable key", async () => {
    await add()

    const [key] = mocks.putObject.mock.calls[0] ?? []
    expect(key).toMatch(PRIVATE_KEY)
    expect(mocks.create.mock.calls[0]?.[0]).toMatchObject({
      objectKey: key,
      mimeType: "image/jpeg",
      qrData: "qr-text",
    })
  })

  test.each([
    ["not an image", new TextEncoder().encode("<svg onload=alert(1)>")],
    ["too large", new Uint8Array(SLIP_MAX_BYTES + 1)],
  ])("stores nothing for a file that is %s", async (_name, bytes) => {
    await expect(add(bytes)).rejects.toThrow("slip")
    expect(mocks.putObject).not.toHaveBeenCalled()
  })

  test.each([
    { ...order, paymentStatus: "paid" },
    { ...order, status: "cancelled" },
    { ...order, paymentMethod: "cod" },
  ])("refuses an order not waiting for a transfer", async (other) => {
    mocks.findOrder.mockResolvedValue(other)
    await expect(add()).rejects.toThrow("not waiting")
    expect(mocks.putObject).not.toHaveBeenCalled()
  })

  test("refuses an image from another conversation", async () => {
    mocks.findMessage.mockResolvedValue({
      conversationId: "other",
      attachments: [{ id: "a1", originPath: "public/x.jpg" }],
    })

    await expect(
      orderSlipService.addFromMessage({
        workspaceId: "1",
        orderId: "9",
        messageId: "m1",
        messageCreatedAt: new Date(),
        attachmentId: "a1",
        readQr,
        fitImage,
      }),
    ).rejects.toThrow("conversation")
    expect(mocks.getObject).not.toHaveBeenCalled()
  })
})
