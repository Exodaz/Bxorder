import { orderStageOf } from "@chatbotx.io/database/partials"
import { orderRepository } from "@chatbotx.io/database/repositories"
import type { OrderCard } from "@chatbotx.io/utils/order-card"
import { logger } from "../logger"
import { billUrlOf, newBillToken } from "./bill-link"
import { type BillStrings, billStrings } from "./bill-strings"

export type OrderCardKind = "order" | "transfer" | "status"

type CardOrder = NonNullable<
  Awaited<ReturnType<typeof orderRepository.findDetail>>
>

/** LINE draws only HTTPS JPEG and PNG. */
const CARD_IMAGE = /^https:\/\/\S+\.(jpe?g|png)(\?\S*)?$/i

const amount = (value: number, currency: string) =>
  `${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`

const orderCard = (
  order: CardOrder,
  t: BillStrings,
  billUrl: string,
): OrderCard => {
  const discount = order.discountTotal + order.couponDiscount
  const address = [
    order.shippingAddress?.line1,
    order.shippingAddress?.line2,
    order.shippingAddress?.city,
    order.shippingAddress?.state,
    order.shippingAddress?.zip,
  ]
    .filter(Boolean)
    .join(" ")
  const rows = [
    discount > 0
      ? { label: t.discount, value: amount(-discount, order.currency) }
      : null,
    { label: t.delivery, value: amount(order.shippingTotal, order.currency) },
    {
      label: t.total,
      value: amount(order.total, order.currency),
      strong: true,
    },
    address
      ? {
          label: t.shipTo,
          value: [order.customerName, address, order.customerPhone]
            .filter(Boolean)
            .join(" "),
        }
      : null,
  ]
  return {
    title: t.order,
    subtitle: `#${order.number}`,
    items: order.items.map((item) => ({
      name: `${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} × ${item.quantity}`,
      amount: amount(item.unitPrice * item.quantity, order.currency),
      ...(item.imageUrl && CARD_IMAGE.test(item.imageUrl)
        ? { imageUrl: item.imageUrl }
        : {}),
    })),
    rows: rows.filter((row) => row !== null),
    buttons: [{ label: t.viewBill, url: billUrl }],
  }
}

/** Where to pay; null when nothing is left to transfer. */
const transferCard = (
  order: CardOrder,
  t: BillStrings,
  billUrl: string,
): OrderCard | null => {
  const account = order.paymentAccount
  if (!account || order.paymentStatus === "paid") {
    return null
  }
  return {
    title: t.payTo,
    subtitle: `#${order.number}`,
    rows: [
      { label: account.bankName, value: account.accountNumber, strong: true },
      { label: t.accountName, value: account.accountName },
      {
        label: t.total,
        value: amount(order.total, order.currency),
        strong: true,
      },
    ],
    buttons: [
      { label: t.copyAccount, copy: account.accountNumber },
      { label: t.copyAmount, copy: order.total.toFixed(2) },
      { label: t.sendSlip, url: billUrl },
    ],
  }
}

const statusCard = (
  order: CardOrder,
  t: BillStrings,
  billUrl: string,
): OrderCard => {
  const stage = orderStageOf(order)
  const sent = stage === "shipped" || stage === "done"
  const stageText = {
    awaitingConfirmation: t.stageAwaitingConfirmation,
    awaitingPayment: t.stageAwaitingPayment,
    paid: t.stagePaid,
    readyToPack: t.stageReadyToPack,
    packed: t.stagePacked,
    shipped: t.stageShipped,
    done: t.stageDone,
    cancelled: t.cancelled,
  }[stage]
  const tracking = order.trackingNumber
  return {
    title: stageText,
    subtitle: `${t.order} #${order.number}`,
    ...(stage === "cancelled"
      ? {}
      : {
          steps: [
            { label: t.stepOrdered, done: true },
            {
              label: t.stageReadyToPack,
              done: sent || stage === "readyToPack" || stage === "packed",
            },
            { label: t.stageShipped, done: sent },
            { label: t.stageDone, done: stage === "done" },
          ],
        }),
    ...(tracking
      ? {
          rows: [
            {
              label: order.trackingCompany || t.tracking,
              value: tracking,
              strong: true,
            },
          ],
        }
      : {}),
    buttons: [
      ...(tracking ? [{ label: t.copyTracking, copy: tracking }] : []),
      ...(order.trackingUrl?.startsWith("https://")
        ? [{ label: t.track, url: order.trackingUrl }]
        : []),
      { label: t.viewBill, url: billUrl },
    ],
  }
}

const BUILDERS = {
  order: orderCard,
  transfer: transferCard,
  status: statusCard,
}

/**
 * The `contentAttributes` that make a LINE message about an order a card;
 * null on other channels. Never throws: the text goes out without it.
 */
export async function lineOrderCards(
  ref: {
    workspaceId: string
    id: string
    channel?: string | null
  },
  kinds: OrderCardKind[],
  options: {
    /** The bill link, when the caller already made it. */
    billUrl?: string
    /** The message's text, shown on the status card: nothing else carries it. */
    note?: string
  } = {},
): Promise<{ orderCard: OrderCard[] } | null> {
  if (ref.channel !== "line") {
    return null
  }
  try {
    const input = { workspaceId: ref.workspaceId, orderId: ref.id }
    const order = await orderRepository.findDetail(input)
    if (!order) {
      return null
    }
    let url = options.billUrl
    if (!url) {
      const token = order.billToken ?? newBillToken()
      if (!order.billToken) {
        await orderRepository.update({ ...input, values: { billToken: token } })
      }
      url = await billUrlOf(ref.workspaceId, token)
    }
    const t = billStrings(order.currency)
    const cards = kinds
      .map((kind) => {
        const card = BUILDERS[kind](order, t, url)
        return card && kind === "status" && options.note
          ? { ...card, note: options.note }
          : card
      })
      .filter((card) => card !== null)
    return cards.length > 0 ? { orderCard: cards } : null
  } catch (err) {
    logger.warn(
      { err, orderId: ref.id, workspaceId: ref.workspaceId },
      "[order] could not build the order card",
    )
    return null
  }
}
