import { describe, expect, test, vi } from "vitest"
import { splitOrderableItems } from "../src/order/service"
import { carryOverVariantFields } from "../src/product/service"
import {
  fetchStockroomStock,
  postStockroomOrderEvent,
  type StockroomRow,
} from "../src/stockroom/client"
import {
  commonSkuPrefix,
  isSuspiciouslySmall,
  sellableQuantity,
  toStockroomProducts,
} from "../src/stockroom/mappers"

const row = (overrides: Partial<StockroomRow> = {}): StockroomRow => ({
  sku: "A-RED-M",
  product: { id: "1", name: "Shirt", parentSku: "A" },
  color: "Red",
  size: "M",
  price: 100,
  available: 3,
  ...overrides,
})

const connection = { apiUrl: "https://stock.example/api/v1", apiKey: "k" }
const page = (data: StockroomRow[], nextCursor: string | null = null) =>
  Response.json({ data, nextCursor })

describe("toStockroomProducts", () => {
  test("groups SKUs into one product with colour and size options", () => {
    const [product, ...rest] = toStockroomProducts([
      row(),
      row({ sku: "A-BLUE-L", color: "Blue", size: "L", price: 90 }),
    ])

    expect(rest).toEqual([])
    expect(product).toMatchObject({ name: "Shirt", sku: "A", price: 90 })
    expect(product?.options.map((option) => option.values)).toEqual([
      ["Red", "Blue"],
      ["M", "L"],
    ])
  })

  test("keeps SKUs with the same or no attributes apart", () => {
    const [same] = toStockroomProducts([row(), row({ sku: "A-RED-M-2" })])
    const [none] = toStockroomProducts([row({ color: "-", size: null })])

    expect(same?.variants[1]?.combination.SKU).toBe("A-RED-M-2")
    expect(none?.variants[0]?.combination).toEqual({ SKU: "A-RED-M" })
  })

  test("prices a product from its priced variants only", () => {
    const [product] = toStockroomProducts([
      row({ price: 0 }),
      row({ sku: "B", size: "L", price: 50 }),
    ])

    expect(product?.price).toBe(50)
  })
})

describe("stock guards", () => {
  test("never goes below zero when more is spoken for than on hand", () => {
    expect(sellableQuantity(5, 2)).toBe(3)
    expect(sellableQuantity(1, 4)).toBe(0)
  })

  test("rejects an empty or halved list", () => {
    expect(isSuspiciouslySmall(0, 0)).toBe(true)
    expect(isSuspiciouslySmall(400, 978)).toBe(true)
    expect(isSuspiciouslySmall(970, 978)).toBe(false)
  })
})

describe("fetchStockroomStock", () => {
  test("follows the cursor to the last page", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(page([row()], "next"))
      .mockResolvedValueOnce(page([row({ sku: "B" })]))

    const rows = await fetchStockroomStock(connection, fetcher)

    expect(rows.map((item) => item.sku)).toEqual(["A-RED-M", "B"])
    expect(String(fetcher.mock.calls[1]?.[0])).toContain("cursor=next")
  })

  test("fails as a whole when a later page fails", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(page([row()], "next"))
      .mockResolvedValueOnce(new Response("no", { status: 500 }))

    await expect(fetchStockroomStock(connection, fetcher)).rejects.toThrow(
      "500",
    )
  })
})

describe("postStockroomOrderEvent", () => {
  const event = { orderId: "o1", status: "accepted" }

  test("sends the order under one key per state", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}"))

    await postStockroomOrderEvent(connection, event, fetcher)

    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("https://stock.example/api/v1/orders")
    expect(init.headers).toMatchObject({
      "Idempotency-Key": "chatbotx-o1-accepted",
    })
  })

  test("fails so the job is retried", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("", { status: 404 }))

    await expect(
      postStockroomOrderEvent(connection, event, fetcher),
    ).rejects.toThrow("404")
  })
})

describe("carryOverVariantFields", () => {
  const form = (color: string) => ({
    combination: { Color: color },
    price: 1,
    isEnabled: true,
  })

  test("starts a new colour empty when stock is kept per colour", () => {
    const [kept, added] = carryOverVariantFields(
      [form("Red"), form("Blue")],
      [{ combination: { Color: "Red" }, sku: "R", inventoryQuantity: 4 }],
    )

    expect(kept).toMatchObject({ sku: "R", inventoryQuantity: 4 })
    expect(added).toMatchObject({ inventoryQuantity: 0 })
  })

  test("leaves products with shared stock as they were", () => {
    const [added] = carryOverVariantFields(
      [form("Blue")],
      [{ combination: { Color: "Red" }, sku: null, inventoryQuantity: null }],
    )

    expect(added).toEqual(form("Blue"))
  })
})

describe("commonSkuPrefix", () => {
  test("takes the parts every SKU shares, never a whole one", () => {
    expect(commonSkuPrefix(["LGW-ALMA-RED", "LGW-ALMA-TAN"])).toBe("LGW-ALMA")
    expect(commonSkuPrefix(["LGW-ALMA-RED"])).toBe("LGW-ALMA")
    expect(commonSkuPrefix(["A-1", "B-1"])).toBeNull()
    expect(commonSkuPrefix(["SOLO"])).toBeNull()
    expect(commonSkuPrefix(["LGW-RED", "LGW-TAN"])).toBeNull()
  })
})

describe("carryOverVariantFields — SKU and CF code", () => {
  const kept = [
    {
      combination: { Color: "Red" },
      sku: "R",
      cfCode: "A01",
      inventoryQuantity: null,
    },
  ]
  const form = { combination: { Color: "Red" }, price: 1, isEnabled: true }

  test("keeps what a save leaves out and clears an emptied field", () => {
    expect(carryOverVariantFields([form], kept)[0]).toMatchObject({
      sku: "R",
      cfCode: "A01",
    })
    expect(
      carryOverVariantFields([{ ...form, sku: "", cfCode: "" }], kept)[0],
    ).toMatchObject({ sku: null, cfCode: "" })
  })

  test("never changes a warehouse SKU", () => {
    const [variant] = carryOverVariantFields([{ ...form, sku: "X" }], kept, {
      keepSku: true,
    })

    expect(variant?.sku).toBe("R")
  })
})

describe("guessed product SKUs", () => {
  const of = (id: string, sku: string) =>
    row({ sku, product: { id, name: id, parentSku: null } })

  test("are left empty when two products would share one", () => {
    const products = toStockroomProducts([
      of("1", "LGB-QUE-RED"),
      of("2", "LGB-QUE-TAN"),
      of("3", "LGB-ACE-RED"),
    ])

    expect(products.map((product) => product.sku)).toEqual([
      null,
      null,
      "LGB-ACE",
    ])
  })
})

describe("the shop's own changes", () => {
  const product = (stockroomLinks: { id: string }[]) =>
    new Map([
      [
        "1",
        {
          id: "1",
          name: "Bag",
          status: "active",
          source: "chatbotx",
          price: 0,
          discount: 0,
          taxes: 0,
          images: [],
          variants: [],
          vendor: null,
          stockroomLinks,
        },
      ],
    ]) as unknown as Parameters<typeof splitOrderableItems>[0]
  const item = { productId: "1", variantId: null, quantity: 1 }

  test("a warehouse product without a price needs an agreed one", () => {
    const linked = product([{ id: "9" }])

    expect(splitOrderableItems(linked, [item]).orderable).toHaveLength(0)
    expect(
      splitOrderableItems(linked, [{ ...item, unitPrice: 990 }]).orderable,
    ).toHaveLength(1)
    // A product of our own may be free.
    expect(splitOrderableItems(product([]), [item]).orderable).toHaveLength(1)
  })

  test("a stock adjustment survives the edit form's rewrite", () => {
    const [variant] = carryOverVariantFields(
      [{ combination: { Color: "Red" }, price: 1, isEnabled: true }],
      [
        {
          combination: { Color: "Red" },
          sku: "A",
          inventoryQuantity: 7,
          stockAdjustment: 2,
          stockAdjustmentNote: "found",
        },
      ],
    )

    expect(variant).toMatchObject({
      inventoryQuantity: 7,
      stockAdjustment: 2,
      stockAdjustmentNote: "found",
    })
  })
})
