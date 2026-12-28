"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { DownloadIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { toast } from "sonner"
import { downloadCsv } from "@/features/orders/lib/download"
import { exportActivityLogAction } from "../actions/export-activity-log.action"
import type { ActivityLogFilterRequest } from "../schema/public"

export function DownloadActivityLogButton({
  workspaceId,
  filter,
}: {
  workspaceId: string
  filter: ActivityLogFilterRequest
}) {
  const t = useTranslations("activityLog")
  const download = useAction(exportActivityLogAction.bind(null, workspaceId), {
    onSuccess: ({ data }) => {
      if (data) {
        downloadCsv(data.csv, "activity-log.csv")
      }
    },
    onError: ({ error }) => {
      toast.error(error.serverError ?? t("downloadFailed"))
    },
  })

  return (
    <Button
      disabled={download.isPending}
      onClick={() => download.execute(filter)}
      type="button"
      variant="outline"
    >
      <DownloadIcon />
      {t("download")}
    </Button>
  )
}
