"use server"

import { activityLogService } from "@chatbotx.io/business"
import { workspaceIdrequestParams } from "@/features/common/schema"
import { assertWorkspaceSuperAdmin } from "@/lib/auth/assert-workspace-super-admin"
import { workspaceActionClientAllowExpired } from "@/lib/safe-action"
import { activityLogFilterOf } from "../lib/filter"
import { activityLogFilterRequest } from "../schema/public"

/** The same `activityLogService.exportCsv` the public procedure calls. */
export const exportActivityLogAction = workspaceActionClientAllowExpired
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(activityLogFilterRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await assertWorkspaceSuperAdmin(workspaceId)
    return await activityLogService.exportCsv(
      await activityLogFilterOf(workspaceId, parsedInput),
    )
  })
