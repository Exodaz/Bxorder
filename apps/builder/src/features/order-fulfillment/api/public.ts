import { orderFulfillmentService } from "@chatbotx.io/business"
import { possibleErrorsOnTransitioningOrder } from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { orderScopeForCaller } from "../../orders/lib/order-access"
import { publicOrderDetailResource } from "../../orders/schema/public"
import {
  markOrderPackedRequest,
  setOrderTrackingRequest,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

const API_TOKEN_ACTOR = { type: "apiToken" } as const

export const orderFulfillmentPublicProcedures = {
  markPacked: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/packed",
      summary: "Mark order packed",
      description:
        "Records that a paid (or confirmed cash on delivery) order is packed and messages the customer. A pending order is accepted first. Refused (`orderFulfillmentRefused`) otherwise. `orders.list` with `readyToPack` is the queue.",
      tags: ["Orders"],
    })
    .input(markOrderPackedRequest)
    .output(publicOrderDetailResource)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(
      async ({ context, input }) =>
        await orderFulfillmentService.markPacked({
          workspaceId: context.workspace.id,
          orderId: input.id,
          actor: API_TOKEN_ACTOR,
          scope: await orderScopeForCaller(context),
        }),
    ),

  setTracking: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/tracking",
      summary: "Set order tracking",
      description:
        "Keeps the parcel's tracking number, marks a packed order shipped and messages the customer the number. On a shipped order it corrects the number and messages them again. `notify: false` sends no tracking message.",
      tags: ["Orders"],
    })
    .input(setOrderTrackingRequest)
    .output(publicOrderDetailResource)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(async ({ context, input }) => {
      const { id, ...tracking } = input
      return await orderFulfillmentService.ship({
        ...tracking,
        workspaceId: context.workspace.id,
        orderId: id,
        actor: API_TOKEN_ACTOR,
        scope: await orderScopeForCaller(context),
      })
    }),

  removeTracking: workspaceTokenAuthAPI
    .route({
      method: "DELETE",
      path: "/v1/orders/{id}/tracking",
      summary: "Remove order tracking",
      description:
        "Takes a wrongly typed tracking number off an open order. The status stays and the customer is not told.",
      tags: ["Orders"],
    })
    .input(markOrderPackedRequest)
    .output(publicOrderDetailResource)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(
      async ({ context, input }) =>
        await orderFulfillmentService.removeTracking({
          workspaceId: context.workspace.id,
          orderId: input.id,
          actor: API_TOKEN_ACTOR,
          scope: await orderScopeForCaller(context),
        }),
    ),
}
