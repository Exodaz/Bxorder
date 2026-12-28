"use server"

import { orderService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { orderCallerOfAction, orderScopeForCaller } from "../lib/order-access"
import { setOrderPaymentMethodRequest } from "../schema/public"

const order = [zodBigintAsString(), zodBigintAsString()] as const

type Context = Parameters<typeof orderCallerOfAction>[0]

const correctionOf = async (
  ctx: Context,
  workspaceId: string,
  orderId: string,
) => ({
  workspaceId,
  orderId,
  actor: { type: "user" as const, userId: ctx.user.id },
  scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
})

export const undoOrderPaymentAction = workspaceActionClient
  .bindArgsSchemas(order)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId, orderId] }) => {
    await orderService.undoPayment(
      await correctionOf(ctx, workspaceId, orderId),
    )
  })

export const reopenOrderAction = workspaceActionClient
  .bindArgsSchemas(order)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId, orderId] }) => {
    await orderService.reopen(await correctionOf(ctx, workspaceId, orderId))
  })

export const setOrderPaymentMethodAction = workspaceActionClient
  .bindArgsSchemas(order)
  .inputSchema(setOrderPaymentMethodRequest.omit({ id: true }))
  .action(
    async ({
      ctx,
      bindArgsParsedInputs: [workspaceId, orderId],
      parsedInput,
    }) => {
      await orderService.setPaymentMethod({
        ...parsedInput,
        ...(await correctionOf(ctx, workspaceId, orderId)),
      })
    },
  )
