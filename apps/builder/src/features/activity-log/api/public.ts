import { activityLogService } from "@chatbotx.io/business"
import { possibleErrorsOnListingResource } from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { activityLogFilterOf } from "../lib/filter"
import {
  activityLogFilterRequest,
  exportActivityLogsResponse,
  listActivityLogsRequest,
  listActivityLogsResponse,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

export const activityLogPublicRouter = {
  list: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/activity-logs",
      summary: "List activity log",
      description:
        "What happened in the store and who did it, newest first: orders, payments, shipping, stock, messages to customers, integrations, settings and failures. Kept for one year. Pass `orderNumber` for one bill's history.",
      tags: ["Activity Log"],
    })
    .input(listActivityLogsRequest)
    .output(listActivityLogsResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context, input }) => {
      const { page, perPage, ...filter } = input
      return await activityLogService.list({
        ...(await activityLogFilterOf(context.workspace.id, filter)),
        page,
        perPage,
      })
    }),

  export: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/activity-logs/export",
      summary: "Export activity log",
      description:
        "The entries `activityLogs.list` would return for the same filters, as one CSV (up to 10,000 rows) — what the Download CSV button saves.",
      tags: ["Activity Log"],
    })
    .input(activityLogFilterRequest)
    .output(exportActivityLogsResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(
      async ({ context, input }) =>
        await activityLogService.exportCsv(
          await activityLogFilterOf(context.workspace.id, input),
        ),
    ),
}
