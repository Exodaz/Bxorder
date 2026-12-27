import { orderSlipService } from "@chatbotx.io/business"
import { readSlipQr } from "@chatbotx.io/business/order-slip/decode"
import { z } from "zod"
import {
  possibleErrorsOnCreatingResource,
  possibleErrorsOnDeletingResource,
  possibleErrorsOnFindingResource,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import {
  addOrderSlipRequest,
  listOrderSlipsRequest,
  listOrderSlipsResponse,
  orderSlipImageResponse,
  orderSlipRequest,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

export const orderSlipsPublicProcedures = {
  listSlips: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/orders/{id}/slips",
      summary: "List payment slips",
      description:
        "The slips the customer sent for a bank transfer order. A slip is not proof of payment: check the money arrived before `orders.markPaid`.",
      tags: ["Orders"],
    })
    .input(listOrderSlipsRequest)
    .output(listOrderSlipsResponse)
    .errors(possibleErrorsOnFindingResource)
    .handler(async ({ context, input }) => ({
      data: await orderSlipService.list({
        workspaceId: context.workspace.id,
        orderId: input.id,
      }),
    })),

  getSlipImage: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/orders/{id}/slips/{slipId}",
      summary: "Get payment slip image",
      description:
        "Downloads one slip as base64 with its MIME type, to look at before marking the order paid.",
      tags: ["Orders"],
    })
    .input(orderSlipRequest)
    .output(orderSlipImageResponse)
    .errors(possibleErrorsOnFindingResource)
    .handler(
      async ({ context, input }) =>
        await orderSlipService.image({
          workspaceId: context.workspace.id,
          orderId: input.id,
          id: input.slipId,
        }),
    ),

  addSlip: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/slips",
      summary: "Add payment slip",
      description:
        "Keeps an image the customer sent in the order's conversation as its payment slip.",
      tags: ["Orders"],
    })
    .input(addOrderSlipRequest)
    .output(z.object({ id: z.string() }))
    .errors(possibleErrorsOnCreatingResource)
    .handler(async ({ context, input }) => {
      const { id, ...image } = input
      return await orderSlipService.addFromMessage({
        ...image,
        workspaceId: context.workspace.id,
        orderId: id,
        readQr: readSlipQr,
      })
    }),

  deleteSlip: workspaceTokenAuthAPI
    .route({
      method: "DELETE",
      path: "/v1/orders/{id}/slips/{slipId}",
      summary: "Delete payment slip",
      description:
        "Removes a slip sent by mistake, together with its stored image. The order itself is not changed.",
      successStatus: 204,
      tags: ["Orders"],
    })
    .input(orderSlipRequest)
    .errors(possibleErrorsOnDeletingResource)
    .handler(async ({ context, input }) => {
      await orderSlipService.delete({
        workspaceId: context.workspace.id,
        orderId: input.id,
        id: input.slipId,
      })
    }),
}
