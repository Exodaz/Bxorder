"use client"

import {
  isOnlinePaymentMethod,
  orderStageOf,
  PAYMENT_EXPIRED_CANCEL_REASON,
} from "@chatbotx.io/database/partials"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Card, CardContent } from "@chatbotx.io/ui/components/ui/card"
import { useQuery } from "@tanstack/react-query"
import { PackageCheckIcon, PencilIcon, TruckIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import { getOrderParcelAction } from "@/features/iship/actions/iship.action"
import { OrderParcel } from "@/features/iship/components/order-parcel"
import { markOrderPackedAction } from "@/features/order-fulfillment/actions/fulfillment.action"
import { listOrderSlipsAction } from "@/features/order-slips/actions/order-slip.action"
import { orderSlipsQueryKey } from "@/features/order-slips/query-key"
import { EcommerceFooterActions } from "@/features/products/components/ecommerce-footer"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { reopenOrderAction } from "../../actions/correct-order.action"
import { canMarkOrderPaid } from "../../lib/can-mark-paid"
import type { StoreCurrencyFormat } from "../../lib/order-money"
import type { OrderDetailResource } from "../../schema/public"
import { MarkOrderPaidButton } from "../mark-order-paid-button"
import { OrderPrintCopy } from "../order-detail"
import { OrderStatusActions } from "../order-status-actions"
import { OrderTrackingDialog } from "../order-tracking-dialog"
import { ConfirmButton } from "./confirm-button"
import { OrderHeader } from "./order-header"
import { OrderItemsColumn } from "./order-items-column"
import type { ReceivingAccount } from "./order-payment-actions"
import { OrderPaymentColumn } from "./order-payment-column"
import { OrderShippingColumn } from "./order-shipping-column"
import { useShippingForm } from "./use-shipping-form"

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 p-4">
      <h2 className="mb-4 border-b pb-2 text-center font-semibold text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** What happened around the order, not part of any column's work. */
function OrderFacts({ order }: { order: OrderDetailResource }) {
  const t = useTranslations("orders")
  const format = useFormatter()
  const facts = [
    [
      t("fields.date"),
      format.dateTime(new Date(order.createdAt), {
        dateStyle: "short",
        timeStyle: "short",
      }),
    ],
    [t("fields.email"), order.customerEmail],
    [
      t("fields.cancelReason"),
      order.cancelReason === PAYMENT_EXPIRED_CANCEL_REASON
        ? t("paymentExpiredCancelReason")
        : order.cancelReason,
    ],
    [
      t("fields.rating"),
      order.rating ? t("ratingValue", { rating: order.rating }) : null,
    ],
    [t("fields.ratingComment"), order.ratingComment],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]))

  return (
    <dl className="mt-4 space-y-1 border-t pt-3 text-muted-foreground text-xs">
      {facts.map(([label, value]) => (
        <div className="flex justify-between gap-3" key={label}>
          <dt>{label}</dt>
          <dd className="break-all text-end">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** One order on one screen: what was bought, how it is paid, where it goes. */
export function OrderBoard({
  workspaceId,
  order,
  store,
  contact,
  extraDiscount,
  canViewActivityLog,
  accounts,
}: {
  accounts: ReceivingAccount[]
  canViewActivityLog: boolean
  workspaceId: string
  order: OrderDetailResource
  store: StoreCurrencyFormat
  contact: { fullName: string | null; avatar: string | null } | null
  /** The part of the coupon discount a member typed in, not the code's. */
  extraDiscount: number
}) {
  const t = useTranslations()
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [entering, setEntering] = useState(false)
  const form = useShippingForm(workspaceId, order)
  const stage = orderStageOf(order)
  const closed = order.status === "concluded" || order.status === "cancelled"

  const slips = useQuery({
    queryKey: orderSlipsQueryKey(order.id),
    queryFn: async () =>
      (await listOrderSlipsAction(workspaceId, { id: order.id }))?.data ?? [],
  })
  const parcel = useQuery({
    queryKey: ["orderParcel", order.id],
    queryFn: async () =>
      (await getOrderParcelAction(workspaceId, { id: order.id }))?.data ?? null,
  })
  // As `assertNoBookedParcel`: a failed booking does not hold the order.
  const booked = ["creating", "unknown", "created"].includes(
    parcel.data?.data?.status ?? "",
  )
  const editable =
    order.paymentStatus === "unpaid" &&
    (order.status === "pending" || order.status === "accepted") &&
    !booked
  const pack = useAction(markOrderPackedAction.bind(null, workspaceId), {
    onSuccess: () => {
      toast.success(t("fulfillment.saved"))
      router.refresh()
    },
    onError: toastActionError(t("fulfillment.failed")),
  })
  const reopen = useAction(
    reopenOrderAction.bind(null, workspaceId, order.id),
    {
      onSuccess: () => {
        toast.success(t("orders.statusUpdated"))
        router.refresh()
      },
      onError: toastActionError(t("orders.statusUpdateError")),
    },
  )
  const sendable = stage === "readyToPack" || stage === "packed"

  return (
    <div className="space-y-3">
      <OrderHeader
        canViewActivityLog={canViewActivityLog}
        contact={contact}
        order={order}
        store={store}
        workspaceId={workspaceId}
      />
      <Card className="print:hidden">
        <CardContent className="grid gap-0 divide-y p-0 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          <Column title={t("orders.page.items")}>
            <OrderItemsColumn
              editable={editable}
              editing={editing}
              extraDiscount={extraDiscount}
              hasSlips={Boolean(slips.data?.length)}
              onEditingChange={setEditing}
              order={order}
              store={store}
              workspaceId={workspaceId}
            />
            <OrderFacts order={order} />
          </Column>
          <Column title={t("orders.page.payment")}>
            <OrderPaymentColumn
              accounts={accounts}
              booked={booked}
              order={order}
              slips={slips.data ?? []}
              store={store}
              workspaceId={workspaceId}
            />
          </Column>
          <Column title={t("orders.page.shipping")}>
            <div className="space-y-4">
              <OrderShippingColumn
                form={form}
                hasBookedParcel={booked}
                order={order}
                readOnly={closed}
                workspaceId={workspaceId}
              />
              {order.trackingNumber ? (
                <p className="text-sm">
                  {t("orders.page.trackingSaved", {
                    number: [order.trackingCompany, order.trackingNumber]
                      .filter(Boolean)
                      .join(" "),
                  })}
                </p>
              ) : null}
              {order.shippingType === "pickup" ? null : (
                <OrderParcel
                  bookable={!form.dirty && (stage === "paid" || sendable)}
                  onChanged={() => {
                    parcel.refetch()
                    router.refresh()
                  }}
                  orderId={order.id}
                  workspaceId={workspaceId}
                />
              )}
              {form.dirty && sendable ? (
                <p className="text-muted-foreground text-xs">
                  {t("orders.page.saveFirst")}
                </p>
              ) : null}
            </div>
          </Column>
        </CardContent>
      </Card>

      <EcommerceFooterActions>
        <div className="flex w-full flex-wrap items-center justify-between gap-2 print:hidden">
          {editable && !editing ? (
            <Button
              onClick={() => setEditing(true)}
              type="button"
              variant="outline"
            >
              <PencilIcon />
              {t("orders.page.editItems")}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <MarkOrderPaidButton order={order} workspaceId={workspaceId} />
            {order.status === "shipped" && !booked ? (
              <ConfirmButton
                description={t("orders.page.reopenHint")}
                disabled={reopen.isPending}
                onConfirm={() => reopen.execute()}
                title={t("orders.page.reopen")}
                variant="outline"
              >
                {t("orders.page.reopen")}
              </ConfirmButton>
            ) : null}
            {/* A new order nobody pays first: confirming it is the next step. */}
            {order.status === "pending" &&
            !editing &&
            !canMarkOrderPaid(order) &&
            !isOnlinePaymentMethod(order.paymentMethod) ? (
              <OrderStatusActions
                awaitingPayment={false}
                only="accepted"
                orderId={order.id}
                refundAmount={null}
                status={order.status}
                workspaceId={workspaceId}
              />
            ) : null}
            {stage === "readyToPack" ? (
              <Button
                disabled={pack.isPending || form.dirty || editing}
                onClick={() => pack.execute({ id: order.id })}
                type="button"
              >
                <PackageCheckIcon />
                {t("fulfillment.markPacked")}
              </Button>
            ) : null}
            {(sendable || stage === "shipped") &&
            order.shippingType !== "pickup" ? (
              <Button
                disabled={form.dirty || editing}
                onClick={() => setEntering(true)}
                type="button"
                variant={stage === "packed" ? "default" : "outline"}
              >
                <TruckIcon />
                {stage === "shipped" && order.trackingNumber
                  ? t("orders.page.editNumber")
                  : t("orders.page.enterNumber")}
              </Button>
            ) : null}
          </div>
        </div>
      </EcommerceFooterActions>

      {entering ? (
        <OrderTrackingDialog
          current={{
            company: order.trackingCompany,
            number: order.trackingNumber,
          }}
          onClose={() => setEntering(false)}
          orderId={order.id}
          orderNumber={order.number}
          workspaceId={workspaceId}
        />
      ) : null}
      <OrderPrintCopy order={order} store={store} />
    </div>
  )
}
