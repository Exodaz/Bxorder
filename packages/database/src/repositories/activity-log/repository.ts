import {
  and,
  count,
  type DatabaseClient,
  db,
  desc,
  eq,
  gte,
  lt,
  type SQL,
  sql,
} from "../../client"
import type {
  ActivityActorType,
  ActivityCategory,
} from "../../partials/activity-log"
import { activityLogModel, userModel } from "../../schema"
import { type ChunkedPurgeStopReason, chunkedPurge } from "../chunked-purge"

export type ActivityLogInsert = typeof activityLogModel.$inferInsert

export type ActivityLogFilter = {
  workspaceId: string
  category?: ActivityCategory
  actorType?: ActivityActorType
  orderId?: string
  orderNumber?: number
  /** Inclusive. */
  from?: Date
  /** Exclusive. */
  to?: Date
}

const conditionsOf = (filter: ActivityLogFilter): SQL | undefined =>
  and(
    eq(activityLogModel.workspaceId, filter.workspaceId),
    filter.category
      ? eq(activityLogModel.category, filter.category)
      : undefined,
    filter.actorType
      ? eq(activityLogModel.actorType, filter.actorType)
      : undefined,
    filter.orderId ? eq(activityLogModel.orderId, filter.orderId) : undefined,
    filter.orderNumber === undefined
      ? undefined
      : eq(activityLogModel.orderNumber, filter.orderNumber),
    filter.from ? gte(activityLogModel.createdAt, filter.from) : undefined,
    filter.to ? lt(activityLogModel.createdAt, filter.to) : undefined,
  )

export const activityLogRepository = {
  async insert(values: ActivityLogInsert[], tx: DatabaseClient = db) {
    if (values.length > 0) {
      await tx.insert(activityLogModel).values(values)
    }
  },

  /** Newest first, with who did it when that user still exists. */
  async list(
    filter: ActivityLogFilter & { limit: number; offset: number },
    tx: DatabaseClient = db,
  ) {
    const rows = await tx
      .select({
        log: activityLogModel,
        actorName: userModel.name,
        actorEmail: userModel.email,
      })
      .from(activityLogModel)
      .leftJoin(userModel, eq(userModel.id, activityLogModel.actorUserId))
      .where(conditionsOf(filter))
      .orderBy(desc(activityLogModel.createdAt), desc(activityLogModel.id))
      .limit(filter.limit)
      .offset(filter.offset)
    return rows.map((row) => ({
      ...row.log,
      actorName: row.actorName || row.actorEmail,
    }))
  },

  async count(filter: ActivityLogFilter, tx: DatabaseClient = db) {
    const [row] = await tx
      .select({ total: count() })
      .from(activityLogModel)
      .where(conditionsOf(filter))
    return row?.total ?? 0
  },
}

export function purgeActivityLogs(options: {
  retentionDays: number
  chunkSize: number
  interChunkDelayMs: number
  maxChunks: number
  maxRunDurationMs?: number
}): Promise<{ deleted: number; stopReason: ChunkedPurgeStopReason }> {
  const { retentionDays, ...bounds } = options
  return chunkedPurge({
    table: "ActivityLog",
    where: sql`"createdAt" < NOW() - make_interval(days => ${retentionDays})`,
    orderBy: "createdAt",
    ...bounds,
  })
}
