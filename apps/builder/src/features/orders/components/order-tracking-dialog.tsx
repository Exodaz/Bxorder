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
import {
  removeOrderTrackingAction,
  setOrderTrackingAction,
} from "@/features/order-fulfillment/actions/fulfillment.action"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"

export function OrderTrackingDialog({
  workspaceId,
  orderId,
  orderNumber,
  onClose,
  current,
}: {
  workspaceId: string
  orderId: string
  orderNumber: number
  onClose: () => void
  /** The number the order already has, to correct or remove. */
  current?: { company: string | null; number: string | null }
}) {
  const t = useTranslations()
  const router = useRouter()
  const [trackingCompany, setCompany] = useState(current?.company ?? "")
  const [trackingNumber, setNumber] = useState(current?.number ?? "")
  const [notify, setNotify] = useState(true)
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

  const remove = useAction(removeOrderTrackingAction.bind(null, workspaceId), {
    onSuccess: () => {
      toast.success(t("fulfillment.saved"))
      onClose()
      router.refresh()
    },
    onError: toastActionError(t("fulfillment.failed")),
  })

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
        {/* Heard it once already: the member chooses whether to repeat it. */}
        {current?.number ? (
          <label className="flex items-center gap-2 text-sm" htmlFor="notify">
            <input
              checked={notify}
              id="notify"
              onChange={(event) => setNotify(event.target.checked)}
              type="checkbox"
            />
            {t("fulfillment.notifyCustomer")}
          </label>
        ) : null}
        <DialogFooter>
          {current?.number ? (
            <Button
              disabled={remove.isPending}
              onClick={() => remove.execute({ id: orderId })}
              type="button"
              variant="destructive"
            >
              {t("fulfillment.removeNumber")}
            </Button>
          ) : null}
          <Button
            disabled={isPending || !trackingNumber.trim()}
            onClick={() =>
              execute({
                id: orderId,
                trackingCompany,
                trackingNumber,
                notify,
              })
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
