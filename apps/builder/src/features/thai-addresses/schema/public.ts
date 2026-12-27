import { z } from "zod"

export const searchThaiAddressesRequest = z.object({
  query: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .describe("Part of a ตำบล, อำเภอ, จังหวัด or postcode, in Thai."),
})

export const parseThaiAddressRequest = z.object({
  text: z
    .string()
    .min(1)
    .max(1000)
    .describe("Name, phone and address as the customer typed them."),
})

export const thaiAddressResource = z.object({
  subdistrict: z.string().describe("ตำบล / แขวง"),
  district: z.string().describe("อำเภอ / เขต"),
  province: z.string().describe("จังหวัด"),
  zip: z.string(),
})

export const searchThaiAddressesResponse = z.object({
  data: z.array(thaiAddressResource),
})

export const parseThaiAddressResponse = thaiAddressResource.partial().extend({
  name: z.string().optional(),
  phone: z.string().optional(),
  line1: z.string().optional().describe("House number, village, street."),
})
