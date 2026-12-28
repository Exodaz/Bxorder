import { ishipService } from "@chatbotx.io/business"
import {
  possibleErrorsOnFindingResource,
  possibleErrorsOnMutatingResource,
  possibleErrorsOnTransitioningOrder,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { orderScopeForCaller } from "../../orders/lib/order-access"
import { readLabel, readParcel } from "../lib/parcel"
import {
  cancelParcelRequest,
  connectIshipRequest,
  createParcelRequest,
  ishipCouriersResource,
  ishipSettingsRequest,
  ishipStatusResource,
  parcelLabelResource,
  parcelOrderRequest,
  parcelResource,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

/** The order's reference with the caller's order scope. */
const scoped = async (
  context: Parameters<typeof orderScopeForCaller>[0],
  orderId: string,
) => ({
  workspaceId: context.workspace.id,
  orderId,
  scope: await orderScopeForCaller(context),
})

export const ishipPublicRouter = {
  getStatus: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/iship",
      summary: "Get iShip connection",
      description:
        "Whether an iShip account is connected, and the sender and parcel defaults. Never returns the token.",
      tags: ["iShip"],
    })
    .output(ishipStatusResource)
    .errors(possibleErrorsOnFindingResource)
    .handler(({ context }) => ishipService.getStatus(context.workspace.id)),

  connect: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/iship",
      summary: "Connect iShip",
      description:
        "Signs in to iShip once and keeps only the encrypted token. Then call `iship.saveSettings`.",
      tags: ["iShip"],
    })
    .input(connectIshipRequest)
    .output(ishipStatusResource)
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context, input }) => {
      await ishipService.connect({
        ...input,
        workspaceId: context.workspace.id,
      })
      return await ishipService.getStatus(context.workspace.id)
    }),

  saveSettings: workspaceTokenAuthAPI
    .route({
      method: "PUT",
      path: "/v1/iship/settings",
      summary: "Save iShip settings",
      description:
        "The sender address, default courier and parcel size used for every parcel.",
      tags: ["iShip"],
    })
    .input(ishipSettingsRequest)
    .output(ishipStatusResource)
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context, input }) => {
      await ishipService.saveSettings({
        ...input,
        workspaceId: context.workspace.id,
      })
      return await ishipService.getStatus(context.workspace.id)
    }),

  listCouriers: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/iship/couriers",
      summary: "List iShip couriers",
      description: "The couriers the connected iShip account can book.",
      tags: ["iShip"],
    })
    .output(ishipCouriersResource)
    .errors(possibleErrorsOnFindingResource)
    .handler(async ({ context }) => ({
      data: await ishipService.listCouriers(context.workspace.id),
    })),

  disconnect: workspaceTokenAuthAPI
    .route({
      method: "DELETE",
      path: "/v1/iship",
      summary: "Disconnect iShip",
      description:
        "Removes the connection. Booked parcels stay booked with iShip. Does nothing when not connected.",
      successStatus: 204,
      tags: ["iShip"],
    })
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context }) => {
      await ishipService.disconnect(context.workspace.id)
    }),
}

export const orderParcelPublicProcedures = {
  getParcel: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/orders/{id}/parcel",
      summary: "Get order parcel",
      description:
        "Courier, tracking number, COD amount and latest status of the parcel booked for an order; `data` is null before one is booked.",
      tags: ["Orders"],
    })
    .input(parcelOrderRequest)
    .output(parcelResource)
    .errors(possibleErrorsOnFindingResource)
    .handler(async ({ context, input }) =>
      readParcel(await scoped(context, input.id)),
    ),

  createParcel: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/parcel",
      summary: "Book iShip parcel",
      description:
        "Books a real parcel with iShip, which may charge the shop, and messages the customer the tracking number. Needs a paid (or confirmed cash on delivery) THB order with a full Thai address. A `status` of `unknown` means the answer was lost: call `orders.refreshParcel`, never book again.",
      tags: ["Orders"],
    })
    .input(createParcelRequest)
    .output(parcelResource)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(async ({ context, input }) => ({
      data: await ishipService.createParcel({
        ...(await scoped(context, input.id)),
        courierCode: input.courierCode,
      }),
    })),

  refreshParcel: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/parcel/refresh",
      summary: "Check parcel status",
      description:
        "Asks iShip where the parcel is. A collected parcel marks the order shipped. Also runs every 15 minutes.",
      tags: ["Orders"],
    })
    .input(parcelOrderRequest)
    .output(parcelResource)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(async ({ context, input }) => ({
      data: await ishipService.refreshParcel(await scoped(context, input.id)),
    })),

  cancelParcel: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/parcel/cancel",
      summary: "Cancel order parcel",
      description:
        "Cancels a parcel the courier has not collected, with iShip. Refused when iShip gives no reference for it, unless `forget` is true.",
      successStatus: 204,
      tags: ["Orders"],
    })
    .input(cancelParcelRequest)
    .errors(possibleErrorsOnTransitioningOrder)
    .handler(async ({ context, input }) => {
      await ishipService.cancelParcel({
        ...(await scoped(context, input.id)),
        forget: input.forget,
      })
    }),

  getParcelLabel: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/orders/{id}/parcel/label",
      summary: "Get parcel label",
      description:
        "The A6 shipping label to print and stick on the box, returned as a base64 PDF. Needs a booked parcel. Marks the label printed.",
      tags: ["Orders"],
    })
    .input(parcelOrderRequest)
    .output(parcelLabelResource)
    .errors(possibleErrorsOnFindingResource)
    .handler(async ({ context, input }) =>
      readLabel(await scoped(context, input.id)),
    ),
}
