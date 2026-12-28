import { orderRepository } from "@chatbotx.io/database/repositories"
import { conversationKindOfSource } from "@chatbotx.io/utils/conversation"
import { joinAppUrl } from "@chatbotx.io/utils/web-url"
import { activityLogService } from "../activity-log/service"
import { conversationService } from "../conversation/service"
import { ecommerceSettingsService } from "../ecommerce-settings/service"
import { ChatbotXException, notFoundException } from "../errors"
import { messageService } from "../message/service"
import { orderPaymentService } from "../order-payment/service"
import { resolveWorkspaceAppUrl } from "../platform/settings"
import { type ThaiAddress, thaiAddressService } from "../thai-address/service"
import { type BillStrings, billStrings } from "./bill-strings"

// Short enough to read in a chat, about 71 bits so it cannot be guessed. Links
// sent before this were 48 hex characters and keep working.
const BILL_TOKEN_LENGTH = 12
const BILL_TOKEN_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
/** Bytes from here up would favour the first characters, so they are redrawn. */
const BILL_TOKEN_BYTE_LIMIT = 256 - (256 % BILL_TOKEN_ALPHABET.length)
const BILL_TOKEN_PATTERN = /^(?:[0-9A-Za-z]{12}|[0-9a-f]{48})$/

export const billPath = (token: string) => `/bill/${token}`

/** Web Crypto, not `node:crypto`: the builder's router reaches this file. */
const newBillToken = () => {
  let token = ""
  while (token.length < BILL_TOKEN_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < BILL_TOKEN_BYTE_LIMIT && token.length < BILL_TOKEN_LENGTH) {
        token += BILL_TOKEN_ALPHABET[byte % BILL_TOKEN_ALPHABET.length]
      }
    }
  }
  return token
}

const THAI_PHONE = /^0\d{8,9}$/
const NON_DIGIT = /\D/g

/** Whether the customer may still change where the parcel goes. */
export const canChangeAddress = (order: {
  status: string
  shippingType: string | null
  packedAt: Date | null
}) =>
  (order.status === "pending" || order.status === "accepted") &&
  order.shippingType !== "pickup" &&
  !order.packedAt

const billError = (message: string) =>
  new ChatbotXException(message, "orderBillUnavailable", 400)

const money = (amount: number, currency: string) =>
  `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`

export const buildBillText = (input: {
  strings: BillStrings
  number: number
  total: number
  currency: string
  paymentStatus: string
  account: {
    bankName: string
    accountNumber: string
    accountName: string
  } | null
  url: string
}): string => {
  const { strings, account } = input
  return [
    `${strings.bill} #${input.number}`,
    `${strings.total}: ${money(input.total, input.currency)}`,
    ...(input.paymentStatus === "paid" ? [strings.paid] : []),
    ...(account && input.paymentStatus !== "paid"
      ? [
          "",
          `${strings.payTo}: ${account.bankName}`,
          `${strings.accountNumber}: ${account.accountNumber}`,
          `${strings.accountName}: ${account.accountName}`,
        ]
      : []),
    "",
    `${strings.openBill}:`,
    input.url,
  ].join("\n")
}

class OrderBillService {
  /**
   * Sends the customer their bill in the conversation the order belongs to,
   * with a link to the bill page. Only ever on a member's (or API) request.
   */
  async send(input: { workspaceId: string; orderId: string }) {
    const order = await orderRepository.find(input)
    if (!order) {
      throw notFoundException("Order does not exist.")
    }
    if (order.status === "cancelled") {
      throw billError("A cancelled order has no bill to pay.")
    }
    if (!order.contactId) {
      throw billError("This order has no customer to send the bill to.")
    }
    const { conversation, contactInbox } =
      await conversationService.resolveContactInboxForSend({
        workspaceId: order.workspaceId,
        contactId: order.contactId,
        inboxId: order.inboxId ?? undefined,
      })
    // The bill page shows a name, phone and address: never a public reply.
    if (conversationKindOfSource(conversation.sourceId) !== "direct") {
      throw billError(
        "This customer has only commented. Message them directly before sending the bill.",
      )
    }
    const token = order.billToken ?? newBillToken()
    const url = joinAppUrl(
      await resolveWorkspaceAppUrl({ workspaceId: order.workspaceId }),
      billPath(token),
    )
    // The link must work the moment the customer gets it.
    await orderRepository.update({
      ...input,
      values: { billToken: token },
    })
    await messageService.createOutgoing({
      conversation,
      contactInbox,
      input: {
        text: buildBillText({
          strings: billStrings(order.currency),
          number: order.number,
          total: order.total,
          currency: order.currency,
          paymentStatus: order.paymentStatus,
          account: order.paymentAccount,
          url,
        }),
      },
      // As from the Inbox: a bill the channel refuses stays there with its error.
      sendFrom: "inbox",
    })
    await orderRepository.update({
      ...input,
      values: { billSentAt: new Date() },
    })
    // Not the text: it carries the bill's secret link.
    await activityLogService.recordMessage(order, { text: "bill" })
    return { url }
  }

  /**
   * The bill's address, for a member to open. The first call makes the link;
   * nothing is sent to the customer and `billSentAt` stays as it was.
   */
  async getLink(input: { workspaceId: string; orderId: string }) {
    const order = await orderRepository.find(input)
    if (!order) {
      throw notFoundException("Order does not exist.")
    }
    const token = order.billToken ?? newBillToken()
    if (!order.billToken) {
      await orderRepository.update({ ...input, values: { billToken: token } })
    }
    return {
      url: joinAppUrl(
        await resolveWorkspaceAppUrl({ workspaceId: order.workspaceId }),
        billPath(token),
      ),
    }
  }

  /** The Stripe or PayPal page of the bill behind `token`; null when unknown. */
  async checkoutUrl(token: string) {
    const bill = await this.findByToken(token)
    if (!bill) {
      return null
    }
    const { url } = await orderPaymentService.startCheckout({
      workspaceId: bill.order.workspaceId,
      orderId: bill.order.id,
    })
    return url
  }

  /**
   * The customer's own confirmation of where to send the order, from the bill
   * page. Closed once the parcel is packed or the order is over.
   */
  async confirmAddress(
    token: string,
    input: ThaiAddress & { name: string; phone: string; line1: string },
  ): Promise<boolean> {
    const bill = await this.findByToken(token)
    const name = input.name.trim()
    const line1 = input.line1.trim()
    const phone = input.phone.replace(NON_DIGIT, "")
    if (
      !(
        bill &&
        canChangeAddress(bill.order) &&
        name &&
        line1 &&
        name.length <= 200 &&
        line1.length <= 500 &&
        THAI_PHONE.test(phone) &&
        thaiAddressService.isValid(input)
      )
    ) {
      return false
    }
    const ref = { workspaceId: bill.order.workspaceId, orderId: bill.order.id }
    await orderRepository.update({
      ...ref,
      values: {
        customerName: name,
        customerPhone: phone,
        shippingType: "delivery",
        shippingAddress: {
          line1,
          line2: input.subdistrict,
          city: input.district,
          state: input.province,
          zip: input.zip,
          country: "TH",
        },
        addressConfirmedAt: new Date(),
      },
    })
    await activityLogService.record({
      workspaceId: ref.workspaceId,
      category: "order",
      action: "orderDetailsChanged",
      actor: { type: "customer" },
      order: bill.order,
      changes: {
        customerName: { after: name },
        customerPhone: { after: phone },
        shippingAddress: {
          after: [
            line1,
            input.subdistrict,
            input.district,
            input.province,
            input.zip,
          ].join(" "),
        },
      },
    })
    return true
  }

  /** What the bill page shows; the token is the only credential. */
  async findByToken(token: string) {
    if (!BILL_TOKEN_PATTERN.test(token)) {
      return null
    }
    const order = await orderRepository.findByBillToken(token)
    if (!order) {
      return null
    }
    const settings = await ecommerceSettingsService.get(order.workspaceId)
    return { order, settings }
  }
}

export const orderBillService = new OrderBillService()
