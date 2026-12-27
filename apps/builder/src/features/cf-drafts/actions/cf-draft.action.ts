"use server"

import { orderService } from "@chatbotx.io/business"
import { orderCfService } from "@chatbotx.io/business/order-cf"
import { zodBigintAsString } from "@chatbotx.io/utils"
import {
  orderCallerOfAction,
  orderScopeForCaller,
} from "@/features/orders/lib/order-access"
import { workspaceActionClient } from "@/lib/safe-action"
import { cfDraftIdRequest, listCfDraftsRequest } from "../schema/public"

const workspaceId = [zodBigintAsString()] as const

/** Refuses a contact whose orders the member may not see. */
const assertContactVisible = async (
  ctx: Parameters<typeof orderCallerOfAction>[0],
  ref: { workspaceId: string; contactId: string },
) => {
  await orderService.list({
    ...ref,
    perPage: 1,
    scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
  })
}

export const listCfDraftsAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(listCfDraftsRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const ref = { workspaceId: ws, contactId: parsedInput.contactId }
    await assertContactVisible(ctx, ref)
    return await orderCfService.list(ref)
  })

export const deleteCfDraftAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(cfDraftIdRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const ref = { workspaceId: ws, id: parsedInput.id }
    const draft = await orderCfService.find(ref)
    await assertContactVisible(ctx, {
      workspaceId: ws,
      contactId: draft.contactId,
    })
    await orderCfService.delete(ref)
  })
