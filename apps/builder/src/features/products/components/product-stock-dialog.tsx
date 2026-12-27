"use client"

import { Button, buttonVariants } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { adjustProductStockAction } from "../actions/adjust-product-stock-action"
import { getProductStockViewAction } from "../actions/get-product-stock-view-action"
import { publishProductAction } from "../actions/publish-product-action"
import type { ProductDetailResource } from "../schema/resource"
import { ProductStatusBadge } from "./product-status-badge"
import { ProductThumbnail } from "./product-thumbnail"

type StockRow = {
  id: string | null
  label: string
  sku: string | null
  cfCode: string | null
  price: number
  stock: number
  adjustment: number
  note: string | null
  /** False for a variant that is not on sale. */
  enabled: boolean
}

const stockRows = (
  product: ProductDetailResource,
  linked: boolean,
): StockRow[] => {
  const variants = product.variants.map((variant) => ({
    id: variant.id,
    label: Object.values(variant.combination).join(" / "),
    sku: variant.sku,
    cfCode: variant.cfCode,
    price: variant.price,
    stock: variant.inventoryQuantity ?? 0,
    adjustment: variant.stockAdjustment,
    note: variant.stockAdjustmentNote,
    enabled: variant.isEnabled,
  }))
  // Stock kept on the product itself is one row, whatever its variants.
  const byVariant =
    linked ||
    product.variants.some((variant) => variant.inventoryQuantity != null)
  return byVariant && variants.length > 0
    ? variants
    : [
        {
          id: null,
          label: product.name,
          sku: product.sku,
          cfCode: product.cfCode,
          price: product.price,
          stock: product.inventoryQuantity,
          adjustment: 0,
          note: null,
          enabled: true,
        },
      ]
}

/** A product at a glance, with its stock adjusted in place. */
export function ProductStockDialog({
  workspaceId,
  productId,
  onClose,
}: {
  workspaceId: string
  productId: string
  onClose: () => void
}) {
  const t = useTranslations("products.stockDialog")
  const tAll = useTranslations()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [adjusting, setAdjusting] = useState(false)
  const queryKey = ["product-stock-view", workspaceId, productId]
  const view = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await getProductStockViewAction(workspaceId, productId)
      if (!result?.data) {
        throw new Error(result?.serverError ?? "Failed to load the product")
      }
      return result.data
    },
  })
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey })
    router.refresh()
  }
  const publish = useAction(
    publishProductAction.bind(null, workspaceId, productId),
    {
      onSuccess: () => {
        toast.success(t("published"))
        refresh()
      },
      onError: ({ error }) => {
        toast.error(error.serverError ?? t("failed"))
      },
    },
  )
  const product = view.data?.product
  const linked = view.data?.linked ?? false
  // A colour that gets stock later stays off until it is put on sale.
  const waiting =
    linked &&
    product?.variants.some(
      (variant) => !variant.isEnabled && (variant.inventoryQuantity ?? 0) > 0,
    )

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      open
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{product?.name ?? t("title")}</DialogTitle>
        </DialogHeader>
        {product ? (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-3">
              <ProductThumbnail imageUrl={product.images[0]?.url ?? null} />
              <div className="space-y-1">
                <ProductStatusBadge status={product.status} />
                <p className="text-muted-foreground">
                  SKU: {product.sku ?? "—"} · CF: {product.cfCode ?? "—"}
                </p>
              </div>
            </div>
            {linked && adjusting ? (
              <p className="text-muted-foreground text-xs">
                {t("adjustmentHint")}
              </p>
            ) : null}
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full">
                <thead className="bg-muted text-muted-foreground text-xs">
                  <tr>
                    <th className="p-2 text-start">{t("item")}</th>
                    <th className="p-2 text-start">SKU</th>
                    <th className="p-2 text-start">CF</th>
                    <th className="p-2 text-end">{t("price")}</th>
                    <th className="p-2 text-end">{t("stock")}</th>
                    {adjusting ? (
                      <th className="p-2 text-start">
                        {linked ? t("adjustment") : t("newQuantity")}
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {stockRows(product, linked).map((row) => (
                    <StockTableRow
                      adjusting={adjusting}
                      key={row.id ?? "product"}
                      linked={linked}
                      onSaved={refresh}
                      productId={productId}
                      row={row}
                      workspaceId={workspaceId}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <Skeleton className="h-40 w-full" />
        )}
        <DialogFooter>
          {product && (product.status !== "active" || waiting) ? (
            <Button
              disabled={publish.isPending}
              onClick={() => publish.execute()}
              type="button"
              variant="secondary"
            >
              {t(product.status === "active" ? "enableVariants" : "publish")}
            </Button>
          ) : null}
          <Button
            onClick={() => setAdjusting((current) => !current)}
            type="button"
            variant="outline"
          >
            {t("adjustStock")}
          </Button>
          <Link
            className={buttonVariants()}
            href={`/space/${workspaceId}/products/${productId}/edit`}
          >
            {tAll("actions.edit")}
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StockTableRow({
  workspaceId,
  productId,
  row,
  linked,
  adjusting,
  onSaved,
}: {
  workspaceId: string
  productId: string
  row: StockRow
  linked: boolean
  adjusting: boolean
  onSaved: () => void
}) {
  const t = useTranslations("products.stockDialog")
  const tActions = useTranslations("actions")
  const [value, setValue] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const shown = value ?? String(linked ? row.adjustment : row.stock)
  const number = Number(shown)
  const valid =
    shown.trim() !== "" && Number.isInteger(number) && (linked || number >= 0)
  const save = useAction(
    adjustProductStockAction.bind(null, workspaceId, productId),
    {
      onSuccess: () => {
        setValue(null)
        setNote(null)
        toast.success(t("saved"))
        onSaved()
      },
      onError: ({ error }) => {
        toast.error(error.serverError ?? t("failed"))
      },
    },
  )

  return (
    <tr>
      <td className="p-2">
        {row.label}
        {row.enabled ? null : (
          <span className="block text-muted-foreground text-xs">
            {t("notOnSale")}
          </span>
        )}
      </td>
      <td className="p-2 text-muted-foreground">{row.sku ?? "—"}</td>
      <td className="p-2 text-muted-foreground">{row.cfCode ?? "—"}</td>
      <td className="p-2 text-end tabular-nums">
        {row.price.toLocaleString()}
      </td>
      <td className="p-2 text-end tabular-nums">
        {row.stock}
        {row.adjustment ? (
          <span
            className="block text-muted-foreground text-xs"
            title={row.note ?? undefined}
          >
            {t("adjusted", {
              value: row.adjustment > 0 ? `+${row.adjustment}` : row.adjustment,
            })}
          </span>
        ) : null}
      </td>
      {adjusting ? (
        <td className="p-2">
          <div className="flex items-center gap-1">
            <Input
              aria-label={linked ? t("adjustment") : t("newQuantity")}
              className="h-8 w-20 text-end"
              onChange={(event) => setValue(event.target.value)}
              type="number"
              value={shown}
            />
            {linked ? (
              <Input
                aria-label={t("note")}
                className="h-8 w-32"
                maxLength={200}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t("note")}
                value={note ?? row.note ?? ""}
              />
            ) : null}
            <Button
              disabled={!valid || save.isPending}
              onClick={() =>
                save.execute({
                  variantId: row.id,
                  ...(linked
                    ? { adjustment: number, note: note ?? row.note }
                    : { quantity: number }),
                })
              }
              size="sm"
              type="button"
            >
              {tActions("save")}
            </Button>
          </div>
        </td>
      ) : null}
    </tr>
  )
}
