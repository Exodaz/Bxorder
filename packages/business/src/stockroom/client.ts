import { z } from "zod"

const PAGE_SIZE = 1000
const MAX_PAGES = 100
const TIMEOUT_MS = 15_000
export const TRAILING_SLASHES = /\/+$/

export const stockroomRowSchema = z.object({
  sku: z.string().min(1),
  product: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    parentSku: z.string().nullish(),
  }),
  color: z.string().nullish(),
  size: z.string().nullish(),
  price: z.number().nullish(),
  available: z.number(),
})
export type StockroomRow = z.infer<typeof stockroomRowSchema>

const stockPageSchema = z.object({
  data: z.array(stockroomRowSchema),
  nextCursor: z.string().nullish(),
})

export type StockroomConnection = { apiUrl: string; apiKey: string }

/**
 * Every stock row, or an error: a partial list is never returned, so a failed
 * page cannot read as "these are sold out".
 */
export async function fetchStockroomStock(
  connection: StockroomConnection,
  fetcher: typeof fetch = fetch,
): Promise<StockroomRow[]> {
  const rows: StockroomRow[] = []
  let cursor: string | null = null
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL(
      `${connection.apiUrl.replace(TRAILING_SLASHES, "")}/stock`,
    )
    url.searchParams.set("limit", String(PAGE_SIZE))
    if (cursor) {
      url.searchParams.set("cursor", cursor)
    }
    const response = await fetcher(url, {
      headers: { Authorization: `Bearer ${connection.apiKey}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) {
      throw new Error(`Stockroom answered ${response.status}`)
    }
    const body = stockPageSchema.parse(await response.json())
    rows.push(...body.data)
    cursor = body.nextCursor ?? null
    if (!cursor) {
      return rows
    }
  }
  throw new Error("Stockroom returned too many pages")
}

/**
 * Tells Stockroom an order's state. The key is the same for every retry of one
 * state, so Stockroom can apply it once.
 */
export async function postStockroomOrderEvent(
  connection: StockroomConnection,
  event: { orderId: string; status: string },
  fetcher: typeof fetch = fetch,
) {
  const url = `${connection.apiUrl.replace(TRAILING_SLASHES, "")}/orders`
  const response = await fetcher(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${connection.apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `chatbotx-${event.orderId}-${event.status}`,
    },
    body: JSON.stringify({ source: "chatbotx", ...event }),
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(`Stockroom answered ${response.status}`)
  }
}
