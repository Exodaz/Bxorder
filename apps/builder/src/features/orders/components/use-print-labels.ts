"use client"

import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { bulkOrderLabelsAction } from "../actions/bulk-order.action"
import { downloadBase64Pdf } from "../lib/download"

/** Downloads the orders' parcel labels as one PDF. */
export function usePrintLabels(workspaceId: string) {
  const t = useTranslations()
  const router = useRouter()
  return useAction(bulkOrderLabelsAction.bind(null, workspaceId), {
    onSuccess: ({ data }) => {
      if (!data) {
        return
      }
      downloadBase64Pdf(data)
      if (data.skipped.length > 0) {
        toast.warning(
          t("orders.board.skippedLabels", { count: data.skipped.length }),
        )
      }
      router.refresh()
    },
    onError: toastActionError(t("orders.board.failed")),
  })
}
