import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

const ids = z
  .array(zodBigintAsString())
  .min(1)
  .max(100)
  .describe("Order ids, up to 100 (`orders.list`).")

export const bulkOrderStatusRequest = z.object({
  ids,
  to: z
    .enum(["accept", "pack", "ship", "conclude", "cancel"])
    .describe("The move to make on every order."),
})

export const bulkOrderRequest = z.object({ ids })

export const bulkOrderResponse = z.object({
  results: z.array(
    z.object({
      orderId: z.string(),
      number: z.number().nullable(),
      ok: z.boolean(),
      message: z.string().nullable().describe("Why it was left as it was."),
    }),
  ),
})

export const bulkLabelsResponse = z.object({
  fileName: z.string(),
  base64: z.string().describe("The A6 labels as one PDF."),
  skipped: z
    .array(z.string())
    .describe("Ids of the orders that had no label to print."),
})
