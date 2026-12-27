"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { PrinterIcon, RefreshCwIcon, TruckIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import {
  cancelParcelAction,
  createParcelAction,
  getOrderParcelAction,
  getParcelLabelAction,
  refreshParcelAction,
} from "../actions/iship.action"

const download = (label: { fileName: string; base64: string }) => {
  const bytes = Uint8Array.from(atob(label.base64), (char) =>
    char.charCodeAt(0),
  )
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/pdf" }),
  )
  const link = document.createElement("a")
  link.href = url
  link.download = label.fileName
  link.click()
  URL.revokeObjectURL(url)
}

/** The order's iShip parcel; nothing when iShip is not connected. */
export function OrderParcel({
  workspaceId,
  orderId,
  bookable,
  onChanged,
}: {
  workspaceId: string
  orderId: string
  /** The order is paid for and being packed. */
  bookable: boolean
  onChanged: () => void
}) {
  const t = useTranslations("iship")
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState<"create" | "cancel" | null>(null)
  const queryKey = ["orderParcel", orderId]
  const parcel = useQuery({
    queryKey,
    queryFn: async () =>
      (await getOrderParcelAction(workspaceId, { id: orderId }))?.data ?? null,
  })
  const options = {
    onSuccess: async () => {
      setConfirming(null)
      await queryClient.invalidateQueries({ queryKey })
      onChanged()
    },
    onError: toastActionError(t("failed")),
  }
  const create = useAction(createParcelAction.bind(null, workspaceId), options)
  const refresh = useAction(
    refreshParcelAction.bind(null, workspaceId),
    options,
  )
  const cancel = useAction(cancelParcelAction.bind(null, workspaceId), options)
  const label = useAction(getParcelLabelAction.bind(null, workspaceId), {
    onSuccess: ({ data }) => {
      if (data) {
        download(data)
      } else {
        toast.error(t("failed"))
      }
    },
    onError: toastActionError(t("failed")),
  })

  if (!parcel.data) {
    return null
  }
  const current = parcel.data.data
  if (!current) {
    // Booking costs money, so it takes two clicks.
    return bookable ? (
      <Button
        className="w-fit"
        disabled={create.isPending}
        onClick={() =>
          confirming === "create"
            ? create.execute({ id: orderId })
            : setConfirming("create")
        }
        size="sm"
        type="button"
        variant={confirming === "create" ? "default" : "outline"}
      >
        <TruckIcon />
        {t(confirming === "create" ? "confirmCreate" : "create")}
      </Button>
    ) : null
  }
  const cancellable = ["creating", "unknown", "created"].includes(
    current.status,
  )
  // No booking answer came back: the second click also says iShip was checked.
  const unsure = ["creating", "unknown"].includes(current.status)
  const confirmKey = unsure ? "confirmForget" : "confirmCancel"
  return (
    <div className="grid gap-1.5 rounded-md border p-2 text-xs">
      <p className="font-medium">
        {[current.courierName, current.trackingNumber]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className="text-muted-foreground">
        {t(`statuses.${current.status}`)}
        {current.statusText && current.status !== "unknown"
          ? ` · ${current.statusText}`
          : ""}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {current.trackingNumber ? (
          <Button
            disabled={label.isPending}
            onClick={() => label.execute({ id: orderId })}
            size="sm"
            type="button"
            variant="outline"
          >
            <PrinterIcon />
            {t("label")}
          </Button>
        ) : null}
        <Button
          disabled={refresh.isPending}
          onClick={() => refresh.execute({ id: orderId })}
          size="sm"
          type="button"
          variant="outline"
        >
          <RefreshCwIcon />
          {t("refresh")}
        </Button>
        {cancellable ? (
          <Button
            disabled={cancel.isPending}
            onClick={() =>
              confirming === "cancel"
                ? cancel.execute({ id: orderId, forget: unsure })
                : setConfirming("cancel")
            }
            size="sm"
            type="button"
            variant={confirming === "cancel" ? "destructive" : "ghost"}
          >
            {t(confirming === "cancel" ? confirmKey : "cancel")}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
