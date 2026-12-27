"use client"

import { orderStageOf } from "@chatbotx.io/database/partials"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { PackageCheckIcon, TruckIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import { OrderParcel } from "@/features/iship/components/order-parcel"
import type { OrderDetailResource } from "@/features/orders/schema/public"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import {
  markOrderPackedAction,
  setOrderTrackingAction,
} from "../actions/fulfillment.action"

/** Where the parcel is, and the next step for whoever packs it. */
export function OrderFulfillment({
  workspaceId,
  order,
  onChanged,
}: {
  workspaceId: string
  order: OrderDetailResource
  onChanged: () => void
}) {
  const t = useTranslations("fulfillment")
  const [company, setCompany] = useState(order.trackingCompany ?? "")
  const [number, setNumber] = useState(order.trackingNumber ?? "")
  const options = {
    onSuccess: () => {
      toast.success(t("saved"))
      onChanged()
    },
    onError: toastActionError(t("failed")),
  }
  const pack = useAction(markOrderPackedAction.bind(null, workspaceId), options)
  const ship = useAction(
    setOrderTrackingAction.bind(null, workspaceId),
    options,
  )
  const stage = orderStageOf(order)
  const canShip =
    stage === "readyToPack" || stage === "packed" || stage === "shipped"
  const submit = (event: FormEvent) => {
    event.preventDefault()
    ship.execute({
      id: order.id,
      trackingCompany: company || null,
      trackingNumber: number,
    })
  }

  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{t(`stages.${stage}`)}</Badge>
        {stage === "readyToPack" ? (
          <Button
            disabled={pack.isPending}
            onClick={() => pack.execute({ id: order.id })}
            size="sm"
            type="button"
          >
            <PackageCheckIcon />
            {t("markPacked")}
          </Button>
        ) : null}
      </div>
      <OrderParcel
        bookable={
          stage === "paid" || stage === "readyToPack" || stage === "packed"
        }
        onChanged={onChanged}
        orderId={order.id}
        workspaceId={workspaceId}
      />
      {canShip ? (
        <form className="flex flex-wrap gap-1.5" onSubmit={submit}>
          <Input
            aria-label={t("carrier")}
            className="h-8 w-24"
            onChange={(event) => setCompany(event.target.value)}
            placeholder={t("carrier")}
            value={company}
          />
          <Input
            aria-label={t("trackingNumber")}
            className="h-8 min-w-32 flex-1"
            onChange={(event) => setNumber(event.target.value)}
            placeholder={t("trackingNumber")}
            required
            value={number}
          />
          <Button
            disabled={ship.isPending}
            size="sm"
            type="submit"
            variant="outline"
          >
            <TruckIcon />
            {t("send")}
          </Button>
        </form>
      ) : null}
    </div>
  )
}
