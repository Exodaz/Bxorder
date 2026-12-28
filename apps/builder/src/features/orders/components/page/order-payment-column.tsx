"use client"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { BadgeCheckIcon, Trash2Icon, ZoomInIcon } from "lucide-react"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import {
  deleteOrderSlipAction,
  getOrderSlipImageAction,
} from "@/features/order-slips/actions/order-slip.action"
import { orderSlipsQueryKey } from "@/features/order-slips/query-key"
import { BankLogo } from "@/features/payment-accounts/components/bank-logo"
import {
  formatOrderMoney,
  type StoreCurrencyFormat,
} from "../../lib/order-money"
import type { OrderDetailResource } from "../../schema/public"
import { OrderPayments } from "../order-detail"
import { OrderPaymentBadge } from "../order-payment-badge"
import { ConfirmButton } from "./confirm-button"
import {
  OrderPaymentActions,
  type ReceivingAccount,
} from "./order-payment-actions"

export type OrderSlipSummary = {
  id: string
  createdAt: Date | string
  duplicateOfOrderNumber?: number | null
}

function SlipImage({
  workspaceId,
  orderId,
  slip,
  index,
}: {
  workspaceId: string
  orderId: string
  slip: OrderSlipSummary
  index: number
}) {
  const t = useTranslations("orderSlips")
  const tPage = useTranslations("orders.page")
  const format = useFormatter()
  const queryClient = useQueryClient()
  const [zoomed, setZoomed] = useState(false)
  const image = useQuery({
    queryKey: ["orderSlipImage", slip.id],
    queryFn: async () => {
      const result = await getOrderSlipImageAction(workspaceId, {
        id: orderId,
        slipId: slip.id,
      })
      return result?.data
        ? `data:${result.data.mimeType};base64,${result.data.base64}`
        : null
    },
    refetchOnWindowFocus: false,
  })
  const remove = async () => {
    await deleteOrderSlipAction(workspaceId, { id: orderId, slipId: slip.id })
    await queryClient.invalidateQueries({
      queryKey: orderSlipsQueryKey(orderId),
    })
  }
  const name = t("slip", { number: index + 1 })

  return (
    <li className="w-36 space-y-1">
      <button
        aria-label={name}
        className="relative block h-52 w-full overflow-hidden rounded-md border-2 bg-muted"
        onClick={() => setZoomed(true)}
        type="button"
      >
        {image.data ? (
          // biome-ignore lint/performance/noImgElement: a private data URL, nothing for the image optimizer to fetch
          <img
            alt={name}
            className="size-full object-contain"
            height={208}
            src={image.data}
            width={144}
          />
        ) : null}
        <span className="absolute end-1 top-1 rounded-full bg-primary px-2 text-primary-foreground text-xs">
          {index + 1}
        </span>
        <ZoomInIcon className="absolute end-1 bottom-1 size-5" />
      </button>
      <div className="flex items-center justify-between text-muted-foreground text-xs">
        <span>
          {format.dateTime(new Date(slip.createdAt), {
            dateStyle: "short",
            timeStyle: "short",
          })}
        </span>
        <ConfirmButton
          aria-label={t("delete")}
          description={tPage("deleteSlipHint")}
          onConfirm={remove}
          size="icon"
          title={t("delete")}
          variant="ghost"
        >
          <Trash2Icon className="size-4" />
        </ConfirmButton>
      </div>
      {slip.duplicateOfOrderNumber ? (
        <p className="text-destructive text-xs">
          {tPage("duplicate", { number: slip.duplicateOfOrderNumber })}
        </p>
      ) : null}
      <Dialog onOpenChange={setZoomed} open={zoomed}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{name}</DialogTitle>
          </DialogHeader>
          {image.data ? (
            // biome-ignore lint/performance/noImgElement: the same private data URL
            <img
              alt={name}
              className="max-h-[75vh] w-full object-contain"
              height={800}
              src={image.data}
              width={600}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </li>
  )
}

/** How the order is paid, what arrived, and who said so. */
export function OrderPaymentColumn({
  workspaceId,
  order,
  store,
  slips,
  accounts,
  booked,
}: {
  accounts: ReceivingAccount[]
  booked: boolean
  workspaceId: string
  order: OrderDetailResource
  store: StoreCurrencyFormat
  slips: OrderSlipSummary[]
}) {
  const t = useTranslations("orders")
  const tPage = useTranslations("orders.page")
  const format = useFormatter()
  const account = order.paymentAccount

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">{tPage("method")}</span>
        <span>{t(`paymentMethods.${order.paymentMethod}`)}</span>
      </div>
      {account ? (
        <div className="rounded-md border p-3">
          <p className="text-muted-foreground text-xs">{tPage("payTo")}</p>
          <div className="my-1 flex items-center gap-2">
            <BankLogo bankName={account.bankName} />
            <p className="font-medium">{account.bankName}</p>
          </div>
          <p className="tabular-nums">{account.accountNumber}</p>
          <p>{account.accountName}</p>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-lg tabular-nums">
          {formatOrderMoney(order.total, order.currency, store)}
        </span>
        <OrderPaymentBadge order={order} showMethod={false} />
      </div>
      {order.paidAt ? (
        <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
          <BadgeCheckIcon className="size-4" />
          {tPage("paidOn", {
            date: format.dateTime(new Date(order.paidAt), {
              dateStyle: "medium",
              timeStyle: "short",
            }),
          })}
        </p>
      ) : (
        <p className="text-muted-foreground">{tPage("notPaid")}</p>
      )}
      <div className="space-y-2">
        <p className="font-medium">
          {slips.length > 0 ? tPage("slips") : tPage("noSlips")}
        </p>
        {slips.length > 0 ? (
          <>
            <ul className="flex flex-wrap gap-3">
              {slips.map((slip, index) => (
                <SlipImage
                  index={index}
                  key={slip.id}
                  orderId={order.id}
                  slip={slip}
                  workspaceId={workspaceId}
                />
              ))}
            </ul>
            {order.paymentStatus === "unpaid" ? (
              <p className="text-muted-foreground text-xs">
                {tPage("slipHint")}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
      <OrderPaymentActions
        accounts={accounts}
        booked={booked}
        order={order}
        workspaceId={workspaceId}
      />
      <OrderPayments payments={order.payments} />
    </div>
  )
}
