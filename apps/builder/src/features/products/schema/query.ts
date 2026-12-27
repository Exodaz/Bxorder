import { getSortingStateParser } from "@chatbotx.io/ui/lib/parsers"
import {
  createSearchParamsCache,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server"
import z from "zod"
import { basePaginationRequest } from "@/lib/pagination"
import { type ProductResource, productResource } from "./resource"

const stockStatuses = ["available", "soldOut"] as const

export const listProductsSearchParams = createSearchParamsCache({
  page: parseAsInteger.withDefault(1),
  perPage: parseAsInteger.withDefault(10),
  sort: getSortingStateParser<ProductResource>().withDefault([
    { id: "createdAt", desc: true },
  ]),
  name: parseAsString,
  categoryId: parseAsString,
  stockStatus: parseAsStringLiteral(stockStatuses).withDefault("available"),
})

export type ListProductsSearchParams = Awaited<
  ReturnType<typeof listProductsSearchParams.parse>
> & {
  workspaceId: string
}

export const listProductsRequest = basePaginationRequest.extend({
  name: z
    .string()
    .nullish()
    .describe(
      "Case-insensitive substring match against the product's name, SKU or CF code, or a variant's SKU or CF code.",
    ),
  categoryId: z
    .string()
    .regex(/^\d+$/)
    .nullish()
    .describe(
      "Restrict to products in this category. Get it from `productCategories.list`.",
    ),
  stockStatus: z
    .enum(stockStatuses)
    .nullish()
    .describe(
      "`soldOut` lists warehouse (Stockroom) products with no stock left; `available` leaves those out. Omit for every product.",
    ),
})
export type ListProductsRequest = z.infer<typeof listProductsRequest>

export const listProductsResponse = z.object({
  data: z.array(productResource),
  pageCount: z.number(),
})
export type ListProductsResponse = z.infer<typeof listProductsResponse>
