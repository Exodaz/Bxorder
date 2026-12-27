import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  createVariants: vi.fn(),
  appendOptionValues: vi.fn(),
  createProduct: vi.fn(async () => "p2"),
}))

vi.mock("@chatbotx.io/database/client", () => ({
  db: { transaction: async (run: (tx: object) => unknown) => await run({}) },
}))
vi.mock("@chatbotx.io/database/repositories", () => ({
  ecommerceSettingsRepository: { find: async () => ({ currency: "THB" }) },
  productRepository: { lockForStock: async () => [] },
  stockroomRepository: {
    findIntegration: async () => ({
      apiUrl: "https://stock.example",
      encryptedAuth: {},
      skuCount: 1,
    }),
    updateIntegration: async () => undefined,
    listLinks: async () => [{ stockroomProductId: "1", productId: "p1" }],
    listVariants: async () => [{ id: "v1", sku: "A", combination: {} }],
    createProduct: mocks.createProduct,
    createVariants: mocks.createVariants,
    appendOptionValues: mocks.appendOptionValues,
    committedBySku: async () => new Map(),
    setStock: async () => undefined,
  },
}))
vi.mock("@chatbotx.io/encryption", () => ({
  encryptUtils: { decryptObject: async () => ({ apiKey: "k" }) },
}))
vi.mock("@chatbotx.io/redis", () => ({
  distributedLock: {
    runExclusive: async ({ fn }: { fn: () => unknown }) => await fn(),
  },
  invalidateCacheByTags: async () => undefined,
}))
vi.mock("@chatbotx.io/worker-config", () => ({}))
vi.mock("../src/net/ssrf-guard", () => ({
  checkSsrfSafety: async () => ({ unsafe: false }),
}))
vi.mock("../src/logger", () => ({ logger: { warn: vi.fn() } }))

const { stockroomService } = await import("../src/stockroom/service")

const row = (sku: string, color: string) => ({
  sku,
  product: { id: "1", name: "Shirt" },
  color,
  price: 100,
  available: 3,
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe("stockroomService.sync", () => {
  test("adds a new colour to an existing product switched off", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ data: [row("A", "Red"), row("B", "Blue")] }),
    )

    await stockroomService.sync("ws1")

    expect(mocks.createVariants).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: false,
        variants: [expect.objectContaining({ sku: "B" })],
      }),
      expect.anything(),
    )
    expect(mocks.appendOptionValues).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  test("brings in a new product only when it has stock", async () => {
    const newcomer = (id: string, available: number) => ({
      ...row(`N${id}`, "Red"),
      product: { id, name: "New" },
      available,
    })
    vi.stubGlobal("fetch", async () =>
      Response.json({ data: [newcomer("2", 0), newcomer("3", 1)] }),
    )

    await stockroomService.sync("ws1")

    expect(mocks.createProduct).toHaveBeenCalledTimes(1)
    expect(mocks.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ stockroomProductId: "3" }),
      expect.anything(),
    )
    vi.unstubAllGlobals()
  })

  test("reports a refused key in words", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 401 }))

    await expect(stockroomService.sync("ws1")).rejects.toMatchObject({
      message: "Stockroom answered 401",
      code: "stockroomError",
    })
    vi.unstubAllGlobals()
  })
})
