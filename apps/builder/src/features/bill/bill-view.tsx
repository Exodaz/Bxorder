import { billStrings, type orderBillService } from "@chatbotx.io/business"
import { isOnlinePaymentMethod } from "@chatbotx.io/database/partials"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { PromptPayQr } from "./promptpay-qr"

type Bill = NonNullable<
  Awaited<ReturnType<typeof orderBillService.findByToken>>
>

export function BillView({
  order,
  settings,
  pay,
}: {
  order: Bill["order"]
  settings: Bill["settings"]
  pay: () => Promise<void>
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
  const paidLabel = paid ? t.paid : t.unpaid
  const totals = [
    { label: t.subtotal, amount: order.subtotal },
    {
      label: t.discount,
      amount: -(order.discountTotal + order.couponDiscount),
    },
    { label: t.delivery, amount: order.shippingTotal },
    { label: t.tax, amount: order.taxTotal + order.serviceFeeTotal },
  ].filter((row) => row.amount !== 0)
  const address = [
    order.shippingAddress?.line1,
    order.shippingAddress?.city,
    order.shippingAddress?.state,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4 text-sm">
      <header className="space-y-1 text-center">
        <p className="text-muted-foreground">
          {settings.shipping.storeAddress}
        </p>
        <h1 className="font-bold text-xl">
          {t.bill} #{order.number}
        </h1>
        <p className="text-muted-foreground">
          {order.createdAt.toLocaleDateString(
            order.currency === "THB" ? "th-TH" : "en-GB",
            { dateStyle: "long", timeZone: "Asia/Bangkok" },
          )}
        </p>
        <span className="inline-block rounded-full bg-muted px-3 py-1 font-medium">
          {cancelled ? t.cancelled : paidLabel}
        </span>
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
          <p>{account.bankName}</p>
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

      {isOnlinePaymentMethod(order.paymentMethod) && !(paid || cancelled) ? (
        <form action={pay}>
          <Button className="w-full" type="submit">
            {t.payOnline}
          </Button>
        </form>
      ) : null}

      <section className="space-y-1 rounded-md border p-3">
        {address ? (
          <p>
            <span className="text-muted-foreground">{t.shipTo}: </span>
            {order.customerName} {address} {order.customerPhone}
          </p>
        ) : null}
        <p>
          <span className="text-muted-foreground">{t.shipping}: </span>
          {t.shippingPending}
        </p>
      </section>
    </main>
  )
}
