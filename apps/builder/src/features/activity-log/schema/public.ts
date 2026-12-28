import {
  activityActorTypes,
  activityCategories,
} from "@chatbotx.io/database/partials"
import { z } from "zod"

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("A day as YYYY-MM-DD, in the workspace's time zone.")

export const activityLogFilterRequest = z.object({
  category: activityCategories.optional().describe("Only this kind of entry."),
  actorType: activityActorTypes
    .optional()
    .describe("Only what this kind of actor did."),
  orderNumber: z.coerce
    .number()
    .int()
    .positive()
    .max(2_147_483_647)
    .optional()
    .describe("The bill number, as shown on the order."),
  from: day.optional(),
  to: day.optional(),
})
export type ActivityLogFilterRequest = z.infer<typeof activityLogFilterRequest>

export const listActivityLogsRequest = activityLogFilterRequest.extend({
  page: z.coerce.number().int().min(1).default(1).describe("Page, from 1."),
  perPage: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(50)
    .describe("Entries per page, at most 100."),
})

export const activityLogResource = z.object({
  id: z.string(),
  createdAt: z.date(),
  category: activityCategories,
  action: z.string(),
  actorType: activityActorTypes,
  actorName: z.string().nullable(),
  orderId: z.string().nullable(),
  orderNumber: z.number().nullable(),
  productId: z.string().nullable(),
  subject: z.string().nullable(),
  changes: z
    .record(
      z.string(),
      z.object({
        before: z.unknown().optional(),
        after: z.unknown().optional(),
      }),
    )
    .nullable(),
  success: z.boolean(),
  message: z.string().nullable(),
})

export const listActivityLogsResponse = z.object({
  data: z.array(activityLogResource),
  total: z.number().int(),
  pageCount: z.number().int(),
})

export const exportActivityLogsResponse = z.object({
  csv: z.string().describe("The entries as CSV, header row first."),
  rowCount: z.number().int(),
  truncated: z.boolean().describe("True when the 10,000 row cap was reached."),
})
