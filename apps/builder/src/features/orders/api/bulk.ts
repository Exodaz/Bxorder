import { orderBulkService, orderLabelService } from "@chatbotx.io/business"
import {
  possibleErrorsOnMutatingResource,
  possibleErrorsOnTransitioningOrder,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { readLabels } from "../lib/bulk"
import { orderScopeForCaller } from "../lib/order-access"
import {
  bulkLabelsResponse,
  bulkOrderRequest,
  bulkOrderResponse,
  bulkOrderStatusRequest,
} from "../schema/bulk"
import { shippingLabelsResponse } from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

const API_TOKEN_ACTOR = { type: "apiToken" } as const

export const orderBulkPublicProcedures = {
  bulkStatus: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/bulk-status",
      summary: "Change many orders' status",
      description:
        "Makes one move (`accept`, `pack`, `ship`, `conclude`, `cancel`) on each order, with the rules and customer messages of the single-order operation; cancelling refunds an online payment. One order failing stops nothing: read `results`.",
      tags: ["Orders"],
    })
    .input(bulkOrderStatusRequest)
    .output(bulkOrderResponse)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(async ({ context, input }) => ({
      results: await orderBulkService.changeStatus({
        workspaceId: context.workspace.id,
        orderIds: input.ids,
        to: input.to,
        actor: API_TOKEN_ACTOR,
        scope: await orderScopeForCaller(context),
      }),
    })),

  bulkNotify: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/bulk-notify",
      summary: "Send tracking numbers again",
      description:
        "Messages each order's customer its tracking number again, in their direct chat. Orders without a number are reported in `results` and left alone.",
      tags: ["Orders"],
    })
    .input(bulkOrderRequest)
    .output(bulkOrderResponse)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(async ({ context, input }) => ({
      results: await orderBulkService.notifyTracking({
        workspaceId: context.workspace.id,
        orderIds: input.ids,
        actor: API_TOKEN_ACTOR,
        scope: await orderScopeForCaller(context),
      }),
    })),

  shippingLabels: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/shipping-labels",
      summary: "Get shipping label data",
      description:
        "What the store's own 100×150 mm parcel labels show, one per order to deliver: sender, recipient, amount to collect, carrier, tracking number and a staff-only check link. Cancelled and pickup orders are left out; the web app prints them at `/space/{workspaceId}/shipping-labels?ids=`.",
      tags: ["Orders"],
    })
    .input(bulkOrderRequest)
    .output(shippingLabelsResponse)
    .errors(possibleErrorsOnMutatingResource)
    .handler(
      async ({ context, input }) =>
        await orderLabelService.list({
          workspaceId: context.workspace.id,
          orderIds: input.ids,
          scope: await orderScopeForCaller(context),
        }),
    ),

  bulkLabels: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/bulk-labels",
      summary: "Print many parcel labels",
      description:
        "The A6 labels of the orders' booked parcels as one base64 PDF, and marks them printed. Orders without a label are listed in `skipped`.",
      tags: ["Orders"],
    })
    .input(bulkOrderRequest)
    .output(bulkLabelsResponse)
    .errors(possibleErrorsOnMutatingResource)
    .handler(
      async ({ context, input }) =>
        await readLabels({
          workspaceId: context.workspace.id,
          orderIds: input.ids,
          scope: await orderScopeForCaller(context),
        }),
    ),
}
