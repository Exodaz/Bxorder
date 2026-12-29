import { z } from "zod"

export const activityCategories = z.enum([
  "order",
  "payment",
  "shipping",
  "stock",
  "cfLive",
  "message",
  "integration",
  "settings",
  "error",
])
export type ActivityCategory = z.infer<typeof activityCategories>

export const activityActorTypes = z.enum(["user", "customer", "system", "api"])
export type ActivityActorType = z.infer<typeof activityActorTypes>

/** What happened. The builder names each one in `activityLog.actions.<key>`. */
export const activityActions = z.enum([
  "orderPlaced",
  "orderStatusChanged",
  "orderItemsChanged",
  "orderDetailsChanged",
  "orderDeleted",
  "orderPaid",
  "orderPaymentUndone",
  "liveSaleOpened",
  "liveSaleClosed",
  "liveBillCreated",
  "liveBillMerged",
  "liveBillDrafted",
  "orderRefunded",
  "paymentMethodChanged",
  "slipAdded",
  "slipDeleted",
  "slipVerified",
  "bankAccountCreated",
  "bankAccountChanged",
  "bankAccountDeleted",
  "orderPacked",
  "trackingChanged",
  "trackingSent",
  "parcelBooked",
  "parcelCancelled",
  "productCreated",
  "productChanged",
  "productDeleted",
  "stockAdjusted",
  "stockSynced",
  "messageSent",
  "integrationConnected",
  "integrationDisconnected",
  "settingsChanged",
  "failed",
])
export type ActivityAction = z.infer<typeof activityActions>

/** Field by field, what it was and what it became. Never a secret. */
export type ActivityChanges = Record<
  string,
  { before?: unknown; after?: unknown }
>
