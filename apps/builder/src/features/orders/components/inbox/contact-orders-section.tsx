"use client"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@chatbotx.io/ui/components/ui/collapsible"
import { type UseQueryResult, useQuery } from "@tanstack/react-query"
import { ChevronRightIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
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
    <section className="grid gap-2">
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
  const format = useFormatter()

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

  // The newest orders come first from the API; the list reads 1, 2, 3 downwards.
  const oldestFirst = [...orders.data.data].reverse()

  return (
    <ul className="overflow-hidden rounded-md border">
      {oldestFirst.map((order, index) => (
        <li className="border-b last:border-b-0" key={order.id}>
          <Collapsible>
            <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-3 p-2.5 text-start outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground text-xs">
                {index + 1}
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-semibold text-sm">
                  {t("orderNumber", { number: order.number })}
                </span>
                <span className="w-fit rounded-full bg-muted px-2 text-muted-foreground text-xs">
                  {t("inboxPanel.createdLabel", {
                    date: format.dateTime(new Date(order.createdAt), {
                      dateStyle: "short",
                      timeStyle: "short",
                    }),
                  })}
                </span>
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-90" />
            </CollapsibleTrigger>
            <CollapsibleContent className="p-2 pt-0">
              <ContactOrderCard
                defaultOpen
                order={order}
                store={formContext.data}
                workspaceId={workspaceId}
              />
            </CollapsibleContent>
          </Collapsible>
        </li>
      ))}
    </ul>
  )
}
