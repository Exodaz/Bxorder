import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

export const markOrderPackedRequest = z.object({
  id: zodBigintAsString().describe("Order id, from `orders.list`."),
})

export const setOrderTrackingRequest = markOrderPackedRequest.extend({
  trackingCompany: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .describe("The carrier's name."),
  trackingNumber: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe("The parcel's tracking number."),
  trackingUrl: z
    .url({ protocol: /^https$/ })
    .max(500)
    .nullish()
    .describe("The carrier's https tracking page."),
  notify: z
    .boolean()
    .optional()
    .describe("Message the customer the number; true unless set false."),
})
