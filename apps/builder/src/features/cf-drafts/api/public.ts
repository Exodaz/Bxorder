import { orderCfService } from "@chatbotx.io/business/order-cf"
import {
  possibleErrorsOnDeletingResource,
  possibleErrorsOnListingResource,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import {
  cfDraftIdRequest,
  listCfDraftsRequest,
  listCfDraftsResponse,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

export const cfDraftsPublicRouter = {
  list: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/cf-drafts",
      summary: "List CF requests",
      description:
        "What a contact asked for with `CF <code>` in chat or comments and nobody has ordered yet. Create the order with `orders.create`, then delete these.",
      tags: ["CF Requests"],
    })
    .input(listCfDraftsRequest)
    .output(listCfDraftsResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context, input }) => ({
      data: await orderCfService.list({
        workspaceId: context.workspace.id,
        contactId: input.contactId,
      }),
    })),

  delete: workspaceTokenAuthAPI
    .route({
      method: "DELETE",
      path: "/v1/cf-drafts/{id}",
      summary: "Delete CF request",
      description:
        "Removes a CF request that was ordered or is not wanted. No order changes.",
      successStatus: 204,
      tags: ["CF Requests"],
    })
    .input(cfDraftIdRequest)
    .errors(possibleErrorsOnDeletingResource)
    .handler(async ({ context, input }) => {
      await orderCfService.delete({
        workspaceId: context.workspace.id,
        id: input.id,
      })
    }),
}
