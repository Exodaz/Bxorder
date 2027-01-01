import { liveSaleService } from "@chatbotx.io/business"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"
import {
  workspaceAuthorizedMidddleware,
  workspacePermissionMiddleware,
} from "@/middlewares/auth"
import { authorizedAPI } from "@/orpc"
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

const workspace = { workspaceId: zodBigintAsString() }
const base = "/workspaces/{workspaceId}/live-sales"
const tags = ["Live Sales"]

const inWorkspace = z.object(workspace)

/** A procedure for a member of the workspace holding `ecommerce`. */
const memberAPI = <TInput extends typeof inWorkspace>(
  route: Parameters<typeof authorizedAPI.route>[0],
  input: TInput,
) =>
  authorizedAPI
    .route(route)
    .input(input)
    .use(
      workspaceAuthorizedMidddleware,
      (value) => (value as z.infer<typeof inWorkspace>).workspaceId,
    )
    .use(
      workspacePermissionMiddleware("ecommerce"),
      (value) => (value as z.infer<typeof inWorkspace>).workspaceId,
    )

/** The `liveSales.*` public procedures, for the signed-in member's screen. */
export const liveSalesAuthorizedAPI = {
  listLiveSalesAPI: memberAPI(
    { method: "GET", path: base, summary: "List live sales", tags },
    inWorkspace,
  )
    .output(listLiveSalesResponse)
    .handler(async ({ input }) => ({
      data: await liveSaleService.list(input.workspaceId),
    })),

  listLiveBroadcastsAPI: memberAPI(
    {
      method: "GET",
      path: "/workspaces/{workspaceId}/live-broadcasts",
      summary: "List live broadcasts",
      tags,
    },
    inWorkspace,
  )
    .output(listLiveBroadcastsResponse)
    .handler(async ({ input }) => ({
      data: await liveSaleService.listLivePosts(input.workspaceId),
    })),

  createLiveSaleAPI: memberAPI(
    { method: "POST", path: base, summary: "Open a live sale", tags },
    createLiveSaleRequest.extend(workspace),
  )
    .output(liveSaleResource)
    .handler(async ({ input }) => await liveSaleService.create(input)),

  getLiveSaleAPI: memberAPI(
    {
      method: "GET",
      path: `${base}/{id}`,
      summary: "Get a live sale",
      tags,
    },
    liveSaleIdRequest.extend(workspace),
  )
    .output(liveSaleBoardResource)
    .handler(
      async ({ input }) =>
        await liveSaleService.get({
          workspaceId: input.workspaceId,
          liveSaleId: input.id,
        }),
    ),

  updateLiveSaleAPI: memberAPI(
    {
      method: "PATCH",
      path: `${base}/{id}`,
      summary: "Update a live sale",
      tags,
    },
    updateLiveSaleRequest.extend(workspace),
  )
    .output(liveSaleResource)
    .handler(async ({ input }) => {
      const { id, ...values } = input
      return await liveSaleService.update({ ...values, liveSaleId: id })
    }),

  addLiveSaleItemAPI: memberAPI(
    {
      method: "POST",
      path: `${base}/{id}/items`,
      summary: "Put a product on sale",
      tags,
    },
    addLiveSaleItemRequest.extend(workspace),
  ).handler(async ({ input }) => {
    const { id, ...item } = input
    await liveSaleService.addItem({ ...item, liveSaleId: id })
  }),

  removeLiveSaleItemAPI: memberAPI(
    {
      method: "DELETE",
      path: `${base}/{id}/items/{itemId}`,
      summary: "Take a product off sale",
      tags,
    },
    removeLiveSaleItemRequest.extend(workspace),
  ).handler(async ({ input }) => {
    await liveSaleService.removeItem({
      workspaceId: input.workspaceId,
      liveSaleId: input.id,
      itemId: input.itemId,
    })
  }),

  pullLiveCommentsAPI: memberAPI(
    {
      method: "POST",
      path: `${base}/{id}/pull-comments`,
      summary: "Pull a live sale's comments",
      tags,
    },
    liveSaleIdRequest.extend(workspace),
  )
    .output(pullLiveCommentsResponse)
    .handler(
      async ({ input }) =>
        await pullLiveComments({
          workspaceId: input.workspaceId,
          liveSaleId: input.id,
        }),
    ),

  assignLiveCommentAPI: memberAPI(
    {
      method: "POST",
      path: `${base}/comments/{commentId}/assign`,
      summary: "Bill a live comment",
      tags,
    },
    assignLiveCommentRequest.safeExtend(workspace),
  ).handler(async ({ context, input }) => {
    await liveSaleService.assign({
      ...input,
      actor: { type: "user", userId: context.user?.id },
    })
  }),

  resolveLiveCommentAPI: memberAPI(
    {
      method: "POST",
      path: `${base}/comments/{commentId}/resolve`,
      summary: "Settle a live comment",
      tags,
    },
    resolveLiveCommentRequest.extend(workspace),
  ).handler(async ({ context, input }) => {
    await liveSaleService.resolve({
      ...input,
      actor: { type: "user", userId: context.user?.id },
    })
  }),
}
