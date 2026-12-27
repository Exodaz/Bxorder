import { thaiAddressService } from "@chatbotx.io/business/thai-address"
import {
  possibleErrorsOnCreatingResource,
  possibleErrorsOnListingResource,
} from "@/lib/orpc/orpc-error-helper"
import { workspaceTokenAuthAPIForScope } from "@/orpc"
import {
  parseThaiAddressRequest,
  parseThaiAddressResponse,
  searchThaiAddressesRequest,
  searchThaiAddressesResponse,
} from "../schema/public"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("ecommerce")

export const thaiAddressesPublicRouter = {
  search: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/thai-addresses",
      summary: "Search Thai addresses",
      description:
        "Up to ten ตำบล/อำเภอ/จังหวัด/postcode combinations matching a word, for filling an order's `shippingAddress` (`line2` = subdistrict, `city` = district, `state` = province).",
      tags: ["Thai Addresses"],
    })
    .input(searchThaiAddressesRequest)
    .output(searchThaiAddressesResponse)
    .errors(possibleErrorsOnListingResource)
    .handler(({ input }) => ({
      data: thaiAddressService.search(input.query),
    })),

  parse: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/thai-addresses/parse",
      summary: "Parse Thai address",
      description:
        "Splits a pasted name, phone and address into fields. A best guess: confirm it with the customer before saving it with `orders.updateDetails`.",
      tags: ["Thai Addresses"],
    })
    .input(parseThaiAddressRequest)
    .output(parseThaiAddressResponse)
    .errors(possibleErrorsOnCreatingResource)
    .handler(({ input }) => thaiAddressService.parse(input.text)),
}
