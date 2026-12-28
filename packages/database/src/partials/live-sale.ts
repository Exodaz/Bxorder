export const liveSaleStatuses = ["open", "closed"] as const
export type LiveSaleStatus = (typeof liveSaleStatuses)[number]

export const liveSalePaymentMethods = ["cod", "bankTransfer"] as const
export type LiveSalePaymentMethod = (typeof liveSalePaymentMethods)[number]

/**
 * What became of a comment during a sale. `new` is not handled yet;
 * `unmatched` names no code; `pending` matched while auto capture was off;
 * `draft` could not be billed (sold out, no price); `waitingMerge` wants a
 * member's yes to join the customer's open bill.
 */
export const liveCommentStates = [
  "new",
  "unmatched",
  "pending",
  "draft",
  "waitingMerge",
  "ordered",
  "dismissed",
] as const
export type LiveCommentState = (typeof liveCommentStates)[number]
