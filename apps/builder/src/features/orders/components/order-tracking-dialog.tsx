"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { setOrderTrackingAction } from "@/features/order-fulfillment/actions/fulfillment.action"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"

export function OrderTrackingDialog({
  workspaceId,
  orderId,
  orderNumber,
  onClose,
}: {
  workspaceId: string
  orderId: string
  orderNumber: number
  onClose: () => void
}) {
  const t = useTranslations()
  const router = useRouter()
  const [trackingCompany, setCompany] = useState("")
  const [trackingNumber, setNumber] = useState("")
  const { execute, isPending } = useAction(
    setOrderTrackingAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        toast.success(t("fulfillment.saved"))
        onClose()
        router.refresh()
      },
      onError: toastActionError(t("fulfillment.failed")),
    },
  )

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t("orders.orderNumber", { number: orderNumber })}
          </DialogTitle>
        </DialogHeader>
        <Input
          aria-label={t("fulfillment.carrier")}
          onChange={(event) => setCompany(event.target.value)}
          placeholder={t("fulfillment.carrier")}
          value={trackingCompany}
        />
        <Input
          aria-label={t("fulfillment.trackingNumber")}
          onChange={(event) => setNumber(event.target.value)}
          placeholder={t("fulfillment.trackingNumber")}
          value={trackingNumber}
        />
        <DialogFooter>
          <Button
            disabled={isPending || !trackingNumber.trim()}
            onClick={() =>
              execute({ id: orderId, trackingCompany, trackingNumber })
            }
            type="button"
          >
            {t("fulfillment.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
