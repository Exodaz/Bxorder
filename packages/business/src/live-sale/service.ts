import type { LiveSalePaymentMethod } from "@chatbotx.io/database/partials"
import {
  type LiveSaleCommentModel,
  type LiveSaleModel,
  liveSaleRepository,
  productRepository,
} from "@chatbotx.io/database/repositories"
import { RealtimeEventType } from "@chatbotx.io/realtime-protocol"
import { distributedLock } from "@chatbotx.io/redis"
import { createId } from "@chatbotx.io/utils"
import { discountedUnitPrice } from "@chatbotx.io/utils/money"
import {
  IntegrationJobAction,
  integrationQueue,
} from "@chatbotx.io/worker-config"
import { activityLogService } from "../activity-log/service"
import { contactInboxService } from "../contact-inbox/service"
import { conversationService } from "../conversation/service"
import { ecommerceSettingsService } from "../ecommerce-settings/service"
import { ChatbotXException, notFoundException } from "../errors"
import { logger } from "../logger"
import { messageService } from "../message/service"
import { buildBillText, orderBillService } from "../order/bill"
import { billStrings } from "../order/bill-strings"
import { type OrderActor, orderService } from "../order/service"
import { queueWorkspaceRealtimeEvent } from "../platform/realtime-broadcast"
import { storePaymentAccountService } from "../store-payment-account/service"
import { liveCodeCandidates, matchLiveCode, normalizeLiveCode } from "./code"

const liveSaleError = (message: string) =>
  new ChatbotXException(message, "liveSaleRefused", 409)

const LOCK_SECONDS = 60

type SaleRef = { workspaceId: string; liveSaleId: string }
type CommentRef = { workspaceId: string; commentId: string }
type Item = Awaited<ReturnType<typeof liveSaleRepository.listItems>>[number]

export type LiveSaleTerms = {
  autoCapture?: boolean
  useSkuCodes?: boolean
  paymentMethod?: LiveSalePaymentMethod
  paymentAccountId?: string | null
  shippingTotal?: number
  channelPostId?: string | null
  title?: string
}

const isOpenBill = (order: { status: string; paymentStatus: string }) =>
  order.paymentStatus === "unpaid" &&
  (order.status === "pending" || order.status === "accepted")

/** Tells open selling screens to read the sale again; best effort. */
const notifyChanged = async (workspaceId: string, liveSaleId: string) => {
  try {
    await queueWorkspaceRealtimeEvent(workspaceId, {
      eventType: RealtimeEventType.liveSaleChanged,
      data: { liveSaleId },
    })
  } catch (error) {
    logger.warn({ err: error, liveSaleId }, "[live-sale] realtime event failed")
  }
}

/** Units left to sell; null when the product is not counted. */
const onHand = (item: Item) =>
  item.inventoryPolicy === "track"
    ? (item.variantQuantity ?? item.productQuantity)
    : null

const lineOf = (item: Item, quantity: number) => ({
  productId: item.productId,
  variantId: item.variantId,
  quantity,
  unitPrice: item.price,
})

/**
 * Selling on a live broadcast: customers comment a code, the store bills them
 * and answers the comment privately. One comment makes at most one bill line.
 */
class LiveSaleService {
  async list(workspaceId: string) {
    return await liveSaleRepository.list(workspaceId)
  }

  async listLivePosts(workspaceId: string) {
    return await liveSaleRepository.listLivePosts(workspaceId)
  }

  async create(
    input: LiveSaleTerms & {
      workspaceId: string
      title: string
      paymentMethod: LiveSalePaymentMethod
    },
  ) {
    const { workspaceId, ...terms } = input
    await this.assertTerms(workspaceId, terms)
    const sale = await liveSaleRepository.insert({
      id: createId(),
      workspaceId,
      ...terms,
    })
    if (!sale) {
      throw liveSaleError("The sale could not be created.")
    }
    await activityLogService.record({
      workspaceId,
      category: "cfLive",
      action: "liveSaleOpened",
      subject: sale.title,
    })
    return sale
  }

  async update(
    input: SaleRef & LiveSaleTerms & { status?: "open" | "closed" },
  ) {
    const { workspaceId, liveSaleId, ...values } = input
    const sale = await this.find({ workspaceId, liveSaleId })
    // Closing must work even when the account or broadcast has since gone.
    const reopening = values.status === "open" && sale.status === "closed"
    const next = { ...sale, ...values }
    await this.assertTerms(
      workspaceId,
      {
        ...(reopening ||
        values.paymentMethod ||
        values.paymentAccountId !== undefined
          ? {
              paymentMethod: next.paymentMethod,
              paymentAccountId: next.paymentAccountId,
            }
          : {}),
        ...(reopening || values.channelPostId
          ? { channelPostId: next.channelPostId, status: next.status }
          : {}),
      },
      liveSaleId,
    )
    await liveSaleRepository.update(
      { workspaceId, liveSaleId },
      {
        ...values,
        ...(values.status
          ? { closedAt: values.status === "closed" ? new Date() : null }
          : {}),
      },
    )
    if (values.status === "closed" && sale.status === "open") {
      await activityLogService.record({
        workspaceId,
        category: "cfLive",
        action: "liveSaleClosed",
        subject: sale.title,
      })
    }
    return await this.find({ workspaceId, liveSaleId })
  }

  /** The sale as its screen shows it: items with their numbers, comments, totals. */
  async get(ref: SaleRef) {
    const sale = await this.find(ref)
    const [items, comments, orders] = await Promise.all([
      liveSaleRepository.listItems(ref),
      liveSaleRepository.listComments(ref),
      liveSaleRepository.listOrders(ref),
    ])
    const lines = await liveSaleRepository.listOrderItems(
      orders.filter(isOpenBill).map((order) => order.id),
    )
    const paid = orders.filter((order) => order.paymentStatus === "paid")
    return {
      sale,
      items: items.map((item) => {
        const reserved = lines
          .filter(
            (line) =>
              line.productId === item.productId &&
              line.variantId === item.variantId,
          )
          .reduce((sum, line) => sum + line.quantity, 0)
        // Placing a bill already took its units, so what is left is free.
        const available = onHand(item)
        return {
          id: item.id,
          productId: item.productId,
          variantId: item.variantId,
          code: item.code,
          price: item.price,
          name: item.name,
          variantLabel: item.combination
            ? Object.values(item.combination).join(" / ")
            : null,
          imageUrl: item.images[0]?.url ?? null,
          stock: available === null ? null : available + reserved,
          reserved,
          available,
        }
      }),
      comments,
      summary: {
        paidBills: paid.length,
        unpaidBills: orders.length - paid.length,
        sales: orders.reduce((sum, order) => sum + order.total, 0),
      },
    }
  }

  async addItem(
    input: SaleRef & {
      productId: string
      variantId?: string | null
      code: string
      price: number
    },
  ) {
    const { workspaceId, liveSaleId, productId } = input
    await this.find({ workspaceId, liveSaleId })
    const [product] = await productRepository.findForOrder({
      workspaceId,
      productIds: [productId],
    })
    if (product?.status !== "active") {
      throw liveSaleError("This product is not on sale.")
    }
    const enabled = product.variants.filter((variant) => variant.isEnabled)
    const variant = enabled.find((each) => each.id === input.variantId)
    if (input.variantId ? !variant : enabled.length > 0) {
      throw liveSaleError("Choose an available variant of this product.")
    }
    const code = normalizeLiveCode(input.code)
    if (!code || input.price <= 0) {
      throw liveSaleError("An item needs a code and a price above zero.")
    }
    // A product already selling by its SKU takes this code and price instead of
    // standing on the sale twice.
    const sku = (variant?.sku ?? product.sku)?.trim().toLowerCase()
    const items = await liveSaleRepository.listItems({
      workspaceId,
      liveSaleId,
    })
    const bySku = items.find(
      (each) =>
        each.productId === productId &&
        each.variantId === (variant?.id ?? null) &&
        each.code === sku,
    )
    if (bySku && !items.some((each) => each !== bySku && each.code === code)) {
      await liveSaleRepository.updateItem({
        workspaceId,
        liveSaleId,
        itemId: bySku.id,
        code,
        price: input.price,
      })
      return { ...bySku, code, price: input.price }
    }
    const item = await liveSaleRepository.insertItem({
      id: createId(),
      workspaceId,
      liveSaleId,
      productId,
      variantId: variant?.id ?? null,
      code,
      price: input.price,
    })
    if (!item) {
      throw liveSaleError("This code is already used in the sale.")
    }
    return item
  }

  async removeItem(input: SaleRef & { itemId: string }) {
    await this.find(input)
    await liveSaleRepository.deleteItem(input)
  }

  /**
   * Keeps a comment made on a broadcast with an open sale and queues it.
   * False when no sale wants it.
   */
  async receive(input: {
    workspaceId: string
    channelPostId: string
    externalCommentId: string
    messageId: string
    messageCreatedAt: Date
    conversationId: string
    contactId: string
    contactInboxId: string
    inboxId: string
    text: string
    commentedAt: Date
  }): Promise<boolean> {
    const { channelPostId, commentedAt, ...comment } = input
    const sale = await liveSaleRepository.findOpenByPost({
      workspaceId: input.workspaceId,
      channelPostId,
    })
    // A comment from before the sale (a replayed one) orders nothing.
    if (!sale || commentedAt < sale.createdAt) {
      return false
    }
    const row = await liveSaleRepository.insertComment({
      id: createId(),
      liveSaleId: sale.id,
      ...comment,
    })
    if (row?.state === "new") {
      await integrationQueue.add(
        IntegrationJobAction.captureLiveComment,
        {
          type: IntegrationJobAction.captureLiveComment,
          data: { workspaceId: input.workspaceId, commentId: row.id },
        },
        {
          jobId: `live-comment-${row.id}`,
          attempts: 5,
          backoff: { type: "exponential", delay: 5000 },
        },
      )
      await notifyChanged(input.workspaceId, sale.id)
    }
    return true
  }

  /** The queued half of `receive`: match the code and bill it. */
  async capture(ref: CommentRef) {
    await this.locked(ref, async (comment, sale) => {
      if (comment.state !== "new") {
        return
      }
      const match = await this.matchCode(sale, comment.text)
      if (!match) {
        await liveSaleRepository.updateUnbilledComment(ref, {
          state: "unmatched",
        })
        return
      }
      const { item } = match
      if (!sale.autoCapture) {
        await liveSaleRepository.updateUnbilledComment(ref, {
          state: "pending",
          itemId: item.id,
          quantity: match.quantity,
        })
        return
      }
      await this.bill({ sale, comment, item, quantity: match.quantity })
    })
  }

  /**
   * A member puts a comment on an item: drag and drop, a retried draft, or the
   * code typed for a customer who got it wrong (`A1`, `A1 2`).
   */
  async assign(
    input: CommentRef & {
      itemId?: string
      code?: string
      quantity?: number
      actor: OrderActor
    },
  ) {
    await this.locked(input, async (comment, sale) => {
      if (comment.orderId) {
        throw liveSaleError("This comment already has a bill.")
      }
      const typed = input.code
        ? await this.matchCode(sale, input.code)
        : undefined
      if (input.code && !typed) {
        throw liveSaleError("No item or product has this code.")
      }
      const item =
        typed?.item ??
        (
          await liveSaleRepository.listItems({
            workspaceId: input.workspaceId,
            liveSaleId: sale.id,
          })
        ).find((each) => each.id === input.itemId)
      if (!item) {
        throw notFoundException("This item is not in the sale.")
      }
      await this.bill({
        sale,
        comment,
        item,
        quantity: input.quantity ?? typed?.quantity ?? comment.quantity ?? 1,
        actor: input.actor,
      })
    })
  }

  /**
   * Settles a comment waiting to join the customer's open bill: `merge` adds it
   * there, `separate` bills it alone, `dismiss` drops it.
   */
  async resolve(
    input: CommentRef & {
      decision: "merge" | "separate" | "dismiss"
      actor: OrderActor
    },
  ) {
    await this.locked(input, async (comment, sale) => {
      if (comment.orderId) {
        throw liveSaleError("This comment already has a bill.")
      }
      if (input.decision === "dismiss") {
        await liveSaleRepository.updateUnbilledComment(input, {
          state: "dismissed",
        })
        return
      }
      if (comment.state !== "waitingMerge") {
        throw liveSaleError("This comment is not waiting to be merged.")
      }
      const items = await liveSaleRepository.listItems({
        workspaceId: input.workspaceId,
        liveSaleId: sale.id,
      })
      const item = items.find((each) => each.id === comment.itemId)
      if (!item) {
        throw liveSaleError("Its item is no longer in the sale.")
      }
      const quantity = comment.quantity ?? 1
      if (item.price <= 0) {
        throw liveSaleError("Its item has no price yet.")
      }
      const target =
        input.decision === "merge"
          ? await this.openBill(sale, comment.contactId)
          : undefined
      // Paid or cancelled meanwhile: it gets a bill of its own.
      if (!target) {
        await this.bill({
          sale,
          comment,
          item,
          quantity,
          separate: true,
          actor: input.actor,
        })
        return
      }
      await orderService.updateItems({
        workspaceId: input.workspaceId,
        orderId: target.id,
        append: [lineOf(item, quantity)],
        actor: input.actor,
        onUpdated: async (tx) => {
          const linked = await liveSaleRepository.updateUnbilledComment(
            input,
            { orderId: target.id, state: "ordered", reason: null },
            tx,
          )
          if (!linked) {
            throw liveSaleError("This comment already has a bill.")
          }
        },
      })
      await activityLogService.record({
        workspaceId: input.workspaceId,
        category: "cfLive",
        action: "liveBillMerged",
        subject: `${sale.title} #${target.number}`,
      })
      await this.sendBill({
        workspaceId: input.workspaceId,
        orderId: target.id,
        comment,
      })
    })
  }

  /** The chat worker's word that the bill did not reach the customer. */
  async noteSendFailure(input: CommentRef & { error: string }) {
    await liveSaleRepository.setSendError({
      workspaceId: input.workspaceId,
      commentId: input.commentId,
      sendError: input.error.slice(0, 500),
    })
  }

  /** What a pull of the post's comments needs: where and since when. */
  async findPullTarget(ref: SaleRef) {
    const sale = await this.find(ref)
    if (!(sale.status === "open" && sale.channelPostId)) {
      throw liveSaleError("Open the sale and choose its post first.")
    }
    const post = await liveSaleRepository.findSellablePost({
      workspaceId: ref.workspaceId,
      channelPostId: sale.channelPostId,
    })
    if (!post) {
      throw liveSaleError("The post of this sale is gone.")
    }
    return {
      post,
      since: sale.createdAt,
      seenCommentIds: await liveSaleRepository.listExternalCommentIds(ref),
    }
  }

  /**
   * The item a line asks for and how many. The sale's own codes come first;
   * with SKU codes on, a product's SKU puts that product on the sale.
   */
  private async matchCode(sale: LiveSaleModel, text: string) {
    const ref = { workspaceId: sale.workspaceId, liveSaleId: sale.id }
    const items = await liveSaleRepository.listItems(ref)
    const own = matchLiveCode(
      text,
      items.map((item) => item.code),
    )
    if (own) {
      const item = items.find((each) => each.code === own.code)
      return item ? { item, quantity: own.quantity } : null
    }
    if (!sale.useSkuCodes) {
      return null
    }
    const found = await liveSaleRepository.findBySkus({
      workspaceId: sale.workspaceId,
      skus: liveCodeCandidates(text),
    })
    const match = matchLiveCode(
      text,
      found.map((each) => each.sku),
    )
    const products = found.filter((each) => each.sku === match?.code)
    const [product] = products
    // Two things under one SKU: which was meant is for a member to say.
    if (!(match && product?.sellable) || products.length > 1) {
      return null
    }
    const isSame = (item: Item) =>
      item.productId === product.productId &&
      item.variantId === product.variantId
    const onSale = items.find(isSame)
    if (onSale) {
      return { item: onSale, quantity: match.quantity }
    }
    const settings = await ecommerceSettingsService.get(sale.workspaceId)
    // Another customer may add the same SKU at once; the code is unique.
    await liveSaleRepository.insertItem({
      id: createId(),
      ...ref,
      productId: product.productId,
      variantId: product.variantId,
      code: match.code,
      price: discountedUnitPrice(
        product.variantPrice || product.price,
        product.discount,
        settings.payments.currency,
      ),
    })
    const item = (await liveSaleRepository.listItems(ref)).find(isSame)
    return item ? { item, quantity: match.quantity } : null
  }

  private async find(ref: SaleRef) {
    const sale = await liveSaleRepository.find(ref)
    if (!sale) {
      throw notFoundException("Live sale does not exist.")
    }
    return sale
  }

  private async assertTerms(
    workspaceId: string,
    terms: LiveSaleTerms & { status?: string },
    liveSaleId?: string,
  ) {
    if (terms.paymentMethod === "bankTransfer") {
      await storePaymentAccountService.forOrder({
        workspaceId,
        id: terms.paymentAccountId,
        required: true,
      })
    }
    if (terms.channelPostId && terms.status !== "closed") {
      const post = await liveSaleRepository.findSellablePost({
        workspaceId,
        channelPostId: terms.channelPostId,
      })
      if (!post) {
        throw liveSaleError("Choose one of the listed posts.")
      }
      const taken = await liveSaleRepository.findOpenByPost({
        workspaceId,
        channelPostId: terms.channelPostId,
      })
      if (taken && taken.id !== liveSaleId) {
        throw liveSaleError("This broadcast already has an open sale.")
      }
    }
  }

  /** One customer's comments are billed one at a time. */
  private async locked(
    ref: CommentRef,
    run: (comment: LiveSaleCommentModel, sale: LiveSaleModel) => Promise<void>,
  ) {
    const found = await liveSaleRepository.findComment(ref)
    if (!found) {
      throw notFoundException("Comment does not exist.")
    }
    await distributedLock.runExclusive({
      key: `live-sale:${found.liveSaleId}:${found.contactId}`,
      timeoutInSeconds: LOCK_SECONDS,
      fn: async () => {
        const comment = await liveSaleRepository.findComment(ref)
        if (!comment) {
          return
        }
        const sale = await this.find({
          workspaceId: ref.workspaceId,
          liveSaleId: comment.liveSaleId,
        })
        await run(comment, sale)
        await notifyChanged(ref.workspaceId, sale.id)
      },
    })
  }

  private async openBill(sale: LiveSaleModel, contactId: string) {
    const orders = await liveSaleRepository.listOrders({
      workspaceId: sale.workspaceId,
      liveSaleId: sale.id,
      contactId,
    })
    return orders.find(isOpenBill)
  }

  /**
   * Turns a comment into a bill, or says why not: waiting to be merged into
   * the customer's open bill, or a draft when it cannot be sold.
   */
  private async bill(input: {
    sale: LiveSaleModel
    comment: LiveSaleCommentModel
    item: Item
    quantity: number
    separate?: boolean
    /** Who asked; left out when the comment billed itself. */
    actor?: OrderActor
  }) {
    const { sale, comment, item, quantity } = input
    const { workspaceId } = sale
    const ref = { workspaceId, commentId: comment.id }
    const wanted = { itemId: item.id, quantity }
    const draft = async (reason: string) => {
      await liveSaleRepository.updateUnbilledComment(ref, {
        ...wanted,
        state: "draft",
        reason,
      })
      await activityLogService.record({
        workspaceId,
        category: "cfLive",
        action: "liveBillDrafted",
        subject: `${sale.title} ${item.code}`,
        success: false,
        message: reason,
      })
    }
    let price = item.price
    if (price <= 0) {
      // Put on the sale by SKU before the product had a price: read it again.
      price = await this.priceBySku(sale, item)
      if (price <= 0) {
        await draft("orderNoPrice")
        return
      }
    }
    const priced = { ...item, price }
    const left = onHand(item)
    if (left !== null && left < quantity) {
      await draft("orderOutOfStock")
      return
    }
    if (!input.separate && (await this.openBill(sale, comment.contactId))) {
      await liveSaleRepository.updateUnbilledComment(ref, {
        ...wanted,
        state: "waitingMerge",
      })
      return
    }
    const contactInbox = await contactInboxService.findByIdForWorkspace({
      id: comment.contactInboxId,
      workspaceId,
    })
    let order: { id: string; number: number }
    try {
      order = await orderService.place({
        workspaceId,
        source: "manual",
        actor: input.actor ?? { type: "system" },
        contact: {
          contactId: comment.contactId,
          contactInboxId: comment.contactInboxId,
          inboxId: comment.inboxId,
          conversationId: comment.conversationId,
          channel: contactInbox?.channel ?? null,
        },
        items: [lineOf(priced, quantity)],
        paymentMethod: sale.paymentMethod,
        paymentAccountId: sale.paymentAccountId,
        shippingTotal: sale.shippingTotal,
        onPlaced: async (created, tx) => {
          const linked = await liveSaleRepository.updateUnbilledComment(
            ref,
            { ...wanted, orderId: created.id, state: "ordered", reason: null },
            tx,
          )
          if (!linked) {
            throw liveSaleError("This comment already has a bill.")
          }
        },
      })
    } catch (error) {
      // What the store refuses is a draft; anything else is retried.
      if (
        !(error instanceof ChatbotXException) ||
        error.code === "liveSaleRefused"
      ) {
        throw error
      }
      await draft(error.code)
      return
    }
    await activityLogService.record({
      workspaceId,
      category: "cfLive",
      action: "liveBillCreated",
      subject: `${sale.title} #${order.number}`,
    })
    await this.sendBill({ workspaceId, orderId: order.id, comment })
  }

  /** The product's price now, kept on the item once there is one. */
  private async priceBySku(sale: LiveSaleModel, item: Item) {
    const found = await liveSaleRepository.findBySkus({
      workspaceId: sale.workspaceId,
      skus: [item.code],
    })
    const product = found.find(
      (each) =>
        each.productId === item.productId && each.variantId === item.variantId,
    )
    if (!product) {
      return 0
    }
    const settings = await ecommerceSettingsService.get(sale.workspaceId)
    const price = discountedUnitPrice(
      product.variantPrice || product.price,
      product.discount,
      settings.payments.currency,
    )
    if (price > 0) {
      await liveSaleRepository.updateItem({
        workspaceId: sale.workspaceId,
        liveSaleId: sale.id,
        itemId: item.id,
        price,
      })
    }
    return price
  }

  /**
   * Answers the comment privately with the bill. A failure is noted on the
   * comment and leaves the bill as it is; Meta takes one private reply a
   * comment, so it is not tried again.
   */
  private async sendBill(input: {
    workspaceId: string
    orderId: string
    comment: LiveSaleCommentModel
  }) {
    const { workspaceId, orderId, comment } = input
    const ref = { workspaceId, commentId: comment.id }
    try {
      const detail = await orderService.getDetail({ workspaceId, orderId })
      const { url } = await orderBillService.getLink({ workspaceId, orderId })
      const [conversation, contactInbox] = await Promise.all([
        conversationService.findByOrFail({
          where: { id: comment.conversationId, workspaceId },
        }),
        contactInboxService.findByIdForWorkspace({
          id: comment.contactInboxId,
          workspaceId,
        }),
      ])
      if (!contactInbox) {
        throw notFoundException("The customer's channel is gone.")
      }
      await messageService.createOutgoing({
        conversation,
        contactInbox,
        input: {
          contentAttributes: { liveSaleCommentId: comment.id },
          text: buildBillText({
            strings: billStrings(detail.currency),
            number: detail.number,
            total: detail.total,
            currency: detail.currency,
            paymentStatus: detail.paymentStatus,
            account: detail.paymentAccount,
            url,
          }),
          isPrivateReply: true,
          replyToMessageId: comment.messageId,
          replyToMessageCreatedAt: comment.messageCreatedAt,
        },
        sendFrom: "inbox",
      })
      await liveSaleRepository.setSendError({ ...ref, sendError: null })
    } catch (error) {
      logger.warn(
        { err: error, workspaceId, orderId },
        "[live-sale] could not send the bill",
      )
      await liveSaleRepository.setSendError({
        ...ref,
        sendError: error instanceof Error ? error.message : "send failed",
      })
    }
  }
}

export const liveSaleService = new LiveSaleService()
