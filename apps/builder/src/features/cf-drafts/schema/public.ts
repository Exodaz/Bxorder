import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

export const listCfDraftsRequest = z.object({
  contactId: zodBigintAsString().describe("Contact id, from `contacts.list`."),
})

export const cfDraftIdRequest = z.object({
  id: zodBigintAsString().describe("CF request id, from `cfDrafts.list`."),
})

export const listCfDraftsResponse = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      quantity: z.number(),
      productId: z.string(),
      variantId: z.string().nullable(),
      productName: z.string(),
      createdAt: z.date(),
    }),
  ),
})
