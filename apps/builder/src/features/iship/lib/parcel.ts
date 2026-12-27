import { ishipService, type OrderAccessScope } from "@chatbotx.io/business"

type Ref = { workspaceId: string; orderId: string; scope?: OrderAccessScope }

export const readParcel = async (input: Ref) => ({
  data: await ishipService.getParcel(input),
})

export const readLabel = async (input: Ref) => {
  const label = await ishipService.label(input)
  return {
    fileName: label.fileName,
    base64: Buffer.from(label.bytes).toString("base64"),
  }
}
