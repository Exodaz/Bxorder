import { type OrderActor, orderService } from "@chatbotx.io/business"
import { possibleErrorsOnCorrectingOrder } from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { orderScopeForCaller } from "../lib/order-access"
import {
  orderIdRequest,
  publicOrderDetailResource,
  setOrderPaymentMethodRequest,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

const API_TOKEN_ACTOR: OrderActor = { type: "apiToken" }

/** The corrections of an open order, as the order page offers them. */
export const orderCorrectionPublicProcedures = {
  undoPayment: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/undo-payment",
      summary: "Undo order payment",
      description:
        "Takes back a payment recorded by mistake (`cod` or `bankTransfer` only): the order is `unpaid` again and can be corrected. Refused for a completed or cancelled order. The customer is not told.",
      tags: ["Orders"],
    })
    .input(orderIdRequest)
    .output(publicOrderDetailResource)
    .errors(possibleErrorsOnCorrectingOrder)
    .handler(
      async ({ context, input }) =>
        await orderService.undoPayment({
          workspaceId: context.workspace.id,
          orderId: input.id,
          actor: API_TOKEN_ACTOR,
          scope: await orderScopeForCaller(context),
        }),
    ),

  reopen: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/reopen",
      summary: "Move shipped order back to accepted",
      description:
        "For an order marked shipped by mistake. Stock stays taken, the tracking number stays (remove it with `orders.removeTracking`) and the customer is not told. Refused while a booked parcel waits for its courier.",
      tags: ["Orders"],
    })
    .input(orderIdRequest)
    .output(publicOrderDetailResource)
    .errors(possibleErrorsOnCorrectingOrder)
    .handler(
      async ({ context, input }) =>
        await orderService.reopen({
          workspaceId: context.workspace.id,
          orderId: input.id,
          actor: API_TOKEN_ACTOR,
          scope: await orderScopeForCaller(context),
        }),
    ),

  setPaymentMethod: workspaceTokenAuthAPI
    .route({
      method: "PUT",
      path: "/v1/orders/{id}/payment-method",
      summary: "Change order payment method",
      description:
        "Switches an unpaid order between cash on delivery and bank transfer, or to another receiving account. A paid order is refused: `orders.undoPayment` first. An order paid online keeps its method (`orderPaymentNotManual`).",
      tags: ["Orders"],
    })
    .input(setOrderPaymentMethodRequest)
    .output(publicOrderDetailResource)
    .errors(possibleErrorsOnCorrectingOrder)
    .handler(async ({ context, input }) => {
      const { id, ...payment } = input
      return await orderService.setPaymentMethod({
        ...payment,
        workspaceId: context.workspace.id,
        orderId: id,
        actor: API_TOKEN_ACTOR,
        scope: await orderScopeForCaller(context),
      })
    }),
}
