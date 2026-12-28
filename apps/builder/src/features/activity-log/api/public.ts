import { activityLogService } from "@chatbotx.io/business"
import { hasWorkspacePermission } from "@chatbotx.io/business/workspace-member/permissions"
import { permissionRequiredException } from "@/lib/auth/permission-required-exception"
import { possibleErrorsOnListingResource } from "@/lib/orpc/orpc-error-helper"
import type { MemberScopeContext } from "@/lib/public-api/member-scope"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { activityLogFilterOf } from "../lib/filter"
import {
  activityLogFilterRequest,
  exportActivityLogsResponse,
  listActivityLogsRequest,
  listActivityLogsResponse,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

/**
 * The log holds every customer's details: a workspace token (its owner's) or a
 * super admin only. A member's own token has `member`.
 */
const assertMayRead = async (context: MemberScopeContext) => {
  if (
    context.member &&
    !hasWorkspacePermission(context.member.permissions, "superAdmin")
  ) {
    throw await permissionRequiredException()
  }
}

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
      await assertMayRead(context)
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
    .handler(async ({ context, input }) => {
      await assertMayRead(context)
      return await activityLogService.exportCsv(
        await activityLogFilterOf(context.workspace.id, input),
      )
    }),
}
