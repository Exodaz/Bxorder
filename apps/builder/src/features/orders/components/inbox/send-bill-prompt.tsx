"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { useTranslations } from "next-intl"
import { useContactOrderActions } from "./use-contact-order-actions"

export type PlacedOrder = {
  id: string
  number: number
  total: string
  payment: string
}

/** Right after an order is placed from a chat: send its bill now, or later. */
export function SendBillPrompt({
  workspaceId,
  placed,
  onClose,
}: {
  workspaceId: string
  placed: PlacedOrder
  onClose: () => void
}) {
  const t = useTranslations("orders")
  const { sendBill } = useContactOrderActions({
    workspaceId,
    order: { id: placed.id, customerPhone: null },
    onPhoneRequired: onClose,
    onBillSent: onClose,
  })

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose()
        }
      }}
      open
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("inboxPanel.billAskTitle")}</DialogTitle>
          <DialogDescription>
            {t("inboxPanel.billAskDescription")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1 rounded-md border p-3 text-sm">
          <div className="flex justify-between gap-3">
            <span className="font-semibold">
              {t("orderNumber", { number: placed.number })}
            </span>
            <span className="font-semibold tabular-nums">{placed.total}</span>
          </div>
          <span className="text-muted-foreground">{placed.payment}</span>
        </div>
        <DialogFooter>
          <Button onClick={onClose} type="button" variant="outline">
            {t("inboxPanel.billLater")}
          </Button>
          <Button
            disabled={sendBill.isPending}
            onClick={() => sendBill.execute()}
            type="button"
          >
            {t("inboxPanel.sendBill")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
