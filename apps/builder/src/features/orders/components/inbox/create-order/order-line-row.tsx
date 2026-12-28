"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { roundMoney } from "@chatbotx.io/utils/money"
import { XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { MoneyInput } from "./money-input"
import {
  clampQuantity,
  type DraftLine,
  lineNeedsPrice,
  type QuoteLine,
} from "./use-order-draft"

const NON_DIGITS = /\D/g

/** What one unit costs after the product's own discount, as the quote priced it. */
const quotedUnitPrice = (line: QuoteLine, currency: string) =>
  roundMoney((line.lineTotal - line.taxTotal) / line.quantity, currency)

/**
 * One product line: quantity, a price agreed with the customer (empty keeps
 * the product's price, shown as the placeholder), and the variant. The line
 * total is the quote's.
 */
export function OrderLineRow({
  line,
  quoted,
  currency,
  storeMoney,
  onChange,
  onRemove,
}: {
  line: DraftLine
  quoted: QuoteLine | undefined
  currency: string
  storeMoney: (amount: number) => string
  onChange: (patch: Partial<DraftLine>) => void
  onRemove: () => void
}) {
  const t = useTranslations("orders")
  const needsPrice = !quoted && lineNeedsPrice(line)
  return (
    <li className="grid gap-1.5 px-2 py-2">
      {/* Its own row: beside the numbers it has no width in the Inbox panel. */}
      {line.productId ? null : (
        <Input
          aria-label={t("inboxPanel.customItemName")}
          className="h-8 px-1.5"
          maxLength={200}
          onChange={(event) => onChange({ name: event.target.value })}
          placeholder={t("inboxPanel.customItemName")}
          value={line.name}
        />
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_6rem_1.75rem] items-center gap-2">
        {line.productId ? (
          <span className="break-words font-medium">{line.name}</span>
        ) : (
          <span />
        )}
        <Input
          aria-label={t("columns.quantity")}
          className="h-8 px-1.5 text-end tabular-nums"
          inputMode="numeric"
          onChange={(event) =>
            onChange({
              quantity: clampQuantity(
                Number(event.target.value.replace(NON_DIGITS, "")),
              ),
            })
          }
          value={String(line.quantity)}
        />
        <MoneyInput
          aria-label={t("inboxPanel.unitPrice")}
          className="h-8 px-1.5 text-end tabular-nums"
          currency={currency}
          onValueChange={(agreedPrice) => onChange({ agreedPrice })}
          placeholder={
            quoted ? storeMoney(quotedUnitPrice(quoted, currency)) : undefined
          }
          value={line.agreedPrice}
        />
        <Button
          aria-label={t("inboxPanel.removeLine")}
          className="size-7"
          onClick={onRemove}
          size="icon"
          type="button"
          variant="ghost"
        >
          <XIcon />
        </Button>
      </div>
      {needsPrice ? (
        <p className="text-destructive text-xs">{t("inboxPanel.needsPrice")}</p>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        {line.variants.length > 0 ? (
          <Select
            items={line.variants.map((variant) => ({
              value: variant.id,
              label: variant.label,
            }))}
            onValueChange={(next) => {
              if (typeof next === "string") {
                // Another variant has its own price: drop the agreed one.
                onChange({ variantId: next, agreedPrice: null })
              }
            }}
            value={line.variantId ?? undefined}
          >
            <SelectTrigger
              aria-label={t("inboxPanel.chooseVariant")}
              className="h-8 min-w-0 flex-1"
              size="sm"
            >
              <SelectValue placeholder={t("inboxPanel.chooseVariant")} />
            </SelectTrigger>
            <SelectContent>
              {line.variants.map((variant) => (
                <SelectItem key={variant.id} value={variant.id}>
                  {variant.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span />
        )}
        <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
          {quoted ? storeMoney(quoted.lineTotal) : "—"}
        </span>
      </div>
    </li>
  )
}
