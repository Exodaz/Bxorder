"use client"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@chatbotx.io/ui/components/ui/alert-dialog"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import type { Table } from "@tanstack/react-table"
import {
  BellIcon,
  ChevronDownIcon,
  DownloadIcon,
  PrinterIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import {
  bulkOrderNotifyAction,
  bulkOrderStatusAction,
} from "../actions/bulk-order.action"
import { exportOrdersAction } from "../actions/export-orders.action"
import { downloadCsv } from "../lib/download"
import type { ExportOrdersRequest } from "../schema/action"
import type { OrderListItem } from "../schema/resource"
import { usePrintLabels } from "./use-print-labels"

const MOVES = ["accept", "pack", "ship", "conclude", "cancel"] as const

type Pending = (typeof MOVES)[number] | "notify"

type Result = {
  orderId: string
  number: number | null
  ok: boolean
  message: string | null
}

export function OrdersBulkActions({
  table,
  workspaceId,
  filters,
}: {
  table: Table<OrderListItem>
  workspaceId: string
  /** What the table is filtered by, for "download everything shown". */
  filters: ExportOrdersRequest
}) {
  const t = useTranslations()
  const router = useRouter()
  const [pending, setPending] = useState<Pending | null>(null)
  const [refused, setRefused] = useState<Result[]>([])

  const selected = table.getSelectedRowModel().rows.map((row) => row.original)
  const ids = selected.map((order) => order.id)
  const none = ids.length === 0

  const finish = (results: Result[]) => {
    const done = results.filter((result) => result.ok).length
    if (done > 0) {
      toast.success(t("orders.board.done", { count: done }))
    }
    setRefused(results.filter((result) => !result.ok))
    table.resetRowSelection()
    router.refresh()
  }
  const options = {
    onSuccess: ({ data }: { data?: { results: Result[] } }) =>
      finish(data?.results ?? []),
    onError: toastActionError(t("orders.board.failed")),
  }
  const status = useAction(
    bulkOrderStatusAction.bind(null, workspaceId),
    options,
  )
  const notify = useAction(
    bulkOrderNotifyAction.bind(null, workspaceId),
    options,
  )
  const labels = usePrintLabels(workspaceId)
  const exporting = useAction(exportOrdersAction.bind(null, workspaceId), {
    onSuccess: ({ data }) => {
      if (!data) {
        return
      }
      downloadCsv(data.csv)
      if (data.truncated) {
        toast.warning(t("orders.exportTruncated", { count: data.rowCount }))
      }
    },
    onError: toastActionError(t("orders.exportError")),
  })

  const actionLabel = (action: Pending) =>
    action === "notify"
      ? t("orders.board.notify")
      : t(`orders.board.moves.${action}`)

  const run = () => {
    if (pending === "notify") {
      notify.execute({ ids })
    } else if (pending) {
      status.execute({ ids, to: pending })
    }
    setPending(null)
  }

  return (
    <div className="ms-auto flex flex-wrap items-center gap-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              disabled={none || status.isPending}
              size="sm"
              type="button"
              variant="outline"
            >
              {t("orders.board.changeStatus")}
              <ChevronDownIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          {MOVES.map((move) => (
            <DropdownMenuItem key={move} onClick={() => setPending(move)}>
              {actionLabel(move)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        disabled={none}
        onClick={() =>
          window.open(
            `/space/${workspaceId}/shipping-labels?ids=${ids.join(",")}`,
            "_blank",
            "noopener",
          )
        }
        size="sm"
        type="button"
        variant="outline"
      >
        <PrinterIcon />
        {t("orders.labels.open")}
      </Button>
      <Button
        disabled={none || labels.isPending}
        onClick={() => labels.execute({ ids })}
        size="sm"
        type="button"
        variant="outline"
      >
        <PrinterIcon />
        {t("orders.board.print")}
      </Button>
      <Button
        disabled={none || notify.isPending}
        onClick={() => setPending("notify")}
        size="sm"
        type="button"
        variant="outline"
      >
        <BellIcon />
        {t("orders.board.notify")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              disabled={exporting.isPending}
              size="sm"
              type="button"
              variant="outline"
            >
              <DownloadIcon />
              {t("orders.board.download")}
              <ChevronDownIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuItem onClick={() => exporting.execute(filters)}>
            {t("orders.board.downloadFiltered")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={none}
            onClick={() => exporting.execute({ ids })}
          >
            {t("orders.board.downloadSelected", { count: ids.length })}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        onOpenChange={(open) => !open && setPending(null)}
        open={pending !== null}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending
                ? t("orders.board.confirmTitle", {
                    action: actionLabel(pending),
                    count: ids.length,
                  })
                : null}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("orders.board.confirmMessages", {
                count: selected.filter((order) => order.contactId).length,
              })}
              {pending === "cancel"
                ? ` ${t("orders.board.confirmCancel")}`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("orders.board.back")}</AlertDialogCancel>
            <AlertDialogAction onClick={run}>
              {t("orders.board.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        onOpenChange={(open) => !open && setRefused([])}
        open={refused.length > 0}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orders.board.resultTitle")}</DialogTitle>
          </DialogHeader>
          <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
            {refused.map((result) => (
              <li key={result.orderId}>
                <span className="font-medium">#{result.number ?? "?"}</span>{" "}
                {result.message}
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  )
}
