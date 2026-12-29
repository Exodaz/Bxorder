import type { SlipVerification } from "@chatbotx.io/database/partials"
import {
  orderPaymentSlipRepository,
  orderRepository,
} from "@chatbotx.io/database/repositories"
import { uploader } from "@chatbotx.io/filesystem"
import { distributedLock } from "@chatbotx.io/redis"
import { activityLogService } from "../activity-log/service"
import { ChatbotXException, notFoundException } from "../errors"
import { keys } from "../keys"
import { logger } from "../logger"
import { messageService } from "../message/service"
import { orderService } from "../order/service"
import { matchReceiver, problemsOf } from "./judge"
import { askThunder, THUNDER_MAX_BYTES, type ThunderAnswer } from "./thunder"

export const SLIP_MAX_BYTES = 5 * 1024 * 1024
const SLIPS_PER_ORDER = 5

/** Reads the text of the QR on a slip image; see `./decode`. */
export type SlipQrReader = (bytes: Uint8Array) => Promise<string | null>
/** Shrinks an image the verification service would refuse; see `./decode`. */
export type SlipImageFitter = (
  bytes: Uint8Array,
  maxBytes: number,
) => Promise<Uint8Array>

const VERIFY_LOCK_SECONDS = 30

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

const verificationOf = (
  answer: ThunderAnswer,
  account: Parameters<typeof matchReceiver>[1],
): SlipVerification => {
  const checkedAt = new Date().toISOString()
  if (answer.state !== "verified") {
    return { state: answer.state, errorCode: answer.errorCode, checkedAt }
  }
  const { slip } = answer
  return {
    state: "verified",
    checkedAt,
    amount: slip.amount,
    transferredAt: slip.transferredAt,
    transRef: slip.transRef,
    receiverName: slip.receiverName ?? undefined,
    receiverMatch: matchReceiver(slip, account),
    isDuplicate: slip.isDuplicate,
  }
}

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
      fitImage: SlipImageFitter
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
    // The slip is kept whatever the check says, or if it cannot be made.
    try {
      if (keys().THUNDER_API_KEY) {
        await this.verify({ ...ref, id: slip.id, fitImage: input.fitImage })
      }
    } catch (err) {
      logger.warn({ err, workspaceId, orderId }, "Slip verification failed")
    }
    return { id: slip.id }
  }

  /**
   * Has the slip read by the verification service and, when everything agrees,
   * marks the order paid. A verified slip is not sent again.
   */
  async verify(input: OrderRef & { id: string; fitImage: SlipImageFitter }) {
    const { workspaceId, orderId, id } = input
    const apiKey = keys().THUNDER_API_KEY
    if (!apiKey) {
      throw slipError("Slip verification is not set up.")
    }
    // One at a time per store: two orders must not be paid by one transfer.
    await distributedLock.runExclusive({
      key: `order-slip-verify:${workspaceId}`,
      timeoutInSeconds: VERIFY_LOCK_SECONDS,
      fn: async () => {
        const ref = { workspaceId, orderId }
        const [slip, order] = await Promise.all([
          orderPaymentSlipRepository.find({ ...ref, id }),
          orderRepository.find(ref),
        ])
        if (!(slip && order)) {
          throw notFoundException("Slip does not exist.")
        }
        if (order.currency !== "THB") {
          throw slipError("Only slips for orders in THB can be verified.")
        }
        let verification = slip.verification
        if (verification?.state !== "verified") {
          const answer = await askThunder({
            apiKey,
            bytes: await input.fitImage(
              await uploader.getObject(slip.objectKey),
              THUNDER_MAX_BYTES,
            ),
            mimeType: slip.mimeType,
          })
          verification = verificationOf(answer, order.paymentAccount)
          await orderPaymentSlipRepository.setVerification({
            ...ref,
            id,
            verification,
          })
          await activityLogService.record({
            workspaceId,
            category: "payment",
            action: "slipVerified",
            order,
            changes: {
              result: {
                after: verification.errorCode ?? verification.state,
              },
            },
          })
        }
        const waiting =
          order.status !== "cancelled" &&
          order.paymentStatus === "unpaid" &&
          order.paymentMethod === "bankTransfer"
        if (
          waiting &&
          verification.state === "verified" &&
          problemsOf({
            verification,
            order,
            usedElsewhere:
              (await this.otherOrderOf(ref, slip.qrData, verification)) !==
              null,
          }).length === 0
        ) {
          await orderService.markPaid(ref)
        }
      },
    })
  }

  /** The number of another order this same slip was sent for, if any. */
  private async otherOrderOf(
    ref: OrderRef,
    qrData: string | null,
    verification: SlipVerification | null,
  ) {
    const byQr = qrData
      ? await orderPaymentSlipRepository.findOtherOrderByQr({ ...ref, qrData })
      : null
    if (byQr !== null || !verification?.transRef) {
      return byQr
    }
    return await orderPaymentSlipRepository.findOtherOrderByTransRef({
      ...ref,
      transRef: verification.transRef,
    })
  }

  /** As `add`, from a file a member picked on the order page. */
  async upload(
    input: OrderRef & {
      image: string
      readQr: SlipQrReader
      fitImage: SlipImageFitter
    },
  ) {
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
      fitImage: SlipImageFitter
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
      fitImage: input.fitImage,
    })
  }

  /** Orders of a conversation still waiting for a transfer. */
  async targets(input: { workspaceId: string; conversationId: string }) {
    return await orderPaymentSlipRepository.listAwaitingTransfer(input)
  }

  async list(input: OrderRef) {
    const order = await orderRepository.find(input)
    if (!order) {
      throw notFoundException("Order does not exist.")
    }
    const slips = await orderPaymentSlipRepository.list(input)
    return await Promise.all(
      slips.map(async ({ id, source, createdAt, qrData, verification }) => {
        const duplicateOfOrderNumber = await this.otherOrderOf(
          input,
          qrData,
          verification,
        )
        return {
          id,
          source,
          createdAt,
          hasQr: qrData !== null,
          duplicateOfOrderNumber,
          verification: verification
            ? {
                ...verification,
                problems: problemsOf({
                  verification,
                  order,
                  usedElsewhere: duplicateOfOrderNumber !== null,
                }),
              }
            : null,
        }
      }),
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
