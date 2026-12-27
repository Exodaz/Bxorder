import type { DatabaseClient } from "@chatbotx.io/database/client"
import { ishipRepository } from "@chatbotx.io/database/repositories"
import { ChatbotXException } from "../errors"

/** A booked parcel the courier has not collected yet. */
const NOT_COLLECTED = ["creating", "unknown", "created"]

/**
 * An order is not cancelled or deleted from under a booked parcel: the courier
 * would still come for it, and the shop would still pay.
 */
export async function assertNoBookedParcel(
  ref: { workspaceId: string; orderId: string },
  tx?: DatabaseClient,
) {
  const shipments = await ishipRepository.listShipments(ref, tx)
  if (shipments.some((shipment) => NOT_COLLECTED.includes(shipment.status))) {
    throw new ChatbotXException(
      "Cancel the order's iShip parcel first.",
      "orderFulfillmentRefused",
      422,
    )
  }
}
