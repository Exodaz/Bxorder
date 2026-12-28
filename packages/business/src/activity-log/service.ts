import type { DatabaseClient } from "@chatbotx.io/database/client"
import type {
  ActivityAction,
  ActivityActorType,
  ActivityCategory,
  ActivityChanges,
} from "@chatbotx.io/database/partials"
import {
  type ActivityLogFilter,
  activityLogRepository,
  // Not the barrel: the audit recorder reaches this file from every app.
} from "@chatbotx.io/database/repositories/activity-log"
import { readAuditActor, SYSTEM_ACTOR } from "../audit/actor"
import { toCsvCell } from "../csv"
import { logger } from "../logger"

export type ActivityEntry = {
  workspaceId: string
  category: ActivityCategory
  action: ActivityAction
  /** Left out, it is whoever made the current request, else the system. */
  actor?: { type: ActivityActorType; userId?: string | null }
  order?: { id: string; number: number } | null
  productId?: string | null
  subject?: string | null
  changes?: ActivityChanges | null
  success?: boolean
  message?: string | null
}

const MAX_MESSAGE_LENGTH = 500
const MAX_EXPORT_ROWS = 10_000

const LINK = /https?:\/\/\S+/g
const TOKEN_SOURCE = /^(api-token|account-token)/

const currentActor = (): NonNullable<ActivityEntry["actor"]> => {
  const actor = readAuditActor()
  if (!actor?.userId || actor.userId === SYSTEM_ACTOR) {
    return { type: "system" }
  }
  return {
    type: TOKEN_SOURCE.test(actor.source ?? "") ? "api" : "user",
    userId: actor.userId,
  }
}

/** The fields that differ between two readings of the same thing. */
export const activityChanges = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): ActivityChanges | null => {
  const changes: ActivityChanges = {}
  for (const [key, value] of Object.entries(after)) {
    if (
      value !== undefined &&
      JSON.stringify(before[key] ?? null) !== JSON.stringify(value ?? null)
    ) {
      changes[key] = { before: before[key] ?? null, after: value }
    }
  }
  return Object.keys(changes).length > 0 ? changes : null
}

const rowOf = ({ actor, order, message, ...entry }: ActivityEntry) => {
  const who = actor ?? currentActor()
  return {
    ...entry,
    actorType: who.type,
    actorUserId: who.userId ?? null,
    orderId: order?.id ?? null,
    orderNumber: order?.number ?? null,
    success: entry.success ?? true,
    message: message?.slice(0, MAX_MESSAGE_LENGTH) ?? null,
  }
}

class ActivityLogService {
  /**
   * Writes an entry. With `tx` it commits with the change it describes; alone
   * it is best effort, so a full log table never fails the work itself.
   */
  async record(entry: ActivityEntry, tx?: DatabaseClient) {
    if (tx) {
      await activityLogRepository.insert([rowOf(entry)], tx)
      return
    }
    try {
      await activityLogRepository.insert([rowOf(entry)])
    } catch (err) {
      logger.warn(
        { err, workspaceId: entry.workspaceId, action: entry.action },
        "[activity-log] could not record",
      )
    }
  }

  /** A message sent, or not, to the customer of an order. */
  async recordMessage(
    order: { id: string; number: number; workspaceId: string },
    message: { text: string; failed?: boolean },
  ) {
    await this.record({
      workspaceId: order.workspaceId,
      category: "message",
      action: "messageSent",
      order,
      success: !message.failed,
      // A link may carry a bill's secret token.
      message: message.text.replace(LINK, "[link]"),
    })
  }

  async list(filter: ActivityLogFilter & { page: number; perPage: number }) {
    const { page, perPage, ...where } = filter
    const [data, total] = await Promise.all([
      activityLogRepository.list({
        ...where,
        limit: perPage,
        offset: (page - 1) * perPage,
      }),
      activityLogRepository.count(where),
    ])
    return { data, total, pageCount: Math.ceil(total / perPage) }
  }

  /** Everything a filter matches, newest first, as CSV (up to 10,000 rows). */
  async exportCsv(filter: ActivityLogFilter) {
    const rows = await activityLogRepository.list({
      ...filter,
      limit: MAX_EXPORT_ROWS,
      offset: 0,
    })
    const header = [
      "Time",
      "Category",
      "Action",
      "Actor",
      "Name",
      "Order",
      "Subject",
      "Result",
      "Changes",
      "Message",
    ]
    const cells = rows.map((row) => [
      row.createdAt.toISOString(),
      row.category,
      row.action,
      row.actorType,
      row.actorName ?? "",
      row.orderNumber === null ? "" : `#${row.orderNumber}`,
      row.subject ?? "",
      row.success ? "ok" : "failed",
      row.changes ? JSON.stringify(row.changes) : "",
      row.message ?? "",
    ])
    return {
      csv: [header, ...cells]
        .map((row) => row.map(toCsvCell).join(","))
        .join("\r\n"),
      rowCount: rows.length,
      truncated: rows.length === MAX_EXPORT_ROWS,
    }
  }
}

export const activityLogService = new ActivityLogService()
