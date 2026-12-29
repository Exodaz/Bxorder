"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useId, useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { updateOrderDetailsAction } from "../../actions/inbox-order.action"
import type { UpdateOrderDetailsRequest } from "../../schema/action"
import type { OrderDetailResource } from "../../schema/public"

type DetailsDraft = {
  name: string
  phone: string
  street: string
  city: string
  state: string
  /** Left out keeps what the order has. */
  subdistrict?: string
  zip?: string
}

const orNull = (value: string) => value.trim() || null

/** The `orders.updateDetails` fields the member changed; the rest are left out. */
export const changedDetails = (
  order: Pick<
    OrderDetailResource,
    "customerName" | "customerPhone" | "shippingAddress"
  >,
  draft: DetailsDraft,
): UpdateOrderDetailsRequest => {
  const changes: UpdateOrderDetailsRequest = {}
  if (orNull(draft.name) !== (order.customerName ?? null)) {
    changes.customerName = orNull(draft.name)
  }
  if (orNull(draft.phone) !== (order.customerPhone ?? null)) {
    changes.customerPhone = orNull(draft.phone)
  }
  const address = order.shippingAddress
  const line2 =
    draft.subdistrict === undefined ? address?.line2 : orNull(draft.subdistrict)
  const zip =
    draft.zip === undefined ? (address?.zip ?? null) : orNull(draft.zip)
  const addressChanged =
    orNull(draft.street) !== (address?.line1 ?? null) ||
    orNull(draft.city) !== (address?.city ?? null) ||
    orNull(draft.state) !== (address?.state ?? null) ||
    (line2 ?? null) !== (address?.line2 ?? null) ||
    zip !== (address?.zip ?? null)
  if (addressChanged) {
    changes.shippingAddress =
      orNull(draft.street) ||
      orNull(draft.city) ||
      orNull(draft.state) ||
      line2 ||
      zip
        ? {
            line1: orNull(draft.street),
            line2,
            city: orNull(draft.city),
            state: orNull(draft.state),
            zip,
            country: address?.country ?? null,
          }
        : null
  }
  return changes
}

/**
 * Corrects who the order is for and where it goes, as `orders.updateDetails`.
 * Only the fields the member changed are sent, so a phone hidden from them
 * (no `emailAndPhone`) is never cleared by saving the name.
 */
export function EditOrderDetailsDialog({
  workspaceId,
  order,
  open,
  onOpenChange,
  onSaved,
}: {
  workspaceId: string
  order: OrderDetailResource
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const t = useTranslations("orders")
  const fieldId = useId()
  const [name, setName] = useState(order.customerName ?? "")
  const [phone, setPhone] = useState(order.customerPhone ?? "")
  const [street, setStreet] = useState(order.shippingAddress?.line1 ?? "")
  const [city, setCity] = useState(order.shippingAddress?.city ?? "")
  const [state, setState] = useState(order.shippingAddress?.state ?? "")
  const [subdistrict, setSubdistrict] = useState(
    order.shippingAddress?.line2 ?? "",
  )
  const [zip, setZip] = useState(order.shippingAddress?.zip ?? "")
  const save = useAction(
    updateOrderDetailsAction.bind(null, workspaceId, order.id),
    {
      onSuccess: () => {
        toast.success(t("inboxPanel.saved", { number: order.number }))
        onSaved()
        onOpenChange(false)
      },
      onError: toastActionError(t("inboxPanel.saveError")),
    },
  )
  const fields = [
    { key: "name", label: t("fields.name"), value: name, set: setName },
    { key: "phone", label: t("fields.phone"), value: phone, set: setPhone },
    { key: "street", label: t("fields.street"), value: street, set: setStreet },
    {
      key: "subdistrict",
      label: t("fields.subdistrict"),
      value: subdistrict,
      set: setSubdistrict,
    },
    { key: "city", label: t("fields.city"), value: city, set: setCity },
    { key: "state", label: t("fields.state"), value: state, set: setState },
    { key: "zip", label: t("fields.zip"), value: zip, set: setZip },
  ]

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t("inboxPanel.editTitle", { number: order.number })}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          {fields.map((field) => (
            <div className="grid gap-1.5" key={field.key}>
              <Label htmlFor={`${fieldId}-${field.key}`}>{field.label}</Label>
              <Input
                id={`${fieldId}-${field.key}`}
                onChange={(event) => field.set(event.target.value)}
                value={field.value}
              />
            </div>
          ))}
        </div>
        <DialogFooter>
          <DialogClose
            render={<Button variant="outline">{t("cancel")}</Button>}
          />
          <Button
            disabled={save.isPending}
            onClick={() =>
              save.execute(
                changedDetails(order, {
                  name,
                  phone,
                  street,
                  subdistrict,
                  city,
                  state,
                  zip,
                }),
              )
            }
          >
            {t("inboxPanel.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
