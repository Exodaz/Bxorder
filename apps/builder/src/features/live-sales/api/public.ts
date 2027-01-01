import { liveSaleService } from "@chatbotx.io/business"
import {
  possibleErrorsOnDeletingResource,
  possibleErrorsOnFindingResource,
  possibleErrorsOnListingResource,
  possibleErrorsOnLiveSale,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import { pullLiveComments } from "../lib/pull-comments"
import {
  addLiveSaleItemRequest,
  assignLiveCommentRequest,
  createLiveSaleRequest,
  listLiveBroadcastsResponse,
  listLiveSalesResponse,
  liveSaleBoardResource,
  liveSaleIdRequest,
  liveSaleResource,
  pullLiveCommentsResponse,
  removeLiveSaleItemRequest,
  resolveLiveCommentRequest,
  updateLiveSaleRequest,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")
const tags = ["Live Sales"]

export const liveSalesPublicRouter = {
  list: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/live-sales",
      summary: "List live sales",
      description:
        "The newest 100 live sales of the workspace, open and closed.",
      tags,
    })
    .output(listLiveSalesResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context }) => ({
      data: await liveSaleService.list(context.workspace.id),
    })),

  listBroadcasts: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/live-broadcasts",
      summary: "List live broadcasts",
      description:
        "Posts of connected accounts a sale can read comments from: live videos, and Facebook videos and reels.",
      tags,
    })
    .output(listLiveBroadcastsResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context }) => ({
      data: await liveSaleService.listLivePosts(context.workspace.id),
    })),

  create: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/live-sales",
      summary: "Open live sale",
      description:
        "Starts billing comments of a live broadcast. One broadcast has one open sale at a time.",
      tags,
    })
    .input(createLiveSaleRequest)
    .output(liveSaleResource)
    .errors(possibleErrorsOnLiveSale)
    .handler(
      async ({ context, input }) =>
        await liveSaleService.create({
          ...input,
          workspaceId: context.workspace.id,
        }),
    ),

  get: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/live-sales/{id}",
      summary: "Get live sale",
      description:
        "Its items with `stock`, `reserved` (on unpaid bills) and `available` (null when the product is not counted), the newest 500 comments, and bill totals.",
      tags,
    })
    .input(liveSaleIdRequest)
    .output(liveSaleBoardResource)
    .errors(possibleErrorsOnFindingResource)
    .handler(
      async ({ context, input }) =>
        await liveSaleService.get({
          workspaceId: context.workspace.id,
          liveSaleId: input.id,
        }),
    ),

  update: workspaceTokenAuthAPI
    .route({
      method: "PATCH",
      path: "/v1/live-sales/{id}",
      summary: "Update or close live sale",
      description:
        "Changes only the fields given. Send `status: closed` to stop reading comments.",
      tags,
    })
    .input(updateLiveSaleRequest)
    .output(liveSaleResource)
    .errors(possibleErrorsOnLiveSale)
    .handler(async ({ context, input }) => {
      const { id, ...values } = input
      return await liveSaleService.update({
        ...values,
        workspaceId: context.workspace.id,
        liveSaleId: id,
      })
    }),

  addItem: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/live-sales/{id}/items",
      summary: "Add live sale item",
      description:
        "Puts one product or variant on sale under a code, at the price of this sale.",
      successStatus: 204,
      tags,
    })
    .input(addLiveSaleItemRequest)
    .errors(possibleErrorsOnLiveSale)
    .handler(async ({ context, input }) => {
      const { id, ...item } = input
      await liveSaleService.addItem({
        ...item,
        workspaceId: context.workspace.id,
        liveSaleId: id,
      })
    }),

  removeItem: workspaceTokenAuthAPI
    .route({
      method: "DELETE",
      path: "/v1/live-sales/{id}/items/{itemId}",
      summary: "Remove live sale item",
      description:
        "Takes the item off the sale. Bills already made for it stay as they are. With `useSkuCodes` on, a later comment naming the product's SKU adds it back at the product's price.",
      successStatus: 204,
      tags,
    })
    .input(removeLiveSaleItemRequest)
    .errors(possibleErrorsOnDeletingResource)
    .handler(async ({ context, input }) => {
      await liveSaleService.removeItem({
        workspaceId: context.workspace.id,
        liveSaleId: input.id,
        itemId: input.itemId,
      })
    }),

  pullComments: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/live-sales/{id}/pull-comments",
      summary: "Pull live sale comments",
      description:
        "Reads the post's comments from Facebook and queues those the sale has not seen, made since the sale opened. Use it when a comment did not arrive; matching ones are billed like any other.",
      tags,
    })
    .input(liveSaleIdRequest)
    .output(pullLiveCommentsResponse)
    .errors(possibleErrorsOnLiveSale)
    .handler(
      async ({ context, input }) =>
        await pullLiveComments({
          workspaceId: context.workspace.id,
          liveSaleId: input.id,
        }),
    ),

  assignComment: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/live-sales/comments/{commentId}/assign",
      summary: "Bill live comment for item",
      successStatus: 204,
      description:
        "For a comment with no bill, matched or not. Sends the bill to the customer as a private reply.",
      tags,
    })
    .input(assignLiveCommentRequest)
    .errors(possibleErrorsOnLiveSale)
    .handler(async ({ context, input }) => {
      await liveSaleService.assign({
        ...input,
        workspaceId: context.workspace.id,
        actor: { type: "apiToken" },
      })
    }),

  resolveComment: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/live-sales/comments/{commentId}/resolve",
      summary: "Settle waiting live comment",
      description:
        "Merges a waiting comment into the open bill, bills it alone, or dismisses it.",
      successStatus: 204,
      tags,
    })
    .input(resolveLiveCommentRequest)
    .errors(possibleErrorsOnLiveSale)
    .handler(async ({ context, input }) => {
      await liveSaleService.resolve({
        ...input,
        workspaceId: context.workspace.id,
        actor: { type: "apiToken" },
      })
    }),
}
