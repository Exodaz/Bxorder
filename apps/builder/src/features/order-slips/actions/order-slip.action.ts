"use server"

import { orderService, orderSlipService } from "@chatbotx.io/business"
import {
  fitSlipImage,
  readSlipQr,
} from "@chatbotx.io/business/order-slip/decode"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import {
  orderCallerOfAction,
  orderScopeForCaller,
} from "@/features/orders/lib/order-access"
import { workspaceActionClient } from "@/lib/safe-action"
import {
  addOrderSlipRequest,
  orderSlipRequest,
  uploadOrderSlipRequest,
} from "../schema/public"

const workspaceId = [zodBigintAsString()] as const

type Caller = Parameters<typeof orderCallerOfAction>[0]

/** Refuses an order outside the member's scope. */
const assertOrderVisible = async (
  ctx: Caller,
  ref: { workspaceId: string; orderId: string },
) => {
  await orderService.getDetail({
    ...ref,
    scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
  })
}

export const listOrderSlipsAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(z.object({ id: zodBigintAsString() }))
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const ref = { workspaceId: ws, orderId: parsedInput.id }
    await assertOrderVisible(ctx, ref)
    return await orderSlipService.list(ref)
  })

export const getOrderSlipImageAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(orderSlipRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const ref = { workspaceId: ws, orderId: parsedInput.id }
    await assertOrderVisible(ctx, ref)
    return await orderSlipService.image({ ...ref, id: parsedInput.slipId })
  })

export const addOrderSlipAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(addOrderSlipRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const { id, ...image } = parsedInput
    const ref = { workspaceId: ws, orderId: id }
    await assertOrderVisible(ctx, ref)
    await orderSlipService.addFromMessage({
      ...ref,
      ...image,
      readQr: readSlipQr,
      fitImage: fitSlipImage,
    })
  })

export const uploadOrderSlipAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(uploadOrderSlipRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const ref = { workspaceId: ws, orderId: parsedInput.id }
    await assertOrderVisible(ctx, ref)
    await orderSlipService.upload({
      ...ref,
      image: parsedInput.image,
      readQr: readSlipQr,
      fitImage: fitSlipImage,
    })
  })

export const verifyOrderSlipAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(orderSlipRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const ref = { workspaceId: ws, orderId: parsedInput.id }
    await assertOrderVisible(ctx, ref)
    await orderSlipService.verify({
      ...ref,
      id: parsedInput.slipId,
      fitImage: fitSlipImage,
    })
  })

export const deleteOrderSlipAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(orderSlipRequest)
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const ref = { workspaceId: ws, orderId: parsedInput.id }
    await assertOrderVisible(ctx, ref)
    await orderSlipService.delete({ ...ref, id: parsedInput.slipId })
  })

/** The orders an image in this conversation could be the slip of. */
export const listSlipTargetOrdersAction = workspaceActionClient
  .bindArgsSchemas(workspaceId)
  .inputSchema(z.object({ conversationId: zodBigintAsString() }))
  .action(async ({ ctx, bindArgsParsedInputs: [ws], parsedInput }) => {
    const orders = await orderSlipService.targets({
      workspaceId: ws,
      conversationId: parsedInput.conversationId,
    })
    const visible = await Promise.all(
      orders.map((order) =>
        assertOrderVisible(ctx, { workspaceId: ws, orderId: order.id }).then(
          () => order,
          () => null,
        ),
      ),
    )
    return visible.filter((order) => order !== null)
  })
