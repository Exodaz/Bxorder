import { ishipRepository } from "@chatbotx.io/database/repositories"
import { joinAppUrl } from "@chatbotx.io/utils/web-url"
import { ecommerceSettingsService } from "../ecommerce-settings/service"
import { resolveWorkspaceAppUrl } from "../platform/settings"
import { workspaceService } from "../workspace/service"
import type { OrderAccessScope } from "./access"
import { orderService } from "./service"

export type ShippingLabel = {
  orderId: string
  number: number
  shopName: string
  senderAddress: string | null
  recipient: string | null
  phone: string | null
  address: string | null
  /** To collect at the door; null when nothing is. */
  codAmount: number | null
  currency: string
  carrier: string | null
  trackingNumber: string | null
  /** The order's page, which only the store's own members can open. */
  checkUrl: string
}

/** A parcel booked with iShip travels on the courier's own label. */
const BOOKED = ["creating", "unknown", "created"]

/** What the store prints on its own 100×150 mm parcel labels. */
class OrderLabelService {
  async list(input: {
    workspaceId: string
    orderIds: string[]
    scope?: OrderAccessScope
  }) {
    const { workspaceId, scope } = input
    const [workspace, settings, appUrl] = await Promise.all([
      workspaceService.findById({ id: workspaceId }),
      ecommerceSettingsService.get(workspaceId),
      resolveWorkspaceAppUrl({ workspaceId }),
    ])
    const labels: ShippingLabel[] = []
    const courierLabelled: number[] = []
    for (const orderId of [...new Set(input.orderIds)]) {
      const order = await orderService.getDetail({
        workspaceId,
        orderId,
        scope,
      })
      if (order.status === "cancelled" || order.shippingType === "pickup") {
        continue
      }
      const shipments = await ishipRepository.listShipments({
        workspaceId,
        orderId,
      })
      if (shipments.some((shipment) => BOOKED.includes(shipment.status))) {
        courierLabelled.push(order.number)
        continue
      }
      const address = order.shippingAddress
      labels.push({
        orderId,
        number: order.number,
        shopName: workspace.name,
        senderAddress: settings.shipping.storeAddress,
        recipient: order.customerName,
        phone: order.customerPhone,
        address:
          [
            address?.line1,
            address?.line2,
            address?.city,
            address?.state,
            address?.zip,
          ]
            .filter(Boolean)
            .join(" ") || null,
        codAmount:
          order.paymentMethod === "cod" && order.paymentStatus !== "paid"
            ? order.total
            : null,
        currency: order.currency,
        carrier: order.trackingCompany,
        trackingNumber: order.trackingNumber,
        checkUrl: joinAppUrl(appUrl, `/space/${workspaceId}/orders/${orderId}`),
      })
    }
    return { labels, courierLabelled }
  }
}

export const orderLabelService = new OrderLabelService()
