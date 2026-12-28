import { orderBillService, orderService } from "@chatbotx.io/business"
import { z } from "zod"
import {
  possibleErrorsOnFindingResource,
  possibleErrorsOnPlacingOrder,
  possibleErrorsOnTransitioningOrder,
  possibleErrorsOnUpdatingOrderDetails,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { orderScopeForCaller } from "../lib/order-access"
import {
  orderIdRequest,
  publicOrderDetailResource,
  updateOrderItemsPublicRequest,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

export const orderEditPublicProcedures = {
  updateItems: workspaceTokenAuthAPI
    .route({
      method: "PUT",
      path: "/v1/orders/{id}/items",
      summary: "Change order items",
      description:
        "Replaces the lines, delivery cost and discounts of a pending or accepted order nobody has paid and with no booked parcel (`orderNotEditable` otherwise). `items` is the whole new list. Left out, `shippingTotal`, `discountAmount` and `discountCode` stay as they are; `discountAmount: null` or `discountCode: null` removes it. Prices follow the products unless a line names `unitPrice`; stock is returned and taken again, the discount code is checked again and open payment pages are closed. The customer is not messaged.",
      tags: ["Orders"],
    })
    .input(updateOrderItemsPublicRequest)
    .output(publicOrderDetailResource)
    .errors({
      ...possibleErrorsOnPlacingOrder,
      ...possibleErrorsOnTransitioningOrder,
      ...possibleErrorsOnUpdatingOrderDetails,
    })
    .handler(async ({ context, input }) => {
      const { id, ...terms } = input
      return await orderService.updateItems({
        ...terms,
        workspaceId: context.workspace.id,
        orderId: id,
        actor: { type: "apiToken" },
        scope: await orderScopeForCaller(context),
      })
    }),

  billLink: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/orders/{id}/bill-link",
      summary: "Get bill link",
      description:
        "The address of the order's public bill page, made on first use. Nothing is sent to the customer; `orders.sendBill` does that.",
      tags: ["Orders"],
    })
    .input(orderIdRequest)
    .output(z.object({ url: z.string() }))
    .errors(possibleErrorsOnFindingResource)
    .handler(async ({ context, input }) => {
      const ref = { workspaceId: context.workspace.id, orderId: input.id }
      // Refuses an order outside the caller's scope.
      await orderService.getDetail({
        ...ref,
        scope: await orderScopeForCaller(context),
      })
      return await orderBillService.getLink(ref)
    }),
}
