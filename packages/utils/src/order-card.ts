import { z } from "zod"

/**
 * An order as cards a chat channel can draw, kept on the outgoing message as
 * `contentAttributes.orderCard`. A channel without cards sends the message's
 * text. Every amount and label is already written for the customer.
 */
export const orderCardButtonSchema = z.union([
  z.object({ label: z.string().min(1), url: z.string().url() }),
  z.object({ label: z.string().min(1), copy: z.string().min(1) }),
])

export const orderCardSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  /** The store's own words for this message, e.g. why an order was cancelled. */
  note: z.string().optional(),
  items: z
    .array(
      z.object({
        name: z.string().min(1),
        amount: z.string(),
        imageUrl: z.string().optional(),
      }),
    )
    .optional(),
  rows: z
    .array(
      z.object({
        label: z.string().min(1),
        value: z.string().min(1),
        strong: z.boolean().optional(),
      }),
    )
    .optional(),
  steps: z
    .array(z.object({ label: z.string().min(1), done: z.boolean() }))
    .optional(),
  buttons: z.array(orderCardButtonSchema).max(4).optional(),
})

export const orderCardsSchema = z.array(orderCardSchema).min(1).max(3)

export type OrderCard = z.infer<typeof orderCardSchema>
