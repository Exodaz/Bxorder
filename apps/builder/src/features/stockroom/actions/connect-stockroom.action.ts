"use server"

import { stockroomService } from "@chatbotx.io/business"
import { workspaceIdrequestParams } from "@/features/common/schema"
import { workspaceActionClient } from "@/lib/safe-action"
import { connectStockroomRequest } from "../schema/public"

/** The same connect `stockroom.connect` makes. */
export const connectStockroomAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(connectStockroomRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
    await stockroomService.connect({ ...parsedInput, workspaceId })
  })
