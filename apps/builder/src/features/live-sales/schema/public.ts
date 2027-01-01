import {
  liveCommentStates,
  liveSalePaymentMethods,
  liveSaleStatuses,
} from "@chatbotx.io/database/partials"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

const saleId = zodBigintAsString().describe(
  "Live sale id, from `liveSales.list`.",
)
const commentId = zodBigintAsString().describe(
  "Comment id, from `liveSales.get`.",
)

const terms = {
  useSkuCodes: z
    .boolean()
    .describe(
      "Every active product's SKU is also a code, at the product's price. Items put on the sale win.",
    ),
  title: z.string().trim().min(1).max(200).describe("Name of the sale."),
  channelPostId: zodBigintAsString()
    .nullable()
    .describe(
      "The post (live, or a Facebook video or reel), from `liveSales.listBroadcasts`. Comments are read only when one is set.",
    ),
  autoCapture: z
    .boolean()
    .describe("Bill matching comments at once. Off: they wait for a member."),
  paymentMethod: z
    .enum(liveSalePaymentMethods)
    .describe("How every bill of this sale is paid."),
  paymentAccountId: zodBigintAsString()
    .nullable()
    .describe(
      "Receiving account of a `bankTransfer` sale, from `paymentAccounts.list`; the default one when null.",
    ),
  shippingTotal: z
    .number()
    .min(0)
    .describe("Delivery charged on each new bill."),
}

export const liveSaleIdRequest = z.object({ id: saleId })

export const createLiveSaleRequest = z.object({
  title: terms.title,
  paymentMethod: terms.paymentMethod,
  channelPostId: terms.channelPostId.optional(),
  autoCapture: terms.autoCapture.optional(),
  useSkuCodes: terms.useSkuCodes.optional(),
  paymentAccountId: terms.paymentAccountId.optional(),
  shippingTotal: terms.shippingTotal.optional(),
})

export const updateLiveSaleRequest = createLiveSaleRequest.partial().extend({
  id: saleId,
  status: z
    .enum(liveSaleStatuses)
    .optional()
    .describe("`closed` stops reading comments."),
})

export const addLiveSaleItemRequest = z.object({
  id: saleId,
  productId: zodBigintAsString().describe("From `products.list`."),
  variantId: zodBigintAsString()
    .nullable()
    .optional()
    .describe("Required when the product has variants."),
  code: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .describe("What customers type, e.g. `A1`. Not case sensitive."),
  price: z.number().positive().describe("Unit price in this sale."),
})

export const removeLiveSaleItemRequest = z.object({
  id: saleId,
  itemId: zodBigintAsString().describe("Item id, from `liveSales.get`."),
})

export const assignLiveCommentRequest = z
  .object({
    commentId,
    itemId: zodBigintAsString()
      .optional()
      .describe("Item id, from `liveSales.get`. Give this or `code`."),
    code: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .optional()
      .describe(
        "A code as a customer types it, e.g. `A1 2`, or a SKU when the sale uses SKU codes.",
      ),
    quantity: z.number().int().min(1).max(999).optional().describe("Units."),
  })
  .refine((value) => Boolean(value.itemId) !== Boolean(value.code), {
    message: "Give either `itemId` or `code`.",
    path: ["code"],
  })

export const pullLiveCommentsResponse = z.object({
  queued: z.number().describe("Comments queued to be read."),
})

export const resolveLiveCommentRequest = z.object({
  commentId,
  decision: z
    .enum(["merge", "separate", "dismiss"])
    .describe(
      "For a comment waiting to be merged: add it to the open bill, bill it alone, or drop it.",
    ),
})

export const liveSaleResource = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(liveSaleStatuses),
  channelPostId: z.string().nullable(),
  autoCapture: z.boolean(),
  useSkuCodes: z.boolean(),
  paymentMethod: z.enum(liveSalePaymentMethods),
  paymentAccountId: z.string().nullable(),
  shippingTotal: z.number(),
  createdAt: z.date(),
  closedAt: z.date().nullable(),
})

export const listLiveSalesResponse = z.object({
  data: z.array(liveSaleResource),
})

export const listLiveBroadcastsResponse = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      channel: z.string(),
      contentType: z.string().nullable(),
      caption: z.string().nullable(),
      liveStatus: z.string().nullable(),
      publishedAt: z.date().nullable(),
    }),
  ),
})

export const liveSaleBoardResource = z.object({
  sale: liveSaleResource,
  items: z.array(
    z.object({
      id: z.string(),
      productId: z.string(),
      variantId: z.string().nullable(),
      code: z.string(),
      price: z.number(),
      name: z.string(),
      variantLabel: z.string().nullable(),
      imageUrl: z.string().nullable(),
      stock: z.number().nullable(),
      reserved: z.number(),
      available: z.number().nullable(),
    }),
  ),
  comments: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      state: z.enum(liveCommentStates),
      itemId: z.string().nullable(),
      quantity: z.number().nullable(),
      orderId: z.string().nullable(),
      orderNumber: z.number().nullable(),
      reason: z.string().nullable(),
      sendError: z.string().nullable(),
      createdAt: z.date(),
      customerName: z.string().nullable(),
    }),
  ),
  summary: z.object({
    paidBills: z.number(),
    unpaidBills: z.number(),
    sales: z.number(),
  }),
})
export type LiveSaleBoard = z.infer<typeof liveSaleBoardResource>
export type LiveSaleResource = z.infer<typeof liveSaleResource>
