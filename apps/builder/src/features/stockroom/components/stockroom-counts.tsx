"use client"

import { useTranslations } from "next-intl"
import type { StockroomStatus } from "../schema/public"

const KEYS = ["ready", "reserved", "ordered", "sent"] as const

export function StockroomCounts({
  stock,
}: {
  stock: StockroomStatus["stock"]
}) {
  const t = useTranslations("stockroom.stock")
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {KEYS.map((key) => (
        <div className="rounded-lg border p-3" key={key}>
          <dt className="text-muted-foreground text-sm">{t(key)}</dt>
          <dd className="font-semibold text-xl">{stock[key]}</dd>
        </div>
      ))}
    </dl>
  )
}
