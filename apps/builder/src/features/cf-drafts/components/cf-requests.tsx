"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { useQuery } from "@tanstack/react-query"
import { PlusIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { loadDraftVariants } from "@/features/orders/components/inbox/create-order/draft-line"
import type { DraftLine } from "@/features/orders/components/inbox/create-order/use-order-draft"
import {
  deleteCfDraftAction,
  listCfDraftsAction,
} from "../actions/cf-draft.action"

export const cfDraftsQueryKey = (contactId: string) => ["cfDrafts", contactId]

type CfRequestRow = {
  id: string
  code: string
  quantity: number
  productId: string
  variantId: string | null
  productName: string
}

/**
 * What the customer typed "CF" for. Adding one only fills the form: the order
 * exists once the member presses create.
 */
export function CfRequests({
  workspaceId,
  contactId,
  added,
  onAdd,
}: {
  workspaceId: string
  contactId: string
  /** Ids already put in the form. */
  added: string[]
  onAdd: (draftId: string, line: DraftLine) => void
}) {
  const t = useTranslations("orders")
  const [busy, setBusy] = useState<string | null>(null)
  const drafts = useQuery({
    queryKey: cfDraftsQueryKey(contactId),
    queryFn: async () =>
      (await listCfDraftsAction(workspaceId, { contactId }))?.data ?? [],
  })
  const rows = drafts.data?.filter((row) => !added.includes(row.id)) ?? []
  if (rows.length === 0) {
    return null
  }

  const add = async (row: CfRequestRow) => {
    setBusy(row.id)
    const { product, variants } = await loadDraftVariants(
      workspaceId,
      row.productId,
      (label, stock) => `${label} · ${t("inboxPanel.stock", { count: stock })}`,
    )
    setBusy(null)
    const variantId = row.variantId ?? variants[0]?.id ?? null
    if (
      !product ||
      (variantId && !variants.some((variant) => variant.id === variantId))
    ) {
      toast.error(t("inboxPanel.productUnavailable"))
      return
    }
    onAdd(row.id, {
      key: `cf:${row.id}`,
      productId: row.productId,
      name: row.productName,
      price: product.price,
      variantId,
      variants,
      quantity: row.quantity,
      agreedPrice: null,
    })
  }
  const remove = async (id: string) => {
    await deleteCfDraftAction(workspaceId, { id })
    await drafts.refetch()
  }

  return (
    <div className="grid gap-1 rounded-md border border-dashed p-2">
      <p className="font-medium text-sm">{t("inboxPanel.cfRequests")}</p>
      {rows.map((row) => (
        <div className="flex items-center gap-1 text-sm" key={row.id}>
          <span className="min-w-0 flex-1 break-words">
            CF {row.code.toUpperCase()} × {row.quantity} — {row.productName}
          </span>
          <Button
            aria-label={t("inboxPanel.cfAdd")}
            disabled={busy === row.id}
            onClick={() => add(row)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <PlusIcon />
          </Button>
          <Button
            aria-label={t("inboxPanel.cfDismiss")}
            onClick={() => remove(row.id)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <XIcon />
          </Button>
        </div>
      ))}
    </div>
  )
}
