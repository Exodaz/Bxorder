import { billStrings, type orderBillService } from "@chatbotx.io/business"
import {
  isOnlinePaymentMethod,
  type OrderStage,
  orderStageOf,
} from "@chatbotx.io/database/partials"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import type { ReactNode } from "react"
import { BankLogo } from "@/features/payment-accounts/components/bank-logo"
import { PromptPayQr } from "./promptpay-qr"

type Bill = NonNullable<
  Awaited<ReturnType<typeof orderBillService.findByToken>>
>

export function BillView({
  order,
  settings,
  pay,
  sendSlip,
  slipCount,
  slipFailed,
  addressForm,
  addressFailed,
  deadline,
}: {
  order: Bill["order"]
  settings: Bill["settings"]
  pay: () => Promise<void>
  sendSlip: (form: FormData) => Promise<void>
  slipCount: number
  slipFailed: boolean
  addressForm: ReactNode
  addressFailed: boolean
  /** When the unpaid order gets cancelled, if it will be. */
  deadline: Date | null
}) {
  const t = billStrings(order.currency)
  const money = (amount: number) =>
    new Intl.NumberFormat(order.currency === "THB" ? "th-TH" : "en-US", {
      style: "currency",
      currency: order.currency,
    }).format(amount)
  const cancelled = order.status === "cancelled"
  const paid = order.paymentStatus === "paid"
  const account = order.paymentAccount
  const unpaidLabel = order.paymentMethod === "cod" ? t.cod : t.unpaid
  const paidLabel = paid ? t.paid : unpaidLabel
  const totals = [
    { label: t.subtotal, amount: order.subtotal },
    {
      label: t.discount,
      amount: -(order.discountTotal + order.couponDiscount),
    },
    { label: t.delivery, amount: order.shippingTotal },
    { label: t.tax, amount: order.taxTotal + order.serviceFeeTotal },
  ].filter((row) => row.amount !== 0)
  const stage = orderStageOf(order)
  const stageText: Record<OrderStage, string> = {
    awaitingConfirmation: t.stageAwaitingConfirmation,
    awaitingPayment: slipCount > 0 ? t.stageSlip : t.stageAwaitingPayment,
    paid: t.stagePaid,
    readyToPack: t.stageReadyToPack,
    packed: t.stagePacked,
    shipped: t.stageShipped,
    done: t.stageDone,
    cancelled: t.cancelled,
  }
  const address = [
    order.shippingAddress?.line1,
    order.shippingAddress?.line2,
    order.shippingAddress?.city,
    order.shippingAddress?.state,
    order.shippingAddress?.zip,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4 text-sm">
      <header className="space-y-1 rounded-xl bg-[#14284B] p-4 text-center text-white">
        <p className="text-[#B9C6DD]">{settings.shipping.storeAddress}</p>
        <h1 className="font-bold text-xl">
          {t.bill} #{order.number}
        </h1>
        <p className="text-[#B9C6DD]">
          {order.createdAt.toLocaleDateString(
            order.currency === "THB" ? "th-TH" : "en-GB",
            { dateStyle: "long", timeZone: "Asia/Bangkok" },
          )}
        </p>
        <span className="inline-block rounded-full bg-white px-3 py-1 font-medium text-[#14284B]">
          {cancelled ? t.cancelled : paidLabel}
        </span>
        {deadline && !(paid || cancelled) ? (
          <p className="text-amber-300">
            {t.payBefore}{" "}
            {deadline.toLocaleString(
              order.currency === "THB" ? "th-TH" : "en-GB",
              {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Bangkok",
              },
            )}
          </p>
        ) : null}
      </header>

      <section className="rounded-md border p-3">
        <ul className="divide-y">
          {order.items.map((item) => (
            <li className="flex justify-between gap-3 py-2" key={item.id}>
              <span>
                {item.name}
                {item.variantLabel ? ` (${item.variantLabel})` : ""} ×{" "}
                {item.quantity}
              </span>
              <span className="shrink-0 tabular-nums">
                {money(item.lineTotal)}
              </span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 border-t pt-2">
          {totals.map((row) => (
            <div className="flex justify-between" key={row.label}>
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="tabular-nums">{money(row.amount)}</dd>
            </div>
          ))}
          <div className="flex justify-between font-bold text-base">
            <dt>{t.total}</dt>
            <dd className="tabular-nums">{money(order.total)}</dd>
          </div>
        </dl>
      </section>

      {account && !(paid || cancelled) ? (
        <section className="space-y-2 rounded-md border p-3 text-center">
          <h2 className="font-semibold">{t.payTo}</h2>
          <div className="flex items-center justify-center gap-2">
            <BankLogo bankName={account.bankName} />
            <p>{account.bankName}</p>
          </div>
          <p className="font-bold text-lg tracking-wide">
            {account.accountNumber}
          </p>
          <p className="text-muted-foreground">{account.accountName}</p>
          {account.promptPayId && order.currency === "THB" ? (
            <>
              <PromptPayQr
                amount={order.total}
                promptPayId={account.promptPayId}
              />
              <p className="text-muted-foreground">{t.scan}</p>
            </>
          ) : null}
        </section>
      ) : null}

      {order.paymentMethod === "bankTransfer" && !(paid || cancelled) ? (
        <form action={sendSlip} className="space-y-2 rounded-md border p-3">
          <h2 className="font-semibold">{t.sendSlip}</h2>
          {slipCount > 0 ? <p>{t.slipReceived}</p> : null}
          {slipFailed ? (
            <p className="text-destructive" role="alert">
              {t.slipFailed}
            </p>
          ) : null}
          <input
            accept="image/jpeg,image/png,image/webp"
            aria-label={t.sendSlip}
            className="w-full"
            name="slip"
            required
            type="file"
          />
          <Button className="w-full" type="submit">
            {t.sendSlip}
          </Button>
        </form>
      ) : null}

      {isOnlinePaymentMethod(order.paymentMethod) && !(paid || cancelled) ? (
        <form action={pay}>
          <Button className="w-full" type="submit">
            {t.payOnline}
          </Button>
        </form>
      ) : null}

      {addressFailed ? (
        <p className="text-destructive" role="alert">
          {t.addressFailed}
        </p>
      ) : null}
      {order.addressConfirmedAt ? (
        <p className="text-center font-medium">{t.addressConfirmed}</p>
      ) : null}
      {/* Open until confirmed, then folded away for a correction. */}
      {addressForm && order.addressConfirmedAt ? (
        <details>
          <summary className="cursor-pointer">{t.addressTitle}</summary>
          {addressForm}
        </details>
      ) : (
        addressForm
      )}

      <section className="space-y-1 rounded-md border p-3">
        {address ? (
          <p>
            <span className="text-muted-foreground">{t.shipTo}: </span>
            {order.customerName} {address} {order.customerPhone}
          </p>
        ) : null}
        <p>
          <span className="text-muted-foreground">{t.shipping}: </span>
          {stageText[stage]}
        </p>
        {order.trackingNumber ? (
          <p>
            <span className="text-muted-foreground">{t.tracking}: </span>
            {order.trackingCompany}{" "}
            {order.trackingUrl?.startsWith("https://") ? (
              <a
                className="underline"
                href={order.trackingUrl}
                rel="noreferrer noopener"
                target="_blank"
              >
                {order.trackingNumber}
              </a>
            ) : (
              order.trackingNumber
            )}
          </p>
        ) : null}
      </section>
    </main>
  )
}
