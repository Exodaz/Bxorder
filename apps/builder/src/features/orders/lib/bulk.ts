import { ishipService, type OrderAccessScope } from "@chatbotx.io/business"

export const readLabels = async (input: {
  workspaceId: string
  orderIds: string[]
  scope?: OrderAccessScope
}) => {
  const labels = await ishipService.labels(input)
  return {
    fileName: labels.fileName,
    base64: Buffer.from(labels.bytes).toString("base64"),
    skipped: labels.skipped,
  }
}
