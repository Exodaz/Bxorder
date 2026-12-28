"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import { formatMoneyInput, roundMoney } from "@chatbotx.io/utils/money"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { PencilIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { orpc } from "@/lib/orpc/query"
import { updateOrderItemsAction } from "../../actions/order-page.action"
import {
  formatOrderMoney,
  type StoreCurrencyFormat,
} from "../../lib/order-money"
import type { OrderDetailResource } from "../../schema/public"
import { CustomItemButton } from "../inbox/create-order/custom-item-button"
import { loadDraftVariants } from "../inbox/create-order/draft-line"
import { MoneyInput } from "../inbox/create-order/money-input"
import { OrderLineRow } from "../inbox/create-order/order-line-row"
import { ProductPicker } from "../inbox/create-order/product-picker"
import {
  type DraftLine,
  isLineComplete,
  itemOfLine,
  quoteLineFor,
} from "../inbox/create-order/use-order-draft"

type Props = {
  workspaceId: string
  order: OrderDetailResource
  store: StoreCurrencyFormat
  /** Set while the items are being edited. */
  editing: boolean
  onEditingChange: (editing: boolean) => void
  editable: boolean
  hasSlips: boolean
  extraDiscount: number
}

export function OrderItemsColumn(props: Props) {
  return props.editing ? (
    <ItemsEditor {...props} />
  ) : (
    <ItemsSummary {...props} />
  )
}

function Row({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div
      className={
        strong
          ? "flex justify-between gap-3 border-t pt-3 font-semibold text-base"
          : "flex justify-between gap-3"
      }
    >
      <span className={strong ? undefined : "text-muted-foreground"}>
        {label}
      </span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

function ItemsSummary({ order, store, editable, onEditingChange }: Props) {
  const t = useTranslations("orders.page")
  const money = (amount: number) =>
    formatOrderMoney(amount, order.currency, store)
  const fees = order.taxTotal + order.serviceFeeTotal
  return (
    <div className="space-y-4 text-sm">
      <ul className="space-y-3">
        {order.items.map((item) => (
          <li className="flex gap-3" key={item.id}>
            {item.imageUrl ? (
              // biome-ignore lint/performance/noImgElement: product image may be any external URL
              <img
                alt=""
                className="size-16 shrink-0 rounded-md object-cover"
                height={64}
                src={item.imageUrl}
                width={64}
              />
            ) : (
              <div className="size-16 shrink-0 rounded-md bg-muted" />
            )}
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium">{item.name}</p>
              <p className="text-muted-foreground text-xs">
                {[item.variantLabel, item.sku].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="text-end">
              <p className="font-medium tabular-nums">
                {money(item.lineTotal)}
              </p>
              <p className="text-muted-foreground text-xs tabular-nums">
                {item.quantity} × {money(item.unitPrice)}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {editable ? (
        <div className="flex justify-center">
          <Button
            aria-label={t("editItems")}
            className="size-11 rounded-full"
            onClick={() => onEditingChange(true)}
            size="icon"
            title={t("editItems")}
            type="button"
          >
            <PencilIcon />
          </Button>
        </div>
      ) : null}
      <div className="space-y-2 border-t pt-3">
        <Row label={t("subtotal")} value={money(order.subtotal)} />
        <Row label={t("discount")} value={money(order.discountTotal)} />
        <Row
          label={
            order.discountCode
              ? `${t("coupon")} (${order.discountCode})`
              : t("coupon")
          }
          value={money(order.couponDiscount)}
        />
        <Row label={t("delivery")} value={money(order.shippingTotal)} />
        {fees > 0 ? <Row label={t("fees")} value={money(fees)} /> : null}
        <Row label={t("total")} strong value={money(order.total)} />
      </div>
    </div>
  )
}

/**
 * The lines as they will be. A line that took a product discount is priced
 * from the product again; any other keeps the price it was charged.
 */
const draftOf = (order: OrderDetailResource): DraftLine[] =>
  order.items.map((item) =>
    item.productId
      ? {
          key: item.id,
          productId: item.productId,
          name: item.name,
          variantId: item.variantId,
          variants: item.variantId
            ? [{ id: item.variantId, label: item.variantLabel ?? "" }]
            : [],
          price: item.unitPrice,
          quantity: item.quantity,
          agreedPrice: item.discountPercent === 0 ? item.unitPrice : null,
        }
      : // A custom line, or a product since deleted: kept as it was charged.
        {
          key: item.id,
          productId: null,
          name: [item.name, item.variantLabel].filter(Boolean).join(" "),
          variantId: null,
          variants: [],
          quantity: item.quantity,
          // What one unit was charged, after any discount it had.
          agreedPrice: roundMoney(
            (item.lineTotal - item.taxTotal) / item.quantity,
            order.currency,
          ),
        },
  )

function ItemsEditor({
  workspaceId,
  order,
  store,
  onEditingChange,
  hasSlips,
  extraDiscount,
}: Props) {
  const t = useTranslations("orders.page")
  const tOrders = useTranslations("orders")
  const router = useRouter()
  const [lines, setLines] = useState(() => draftOf(order))
  const [shipping, setShipping] = useState<number | null>(order.shippingTotal)
  const [discount, setDiscount] = useState<number | null>(extraDiscount || null)
  const [keepCode, setKeepCode] = useState(true)
  const code = keepCode ? order.discountCode : null
  const queryClient = useQueryClient()
  const money = (amount: number) =>
    formatOrderMoney(amount, order.currency, store)

  // The other variants of each product, so a line can be switched.
  useQuery({
    queryKey: ["orderEditVariants", order.id],
    queryFn: async () => {
      const loaded = await Promise.all(
        draftOf(order)
          .flatMap((line) =>
            line.productId && line.variantId
              ? [{ key: line.key, productId: line.productId }]
              : [],
          )
          .map(async (line) => ({
            key: line.key,
            ...(await loadDraftVariants(
              workspaceId,
              line.productId,
              (label, stock) =>
                `${label} · ${tOrders("inboxPanel.stock", { count: stock })}`,
            )),
          })),
      )
      setLines((current) =>
        current.map((line) => {
          const found = loaded.find((each) => each.key === line.key)
          if (!found?.variants.length) {
            return line
          }
          // Saving a product rewrites its variants under new ids: by SKU then.
          const sku = order.items.find((item) => item.id === line.key)?.sku
          const variantId = found.variants.some(
            (variant) => variant.id === line.variantId,
          )
            ? line.variantId
            : (found.product?.variants.find(
                (variant) => variant.sku && variant.sku === sku,
              )?.id ?? line.variantId)
          return { ...line, variantId, variants: found.variants }
        }),
      )
      return loaded.length
    },
    refetchOnWindowFocus: false,
    gcTime: 0,
  })

  const terms = {
    items: lines.filter(isLineComplete).map(itemOfLine),
    shippingTotal: shipping ?? 0,
    discountAmount: discount && discount > 0 ? discount : null,
  }
  const quote = useQuery(
    orpc.ordersAPI.quoteOrderAPI.queryOptions({
      input: {
        workspaceId,
        ...terms,
        discountCode: code ?? undefined,
        shippingType: order.shippingType ?? undefined,
      },
      enabled: terms.items.length > 0,
      placeholderData: keepPreviousData,
      refetchOnWindowFocus: false,
      retry: false,
    }),
  )
  const save = useAction(
    updateOrderItemsAction.bind(null, workspaceId, order.id),
    {
      onSuccess: async () => {
        toast.success(t("itemsSaved"))
        await queryClient.invalidateQueries({
          queryKey: orpc.ordersAPI.listContactOrdersAPI.key(),
        })
        onEditingChange(false)
        router.refresh()
      },
      onError: toastActionError(t("failed")),
    },
  )

  return (
    <div className="space-y-3 text-sm">
      {hasSlips ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-amber-900 text-xs dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          {t("slipWarning")}
        </p>
      ) : null}
      <ul className="divide-y rounded-md border">
        {lines.map((line) => (
          <OrderLineRow
            currency={order.currency}
            key={line.key}
            line={line}
            onChange={(patch) =>
              setLines((current) =>
                current.map((each) =>
                  each.key === line.key ? { ...each, ...patch } : each,
                ),
              )
            }
            onRemove={() =>
              setLines((current) =>
                current.filter((each) => each.key !== line.key),
              )
            }
            quoted={quoteLineFor(quote.data, line)}
            storeMoney={money}
          />
        ))}
      </ul>
      <ProductPicker
        currency={order.currency}
        onPick={(line) => setLines((current) => [...current, line])}
        storeMoney={money}
        workspaceId={workspaceId}
      />
      <CustomItemButton
        onAdd={(line) => setLines((current) => [...current, line])}
      />
      {order.shippingType === "pickup" ? null : (
        <Label className="grid gap-1 font-normal">
          {t("delivery")}
          <MoneyInput
            currency={order.currency}
            onValueChange={setShipping}
            value={shipping}
          />
        </Label>
      )}
      <Label className="grid gap-1 font-normal">
        {t("extraDiscount")}
        <MoneyInput
          currency={order.currency}
          onValueChange={setDiscount}
          placeholder={formatMoneyInput(0, order.currency)}
          value={discount}
        />
      </Label>
      {order.discountCode ? (
        <Label className="font-normal">
          <Checkbox
            checked={keepCode}
            onCheckedChange={(checked) => setKeepCode(checked === true)}
          />
          {t("codeRechecked", { code: order.discountCode })}
        </Label>
      ) : null}
      {quote.data?.discountError ? (
        <p className="text-destructive text-xs">{t("codeNotPreviewed")}</p>
      ) : null}
      {quote.data?.unavailable.length ? (
        <p className="text-destructive text-xs">
          {quote.data.unavailable
            .map((item) => item.name ?? item.productId)
            .join(", ")}
          {": "}
          {tOrders("inboxPanel.productUnavailable")}
        </p>
      ) : null}
      {quote.data ? (
        <Row label={t("total")} strong value={money(quote.data.totals.total)} />
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          onClick={() => onEditingChange(false)}
          type="button"
          variant="outline"
        >
          {t("cancelEdit")}
        </Button>
        <Button
          disabled={
            save.isPending || lines.length === 0 || !lines.every(isLineComplete)
          }
          onClick={() =>
            save.execute({
              ...terms,
              discountCode: keepCode ? undefined : null,
            })
          }
          type="button"
        >
          {t("saveItems")}
        </Button>
      </div>
    </div>
  )
}
