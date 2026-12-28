import { purgeActivityLogs as purgeActivityLogRows } from "@chatbotx.io/database/repositories"
import { getChildLogger } from "@chatbotx.io/logger"

const log = getChildLogger("purge-activity-logs")

/** The store's log is kept one year. */
const RETENTION_DAYS = 365

export async function purgeActivityLogs(): Promise<void> {
  const { deleted, stopReason } = await purgeActivityLogRows({
    retentionDays: RETENTION_DAYS,
    chunkSize: 1000,
    interChunkDelayMs: 100,
    maxChunks: 10_000,
    maxRunDurationMs: 5 * 60 * 1000,
  })

  if (stopReason !== "drained") {
    log.warn(
      { deleted, stopReason },
      "purgeActivityLogs: stopped with a backlog remaining",
    )
    return
  }
  if (deleted > 0) {
    log.info({ deleted }, "purgeActivityLogs: rows purged")
  }
}
