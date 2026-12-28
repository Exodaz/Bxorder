"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { orpc } from "@/lib/orpc/query"
import { updateOrderDetailsAction } from "../../actions/inbox-order.action"
import type { OrderDetailResource } from "../../schema/public"

export type ShippingValues = {
  name: string
  phone: string
  line1: string
  subdistrict: string
  district: string
  province: string
  zip: string
  note: string
  email: string
}

/** A Thai address as the order keeps it: line2, city and state. */
const valuesOf = (order: OrderDetailResource): ShippingValues => ({
  name: order.customerName ?? "",
  phone: order.customerPhone ?? "",
  line1: order.shippingAddress?.line1 ?? "",
  subdistrict: order.shippingAddress?.line2 ?? "",
  district: order.shippingAddress?.city ?? "",
  province: order.shippingAddress?.state ?? "",
  zip: order.shippingAddress?.zip ?? "",
  note: order.note ?? "",
  email: order.customerEmail ?? "",
})

type Field = keyof ShippingValues

const RECIPIENT_FIELDS: Field[] = ["name", "phone"]
const ADDRESS_FIELDS: Field[] = [
  "line1",
  "subdistrict",
  "district",
  "province",
  "zip",
]

/**
 * Where the order goes, as being typed. `dirty` until saved: a parcel must
 * not be booked from what the screen shows but the order does not have.
 * Only what the member changed is saved, so an address the customer confirmed
 * meanwhile is not overwritten.
 */
export function useShippingForm(
  workspaceId: string,
  order: OrderDetailResource,
) {
  const t = useTranslations("orders.page")
  const router = useRouter()
  const queryClient = useQueryClient()
  const server = valuesOf(order)
  const fields = Object.keys(server) as Field[]
  const [base, setBase] = useState(server)
  const [values, setValues] = useState(server)
  // The order changed underneath: fields not being edited follow it.
  if (fields.some((key) => server[key] !== base[key])) {
    setBase(server)
    setValues((current) => {
      const next = { ...current }
      for (const key of fields) {
        if (current[key] === base[key]) {
          next[key] = server[key]
        }
      }
      return next
    })
  }
  const changed = (keys: Field[]) =>
    keys.some((key) => values[key] !== base[key])
  const dirty = changed(fields)
  const pickup = order.shippingType === "pickup"
  const confirmable =
    !(pickup || order.addressConfirmedAt) &&
    [...RECIPIENT_FIELDS, ...ADDRESS_FIELDS].every((key) => values[key].trim())

  const action = useAction(
    updateOrderDetailsAction.bind(null, workspaceId, order.id),
    {
      onSuccess: async () => {
        toast.success(t("saved"))
        // As the server keeps them.
        setValues((current) => {
          const next = { ...current }
          for (const key of fields) {
            next[key] = current[key].trim()
          }
          return next
        })
        await queryClient.invalidateQueries({
          queryKey: orpc.ordersAPI.listContactOrdersAPI.key(),
        })
        router.refresh()
      },
      onError: toastActionError(t("failed")),
    },
  )
  const save = () => {
    const text = (value: string) => value.trim() || null
    const addressChanged = !pickup && changed(ADDRESS_FIELDS)
    const confirm =
      !pickup && (confirmable || addressChanged || changed(RECIPIENT_FIELDS))
    action.execute({
      ...(changed(["name"]) ? { customerName: text(values.name) } : {}),
      ...(changed(["phone"]) ? { customerPhone: text(values.phone) } : {}),
      ...(changed(["note"]) ? { note: text(values.note) } : {}),
      ...(changed(["email"]) ? { customerEmail: text(values.email) } : {}),
      ...(addressChanged || (confirm && confirmable)
        ? {
            shippingAddress: {
              line1: text(values.line1),
              line2: text(values.subdistrict),
              city: text(values.district),
              state: text(values.province),
              zip: text(values.zip),
              country: "TH",
            },
          }
        : {}),
      ...(confirm ? { confirmAddress: true } : {}),
    })
  }

  const switchShipping = (shippingType: "delivery" | "pickup") =>
    action.execute({ shippingType })

  return {
    switchShipping,
    values,
    setValues,
    dirty,
    confirmable,
    save,
    saving: action.isPending,
  }
}
