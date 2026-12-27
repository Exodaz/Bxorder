import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

const fields = {
  bankName: z.string().trim().min(1).max(100).describe("Bank name."),
  accountNumber: z.string().trim().min(1).max(40).describe("Account number."),
  accountName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe("Name the account is held under."),
  promptPayId: z
    .string()
    .trim()
    .transform((value) => value.replaceAll("-", ""))
    // A 10-digit phone or a 13-digit tax id; other lengths point the QR elsewhere.
    .pipe(z.string().regex(/^(0\d{9}|\d{13})$/))
    .nullish()
    .describe(
      "Phone number or 13-digit tax id registered with PromptPay; bills in THB then show its QR.",
    ),
  isActive: z.boolean().optional().describe("Offered on new orders."),
  isDefault: z
    .boolean()
    .optional()
    .describe("Chosen first on new orders; one account at most."),
}

export const createPaymentAccountRequest = z.object(fields)
export type CreatePaymentAccountRequest = z.infer<
  typeof createPaymentAccountRequest
>

export const updatePaymentAccountRequest = z
  .object(fields)
  .partial()
  .extend({
    id: zodBigintAsString().describe(
      "Bank account id, from `paymentAccounts.list`.",
    ),
  })
export type UpdatePaymentAccountRequest = z.infer<
  typeof updatePaymentAccountRequest
>

export const paymentAccountIdRequest = z.object({
  id: zodBigintAsString().describe(
    "Bank account id, from `paymentAccounts.list`.",
  ),
})

export const paymentAccountResource = z.object({
  id: z.string(),
  bankName: z.string(),
  accountNumber: z.string(),
  accountName: z.string(),
  promptPayId: z.string().nullable(),
  isActive: z.boolean(),
  isDefault: z.boolean(),
})
export type PaymentAccountResource = z.infer<typeof paymentAccountResource>

export const listPaymentAccountsResponse = z.object({
  data: z.array(paymentAccountResource),
})
