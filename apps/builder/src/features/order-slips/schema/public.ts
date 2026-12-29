import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

const orderId = zodBigintAsString().describe("Order id, from `orders.list`.")

export const listOrderSlipsRequest = z.object({ id: orderId })

export const orderSlipRequest = z.object({
  id: orderId,
  slipId: zodBigintAsString().describe("Slip id, from `orders.listSlips`."),
})

export const addOrderSlipRequest = z.object({
  id: orderId,
  messageId: zodBigintAsString().describe(
    "Message in the order's conversation that carries the image.",
  ),
  messageCreatedAt: z.coerce.date().describe("That message's `createdAt`."),
  attachmentId: zodBigintAsString().describe("The image attachment's id."),
})

export const uploadOrderSlipRequest = z.object({
  id: orderId,
  image: z
    .base64()
    .max(7_000_000)
    .describe("A JPEG, PNG or WebP image of at most 5 MB, as base64."),
})

export const listOrderSlipsResponse = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      source: z.enum(["bill", "chat", "page"]),
      createdAt: z.date(),
      hasQr: z.boolean(),
      duplicateOfOrderNumber: z
        .number()
        .nullable()
        .describe("Another order that was sent the same slip."),
      verification: z
        .object({
          state: z.enum(["verified", "notSlip", "notChecked"]),
          checkedAt: z.string(),
          errorCode: z.string().optional(),
          amount: z.number().optional(),
          transferredAt: z.string().optional(),
          transRef: z.string().optional(),
          receiverName: z.string().optional(),
          receiverMatch: z.enum(["match", "mismatch", "unknown"]).optional(),
          isDuplicate: z.boolean().optional(),
          problems: z
            .array(
              z.enum([
                "amount",
                "receiver",
                "receiverUnknown",
                "duplicate",
                "tooOld",
              ]),
            )
            .describe("Why a verified slip still needs a person to look."),
        })
        .nullable()
        .describe("Null when the slip was never sent to be verified."),
    }),
  ),
})

export type OrderSlipView = z.infer<
  typeof listOrderSlipsResponse
>["data"][number]

export const orderSlipImageResponse = z.object({
  mimeType: z.string(),
  base64: z.string(),
})
