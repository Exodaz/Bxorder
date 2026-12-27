import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  linked: vi.fn(async () => true),
  variants: vi.fn(),
  updateVariantStock: vi.fn(),
  updateStock: vi.fn(),
}))

vi.mock("@chatbotx.io/database/client", () => ({
  db: { transaction: (run: (tx: unknown) => unknown) => run({}) },
  eq: () => ({}),
}))
vi.mock("@chatbotx.io/database/repositories", () => ({
  stockroomRepository: { isLinkedProduct: mocks.linked },
  productRepository: {
    findByIds: async () => [{ source: "chatbotx" }],
    lockForStock: async () => [{ id: "1" }],
    listVariantStock: mocks.variants,
    updateVariantStock: mocks.updateVariantStock,
    updateStock: mocks.updateStock,
  },
}))
vi.mock("@chatbotx.io/redis", () => ({ invalidateCacheByTags: vi.fn() }))

const { productService } = await import("../src/product/service")

const variant = (id: string, quantity: number, stockAdjustment = 0) => ({
  id,
  isEnabled: false,
  inventoryQuantity: quantity,
  stockAdjustment,
})
const adjust = (input: { adjustment?: number; quantity?: number }) =>
  productService.adjustStock({
    workspaceId: "1",
    productId: "1",
    variantId: "a",
    ...input,
  })
const written = () => ({
  variant: mocks.updateVariantStock.mock.calls[0]?.[0].values.inventoryQuantity,
  total: mocks.updateStock.mock.calls[0]?.[0].inventoryQuantity,
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.linked.mockResolvedValue(true)
})

describe("adjustStock", () => {
  test("replaces the earlier adjustment and totals the product", async () => {
    mocks.variants.mockResolvedValue([variant("a", 5, 2), variant("b", 4)])

    await adjust({ adjustment: 6 })

    expect(written()).toEqual({ variant: 9, total: 13 })
  })

  test("clearing a reduction that hit zero invents no stock", async () => {
    mocks.variants.mockResolvedValue([variant("a", 0, -5)])

    await adjust({ adjustment: 0 })

    expect(written()).toEqual({ variant: 0, total: 0 })
  })

  test("a warehouse product takes no plain quantity", async () => {
    mocks.variants.mockResolvedValue([variant("a", 1)])

    await expect(adjust({ quantity: 3 })).rejects.toThrow("adjustment")
    expect(mocks.updateVariantStock).not.toHaveBeenCalled()
  })
})

describe("publish", () => {
  test("puts only the variants with stock on sale", async () => {
    vi.spyOn(productService, "update").mockResolvedValue()
    mocks.variants.mockResolvedValue([variant("a", 2), variant("b", 0)])

    await productService.publish({ workspaceId: "1", productId: "1" })

    expect(mocks.updateVariantStock).toHaveBeenCalledTimes(1)
    expect(mocks.updateVariantStock.mock.calls[0]?.[0]).toMatchObject({
      variantId: "a",
      values: { isEnabled: true },
    })
  })
})
