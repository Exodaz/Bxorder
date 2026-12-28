"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { createId } from "@chatbotx.io/utils"
import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { DraftLine } from "./use-order-draft"

/** Adds a line that is no product: its name and price are typed in. */
export function CustomItemButton({
  onAdd,
}: {
  onAdd: (line: DraftLine) => void
}) {
  const t = useTranslations("orders.inboxPanel")

  return (
    <Button
      onClick={() =>
        onAdd({
          key: createId(),
          productId: null,
          name: "",
          variantId: null,
          variants: [],
          quantity: 1,
          agreedPrice: null,
        })
      }
      size="sm"
      type="button"
      variant="outline"
    >
      <PlusIcon />
      {t("customItem")}
    </Button>
  )
}
