import { ishipService, withBlockedOwnerGuard } from "@chatbotx.io/business"
import { distributedLock } from "@chatbotx.io/redis"
import { normalizeError } from "universal-error-normalizer"
import { logger } from "../../lib/logger"

const LOCK_TTL_SECONDS = 890

/** Every 15 minutes: asks iShip where each open parcel is. */
export async function syncIship() {
  return await distributedLock.runExclusive({
    key: "schedule:sync-iship",
    timeoutInSeconds: LOCK_TTL_SECONDS,
    fn: async () => {
      for (const parcel of await ishipService.listOpenParcels()) {
        await withBlockedOwnerGuard(parcel.workspaceId, async () => {
          await ishipService.refreshParcel(parcel)
        }).catch((error: unknown) =>
          logger.warn(
            { err: normalizeError(error), ...parcel },
            "iShip parcel check failed",
          ),
        )
      }
    },
  })
}
