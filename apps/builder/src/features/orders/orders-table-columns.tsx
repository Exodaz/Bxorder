"use client"

import {
  type ChannelType,
  type OrderStage,
  orderAdSources,
  orderStageOf,
} from "@chatbotx.io/database/partials"
import { DataTableColumnHeader } from "@chatbotx.io/ui/components/data-table/data-table-column-header"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { formatDate } from "@chatbotx.io/ui/lib/format"
import type { ColumnDef, Row } from "@tanstack/react-table"
import {
  BadgeCheckIcon,
  CircleXIcon,
  ExternalLinkIcon,
  EyeIcon,
  HomeIcon,
  type LucideIcon,
  MoreHorizontalIcon,
  PrinterIcon,
  Trash2Icon,
} from "lucide-react"
import Link from "next/link"
import type { useTranslations } from "next-intl"
import { OrderExternalStatusBadges } from "@/features/external-store/components/order-external-status-badges"
import {
  type ExternalStoreLinks,
  externalOrderAdminUrl,
} from "@/features/external-store/lib/store-links"
import { InboxIcon } from "@/features/inboxes/components/inbox-icon"
import { formatOrderMoney, type StoreCurrencyFormat } from "./lib/order-money"
import type { OrderListItem } from "./schema/resource"

/**
 * Hidden: only carries the "Ad source" filter (an order whose customer came
 * from that ad before ordering), the same as `orders.list`'s `adSource`.
 */
const adSourceFilterColumn = (
  t: ReturnType<typeof useTranslations>,
): ColumnDef<OrderListItem> => ({
  id: "adSource",
  header: () => null,
  cell: () => null,
  meta: {
    label: t("orders.adSource.label"),
    placeholder: t("orders.adSource.label"),
    variant: "multiSelect",
    options: orderAdSources.options.map((source) => ({
      label: t(`orders.adSource.options.${source}`),
      value: source,
    })),
  },
  enableColumnFilter: true,
  enableSorting: false,
  enableHiding: false,
})

export type OrderRowAction = {
  row: Row<OrderListItem>
  variant: "delete" | "tracking" | "view"
}

type GetColumnsProps = {
  t: ReturnType<typeof useTranslations>
  locale: string
  store: StoreCurrencyFormat
  workspaceId: string
  setRowAction: (action: OrderRowAction | null) => void
  /** Set while the store source is an external store: orders are read-only. */
  externalStore?: ExternalStoreLinks
  /** When an order was opened, said as the workspace's day has it. */
  openedAt: (at: Date) => string
  printLabel: (orderId: string) => void
}

export function getOrderColumns({
  t,
  locale,
  store,
  workspaceId,
  setRowAction,
  externalStore,
  openedAt,
  printLabel,
}: GetColumnsProps): ColumnDef<OrderListItem>[] {
  if (externalStore) {
    return getExternalStoreOrderColumns({
      t,
      locale,
      store,
      setRowAction,
      externalStore,
    })
  }

  const detailHref = (orderId: string) =>
    `/space/${workspaceId}/orders/${orderId}`

  return [
    {
      id: "select",
      header: ({ table }) => (
        <Checkbox
          aria-label={t("actions.selectAll")}
          checked={table.getIsAllPageRowsSelected()}
          indeterminate={table.getIsSomePageRowsSelected()}
          onCheckedChange={(value) =>
            table.toggleAllPageRowsSelected(Boolean(value))
          }
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={t("actions.selectRow")}
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(Boolean(value))}
        />
      ),
      size: 32,
      enableSorting: false,
      enableHiding: false,
    },
    {
      // Carries the search box, under the id the `keyword` parameter has.
      id: "keyword",
      accessorKey: "number",
      header: t("orders.board.columns.number"),
      cell: ({ row }) => (
        <Link
          className="font-medium tabular-nums hover:underline"
          href={detailHref(row.original.id)}
        >
          #{row.original.number}
        </Link>
      ),
      meta: {
        label: t("orders.board.columns.number"),
        placeholder: t("orders.board.searchPlaceholder"),
        variant: "text",
      },
      enableColumnFilter: true,
      enableSorting: false,
      enableHiding: false,
    },
    {
      id: "createdAt",
      accessorKey: "createdAt",
      header: t("orders.board.columns.opened"),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {openedAt(row.original.createdAt)}
        </span>
      ),
      enableSorting: false,
    },
    {
      id: "customer",
      accessorKey: "customerName",
      header: t("orders.board.columns.customer"),
      cell: ({ row }) => (
        <span className="flex max-w-56 items-center gap-2">
          {row.original.shippingAddress ? (
            <HomeIcon className="size-4 shrink-0 text-muted-foreground" />
          ) : null}
          <span className="truncate">
            {row.original.customerName ?? row.original.contactName ?? "—"}
          </span>
        </span>
      ),
      enableSorting: false,
    },
    {
      id: "contact",
      header: t("orders.board.columns.source"),
      cell: ({ row }) =>
        row.original.channel ? (
          <InboxIcon
            channel={row.original.channel as ChannelType}
            label={row.original.contactName ?? undefined}
            size="small"
            wrapperClassName="max-w-48"
          />
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      enableSorting: false,
    },
    {
      id: "total",
      accessorKey: "total",
      header: t("orders.board.columns.total"),
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatOrderMoney(row.original.total, row.original.currency, store)}
        </span>
      ),
      enableSorting: false,
    },
    {
      id: "due",
      header: t("orders.board.columns.due"),
      cell: ({ row }) => {
        const order = row.original
        return (
          <span className="flex items-center gap-2 whitespace-nowrap tabular-nums">
            {formatOrderMoney(amountDue(order), order.currency, store)}
            <PaymentMark order={order} t={t} />
          </span>
        )
      },
      enableSorting: false,
    },
    {
      id: "status",
      accessorKey: "status",
      header: t("orders.board.columns.status"),
      cell: ({ row }) => {
        const stage = orderStageOf(row.original)
        return (
          <Badge className={STAGE_CLASSES[stage]}>
            {t(`fulfillment.stages.${stage}`)}
          </Badge>
        )
      },
      enableSorting: false,
    },
    {
      id: "tracking",
      header: t("orders.board.columns.tracking"),
      cell: ({ row }) => {
        const order = row.original
        if (order.trackingNumber) {
          return <span className="tabular-nums">{order.trackingNumber}</span>
        }
        return TRACKABLE_STAGES.has(orderStageOf(order)) ? (
          <button
            className="text-primary underline underline-offset-2"
            onClick={() => setRowAction({ row, variant: "tracking" })}
            type="button"
          >
            {t("orders.board.addTracking")}
          </button>
        ) : null
      },
      enableSorting: false,
    },
    {
      id: "label",
      header: t("orders.board.columns.print"),
      cell: ({ row }) => {
        const parcel = row.original.parcel
        if (!parcel?.trackingNumber) {
          return null
        }
        const printed = Boolean(parcel.labelPrintedAt)
        const label = t(
          printed ? "orders.board.printed" : "orders.board.notPrinted",
        )
        return (
          <Button
            aria-label={label}
            className={
              printed
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-muted-foreground"
            }
            onClick={() => printLabel(row.original.id)}
            size="icon"
            title={label}
            type="button"
            variant="ghost"
          >
            <PrinterIcon className="size-4" />
          </Button>
        )
      },
      enableSorting: false,
    },
    adSourceFilterColumn(t),
    {
      id: "actions",
      header: t("actions.actions"),
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button size="icon" variant="ghost">
                <MoreHorizontalIcon className="h-4 w-4" />
                <span className="sr-only">{t("actions.openMenu")}</span>
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              render={<Link href={detailHref(row.original.id)} />}
            >
              <EyeIcon className="me-2 h-4 w-4" />
              {t("actions.view")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => setRowAction({ row, variant: "delete" })}
            >
              <Trash2Icon className="me-2 h-4 w-4" />
              {t("actions.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
      size: 50,
      enableSorting: false,
      enableHiding: false,
    },
  ]
}

const STAGE_CLASSES: Record<OrderStage, string> = {
  awaitingConfirmation: "bg-amber-600 text-white",
  awaitingPayment: "bg-red-600 text-white",
  paid: "bg-amber-500 text-white",
  readyToPack: "bg-blue-500 text-white",
  packed: "bg-indigo-600 text-white",
  shipped: "bg-emerald-500 text-white",
  done: "bg-emerald-800 text-white",
  cancelled: "bg-red-900 text-white",
}

/** The stages `orders.setTracking` accepts. */
const TRACKABLE_STAGES = new Set<OrderStage>([
  "readyToPack",
  "packed",
  "shipped",
])

/** There are no part payments: everything or nothing is still owed. */
const amountDue = (order: OrderListItem) =>
  order.paymentStatus === "unpaid" && order.status !== "cancelled"
    ? order.total
    : 0

function PaymentMark({
  order,
  t,
}: {
  order: OrderListItem
  t: ReturnType<typeof useTranslations>
}) {
  let mark: { icon: LucideIcon; className: string; label: string } | null = null
  if (order.paymentStatus === "paid") {
    mark = {
      icon: BadgeCheckIcon,
      className: "text-emerald-700 dark:text-emerald-400",
      label: t("orders.board.paidIcon"),
    }
  } else if (order.paymentStatus === "unpaid" && order.status !== "cancelled") {
    if (order.hasPaymentSlip) {
      mark = {
        icon: BadgeCheckIcon,
        className: "text-muted-foreground",
        label: t("orders.board.slipIcon"),
      }
    } else if (order.paymentMethod === "cod") {
      mark = {
        icon: CircleXIcon,
        className: "text-muted-foreground",
        label: t("orders.board.codIcon"),
      }
    }
  }
  if (!mark) {
    return null
  }
  return (
    <span className={mark.className} title={mark.label}>
      <mark.icon aria-label={mark.label} className="size-4" />
    </span>
  )
}

function getExternalStoreOrderColumns({
  t,
  locale,
  store,
  setRowAction,
  externalStore,
}: Omit<GetColumnsProps, "workspaceId" | "openedAt" | "printLabel"> & {
  externalStore: ExternalStoreLinks
}): ColumnDef<OrderListItem>[] {
  return [
    {
      id: "keyword",
      accessorKey: "externalName",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t("orders.shopify.orderColumn")}
        />
      ),
      cell: ({ row }) => (
        <button
          className="font-medium hover:underline"
          onClick={() => setRowAction({ row, variant: "view" })}
          type="button"
        >
          {row.original.externalName ?? `#${row.original.number}`}
        </button>
      ),
      meta: {
        label: t("orders.shopify.orderColumn"),
        placeholder: t("orders.searchPlaceholder"),
        variant: "text",
      },
      enableColumnFilter: true,
      enableSorting: false,
      enableHiding: false,
    },
    {
      id: "customer",
      accessorKey: "customerName",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t("orders.shopify.customerColumn")}
        />
      ),
      cell: ({ row }) => <span>{row.original.customerName ?? "—"}</span>,
      enableSorting: false,
    },
    {
      id: "total",
      accessorKey: "total",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t("orders.columns.total")}
        />
      ),
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatOrderMoney(row.original.total, row.original.currency, store)}
        </span>
      ),
      enableSorting: false,
    },
    {
      id: "paymentStatus",
      accessorKey: "paymentStatus",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t("orders.columns.status")}
        />
      ),
      cell: ({ row }) => (
        <OrderExternalStatusBadges
          fulfillmentStatus={row.original.fulfillmentStatus}
          paymentStatus={row.original.paymentStatus}
        />
      ),
      meta: {
        label: t("orders.shopify.paymentFilter"),
        placeholder: t("orders.shopify.paymentFilterAll"),
        variant: "select",
        options: [
          { label: t("orders.paymentStatuses.paid"), value: "paid" },
          { label: t("orders.shopify.paymentPending"), value: "unpaid" },
          { label: t("orders.paymentStatuses.refunded"), value: "refunded" },
        ],
      },
      enableColumnFilter: true,
      enableSorting: false,
    },
    {
      // Hidden: only carries the Fulfillment filter (the badges sit under Status).
      id: "fulfillmentStatus",
      accessorKey: "fulfillmentStatus",
      header: () => null,
      cell: () => null,
      meta: {
        label: t("orders.shopify.fulfillmentFilter"),
        placeholder: t("orders.shopify.fulfillmentFilterAll"),
        variant: "select",
        options: [
          {
            label: t("orders.shopify.fulfillmentStatuses.fulfilled"),
            value: "fulfilled",
          },
          {
            label: t("orders.shopify.fulfillmentStatuses.unfulfilled"),
            value: "unfulfilled",
          },
        ],
      },
      enableColumnFilter: true,
      enableSorting: false,
    },
    {
      id: "createdAt",
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t("fields.createdAt.label")}
        />
      ),
      cell: ({ row }) => (
        <span className="font-medium">
          {formatDate(row.original.createdAt, { locale })}
        </span>
      ),
      enableSorting: false,
    },
    adSourceFilterColumn(t),
    {
      id: "actions",
      header: t("actions.actions"),
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button size="icon" variant="ghost">
                <MoreHorizontalIcon className="h-4 w-4" />
                <span className="sr-only">{t("actions.openMenu")}</span>
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => setRowAction({ row, variant: "view" })}
            >
              <EyeIcon className="me-2 h-4 w-4" />
              {t("orders.shopify.viewDetails")}
            </DropdownMenuItem>
            <DropdownMenuItem
              render={
                <a
                  href={externalOrderAdminUrl({
                    store: externalStore,
                    externalId: row.original.externalId,
                  })}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ExternalLinkIcon className="me-2 h-4 w-4" />
                  {t("orders.shopify.viewOnStore", {
                    store: externalStore.storeName,
                  })}
                </a>
              }
            />
          </DropdownMenuContent>
        </DropdownMenu>
      ),
      size: 50,
      enableSorting: false,
      enableHiding: false,
    },
  ]
}
