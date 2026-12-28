"use server"

import { orderFulfillmentService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import {
  orderCallerOfAction,
  orderScopeForCaller,
} from "@/features/orders/lib/order-access"
import { workspaceActionClient } from "@/lib/safe-action"
import {
  markOrderPackedRequest,
  setOrderTrackingRequest,
} from "../schema/public"

const workspaceId = [zodBigintAsString()] as const

export const markOrderPackedAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(markOrderPackedRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    await orderFulfillmentService.markPacked({
      workspaceId: ws,
      orderId: parsedInput.id,
      actor: { type: "user", userId: ctx.user.id },
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
  })

export const setOrderTrackingAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(setOrderTrackingRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const { id, ...tracking } = parsedInput
    await orderFulfillmentService.ship({
      ...tracking,
      workspaceId: ws,
      orderId: id,
      actor: { type: "user", userId: ctx.user.id },
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
  })

export const removeOrderTrackingAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(markOrderPackedRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    await orderFulfillmentService.removeTracking({
      workspaceId: ws,
      orderId: parsedInput.id,
      actor: { type: "user", userId: ctx.user.id },
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
  })
