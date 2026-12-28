"use client"

import { DataTable } from "@chatbotx.io/ui/components/data-table/data-table"
import { DataTableToolbar } from "@chatbotx.io/ui/components/data-table/data-table-toolbar"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { useDataTable } from "@chatbotx.io/ui/hooks/use-data-table"
import { formatDate } from "@chatbotx.io/ui/lib/format"
import { formatInTimeZone } from "date-fns-tz"
import { PackageIcon, PlusIcon, ReceiptTextIcon } from "lucide-react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsString,
  useQueryState,
  useQueryStates,
} from "nuqs"
import { useMemo, useState } from "react"
import { OrderExternalDetailsDialog } from "@/features/external-store/components/order-external-details-dialog"
import { OrderSyncButton } from "@/features/external-store/components/order-sync-button"
import type { ExternalStoreLinks } from "@/features/external-store/lib/store-links"
import { DeleteOrderDialog } from "./components/delete-order-dialog"
import { OrderTrackingDialog } from "./components/order-tracking-dialog"
import { OrdersBulkActions } from "./components/orders-bulk-actions"
import { OrdersExportButton } from "./components/orders-export-button"
import {
  type CourierOption,
  OrdersFilters,
  orderFilterParsers,
} from "./components/orders-filters"
import { usePrintLabels } from "./components/use-print-labels"
import { dayRange, shiftDay } from "./lib/day-range"
import type { StoreCurrencyFormat } from "./lib/order-money"
import { getOrderColumns, type OrderRowAction } from "./orders-table-columns"
import type { ExportOrdersRequest } from "./schema/action"
import type { OrderListResponse } from "./schema/resource"

type OrdersTableProps = {
  orders: OrderListResponse
  store: StoreCurrencyFormat
  workspaceId: string
  /** Set while the store source is an external store: orders are read-only. */
  externalStore?: ExternalStoreLinks
  couriers: CourierOption[]
  /** The workspace's, for days and times. */
  timeZone: string
}

export function OrdersTable({
  orders,
  store,
  workspaceId,
  externalStore,
  couriers,
  timeZone,
}: OrdersTableProps) {
  const t = useTranslations()
  const locale = useLocale()
  const [rowAction, setRowAction] = useState<OrderRowAction | null>(null)
  const [readyToPack, setReadyToPack] = useQueryState(
    "readyToPack",
    parseAsBoolean.withOptions({ shallow: false }),
  )

  const [filters] = useQueryStates(orderFilterParsers)
  const [keyword] = useQueryState("keyword")
  const [adSource] = useQueryState("adSource", parseAsArrayOf(parseAsString))
  const [slipToReview, setSlipToReview] = useQueryState(
    "slipToReview",
    parseAsBoolean.withOptions({ shallow: false }),
  )
  const printLabels = usePrintLabels(workspaceId)
  const printOne = printLabels.execute

  const columns = useMemo(() => {
    const today = formatInTimeZone(new Date(), timeZone, "yyyy-MM-dd")
    const openedAt = (at: Date) => {
      const day = formatInTimeZone(at, timeZone, "yyyy-MM-dd")
      if (day === today) {
        return formatInTimeZone(at, timeZone, "HH:mm")
      }
      return day === shiftDay(today, -1)
        ? t("orders.board.yesterday")
        : formatDate(at, { locale, timeZone })
    }
    return getOrderColumns({
      t,
      locale,
      store,
      workspaceId,
      setRowAction,
      externalStore,
      openedAt,
      printLabel: (orderId) => printOne({ ids: [orderId] }),
    })
  }, [t, locale, store, workspaceId, externalStore, timeZone, printOne])

  const { table } = useDataTable({
    data: orders.data,
    columns,
    pageCount: orders.pageCount,
    initialState: {
      columnPinning: { right: ["actions"] },
      columnVisibility: { fulfillmentStatus: false, adSource: false },
    },
    getRowId: (row) => row.id,
    shallow: false,
    clearOnDefault: true,
  })

  const deleting =
    rowAction?.variant === "delete" ? rowAction.row.original : undefined
  const tracking =
    rowAction?.variant === "tracking" ? rowAction.row.original : undefined
  const viewing =
    rowAction?.variant === "view" ? rowAction.row.original : undefined

  const queues = (
    <>
      <Button
        aria-pressed={slipToReview === true}
        onClick={() => setSlipToReview(slipToReview ? null : true)}
        size="sm"
        type="button"
        variant={slipToReview ? "default" : "outline"}
      >
        <ReceiptTextIcon />
        {t("orderSlips.queue")}
      </Button>
      <Button
        aria-pressed={readyToPack === true}
        onClick={() => setReadyToPack(readyToPack ? null : true)}
        size="sm"
        type="button"
        variant={readyToPack ? "default" : "outline"}
      >
        <PackageIcon />
        {t("fulfillment.queue")}
      </Button>
    </>
  )
  const exportFilters: ExportOrdersRequest = {
    keyword,
    adSource: adSource as ExportOrdersRequest["adSource"],
    readyToPack: readyToPack ?? undefined,
    slipToReview: slipToReview ?? undefined,
    ...dayRange(filters.from, filters.to, timeZone),
    channel: filters.channel ?? undefined,
    paymentMethod:
      filters.paymentMethod as ExportOrdersRequest["paymentMethod"],
    courierCode: filters.courierCode ?? undefined,
    labelPrinted: filters.labelPrinted ?? undefined,
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-bold text-xl">{t("orders.title")}</CardTitle>
        <CardDescription>{t("orders.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable table={table}>
          {externalStore ? (
            <DataTableToolbar table={table}>
              {queues}
              <OrdersExportButton table={table} workspaceId={workspaceId} />
              <OrderSyncButton
                source={externalStore.source}
                workspaceId={workspaceId}
              />
            </DataTableToolbar>
          ) : (
            // One row, as a board: what narrows the list, then what acts on it.
            <div className="flex flex-wrap items-center gap-1.5">
              <Input
                aria-label={t("orders.board.searchPlaceholder")}
                className="h-8 w-64"
                onChange={(event) =>
                  table.getColumn("keyword")?.setFilterValue(event.target.value)
                }
                placeholder={t("orders.board.searchPlaceholder")}
                value={
                  (table.getColumn("keyword")?.getFilterValue() as string) ?? ""
                }
              />
              <OrdersFilters couriers={couriers} timeZone={timeZone} />
              {queues}
              <OrdersBulkActions
                filters={exportFilters}
                table={table}
                workspaceId={workspaceId}
              />
              <Button
                className="ms-auto"
                nativeButton={false}
                render={<Link href={`/space/${workspaceId}/orders/new`} />}
                size="sm"
              >
                <PlusIcon />
                {t("orders.page.newOrder")}
              </Button>
            </div>
          )}
        </DataTable>

        {viewing && externalStore ? (
          <OrderExternalDetailsDialog
            currencyFormat={store}
            onOpenChange={() => setRowAction(null)}
            order={viewing}
            store={externalStore}
            workspaceId={workspaceId}
          />
        ) : null}

        {tracking ? (
          <OrderTrackingDialog
            onClose={() => setRowAction(null)}
            orderId={tracking.id}
            orderNumber={tracking.number}
            workspaceId={workspaceId}
          />
        ) : null}

        {deleting ? (
          <DeleteOrderDialog
            onOpenChange={(open) => !open && setRowAction(null)}
            open
            orderId={deleting.id}
            orderNumber={deleting.number}
            workspaceId={workspaceId}
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
