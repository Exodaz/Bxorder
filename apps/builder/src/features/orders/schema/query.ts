import {
  fulfillmentStatuses,
  orderAdSources,
  paymentMethods,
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
  /** Local calendar days (`YYYY-MM-DD`) of the workspace, both included. */
  from: parseAsString,
  to: parseAsString,
  channel: parseAsArrayOf(parseAsString, ","),
  paymentMethod: parseAsArrayOf(
    parseAsStringLiteral(paymentMethods.options),
    ",",
  ),
  courierCode: parseAsArrayOf(parseAsString, ","),
  labelPrinted: parseAsBoolean,
  adSource: parseAsArrayOf(parseAsStringLiteral(orderAdSources.options), ","),
})
