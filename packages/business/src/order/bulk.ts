import { orderStageOf } from "@chatbotx.io/database/partials"
import { orderRepository } from "@chatbotx.io/database/repositories"
import { ChatbotXException } from "../errors"
import { logger } from "../logger"
import type { OrderAccessScope } from "./access"
import { orderFulfillmentService } from "./fulfillment"
import { type OrderActor, orderService } from "./service"

export const ORDER_BULK_LIMIT = 100

export const orderBulkMoves = [
  "accept",
  "pack",
  "ship",
  "conclude",
  "cancel",
] as const
export type OrderBulkMove = (typeof orderBulkMoves)[number]

export type OrderBulkResult = {
  orderId: string
  /** Null when the order does not exist. */
  number: number | null
  ok: boolean
  /** Why it was left as it was. */
  message: string | null
}

type BulkInput = {
  workspaceId: string
  orderIds: string[]
  actor: OrderActor
  scope?: OrderAccessScope
}

type OneOrder = Omit<BulkInput, "orderIds"> & { orderId: string }

/** One order's move, through the same service call a single order uses. */
const move = async (to: OrderBulkMove, input: OneOrder) => {
  if (to === "accept") {
    await orderService.accept(input)
  } else if (to === "pack") {
    await orderFulfillmentService.markPacked(input)
  } else if (to === "conclude") {
    await orderService.conclude(input)
  } else if (to === "cancel") {
    await orderService.cancel(input)
  } else {
    const order = await orderService.getDetail(input)
    const stage = orderStageOf(order)
    // With a number already kept, the customer is sent it along the way.
    if (
      order.trackingNumber &&
      (stage === "packed" || stage === "readyToPack")
    ) {
      await orderFulfillmentService.ship({
        ...input,
        trackingCompany: order.trackingCompany,
        trackingNumber: order.trackingNumber,
        trackingUrl: order.trackingUrl,
      })
    } else {
      // Paid with a confirmed address reads "to pack" while still pending.
      if (order.status === "pending" && stage === "readyToPack") {
        await orderService.accept(input)
      }
      await orderService.ship(input)
    }
  }
}

/** Several orders at once, one after the other; one failing stops nothing. */
class OrderBulkService {
  async changeStatus(input: BulkInput & { to: OrderBulkMove }) {
    const { to, ...rest } = input
    return await this.each(rest, async (one) => {
      await move(to, one)
      return null
    })
  }

  async notifyTracking(input: BulkInput) {
    return await this.each(input, async (one) =>
      (await orderFulfillmentService.notifyTracking(one))
        ? null
        : "No tracking number, or no chat to send it to.",
    )
  }

  private async each(
    input: BulkInput,
    run: (one: OneOrder) => Promise<string | null>,
  ): Promise<OrderBulkResult[]> {
    const { orderIds, ...shared } = input
    const results: OrderBulkResult[] = []
    for (const orderId of [...new Set(orderIds)].slice(0, ORDER_BULK_LIMIT)) {
      const order = await orderRepository.find({
        workspaceId: input.workspaceId,
        orderId,
      })
      const number = order?.number ?? null
      try {
        const message = await run({ ...shared, orderId })
        results.push({ orderId, number, ok: message === null, message })
      } catch (err) {
        if (!(err instanceof ChatbotXException)) {
          logger.error(
            { err, orderId, workspaceId: input.workspaceId },
            "[order] bulk change failed",
          )
        }
        results.push({
          orderId,
          number,
          ok: false,
          message:
            err instanceof ChatbotXException
              ? err.message
              : "Something went wrong.",
        })
      }
    }
    return results
  }
}

export const orderBulkService = new OrderBulkService()
