import { zodBigintAsString } from "@chatbotx.io/utils"
import { z } from "zod"

const line = z.string().trim().min(1).max(200)
const thaiPhone = z
  .string()
  .transform((value) => value.replace(/\D/g, ""))
  .pipe(z.string().regex(/^0\d{8,9}$/))

export const connectIshipRequest = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+ -]{8,20}$/)
    .describe("iShip account phone."),
  password: z
    .string()
    .min(1)
    .max(200)
    .describe("iShip account password. Used once to get a token, not stored."),
})
export type ConnectIshipRequest = z.infer<typeof connectIshipRequest>

export const ishipSettingsRequest = z.object({
  senderName: line.describe("Sender name printed on the parcel."),
  senderPhone: thaiPhone.describe("Sender phone."),
  senderAddress: line.describe("House number, building, road."),
  senderSubdistrict: line.describe("ตำบล / แขวง."),
  senderDistrict: line.describe("อำเภอ / เขต."),
  senderProvince: line.describe("จังหวัด."),
  senderZip: z
    .string()
    .trim()
    .regex(/^\d{5}$/)
    .describe("Postcode."),
  courierCode: line.describe("Default courier, from `iship.listCouriers`."),
  categoryId: z.coerce
    .number()
    .int()
    .min(0)
    .max(99)
    .describe(
      "Parcel type: 0 documents, 1 dry food, 2 goods, 3 IT, 4 clothes, 5 media, 6 car parts, 7 shoes and bags, 8 sports, 9 cosmetics, 10 furniture, 11 fruit, 99 other.",
    ),
  weightGrams: z.coerce.number().int().min(1).max(100_000).describe("Grams."),
  widthCm: z.coerce.number().int().min(1).max(300).describe("Box width, cm."),
  lengthCm: z.coerce.number().int().min(1).max(300).describe("Box length, cm."),
  heightCm: z.coerce.number().int().min(1).max(300).describe("Box height, cm."),
})
export type IshipSettingsRequest = z.input<typeof ishipSettingsRequest>

export const ishipStatusResource = z.object({
  connected: z.boolean(),
  tokenExpiresAt: z.date().nullable(),
  settings: z
    .object({
      senderName: z.string(),
      senderPhone: z.string(),
      senderAddress: z.string(),
      senderSubdistrict: z.string(),
      senderDistrict: z.string(),
      senderProvince: z.string(),
      senderZip: z.string(),
      courierCode: z.string(),
      categoryId: z.number(),
      weightGrams: z.number(),
      widthCm: z.number(),
      lengthCm: z.number(),
      heightCm: z.number(),
    })
    .nullable(),
})
export type IshipStatus = z.infer<typeof ishipStatusResource>

export const ishipCouriersResource = z.object({
  data: z.array(z.object({ code: z.string(), name: z.string() })),
})

export const parcelOrderRequest = z.object({
  id: zodBigintAsString().describe("Order id, from `orders.list`."),
})

export const createParcelRequest = parcelOrderRequest.extend({
  courierCode: z
    .string()
    .trim()
    .max(50)
    .nullish()
    .describe("Courier, from `iship.listCouriers`; the default when omitted."),
})

export const cancelParcelRequest = parcelOrderRequest.extend({
  forget: z
    .stringbool()
    .or(z.boolean())
    .optional()
    .describe(
      "Drop a parcel iShip gives no reference for, after checking in iShip that it is not booked.",
    ),
})

export const parcelResource = z.object({
  data: z
    .object({
      courierName: z.string(),
      trackingNumber: z.string().nullable(),
      status: z.enum([
        "creating",
        "unknown",
        "created",
        "shipping",
        "delivered",
        "problem",
        "returned",
        "cancelled",
      ]),
      statusText: z.string().nullable(),
      codAmount: z.number(),
    })
    .nullable(),
})

export const parcelLabelResource = z.object({
  fileName: z.string(),
  base64: z.string().describe("The A6 label PDF."),
})
