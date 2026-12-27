import { stockroomService } from "@chatbotx.io/business"
import {
  possibleErrorsOnFindingResource,
  possibleErrorsOnMutatingResource,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import {
  connectStockroomRequest,
  stockroomStatusResource,
  stockroomSyncResource,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

export const stockroomPublicRouter = {
  getStatus: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/stockroom",
      summary: "Get Stockroom connection",
      description:
        "Whether a Stockroom warehouse is connected, its last sync, and the units ready, reserved, ordered and sent. Never returns the key.",
      tags: ["Stockroom"],
    })
    .output(stockroomStatusResource)
    .errors(possibleErrorsOnFindingResource)
    .handler(({ context }) => stockroomService.getStatus(context.workspace.id)),

  connect: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/stockroom",
      summary: "Connect Stockroom",
      description:
        "Connects a Stockroom warehouse as the source of stock. The address and key are checked first and the key is stored encrypted. Save the store settings (currency) before connecting. Then call `stockroom.sync`, or wait for the sync that runs every 5 minutes. Replaces any previous connection.",
      tags: ["Stockroom"],
    })
    .input(connectStockroomRequest)
    .output(stockroomStatusResource)
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context, input }) => {
      await stockroomService.connect({
        ...input,
        workspaceId: context.workspace.id,
      })
      return await stockroomService.getStatus(context.workspace.id)
    }),

  sync: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/stockroom/sync",
      summary: "Sync stock from Stockroom",
      description:
        "Reads all stock and updates each mirrored product's stock per colour and size. New Stockroom products are added as drafts with their prices; names, prices, images and status of existing products are never changed.",
      tags: ["Stockroom"],
    })
    .output(stockroomSyncResource)
    .errors(possibleErrorsOnMutatingResource)
    .handler(({ context }) => stockroomService.sync(context.workspace.id)),

  disconnect: workspaceTokenAuthAPI
    .route({
      method: "DELETE",
      path: "/v1/stockroom",
      summary: "Disconnect Stockroom",
      description:
        "Removes the connection. Products and their last stock are kept. Does nothing when not connected.",
      successStatus: 204,
      tags: ["Stockroom"],
    })
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context }) => {
      await stockroomService.disconnect(context.workspace.id)
    }),
}
