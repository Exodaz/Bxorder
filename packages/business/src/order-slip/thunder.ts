import { z } from "zod"

const URL = "https://api.thunder.in.th/v2/verify/bank"
const TIMEOUT_MS = 10_000
export const THUNDER_MAX_BYTES = 4 * 1024 * 1024

/**
 * The answers that say the image itself holds no slip; the rest can be retried.
 * `VALIDATION_ERROR` is what an image without a readable slip QR gets.
 */
const NOT_A_SLIP = new Set([
  "SLIP_NOT_FOUND",
  "INVALID_IMAGE_FORMAT",
  "VALIDATION_ERROR",
])

const text = z.string().nullish()
const maskedAccount = z.object({ account: text }).nullish()

const success = z.object({
  success: z.literal(true),
  data: z.object({
    isDuplicate: z.boolean().nullish(),
    amountInSlip: z.number().nullish(),
    rawSlip: z.object({
      payload: text,
      transRef: z.string(),
      date: z.string(),
      amount: z.object({ amount: z.number() }),
      receiver: z.object({
        bank: z.object({ short: text }).nullish(),
        account: z
          .object({
            name: z.object({ th: text, en: text }).nullish(),
            bank: maskedAccount,
            proxy: maskedAccount,
          })
          .nullish(),
      }),
    }),
  }),
})

export type ThunderSlip = {
  isDuplicate: boolean
  amount: number
  transferredAt: string
  transRef: string
  payload: string | null
  receiverBank: string | null
  receiverAccount: string | null
  receiverProxy: string | null
  receiverName: string | null
}

export type ThunderAnswer =
  | { state: "verified"; slip: ThunderSlip }
  | { state: "notSlip" | "notChecked"; errorCode: string }

const errorCodeOf = (body: unknown) => {
  const parsed = z
    .object({ error: z.object({ code: z.string() }) })
    .safeParse(body)
  return parsed.success ? parsed.data.error.code.slice(0, 60) : undefined
}

/** Asks Thunder what a slip image says. Never throws. */
export const askThunder = async (input: {
  apiKey: string
  bytes: Uint8Array
  mimeType: string
  fetcher?: typeof fetch
}): Promise<ThunderAnswer> => {
  const form = new FormData()
  form.append(
    "image",
    new Blob([new Uint8Array(input.bytes)], { type: input.mimeType }),
    "slip",
  )
  form.append("checkDuplicate", "true")
  try {
    const response = await (input.fetcher ?? fetch)(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${input.apiKey}` },
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const body: unknown = await response.json().catch(() => null)
    const parsed = success.safeParse(body)
    if (!(response.ok && parsed.success)) {
      const errorCode = errorCodeOf(body) ?? `HTTP_${response.status}`
      return {
        state: NOT_A_SLIP.has(errorCode) ? "notSlip" : "notChecked",
        errorCode,
      }
    }
    const { data } = parsed.data
    const { receiver } = data.rawSlip
    return {
      state: "verified",
      slip: {
        isDuplicate: data.isDuplicate === true,
        amount: data.amountInSlip ?? data.rawSlip.amount.amount,
        transferredAt: data.rawSlip.date,
        transRef: data.rawSlip.transRef,
        payload: data.rawSlip.payload ?? null,
        receiverBank: receiver.bank?.short ?? null,
        receiverAccount: receiver.account?.bank?.account ?? null,
        receiverProxy: receiver.account?.proxy?.account ?? null,
        receiverName:
          receiver.account?.name?.th ?? receiver.account?.name?.en ?? null,
      },
    }
  } catch {
    return { state: "notChecked", errorCode: "UNREACHABLE" }
  }
}
