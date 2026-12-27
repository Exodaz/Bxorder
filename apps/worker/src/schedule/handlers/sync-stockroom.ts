import {
  orderService,
  stockroomService,
  withBlockedOwnerGuard,
} from "@chatbotx.io/business"
import { distributedLock } from "@chatbotx.io/redis"
import { normalizeError } from "universal-error-normalizer"
import { logger } from "../../lib/logger"

const LOCK_TTL_SECONDS = 290

/**
 * Every 5 minutes, per connected workspace: cancels reservations (unpaid
 * bank-transfer orders) that ran out of time, then reads Stockroom's stock.
 * One workspace failing does not stop the others.
 */
export async function syncStockroom() {
  return await distributedLock.runExclusive({
    key: "schedule:sync-stockroom",
    timeoutInSeconds: LOCK_TTL_SECONDS,
    fn: async () => {
      for (const { workspaceId } of await stockroomService.listConnected()) {
        await withBlockedOwnerGuard(workspaceId, async () => {
          await cancelStaleReservations(workspaceId)
          await stockroomService.sync(workspaceId)
        }).catch((error: unknown) =>
          logger.warn(
            { err: normalizeError(error), workspaceId },
            "Stockroom sync failed",
          ),
        )
      }
    },
  })
}

async function cancelStaleReservations(workspaceId: string) {
  for (const order of await stockroomService.listStaleReservations(
    workspaceId,
  )) {
    await orderService
      .transition({
        workspaceId,
        orderId: order.id,
        to: "cancelled",
        actor: { type: "system" },
      })
      .catch((error: unknown) =>
        logger.warn(
          { err: normalizeError(error), orderId: order.id },
          "Cancelling an expired reservation failed",
        ),
      )
  }
}
