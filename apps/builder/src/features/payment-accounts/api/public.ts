import { storePaymentAccountService } from "@chatbotx.io/business"
import {
  possibleErrorsOnCreatingResource,
  possibleErrorsOnDeletingResource,
  possibleErrorsOnListingResource,
  possibleErrorsOnMutatingResource,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import {
  createPaymentAccountRequest,
  listPaymentAccountsResponse,
  paymentAccountIdRequest,
  paymentAccountResource,
  updatePaymentAccountRequest,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

export const paymentAccountsPublicRouter = {
  list: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/payment-accounts",
      summary: "List bank accounts",
      description:
        "The bank accounts customers are asked to transfer to. Pass an id as `paymentAccountId` to `orders.create`.",
      tags: ["Payment Accounts"],
    })
    .output(listPaymentAccountsResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context }) => ({
      data: await storePaymentAccountService.list(context.workspace.id),
    })),

  create: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/payment-accounts",
      summary: "Add bank account",
      description:
        "Adds a bank account customers can pay into. It decides where the store's money goes: only use details the store owner gave you.",
      tags: ["Payment Accounts"],
    })
    .input(createPaymentAccountRequest)
    .output(paymentAccountResource)
    .errors(possibleErrorsOnCreatingResource)
    .handler(
      async ({ context, input }) =>
        await storePaymentAccountService.create({
          ...input,
          workspaceId: context.workspace.id,
        }),
    ),

  update: workspaceTokenAuthAPI
    .route({
      method: "PATCH",
      path: "/v1/payment-accounts/{id}",
      summary: "Update bank account",
      description:
        "Changes a bank account. Orders already placed keep the details they were given.",
      tags: ["Payment Accounts"],
    })
    .input(updatePaymentAccountRequest)
    .output(paymentAccountResource)
    .errors(possibleErrorsOnMutatingResource)
    .handler(async ({ context, input }) => {
      const { id, ...values } = input
      return await storePaymentAccountService.update({
        workspaceId: context.workspace.id,
        id,
        values,
      })
    }),

  delete: workspaceTokenAuthAPI
    .route({
      method: "DELETE",
      path: "/v1/payment-accounts/{id}",
      summary: "Delete bank account",
      description: "Deletes a bank account. Sent bills keep its details.",
      successStatus: 204,
      tags: ["Payment Accounts"],
    })
    .input(paymentAccountIdRequest)
    .errors(possibleErrorsOnDeletingResource)
    .handler(async ({ context, input }) => {
      await storePaymentAccountService.delete({
        workspaceId: context.workspace.id,
        id: input.id,
      })
    }),
}
