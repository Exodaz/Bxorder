"use client"

import type { ShippingLabel } from "@chatbotx.io/business"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { PrinterIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import QRCode from "react-qr-code"
import { code128Bars } from "../lib/code128"

const BAR_HEIGHT = 60
/** Blank modules a scanner needs on each side. */
const QUIET = 10

function Barcode({ value }: { value: string }) {
  const code = code128Bars(value)
  if (!code) {
    return null
  }
  return (
    <svg
      aria-label={value}
      className="h-[18mm] w-full"
      preserveAspectRatio="none"
      role="img"
      viewBox={`${-QUIET} 0 ${code.width + QUIET * 2} ${BAR_HEIGHT}`}
    >
      {code.bars.map((bar) => (
        <rect
          height={BAR_HEIGHT}
          key={bar.x}
          width={bar.width}
          x={bar.x}
          y={0}
        />
      ))}
    </svg>
  )
}

function Label({ label }: { label: ShippingLabel }) {
  const t = useTranslations("orders.labels")

  return (
    <article className="flex h-[150mm] w-[100mm] break-after-page flex-col gap-[2mm] overflow-hidden border border-black bg-white p-[4mm] text-black text-sm print:border-0">
      <header className="border-black border-b pb-[2mm]">
        <p className="text-xs">{t("sender")}</p>
        <p className="font-bold">{label.shopName}</p>
        <p className="text-xs">{label.senderAddress}</p>
      </header>
      <section className="flex-1">
        <p className="text-xs">{t("recipient")}</p>
        <p className="font-bold text-xl">{label.recipient}</p>
        <p className="font-bold text-lg tabular-nums">{label.phone}</p>
        <p className="text-base leading-snug">{label.address}</p>
      </section>
      {label.codAmount === null ? null : (
        <p className="border-2 border-black p-[2mm] text-center font-bold text-2xl tabular-nums">
          COD{" "}
          {label.codAmount.toLocaleString("en-US", {
            minimumFractionDigits: 2,
          })}{" "}
          {label.currency}
        </p>
      )}
      <section className="flex items-center justify-between gap-[3mm] border-black border-t pt-[2mm]">
        <div>
          <p className="font-bold text-2xl">#{label.number}</p>
          <p className="font-bold text-lg">{label.carrier}</p>
        </div>
        <QRCode size={88} value={label.checkUrl} />
      </section>
      {label.trackingNumber ? (
        <section className="text-center">
          <Barcode value={label.trackingNumber} />
          <p className="font-medium tabular-nums">{label.trackingNumber}</p>
        </section>
      ) : null}
    </article>
  )
}

export function ShippingLabels({
  labels,
  courierLabelled,
}: {
  labels: ShippingLabel[]
  courierLabelled: number[]
}) {
  const t = useTranslations("orders.labels")

  return (
    <main className="mx-auto flex flex-col items-center gap-4 p-4 print:block print:p-0">
      <style>{"@page { size: 100mm 150mm; margin: 0 }"}</style>
      <div className="flex flex-col items-center gap-2 print:hidden">
        <Button
          disabled={labels.length === 0}
          onClick={() => window.print()}
          type="button"
        >
          <PrinterIcon />
          {t("print", { count: labels.length })}
        </Button>
        {courierLabelled.length > 0 ? (
          <p className="text-muted-foreground text-sm">
            {t("courierLabelled", {
              numbers: courierLabelled.map((n) => `#${n}`).join(", "),
            })}
          </p>
        ) : null}
      </div>
      {labels.map((label) => (
        <Label key={label.orderId} label={label} />
      ))}
    </main>
  )
}
