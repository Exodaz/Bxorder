"use server"

import { orderBillService, orderService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { orderCallerOfAction, orderScopeForCaller } from "../lib/order-access"
import { resolveOrderContact } from "../lib/order-contact"
import {
  createInboxOrderRequest,
  updateOrderDetailsRequest,
} from "../schema/action"

/**
 * Creates an order for the customer of the conversation the member has open —
 * the same `orderService.place` `orders.create` calls with `conversationId`.
 */
export const createInboxOrderAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString().nullable()])
  .inputSchema(createInboxOrderRequest)
  .action(
    async ({
      ctx: { user, workspace, workspaceMember },
      bindArgsParsedInputs: [workspaceId, conversationId],
      parsedInput,
    }) => {
      const order = await orderService.place({
        ...parsedInput,
        workspaceId,
        source: "manual",
        actor: { type: "user", userId: user.id },
        contact: await resolveOrderContact(
          orderCallerOfAction({ workspace, workspaceMember, user }),
          { conversationId },
        ),
      })
      return { id: order.id, number: order.number }
    },
  )

/** Records the customer's payment, as `orders.markPaid`, in the member's order scope. */
export const markOrderPaidAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId, orderId] }) => {
    const { purchase } = await orderService.markPaid({
      workspaceId,
      orderId,
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
    return { purchase }
  })

/** Corrects an open order's customer, address or note, as `orders.updateDetails`, in the member's order scope. */
export const updateOrderDetailsAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .inputSchema(updateOrderDetailsRequest)
  .action(
    async ({
      ctx,
      bindArgsParsedInputs: [workspaceId, orderId],
      parsedInput,
    }) => {
      await orderService.updateCustomerDetails({
        ...parsedInput,
        workspaceId,
        orderId,
        scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
      })
    },
  )

/** Sends the customer their bill, as `orders.sendBill`, in the member's order scope. */
export const sendOrderBillAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .action(async ({ ctx, bindArgsParsedInputs: [workspaceId, orderId] }) => {
    // Refuses an order outside the member's scope.
    await orderService.getDetail({
      workspaceId,
      orderId,
      scope: await orderScopeForCaller(orderCallerOfAction(ctx)),
    })
    await orderBillService.send({ workspaceId, orderId })
  })
