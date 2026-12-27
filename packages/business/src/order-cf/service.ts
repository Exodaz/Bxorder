import {
  cfDraftRepository,
  productRepository,
} from "@chatbotx.io/database/repositories"
import { notFoundException } from "../errors"

export type CfRequest = { code: string; quantity: number }

const MAX_CODES_PER_MESSAGE = 10
/** A message that asks for goods starts with CF. */
const CF_MESSAGE = /^\s*cf/i
/** `CF A1`, `cf a1 x2`, `CF: A1 จำนวน 2`, also several in one message. */
const CF_PATTERN =
  /cf\s*[:+]?\s*([\p{L}\p{M}\p{N}_-]{1,40})(?:\s*(?:x|\*|=|จำนวน)\s*(\d{1,3})|\s+(\d{1,3})(?![\p{L}\p{N}]))?/giu

export const parseCfRequests = (text: string): CfRequest[] => {
  if (!CF_MESSAGE.test(text)) {
    return []
  }
  const requests = new Map<string, number>()
  for (const match of text.matchAll(CF_PATTERN)) {
    const code = (match[1] ?? "").toLowerCase()
    requests.set(code, Math.max(1, Number(match[2] ?? match[3] ?? 1)))
  }
  return [...requests]
    .slice(0, MAX_CODES_PER_MESSAGE)
    .map(([code, quantity]) => ({ code, quantity }))
}

class OrderCfService {
  /**
   * Notes what a customer asked for. Nothing is ordered, held or answered: a
   * member reviews it in the Inbox and creates the order.
   */
  async record(input: {
    workspaceId: string
    contactId: string
    messageId: string
    text: string | null | undefined
  }): Promise<void> {
    const requests = parseCfRequests(input.text ?? "")
    if (requests.length === 0) {
      return
    }
    const items = await productRepository.findByCfCodes({
      workspaceId: input.workspaceId,
      codes: requests.map((request) => request.code),
    })
    const values = requests.flatMap((request) => {
      const item = items.find((row) => row.code === request.code)
      return item
        ? [
            {
              workspaceId: input.workspaceId,
              contactId: input.contactId,
              messageId: input.messageId,
              productId: item.productId,
              variantId: item.variantId,
              code: request.code,
              quantity: request.quantity,
            },
          ]
        : []
    })
    if (values.length > 0) {
      await cfDraftRepository.insert(values)
    }
  }

  async list(input: { workspaceId: string; contactId: string }) {
    return await cfDraftRepository.listByContact(input)
  }

  async find(input: { workspaceId: string; id: string }) {
    const draft = await cfDraftRepository.find(input)
    if (!draft) {
      throw notFoundException("CF request does not exist.")
    }
    return draft
  }

  async delete(input: { workspaceId: string; id: string }) {
    await this.find(input)
    await cfDraftRepository.delete(input)
  }
}

export const orderCfService = new OrderCfService()
