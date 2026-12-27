import {
  fulfillmentStatuses,
  orderAdSources,
  paymentStatuses,
} from "@chatbotx.io/database/partials"
import {
  createSearchParamsCache,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server"

export const listOrdersSearchParams = createSearchParamsCache({
  page: parseAsInteger.withDefault(1),
  perPage: parseAsInteger.withDefault(10),
  keyword: parseAsString,
  readyToPack: parseAsBoolean,
  slipToReview: parseAsBoolean,
  paymentStatus: parseAsArrayOf(
    parseAsStringLiteral(paymentStatuses.options),
    ",",
  ),
  fulfillmentStatus: parseAsArrayOf(
    parseAsStringLiteral(fulfillmentStatuses.options),
    ",",
  ),
  adSource: parseAsArrayOf(parseAsStringLiteral(orderAdSources.options), ","),
})
