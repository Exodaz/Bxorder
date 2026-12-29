"use client"

import { isExternalStoreSource } from "@chatbotx.io/database/partials"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { orpc } from "@/lib/orpc/query"
import { updateOrderDetailsAction } from "../../actions/inbox-order.action"
import { parseOrderAddressAction } from "../../actions/order-page.action"
import type { OrderDetailResource } from "../../schema/public"
import { changedDetails } from "./edit-order-details-dialog"

const FIELDS = [
  "name",
  "phone",
  "street",
  "subdistrict",
  "city",
  "state",
  "zip",
] as const

export type AddressValues = Partial<Record<(typeof FIELDS)[number], string>>

const NEW_ORDER = "new"

/** An order whose delivery address a member can still change. */
const takesAddress = (order: OrderDetailResource) =>
  !isExternalStoreSource(order.source) &&
  (order.status === "pending" || order.status === "accepted") &&
  order.shippingType !== "pickup"

/** What the order holds now, with whatever the message gave laid over it. */
const draftFor = (order: OrderDetailResource, values: AddressValues) => ({
  name: values.name || order.customerName || "",
  phone: values.phone || order.customerPhone || "",
  street: values.street || order.shippingAddress?.line1 || "",
  subdistrict: values.subdistrict || order.shippingAddress?.line2 || "",
  city: values.city || order.shippingAddress?.city || "",
  state: values.state || order.shippingAddress?.state || "",
  zip: values.zip || order.shippingAddress?.zip || "",
})

/**
 * Splits a customer's message into address fields for the member to check,
 * then puts them in the new order form or saves them on an open order.
 */
export function AddressFillDialog({
  workspaceId,
  contactId,
  text,
  onFillForm,
  onClose,
}: {
  workspaceId: string
  contactId: string
  text: string
  onFillForm: (values: AddressValues) => void
  onClose: () => void
}) {
  const t = useTranslations("orders")
  const fieldId = useId()
  const queryClient = useQueryClient()
  const [values, setValues] = useState<AddressValues>({})
  const [target, setTarget] = useState(NEW_ORDER)
  const orders = useQuery(
    orpc.ordersAPI.listContactOrdersAPI.queryOptions({
      input: { workspaceId, contactId },
    }),
  )
  const open = orders.data?.data.filter(takesAddress) ?? []
  const order = open.find((item) => item.id === target)

  const parse = useAction(parseOrderAddressAction.bind(null, workspaceId), {
    onSuccess: ({ data }) =>
      setValues({
        name: data?.name,
        phone: data?.phone,
        street: data?.line1,
        subdistrict: data?.subdistrict,
        city: data?.district,
        state: data?.province,
        zip: data?.zip,
      }),
    onError: toastActionError(t("inboxPanel.addressError")),
  })
  // Once per message: `execute` is a new function on every render.
  const asked = useRef(false)
  const { execute } = parse
  useEffect(() => {
    if (!asked.current) {
      asked.current = true
      execute({ text: text.slice(0, 2000) })
    }
  }, [execute, text])

  const save = useAction(
    updateOrderDetailsAction.bind(null, workspaceId, order?.id ?? "0"),
    {
      onSuccess: () => {
        toast.success(t("inboxPanel.saved", { number: order?.number ?? "" }))
        queryClient.invalidateQueries({
          queryKey: orpc.ordersAPI.listContactOrdersAPI.key(),
        })
        onClose()
      },
      onError: toastActionError(t("inboxPanel.saveError")),
    },
  )

  const targets = [
    { value: NEW_ORDER, label: t("inboxPanel.newOrder") },
    ...open.map((item) => ({
      value: item.id,
      label: t("orderNumber", { number: item.number }),
    })),
  ]
  const found = FIELDS.some((key) => values[key])

  const apply = () => {
    if (order) {
      save.execute(changedDetails(order, draftFor(order, values)))
      return
    }
    onFillForm(values)
    onClose()
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next) {
          onClose()
        }
      }}
      open
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("inboxPanel.addressTitle")}</DialogTitle>
        </DialogHeader>
        <p className="max-h-24 overflow-y-auto whitespace-pre-line rounded-md bg-muted p-2 text-muted-foreground text-xs">
          {text}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {FIELDS.map((key) => (
            <div
              className={
                key === "street" ? "col-span-2 grid gap-1.5" : "grid gap-1.5"
              }
              key={key}
            >
              <Label htmlFor={`${fieldId}-${key}`}>{t(`fields.${key}`)}</Label>
              <Input
                id={`${fieldId}-${key}`}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [key]: event.target.value,
                  }))
                }
                // What the order keeps when this is left blank.
                placeholder={order ? draftFor(order, {})[key] : undefined}
                value={values[key] ?? ""}
              />
            </div>
          ))}
        </div>
        <div className="grid gap-1.5">
          <Label>{t("inboxPanel.addressTarget")}</Label>
          <Select
            items={targets}
            onValueChange={(next) => {
              if (typeof next === "string") {
                setTarget(next)
              }
            }}
            value={target}
          >
            <SelectTrigger
              aria-label={t("inboxPanel.addressTarget")}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {targets.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <DialogClose
            render={<Button variant="outline">{t("cancel")}</Button>}
          />
          <Button
            disabled={parse.isPending || save.isPending || !found}
            onClick={apply}
          >
            {t("inboxPanel.addressApply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
