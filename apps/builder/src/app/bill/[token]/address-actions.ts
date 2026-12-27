"use server"

import { thaiAddressService } from "@chatbotx.io/business/thai-address"
import {
  parseThaiAddressRequest,
  searchThaiAddressesRequest,
} from "@/features/thai-addresses/schema/public"

// Public: a lookup in a fixed, public dataset. Nothing of the store is read.

export async function parseBillAddress(text: string) {
  const input = parseThaiAddressRequest.safeParse({ text })
  return await Promise.resolve(
    input.success ? thaiAddressService.parse(input.data.text) : null,
  )
}

export async function searchBillAddress(query: string) {
  const input = searchThaiAddressesRequest.safeParse({ query })
  return await Promise.resolve(
    input.success ? thaiAddressService.search(input.data.query) : [],
  )
}
