"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { ProductPicker } from "@/features/orders/components/inbox/create-order/product-picker"
import type { DraftLine } from "@/features/orders/components/inbox/create-order/use-order-draft"

/** Product, variant, code and price: all four before it can be sold. */
export function AddItemForm({
  workspaceId,
  currency,
  money,
  pending,
  onAdd,
}: {
  workspaceId: string
  currency: string
  money: (amount: number) => string
  pending: boolean
  onAdd: (item: {
    productId: string
    variantId: string | null
    code: string
    price: number
  }) => Promise<unknown>
}) {
  const t = useTranslations("liveSales")
  const [line, setLine] = useState<DraftLine | null>(null)
  const [code, setCode] = useState("")
  const [price, setPrice] = useState("")

  return (
    <form
      className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)_6rem_7rem_auto]"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!line?.productId) {
          return
        }
        await onAdd({
          productId: line.productId,
          variantId: line.variantId,
          code,
          price: Number(price),
        })
        setLine(null)
        setCode("")
        setPrice("")
      }}
    >
      <div className="min-w-0">
        <ProductPicker
          currency={currency}
          onPick={(picked) => {
            setLine(picked)
            setPrice(picked.price ? String(picked.price) : "")
          }}
          storeMoney={money}
          workspaceId={workspaceId}
        />
        {line ? <p className="mt-1 truncate text-sm">{line.name}</p> : null}
      </div>
      {line?.variants.length ? (
        <select
          aria-label={t("variant")}
          className="h-9 rounded-md border bg-transparent px-2 text-sm"
          onChange={(event) =>
            setLine({ ...line, variantId: event.target.value })
          }
          value={line.variantId ?? ""}
        >
          {line.variants.map((variant) => (
            <option key={variant.id} value={variant.id}>
              {variant.label}
            </option>
          ))}
        </select>
      ) : (
        <span />
      )}
      <Input
        aria-label={t("code")}
        maxLength={30}
        onChange={(event) => setCode(event.target.value)}
        placeholder={t("code")}
        required
        value={code}
      />
      <Input
        aria-label={t("price")}
        min={0.01}
        onChange={(event) => setPrice(event.target.value)}
        placeholder={t("price")}
        required
        step="any"
        type="number"
        value={price}
      />
      <Button disabled={pending || !line} type="submit">
        {t("addItem")}
      </Button>
    </form>
  )
}
