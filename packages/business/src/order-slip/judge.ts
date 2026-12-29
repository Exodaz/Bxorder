import type {
  OrderPaymentAccount,
  SlipVerification,
} from "@chatbotx.io/database/partials"
import { findThaiBank } from "@chatbotx.io/utils/thai-banks"
import type { ThunderSlip } from "./thunder"

/** Why a verified slip still needs a person. */
export const slipProblems = [
  "amount",
  "receiver",
  "receiverUnknown",
  "duplicate",
  "tooOld",
] as const
export type SlipProblem = (typeof slipProblems)[number]

/** A bank's clock and ours may differ by this much. */
const CLOCK_SLACK_MS = 5 * 60_000
/** Fewer visible digits than this prove nothing. */
const MIN_VISIBLE_DIGITS = 4

const NOT_ACCOUNT_CHARS = /[^0-9x]/g
const NOT_DIGITS = /\D/g
const DIGIT = /\d/

/** A masked number such as `xxx-x-x2752-x` against the full one. */
export const matchMasked = (
  masked: string | null,
  full: string | null,
): "match" | "mismatch" | "unknown" => {
  const shown = masked?.toLowerCase().replace(NOT_ACCOUNT_CHARS, "") ?? ""
  const digits = full?.replace(NOT_DIGITS, "") ?? ""
  if (!(shown && digits) || shown.length !== digits.length) {
    return "unknown"
  }
  let visible = 0
  for (let index = 0; index < shown.length; index += 1) {
    const char = shown[index] as string
    if (DIGIT.test(char)) {
      if (char !== digits[index]) {
        return "mismatch"
      }
      visible += 1
    }
  }
  return visible >= MIN_VISIBLE_DIGITS ? "match" : "unknown"
}

/** Whether the money went to the account the order asked for. */
export const matchReceiver = (
  slip: Pick<ThunderSlip, "receiverBank" | "receiverAccount" | "receiverProxy">,
  account: OrderPaymentAccount | null,
): "match" | "mismatch" | "unknown" => {
  if (!account) {
    return "unknown"
  }
  if (slip.receiverAccount) {
    const number = matchMasked(slip.receiverAccount, account.accountNumber)
    const expected = findThaiBank(account.bankName)?.code
    const actual = slip.receiverBank?.toLowerCase()
    if (number === "mismatch" || (expected && actual && expected !== actual)) {
      return "mismatch"
    }
    // Four digits of another bank's account could coincide.
    return number === "match" && expected && actual ? "match" : "unknown"
  }
  return matchMasked(slip.receiverProxy, account.promptPayId)
}

const satang = (amount: number) => Math.round(amount * 100)

export const problemsOf = (input: {
  verification: SlipVerification
  order: { total: string | number; createdAt: Date }
  /** Another order holds a slip with the same QR or transfer reference. */
  usedElsewhere: boolean
}): SlipProblem[] => {
  const { verification, order, usedElsewhere } = input
  if (verification.state !== "verified") {
    return []
  }
  const problems: SlipProblem[] = []
  if (satang(verification.amount ?? 0) !== satang(Number(order.total))) {
    problems.push("amount")
  }
  if (verification.receiverMatch === "mismatch") {
    problems.push("receiver")
  }
  if (!["match", "mismatch"].includes(verification.receiverMatch ?? "")) {
    problems.push("receiverUnknown")
  }
  if (verification.isDuplicate || usedElsewhere) {
    problems.push("duplicate")
  }
  const sent = Date.parse(verification.transferredAt ?? "")
  if (!(sent >= order.createdAt.getTime() - CLOCK_SLACK_MS)) {
    problems.push("tooOld")
  }
  return problems
}
