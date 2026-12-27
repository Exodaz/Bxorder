import { describe, expect, test, vi } from "vitest"
import { carryOverVariantFields } from "../src/product/service"
import {
  fetchStockroomStock,
  postStockroomOrderEvent,
  type StockroomRow,
} from "../src/stockroom/client"
import {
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
