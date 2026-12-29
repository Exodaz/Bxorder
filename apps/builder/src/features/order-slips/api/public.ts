import { orderService, orderSlipService } from "@chatbotx.io/business"
import {
  fitSlipImage,
  readSlipQr,
} from "@chatbotx.io/business/order-slip/decode"
import { z } from "zod"
import {
  possibleErrorsOnCreatingResource,
  possibleErrorsOnDeletingResource,
  possibleErrorsOnFindingResource,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { orderScopeForCaller } from "../../orders/lib/order-access"
import {
  addOrderSlipRequest,
  listOrderSlipsRequest,
  listOrderSlipsResponse,
  orderSlipImageResponse,
  orderSlipRequest,
  uploadOrderSlipRequest,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

/** The order's reference, refused when it is outside the caller's scope. */
const visibleOrder = async (
  context: Parameters<typeof orderScopeForCaller>[0],
  orderId: string,
) => {
  const ref = { workspaceId: context.workspace.id, orderId }
  await orderService.getDetail({
    ...ref,
    scope: await orderScopeForCaller(context),
  })
  return ref
}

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
      data: await orderSlipService.list(await visibleOrder(context, input.id)),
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
          ...(await visibleOrder(context, input.id)),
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
        ...(await visibleOrder(context, id)),
        readQr: readSlipQr,
        fitImage: fitSlipImage,
      })
    }),

  uploadSlip: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/slip-upload",
      summary: "Upload payment slip",
      description:
        "Keeps a slip image the store already has, for an unpaid bank transfer order. `orders.addSlip` takes one straight from the conversation.",
      tags: ["Orders"],
    })
    .input(uploadOrderSlipRequest)
    .output(z.object({ id: z.string() }))
    .errors(possibleErrorsOnCreatingResource)
    .handler(async ({ context, input }) => {
      const { id, image } = input
      return await orderSlipService.upload({
        ...(await visibleOrder(context, id)),
        image,
        readQr: readSlipQr,
        fitImage: fitSlipImage,
      })
    }),

  verifySlip: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/orders/{id}/slips/{slipId}/verify",
      summary: "Verify payment slip",
      description:
        "Has a slip checked with the bank. When the amount, receiving account and date all agree and the slip is new, the order is marked paid. Read the result with `orders.listSlips`.",
      successStatus: 204,
      tags: ["Orders"],
    })
    .input(orderSlipRequest)
    .errors(possibleErrorsOnCreatingResource)
    .handler(async ({ context, input }) => {
      await orderSlipService.verify({
        ...(await visibleOrder(context, input.id)),
        id: input.slipId,
        fitImage: fitSlipImage,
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
        ...(await visibleOrder(context, input.id)),
        id: input.slipId,
      })
    }),
}
