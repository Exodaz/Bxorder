import { z } from "zod"

export const connectStockroomRequest = z.object({
  apiUrl: z
    .string()
    .trim()
    .url()
    .max(2048)
    .describe(
      "Base address of the Stockroom API, `https://` only, e.g. `https://stock.example.com/api/v1`.",
    ),
  apiKey: z
    .string()
    .trim()
    .min(1)
    .max(512)
    .describe("The Stockroom API key. Stored encrypted, never returned."),
  reservationHours: z.coerce
    .number()
    .int()
    .min(0)
    .max(720)
    .default(24)
    .describe(
      "Unpaid bank-transfer orders are cancelled after this many hours. `0` keeps them.",
    ),
  postEnabled: z
    .boolean()
    .default(false)
    .describe(
      "Sends each order state to Stockroom (`POST {apiUrl}/orders`). Leave off until Stockroom accepts it.",
    ),
})
export type ConnectStockroomRequest = z.input<typeof connectStockroomRequest>

export const stockroomStatusResource = z.object({
  connected: z.boolean(),
  apiUrl: z.string().nullable(),
  reservationHours: z.number().nullable(),
  postEnabled: z.boolean(),
  lastSyncedAt: z.date().nullable(),
  syncError: z.string().nullable(),
  skuCount: z.number(),
  stock: z.object({
    ready: z.number().describe("Units that can still be sold."),
    reserved: z.number().describe("Units in pending orders."),
    ordered: z.number().describe("Units in accepted orders."),
    sent: z.number().describe("Units in shipped or completed orders."),
  }),
})
export type StockroomStatus = z.infer<typeof stockroomStatusResource>

export const stockroomSyncResource = z.object({
  skuCount: z.number(),
  created: z.number().describe("Products added as drafts by this sync."),
})
