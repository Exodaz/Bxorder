"use server"

import { stockroomService } from "@chatbotx.io/business"
import { workspaceIdrequestParams } from "@/features/common/schema"
import { workspaceActionClient } from "@/lib/safe-action"

export const syncStockroomAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .action(
    async ({ bindArgsParsedInputs: [workspaceId] }) =>
      await stockroomService.sync(workspaceId),
  )
