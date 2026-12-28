"use server"

import { orderBillService, orderService } from "@chatbotx.io/business"
import { thaiAddressService } from "@chatbotx.io/business/thai-address"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import { workspaceActionClient } from "@/lib/safe-action"
import { orderCallerOfAction, orderScopeForCaller } from "../lib/order-access"
import { updateOrderItemsPublicRequest } from "../schema/public"

const order = [zodBigintAsString(), zodBigintAsString()] as const
const workspace = [zodBigintAsString()] as const

export const updateOrderItemsAction = workspaceActionClient
  .bindArgsSchemas(order)
  .inputSchema(updateOrderItemsPublicRequest.omit({ id: true }))
  .action(
    async ({
      ctx,
      bindArgsParsedInputs: [workspaceId, orderId],
      parsedInput,
    }) => {
      await orderService.updateItems({
        ...parsedInput,
        workspaceId,
        orderId,
        actor: { type: "user", userId: ctx.user.id },
        scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
      })
    },
  )

export const getOrderBillLinkAction = workspaceActionClient
  .bindArgsSchemas(order)
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId, orderId] }) => {
    // Refuses an order outside the member's scope.
    await orderService.getDetail({
      workspaceId,
      orderId,
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
    return await orderBillService.getLink({ workspaceId, orderId })
  })

export const searchOrderAddressAction = workspaceActionClient
  .bindArgsSchemas(workspace)
  .inputSchema(z.object({ query: z.string().max(100) }))
  .action(async ({ parsedInput }) =>
    thaiAddressService.search(parsedInput.query),
  )

export const parseOrderAddressAction = workspaceActionClient
  .bindArgsSchemas(workspace)
  .inputSchema(z.object({ text: z.string().max(2000) }))
  .action(async ({ parsedInput }) => thaiAddressService.parse(parsedInput.text))
