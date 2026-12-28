"use server"

import { orderBulkService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { readLabels } from "../lib/bulk"
import { orderCallerOfAction, orderScopeForCaller } from "../lib/order-access"
import { bulkOrderRequest, bulkOrderStatusRequest } from "../schema/bulk"

const workspaceId = [zodBigintAsString()] as const

export const bulkOrderStatusAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(bulkOrderStatusRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => ({
    results: await orderBulkService.changeStatus({
      workspaceId: ws,
      orderIds: parsedInput.ids,
      to: parsedInput.to,
      actor: { type: "user", userId: ctx.user.id },
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    }),
  }))

export const bulkOrderNotifyAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(bulkOrderRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => ({
    results: await orderBulkService.notifyTracking({
      workspaceId: ws,
      orderIds: parsedInput.ids,
      actor: { type: "user", userId: ctx.user.id },
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    }),
  }))

export const bulkOrderLabelsAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(bulkOrderRequest)
  .action(
    async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) =>
      await readLabels({
        workspaceId: ws,
        orderIds: parsedInput.ids,
        scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
      }),
  )
