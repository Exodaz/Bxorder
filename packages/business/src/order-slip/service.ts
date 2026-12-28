import {
  orderPaymentSlipRepository,
  orderRepository,
} from "@chatbotx.io/database/repositories"
import { uploader } from "@chatbotx.io/filesystem"
import { activityLogService } from "../activity-log/service"
import { ChatbotXException, notFoundException } from "../errors"
import { messageService } from "../message/service"

export const SLIP_MAX_BYTES = 5 * 1024 * 1024
const SLIPS_PER_ORDER = 5

/** Reads the text of the QR on a slip image; see `./decode`. */
export type SlipQrReader = (bytes: Uint8Array) => Promise<string | null>

type OrderRef = { workspaceId: string; orderId: string }

const slipError = (message: string) =>
  new ChatbotXException(message, "orderSlipRefused", 422)

/** Told by the first bytes, never by what the sender claims. */
const imageTypeOf = (bytes: Uint8Array) => {
  const head = String.fromCharCode(...bytes.subarray(0, 12))
  if (head.startsWith("\xff\xd8\xff")) {
    return { mimeType: "image/jpeg", extension: "jpg" }
  }
  if (head.startsWith("\x89PNG\r\n\x1a\n")) {
    return { mimeType: "image/png", extension: "png" }
  }
  if (head.startsWith("RIFF") && head.slice(8) === "WEBP") {
    return { mimeType: "image/webp", extension: "webp" }
  }
  return null
}

/** 16 random bytes: the storage key must not be guessable. */
const randomKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")

class OrderSlipService {
  /**
   * Keeps one payment slip with a bank transfer order. It records what the
   * customer sent, not that the money came in: a member still marks it paid.
   */
  async add(
    input: OrderRef & {
      bytes: Uint8Array
      source: "bill" | "chat" | "page"
      readQr: SlipQrReader
    },
  ) {
    const { workspaceId, orderId, bytes } = input
    const ref = { workspaceId, orderId }
    const order = await orderRepository.find(ref)
    if (!order) {
      throw notFoundException("Order does not exist.")
    }
    if (
      order.status === "cancelled" ||
      order.paymentStatus !== "unpaid" ||
      order.paymentMethod !== "bankTransfer"
    ) {
      throw slipError("This order is not waiting for a bank transfer.")
    }
    if (bytes.length === 0 || bytes.length > SLIP_MAX_BYTES) {
      throw slipError("A slip is an image of at most 5 MB.")
    }
    const type = imageTypeOf(bytes)
    if (!type) {
      throw slipError("A slip must be a JPEG, PNG or WebP image.")
    }
    const existing = await orderPaymentSlipRepository.list(ref)
    if (existing.length >= SLIPS_PER_ORDER) {
      throw slipError("This order already has its slips.")
    }
    // `private/` is outside the bucket's anonymous `public/` prefix.
    const objectKey = `private/${workspaceId}/order-slips/${randomKey()}.${type.extension}`
    await uploader.putObject(objectKey, bytes, {
      ContentType: type.mimeType,
      ContentLength: bytes.length,
    })
    const slip = await orderPaymentSlipRepository.create({
      ...ref,
      objectKey,
      mimeType: type.mimeType,
      size: bytes.length,
      qrData: await input.readQr(bytes),
      source: input.source,
    })
    await activityLogService.record({
      workspaceId,
      category: "payment",
      action: "slipAdded",
      actor: input.source === "bill" ? { type: "customer" } : undefined,
      order,
    })
    return { id: slip.id }
  }

  /** As `add`, from a file a member picked on the order page. */
  async upload(input: OrderRef & { image: string; readQr: SlipQrReader }) {
    const { image, ...rest } = input
    return await this.add({
      ...rest,
      bytes: new Uint8Array(Buffer.from(image, "base64")),
      source: "page",
    })
  }

  /** As `add`, from an image the customer sent in the order's conversation. */
  async addFromMessage(
    input: OrderRef & {
      messageId: string
      messageCreatedAt: Date
      attachmentId: string
      readQr: SlipQrReader
    },
  ) {
    const order = await orderRepository.find(input)
    if (!order) {
      throw notFoundException("Order does not exist.")
    }
    const message = await messageService.findWithAttachments({
      workspaceId: input.workspaceId,
      id: input.messageId,
      createdAt: input.messageCreatedAt,
    })
    const attachment = message?.attachments?.find(
      (item) => item.id === input.attachmentId,
    )
    // Only a picture from this order's own customer.
    if (
      !(message && attachment) ||
      message.conversationId !== order.conversationId
    ) {
      throw slipError("That image is not from this order's conversation.")
    }
    return await this.add({
      workspaceId: input.workspaceId,
      orderId: input.orderId,
      bytes: await uploader.getObject(attachment.originPath),
      source: "chat",
      readQr: input.readQr,
    })
  }

  /** Orders of a conversation still waiting for a transfer. */
  async targets(input: { workspaceId: string; conversationId: string }) {
    return await orderPaymentSlipRepository.listAwaitingTransfer(input)
  }

  async list(input: OrderRef) {
    if (!(await orderRepository.find(input))) {
      throw notFoundException("Order does not exist.")
    }
    const slips = await orderPaymentSlipRepository.list(input)
    return await Promise.all(
      slips.map(async ({ id, source, createdAt, qrData }) => ({
        id,
        source,
        createdAt,
        hasQr: qrData !== null,
        duplicateOfOrderNumber: qrData
          ? await orderPaymentSlipRepository.findOtherOrderByQr({
              ...input,
              qrData,
            })
          : null,
      })),
    )
  }

  async image(input: OrderRef & { id: string }) {
    const slip = await orderPaymentSlipRepository.find(input)
    if (!slip) {
      throw notFoundException("Slip does not exist.")
    }
    const bytes = await uploader.getObject(slip.objectKey)
    return { mimeType: slip.mimeType, base64: bytes.toString("base64") }
  }

  async delete(input: OrderRef & { id: string }) {
    const slip = await orderPaymentSlipRepository.find(input)
    if (!slip) {
      throw notFoundException("Slip does not exist.")
    }
    await orderPaymentSlipRepository.delete(input)
    await uploader.deleteObject(slip.objectKey)
    await activityLogService.record({
      workspaceId: input.workspaceId,
      category: "payment",
      action: "slipDeleted",
      order: await orderRepository.find(input),
    })
  }
}

export const orderSlipService = new OrderSlipService()
