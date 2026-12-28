import { orderStageOf } from "@chatbotx.io/database/partials"
import { orderRepository } from "@chatbotx.io/database/repositories"
import { conversationKindOfSource } from "@chatbotx.io/utils/conversation"
import { activityLogService } from "../activity-log/service"
import { conversationService } from "../conversation/service"
import { ChatbotXException, notFoundException } from "../errors"
import { assertNoBookedParcel } from "../iship/guard"
import { logger } from "../logger"
import { messageService } from "../message/service"
import type { OrderAccessScope } from "./access"
import { billStrings } from "./bill-strings"
import { lineOrderCards } from "./card"
import { type OrderActor, orderService } from "./service"

type FulfillmentInput = {
  workspaceId: string
  orderId: string
  actor: OrderActor
  scope?: OrderAccessScope
}

export type OrderTracking = {
  trackingCompany?: string | null
  trackingNumber: string
  trackingUrl?: string | null
}

const fulfillmentError = (message: string) =>
  new ChatbotXException(message, "orderFulfillmentRefused", 422)

const trackingMessage = (currency: string, tracking: OrderTracking) =>
  [
    `${billStrings(currency).tracking}: ${[tracking.trackingCompany, tracking.trackingNumber].filter(Boolean).join(" ")}`,
    tracking.trackingUrl,
  ]
    .filter(Boolean)
    .join("\n")

const cardInput = async (
  order: Parameters<typeof lineOrderCards>[0],
  text: string,
) => {
  const contentAttributes = await lineOrderCards(order, ["status"], {
    note: text,
  })
  return contentAttributes ? { text, contentAttributes } : { text }
}

/** Packing and sending a parcel, on top of the order's status flow. */
class OrderFulfillmentService {
  /** The goods are in the box. Confirms a still pending order on the way. */
  async markPacked(input: FulfillmentInput) {
    const { workspaceId, orderId } = input
    const order = await this.readable(input)
    const stage = orderStageOf(order)
    if (stage === "packed") {
      return await orderService.getDetail(input)
    }
    if (!(stage === "readyToPack" || stage === "paid")) {
      throw fulfillmentError(
        "Only a paid order, or a confirmed cash on delivery order, can be packed.",
      )
    }
    if (order.status === "pending") {
      await orderService.transition({ ...input, to: "accepted" })
    }
    await orderRepository.update({
      workspaceId,
      orderId,
      values: { packedAt: new Date() },
    })
    await activityLogService.record({
      workspaceId,
      category: "shipping",
      action: "orderPacked",
      order,
    })
    await this.tellCustomer(order, billStrings(order.currency).packedMessage)
    return await orderService.getDetail(input)
  }

  /**
   * Keeps the tracking number and marks the order shipped, telling the
   * customer both in one message. On a shipped order it only corrects the
   * number and tells them again.
   */
  async ship(input: FulfillmentInput & OrderTracking & { notify?: boolean }) {
    const {
      workspaceId,
      orderId,
      actor,
      scope,
      notify = true,
      ...tracking
    } = input
    const ref = { workspaceId, orderId, scope }
    const order = await this.readable(input)
    const stage = orderStageOf(order)
    if (
      !(stage === "packed" || stage === "readyToPack" || stage === "shipped")
    ) {
      throw fulfillmentError("Only an order that is being packed can be sent.")
    }
    const trackingNumber = tracking.trackingNumber.trim()
    if (!trackingNumber) {
      throw fulfillmentError("A tracking number is required.")
    }
    await orderRepository.update({
      workspaceId,
      orderId,
      values: {
        trackingCompany: tracking.trackingCompany?.trim() || null,
        trackingNumber,
        trackingUrl: tracking.trackingUrl?.trim() || null,
      },
    })
    await activityLogService.record({
      workspaceId,
      category: "shipping",
      action: "trackingChanged",
      order,
      changes: {
        trackingNumber: {
          before: order.trackingNumber,
          after: trackingNumber,
        },
      },
    })
    const message = trackingMessage(order.currency, {
      ...tracking,
      trackingNumber,
    })
    if (stage === "shipped") {
      if (notify) {
        await this.tellCustomer(order, message)
      }
      return await orderService.getDetail(ref)
    }
    if (order.status === "pending") {
      await orderService.transition({ ...ref, actor, to: "accepted" })
    }
    return await orderService.transition({
      ...ref,
      actor,
      to: "shipped",
      message: notify ? message : null,
    })
  }

  /** Takes a wrongly typed tracking number off an open order. Nobody is told. */
  async removeTracking(input: FulfillmentInput) {
    const { workspaceId, orderId } = input
    const order = await this.readable(input)
    if (order.status === "cancelled" || order.status === "concluded") {
      throw fulfillmentError("A closed order keeps its tracking number.")
    }
    await assertNoBookedParcel({ workspaceId, orderId })
    await orderRepository.update({
      workspaceId,
      orderId,
      values: {
        trackingCompany: null,
        trackingNumber: null,
        trackingUrl: null,
      },
    })
    await activityLogService.record({
      workspaceId,
      category: "shipping",
      action: "trackingChanged",
      order,
      changes: {
        trackingNumber: { before: order.trackingNumber, after: null },
      },
    })
    return await orderService.getDetail(input)
  }

  /**
   * Keeps a parcel's tracking number as soon as it is booked and sends it to
   * the customer. The order stays in packing until the courier collects it.
   */
  async announceTracking(input: {
    workspaceId: string
    orderId: string
    trackingCompany: string
    trackingNumber: string
  }) {
    const { workspaceId, orderId, trackingCompany, trackingNumber } = input
    const order = await orderRepository.find({ workspaceId, orderId })
    if (!order) {
      return
    }
    await orderRepository.update({
      workspaceId,
      orderId,
      values: { trackingCompany, trackingNumber, trackingUrl: null },
    })
    await activityLogService.record({
      workspaceId,
      category: "shipping",
      action: "trackingChanged",
      order,
      changes: {
        trackingNumber: {
          before: order.trackingNumber,
          after: trackingNumber,
        },
      },
    })
    await this.tellCustomer(
      order,
      `${billStrings(order.currency).tracking}: ${trackingCompany} ${trackingNumber}`,
    )
  }

  /**
   * Sends the customer their tracking number again. False when there is no
   * number, no direct chat to send it to, or the channel refused it.
   */
  async notifyTracking(input: FulfillmentInput) {
    const order = await this.readable(input)
    if (!order.trackingNumber || order.status === "cancelled") {
      return false
    }
    return await this.tellCustomer(
      order,
      trackingMessage(order.currency, {
        trackingCompany: order.trackingCompany,
        trackingNumber: order.trackingNumber,
        trackingUrl: order.trackingUrl,
      }),
    )
  }

  private async readable(input: FulfillmentInput) {
    // Scope is enforced by the detail read; the row has the columns we need.
    await orderService.getDetail(input)
    const order = await orderRepository.find(input)
    if (!order) {
      throw notFoundException("Order does not exist.")
    }
    return order
  }

  private async tellCustomer(
    order: {
      contactId: string | null
      inboxId: string | null
      workspaceId: string
      id: string
      number: number
      channel?: string | null
    },
    text: string,
  ): Promise<boolean> {
    if (!order.contactId) {
      return false
    }
    try {
      const { conversation, contactInbox } =
        await conversationService.resolveContactInboxForSend({
          workspaceId: order.workspaceId,
          contactId: order.contactId,
          inboxId: order.inboxId ?? undefined,
        })
      // A tracking number is not for a public comment thread.
      if (conversationKindOfSource(conversation.sourceId) !== "direct") {
        return false
      }
      await messageService.createOutgoing({
        conversation,
        contactInbox,
        input: await cardInput(order, text),
        sendFrom: "api",
      })
      await activityLogService.recordMessage(order, { text })
      return true
    } catch (err) {
      // The parcel is packed whether or not the channel took the message.
      logger.warn(
        { err, orderId: order.id, workspaceId: order.workspaceId },
        "[order] could not tell the customer about their parcel",
      )
      await activityLogService.recordMessage(order, { text, failed: true })
      return false
    }
  }
}

export const orderFulfillmentService = new OrderFulfillmentService()
