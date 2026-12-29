"use client"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { type UseQueryResult, useQuery } from "@tanstack/react-query"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { SectionQueryState } from "@/features/contacts/components/section-query-state"
import { orpc } from "@/lib/orpc/query"
import type { StoreCurrencyFormat } from "../../lib/order-money"
import type { OrderDetailResource } from "../../schema/public"
import { ContactOrderCard } from "./contact-order-card"

/** The customer's newest orders, each with what can be done to it from the Inbox. */
export function ContactOrdersSection({
  workspaceId,
  contactId,
}: {
  workspaceId: string
  contactId: string
}) {
  const t = useTranslations("orders")
  const orders = useQuery(
    orpc.ordersAPI.listContactOrdersAPI.queryOptions({
      input: { workspaceId, contactId },
    }),
  )
  const formContext = useQuery(
    orpc.ordersAPI.getOrderFormContextAPI.queryOptions({
      input: { workspaceId },
      staleTime: 60_000,
    }),
  )

  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <h3 className="font-semibold text-sm">{t("inboxPanel.listOrder")}</h3>
      <ContactOrdersBody
        formContext={formContext}
        orders={orders}
        workspaceId={workspaceId}
      />
    </section>
  )
}

/** Loading, empty, or the order cards. */
function ContactOrdersBody({
  workspaceId,
  orders,
  formContext,
}: {
  workspaceId: string
  orders: UseQueryResult<{ data: OrderDetailResource[] }>
  formContext: UseQueryResult<StoreCurrencyFormat>
}) {
  const t = useTranslations("orders")

  if (orders.isPending || orders.isError || !formContext.data) {
    return (
      <SectionQueryState
        isError={orders.isError || formContext.isError}
        isFetching={orders.isFetching || formContext.isFetching}
        isPending={orders.isPending || formContext.isPending}
        onRetry={() => Promise.all([orders.refetch(), formContext.refetch()])}
      />
    )
  }
  if (orders.data.data.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("inboxPanel.noOrders")}
      </p>
    )
  }

  return (
    <ContactOrderPicker
      // A newer order takes the selection.
      key={orders.data.data[0].id}
      orders={orders.data.data}
      store={formContext.data}
      workspaceId={workspaceId}
    />
  )
}

/** One dropdown of the orders, newest first, and the chosen order's card. */
function ContactOrderPicker({
  workspaceId,
  orders,
  store,
}: {
  workspaceId: string
  orders: OrderDetailResource[]
  store: StoreCurrencyFormat
}) {
  const t = useTranslations("orders")
  const format = useFormatter()
  const [selectedId, setSelectedId] = useState(orders[0].id)
  const selected = orders.find((order) => order.id === selectedId) ?? orders[0]
  const options = orders.map((order) => ({
    value: order.id,
    label: [
      t("orderNumber", { number: order.number }),
      format.dateTime(new Date(order.createdAt), {
        dateStyle: "short",
        timeStyle: "short",
      }),
      t(`statuses.${order.status}`),
    ].join(" · "),
  }))

  return (
    // The long option label must not widen the panel.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <Select
        items={options}
        onValueChange={(next) => {
          if (typeof next === "string") {
            setSelectedId(next)
          }
        }}
        value={selected.id}
      >
        <SelectTrigger
          aria-label={t("inboxPanel.listOrder")}
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ContactOrderCard
        defaultOpen
        key={selected.id}
        order={selected}
        store={store}
        workspaceId={workspaceId}
      />
    </div>
  )
}
