import { orderStageOf } from "@chatbotx.io/database/partials"
import {
  ishipRepository,
  orderRepository,
} from "@chatbotx.io/database/repositories"
import type { IshipShipmentStatus } from "@chatbotx.io/database/schema"
import { encryptUtils } from "@chatbotx.io/encryption"
import { PDFDocument } from "pdf-lib"
import { z } from "zod"
import { activityLogService } from "../activity-log/service"
import { ChatbotXException, notFoundException } from "../errors"
import { logger } from "../logger"
import type { OrderAccessScope } from "../order/access"
import { orderFulfillmentService } from "../order/fulfillment"
import { orderService } from "../order/service"
import {
  cancelIshipOrder,
  createIshipOrder,
  fetchIshipCouriers,
  fetchIshipLabel,
  findIshipOrder,
  IshipRefusal,
  requestIshipToken,
  traceIshipParcel,
} from "./client"

type OrderRef = {
  workspaceId: string
  orderId: string
  scope?: OrderAccessScope
}

export type IshipSettings = {
  senderName: string
  senderPhone: string
  senderAddress: string
  senderSubdistrict: string
  senderDistrict: string
  senderProvince: string
  senderZip: string
  courierCode: string
  categoryId: number
  weightGrams: number
  widthCm: number
  lengthCm: number
  heightCm: number
}

const authSchema = z.object({ accessToken: z.string() })
/** Ties the encrypted token to its workspace: copied elsewhere it does not decrypt. */
const authAad = (workspaceId: string) => `iship:${workspaceId}`

const OPEN_STATUSES: IshipShipmentStatus[] = [
  "creating",
  "unknown",
  "created",
  "shipping",
  "problem",
]
/** How long a booking may still be waiting for iShip's answer. */
const BOOKING_GRACE_MS = 120_000
const PACKABLE_STAGES = ["paid", "readyToPack", "packed"]
const DAY_MS = 86_400_000
const BANGKOK_OFFSET_MS = 7 * 3_600_000
const REFRESH_BATCH = 100

/**
 * What a courier's scan means for us. A scan not listed here changes only the
 * text shown: it never marks an order sent.
 */
const SCAN_STATUS: Record<string, IshipShipmentStatus> = {
  order_success: "created",
  cannot_pickup: "created",
  picked_up: "shipping",
  in_transit: "shipping",
  progress: "shipping",
  with_branch: "shipping",
  delivered: "delivered",
  issue: "problem",
  return: "returned",
  return_success: "returned",
  cancelled: "cancelled",
}

const ishipError = (message: string) =>
  new ChatbotXException(message, "orderFulfillmentRefused", 422)

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message.slice(0, 300) : "failed"

/** iShip's own refusal is shown to the member; anything else stays vague. */
const asIshipError = (error: unknown) =>
  ishipError(
    error instanceof IshipRefusal
      ? `iShip: ${error.message}`
      : "iShip could not be reached. Try again later.",
  )

/** iShip's address list calls the capital by its short name. */
const provinceName = (province: string) =>
  province === "กรุงเทพมหานคร" ? "กรุงเทพ" : province

const bangkokDate = (date: Date, days: number) =>
  new Date(date.getTime() + BANGKOK_OFFSET_MS + days * DAY_MS)
    .toISOString()
    .slice(0, 10)

/** Our own id for a booking, to find it again after a lost answer. */
const customOrderId = (shipment: { orderId: string; id: string }) =>
  `cbx-${shipment.orderId}-${shipment.id}`

const isBeingBooked = (shipment: { status: string; createdAt: Date }) =>
  shipment.status === "creating" &&
  Date.now() - shipment.createdAt.getTime() < BOOKING_GRACE_MS

const mergePdfs = async (files: Uint8Array[]) => {
  const merged = await PDFDocument.create()
  for (const file of files) {
    const source = await PDFDocument.load(file)
    for (const page of await merged.copyPages(
      source,
      source.getPageIndices(),
    )) {
      merged.addPage(page)
    }
  }
  return await merged.save()
}

class IshipService {
  async getStatus(workspaceId: string) {
    const row = await ishipRepository.findIntegration(workspaceId)
    return {
      connected: Boolean(row),
      tokenExpiresAt: row?.tokenExpiresAt ?? null,
      settings: row
        ? {
            senderName: row.senderName ?? "",
            senderPhone: row.senderPhone ?? "",
            senderAddress: row.senderAddress ?? "",
            senderSubdistrict: row.senderSubdistrict ?? "",
            senderDistrict: row.senderDistrict ?? "",
            senderProvince: row.senderProvince ?? "",
            senderZip: row.senderZip ?? "",
            courierCode: row.courierCode ?? "",
            categoryId: row.categoryId,
            weightGrams: row.weightGrams,
            widthCm: row.widthCm,
            lengthCm: row.lengthCm,
            heightCm: row.heightCm,
          }
        : null,
    }
  }

  /** Exchanges the account's password for a token; only the token is kept. */
  async connect(input: {
    workspaceId: string
    phone: string
    password: string
  }) {
    const token = await requestIshipToken({
      phone: input.phone,
      password: input.password,
    }).catch((error: unknown) => {
      throw asIshipError(error)
    })
    await ishipRepository.upsertIntegration({
      workspaceId: input.workspaceId,
      encryptedAuth: await encryptUtils.encryptObject(
        { accessToken: token.accessToken },
        authAad(input.workspaceId),
      ),
      tokenExpiresAt: token.expireIn
        ? new Date(Date.now() + token.expireIn * 1000)
        : null,
    })
    await activityLogService.record({
      workspaceId: input.workspaceId,
      category: "integration",
      action: "integrationConnected",
      subject: "iShip",
    })
  }

  async saveSettings(input: IshipSettings & { workspaceId: string }) {
    const { workspaceId, ...values } = input
    await this.credentials(workspaceId)
    await ishipRepository.updateIntegration({ workspaceId, values })
    await activityLogService.record({
      workspaceId,
      category: "integration",
      action: "settingsChanged",
      subject: "iShip",
    })
  }

  async disconnect(workspaceId: string) {
    await ishipRepository.deleteIntegration(workspaceId)
    await activityLogService.record({
      workspaceId,
      category: "integration",
      action: "integrationDisconnected",
      subject: "iShip",
    })
  }

  async listCouriers(workspaceId: string) {
    const { token } = await this.credentials(workspaceId)
    return await fetchIshipCouriers(token).catch((error: unknown) => {
      throw asIshipError(error)
    })
  }

  /** The order's current parcel, or null. */
  async getParcel(input: OrderRef) {
    await orderService.getDetail(input)
    return await this.currentShipment(input)
  }

  /**
   * Books a parcel for a paid (or confirmed cash on delivery) order and sends
   * the customer its tracking number. It costs the shop money, so it only ever
   * runs on a member's or API request, and is never retried by itself.
   */
  async createParcel(input: OrderRef & { courierCode?: string | null }) {
    const order = await orderService.getDetail(input)
    if (!PACKABLE_STAGES.includes(orderStageOf(order))) {
      throw ishipError(
        "Only a paid order, or a confirmed cash on delivery order, can get a parcel.",
      )
    }
    if (order.currency !== "THB") {
      throw ishipError("iShip only delivers orders in Thai baht.")
    }
    const { row, token } = await this.credentials(input.workspaceId)
    const sender = {
      src_name: row.senderName,
      src_phone: row.senderPhone,
      src_address: row.senderAddress,
      src_district: row.senderSubdistrict,
      src_amphure: row.senderDistrict,
      src_province: row.senderProvince,
      src_zipcode: row.senderZip,
    }
    if (Object.values(sender).some((value) => !value)) {
      throw ishipError("Fill in the sender address in the iShip settings.")
    }
    const address = order.shippingAddress
    const receiver = {
      name: order.customerName,
      phone: order.customerPhone,
      address: address?.line1,
      subdistrict: address?.line2,
      district: address?.city,
      province: address?.state,
      "postal code": address?.zip,
    }
    const missing = Object.entries(receiver)
      .filter(([, value]) => !value?.trim())
      .map(([name]) => name)
    if (missing.length > 0) {
      throw ishipError(
        `The order's delivery address is missing: ${missing.join(", ")}.`,
      )
    }
    const courierCode = input.courierCode || row.courierCode
    const courier = (await this.listCouriers(input.workspaceId)).find(
      (each) => each.code === courierCode,
    )
    if (!courier) {
      throw ishipError("Choose a courier.")
    }
    const cod = order.paymentMethod === "cod" && order.paymentStatus !== "paid"
    const shipment = await ishipRepository.insertShipment({
      workspaceId: input.workspaceId,
      orderId: input.orderId,
      courierCode: courier.code,
      courierName: courier.name,
      codAmount: cod ? order.total : 0,
      status: "creating",
    })
    if (!shipment) {
      throw ishipError("This order already has a parcel.")
    }
    const ref = { workspaceId: input.workspaceId, id: shipment.id }
    try {
      const booked = await createIshipOrder(token, {
        platform_name: "ChatbotX",
        courier_code: courier.code,
        custom_order_id: customOrderId(shipment),
        ...sender,
        src_province: provinceName(row.senderProvince ?? ""),
        dst_name: receiver.name,
        dst_phone: receiver.phone,
        dst_address: receiver.address,
        dst_district: receiver.subdistrict,
        dst_amphure: receiver.district,
        dst_province: provinceName(receiver.province ?? ""),
        dst_zipcode: receiver["postal code"],
        weight: row.weightGrams / 1000,
        width: row.widthCm,
        length: row.lengthCm,
        height: row.heightCm,
        cod_amount: shipment.codAmount,
        category_id: row.categoryId,
        remark: `#${order.number}`,
        products: order.items.map((item) => ({
          product_name: item.name,
          product_color: item.variantLabel ?? "",
          product_qty: item.quantity,
          product_price: item.unitPrice,
          product_weight: row.weightGrams / 1000,
          product_width: String(row.widthCm),
          product_length: String(row.lengthCm),
          product_height: String(row.heightCm),
        })),
      })
      await this.booked({ ...input, shipment, ...booked })
      await activityLogService.record({
        workspaceId: input.workspaceId,
        category: "shipping",
        action: "parcelBooked",
        order,
      })
    } catch (error) {
      await activityLogService.record({
        workspaceId: input.workspaceId,
        category: "shipping",
        action: "parcelBooked",
        order,
        success: false,
        message: messageOf(error),
      })
      if (error instanceof IshipRefusal) {
        await ishipRepository.deleteShipment(ref)
        throw asIshipError(error)
      }
      // The parcel may exist: keep the row, so nobody books a second one.
      logger.warn(
        { err: error, orderId: input.orderId, workspaceId: input.workspaceId },
        "[iship] booking answer lost",
      )
      await ishipRepository.updateShipment({
        ...ref,
        values: { status: "unknown", statusText: messageOf(error) },
      })
    }
    return await this.currentShipment(input)
  }

  /**
   * Cancels the parcel with iShip. One iShip does not know under our id is only
   * forgotten when the member says they checked there (`forget`).
   */
  async cancelParcel(input: OrderRef & { forget?: boolean }) {
    await orderService.getDetail(input)
    const shipment = await this.currentShipment(input)
    if (!shipment) {
      throw notFoundException("This order has no parcel.")
    }
    if (!["unknown", "creating", "created"].includes(shipment.status)) {
      throw ishipError("The courier already has this parcel.")
    }
    if (isBeingBooked(shipment)) {
      throw ishipError("The parcel is still being booked. Try again shortly.")
    }
    const { token } = await this.credentials(input.workspaceId)
    const refCode =
      shipment.refCode ??
      (
        await this.lookUp(token, shipment).catch((error: unknown) => {
          throw asIshipError(error)
        })
      )?.refCode
    if (refCode) {
      await cancelIshipOrder(token, {
        courierCode: shipment.courierCode,
        refCode,
      }).catch((error: unknown) => {
        throw asIshipError(error)
      })
    } else if (!input.forget) {
      throw ishipError(
        "iShip has no reference for this parcel. Cancel it in iShip, then confirm that you checked.",
      )
    }
    await this.close(input, shipment)
    await activityLogService.record({
      workspaceId: input.workspaceId,
      category: "shipping",
      action: "parcelCancelled",
      order: await orderRepository.find(input),
    })
  }

  /** Marks the parcel cancelled and takes its number off the order. */
  private async close(
    input: OrderRef,
    shipment: { id: string; trackingNumber: string | null },
  ) {
    await ishipRepository.updateShipment({
      workspaceId: input.workspaceId,
      id: shipment.id,
      values: { status: "cancelled" },
    })
    const order = await orderRepository.find(input)
    if (
      shipment.trackingNumber &&
      order?.trackingNumber === shipment.trackingNumber
    ) {
      await orderRepository.update({
        workspaceId: input.workspaceId,
        orderId: input.orderId,
        values: { trackingCompany: null, trackingNumber: null },
      })
    }
  }

  /** The booking iShip holds under our id. */
  private async lookUp(
    token: string,
    shipment: { id: string; orderId: string; createdAt: Date },
  ) {
    return await findIshipOrder(token, {
      customOrderId: customOrderId(shipment),
      from: bangkokDate(shipment.createdAt, -1),
      to: bangkokDate(shipment.createdAt, 1),
    })
  }

  async label(input: OrderRef) {
    await orderService.getDetail(input)
    const shipment = await this.currentShipment(input)
    if (!shipment?.trackingNumber) {
      throw notFoundException("This order has no parcel label.")
    }
    const { token } = await this.credentials(input.workspaceId)
    const bytes = await fetchIshipLabel(token, shipment.trackingNumber).catch(
      (error: unknown) => {
        throw asIshipError(error)
      },
    )
    await this.markPrinted(input.workspaceId, shipment.id)
    return { fileName: `${shipment.trackingNumber}.pdf`, bytes }
  }

  /** For the orders page's courier filter; asks nothing of iShip. */
  async listUsedCouriers(workspaceId: string) {
    return await ishipRepository.listUsedCouriers(workspaceId)
  }

  /**
   * The labels of several orders as one PDF, in the order asked for. Orders
   * without a booked parcel, or whose label iShip refuses, are listed in
   * `skipped` and the rest still print.
   */
  async labels(input: {
    workspaceId: string
    orderIds: string[]
    scope?: OrderRef["scope"]
  }) {
    const { workspaceId } = input
    const { token } = await this.credentials(workspaceId)
    const labels: { shipmentId: string; bytes: Uint8Array }[] = []
    const skipped: string[] = []
    let refusal: unknown
    for (const orderId of input.orderIds) {
      try {
        // Refuses an order the caller may not see.
        await orderService.getDetail({
          workspaceId,
          orderId,
          scope: input.scope,
        })
        const shipment = await this.currentShipment({ workspaceId, orderId })
        if (!shipment?.trackingNumber) {
          skipped.push(orderId)
          continue
        }
        labels.push({
          shipmentId: shipment.id,
          bytes: await fetchIshipLabel(token, shipment.trackingNumber),
        })
      } catch (err) {
        refusal = err
        logger.warn({ err, orderId, workspaceId }, "[iship] label not printed")
        skipped.push(orderId)
      }
    }
    const [first, ...rest] = labels
    if (!first) {
      // An expired sign-in must not read as "no labels".
      if (refusal) {
        throw asIshipError(refusal)
      }
      throw ishipError("None of these orders has a parcel label to print.")
    }
    // One label goes out exactly as iShip made it.
    const bytes =
      rest.length === 0
        ? first.bytes
        : await mergePdfs(labels.map((l) => l.bytes))
    for (const label of labels) {
      await this.markPrinted(workspaceId, label.shipmentId)
    }
    return { fileName: "labels.pdf", bytes, skipped }
  }

  private async markPrinted(workspaceId: string, shipmentId: string) {
    await ishipRepository.updateShipment({
      workspaceId,
      id: shipmentId,
      values: { labelPrintedAt: new Date() },
    })
  }

  /** Asks iShip where the parcel is; a collected parcel marks the order sent. */
  async refreshParcel(input: OrderRef) {
    await orderService.getDetail(input)
    const shipment = await this.currentShipment(input)
    if (
      !(shipment && OPEN_STATUSES.includes(shipment.status)) ||
      isBeingBooked(shipment)
    ) {
      return shipment
    }
    const ref = { workspaceId: input.workspaceId, id: shipment.id }
    // Recorded first, so a parcel that keeps failing does not hog the queue.
    await ishipRepository.updateShipment({
      ...ref,
      values: { checkedAt: new Date() },
    })
    const { token } = await this.credentials(input.workspaceId)
    const failed = (error: unknown): never => {
      throw asIshipError(error)
    }
    if (!shipment.trackingNumber) {
      const found = await this.lookUp(token, shipment).catch(failed)
      if (found) {
        await this.booked({ ...input, shipment, ...found })
      }
      return await this.currentShipment(input)
    }
    const scan = await traceIshipParcel(token, shipment.trackingNumber).catch(
      failed,
    )
    if (!scan) {
      return shipment
    }
    const status = SCAN_STATUS[scan.status]
    const statusText = scan.status_text ?? scan.status
    await ishipRepository.updateShipment({
      ...ref,
      values: status ? { status, statusText } : { statusText },
    })
    if (status === "cancelled") {
      await this.close(input, shipment)
    }
    if (status === "shipping" || status === "delivered") {
      await this.markSent(input)
    }
    return await this.currentShipment(input)
  }

  /** Parcels still on their way, for the worker's round. */
  async listOpenParcels() {
    return await ishipRepository.listOpenShipments({
      statuses: OPEN_STATUSES,
      limit: REFRESH_BATCH,
    })
  }

  private async booked(
    input: OrderRef & {
      shipment: { id: string; courierName: string }
      trackingNumber: string
      refCode: string | null
    },
  ) {
    await ishipRepository.updateShipment({
      workspaceId: input.workspaceId,
      id: input.shipment.id,
      values: {
        status: "created",
        statusText: null,
        trackingNumber: input.trackingNumber,
        refCode: input.refCode,
      },
    })
    await orderFulfillmentService.announceTracking({
      workspaceId: input.workspaceId,
      orderId: input.orderId,
      trackingCompany: input.shipment.courierName,
      trackingNumber: input.trackingNumber,
    })
  }

  private async markSent(input: OrderRef) {
    let order = await orderRepository.find(input)
    const actor = { type: "system" } as const
    const ref = { workspaceId: input.workspaceId, orderId: input.orderId }
    if (order?.status === "pending") {
      await orderService.transition({ ...ref, actor, to: "accepted" })
      order = await orderRepository.find(input)
    }
    if (order?.status === "accepted") {
      await orderService.transition({ ...ref, actor, to: "shipped" })
    }
  }

  private async currentShipment(input: OrderRef) {
    const shipments = await ishipRepository.listShipments(input)
    return shipments.find((each) => each.status !== "cancelled") ?? null
  }

  private async credentials(workspaceId: string) {
    const row = await ishipRepository.findIntegration(workspaceId)
    if (!row) {
      throw ishipError("iShip is not connected.")
    }
    const { accessToken } = await encryptUtils.decryptObject(
      row.encryptedAuth,
      authSchema,
      authAad(workspaceId),
    )
    return { row, token: accessToken }
  }
}

export const ishipService = new IshipService()
