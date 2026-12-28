"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import {
  parseOrderAddressAction,
  searchOrderAddressAction,
} from "../../actions/order-page.action"
import type { OrderDetailResource } from "../../schema/public"
import type { ShippingValues, useShippingForm } from "./use-shipping-form"

type Place = Pick<
  ShippingValues,
  "subdistrict" | "district" | "province" | "zip"
>

const PLACE_FIELDS = ["subdistrict", "district", "province", "zip"] as const

export function OrderShippingColumn({
  workspaceId,
  order,
  form,
  readOnly,
  hasBookedParcel,
}: {
  workspaceId: string
  order: OrderDetailResource
  form: ReturnType<typeof useShippingForm>
  readOnly: boolean
  hasBookedParcel: boolean
}) {
  const t = useTranslations("orders.page")
  const { values, setValues } = form
  const [pasted, setPasted] = useState("")
  const [suggestions, setSuggestions] = useState<Place[]>([])
  const pickup = order.shippingType === "pickup"

  const search = useAction(searchOrderAddressAction.bind(null, workspaceId), {
    onSuccess: ({ data }) => setSuggestions(data ?? []),
  })
  const parse = useAction(parseOrderAddressAction.bind(null, workspaceId), {
    onSuccess: ({ data }) => {
      if (data) {
        // Only what was found: a missing part keeps what is there.
        const found = Object.fromEntries(
          Object.entries(data).filter(([, value]) => value),
        )
        setValues((current) => ({ ...current, ...found }))
        setPasted("")
      }
    },
  })
  const change = (field: keyof ShippingValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
    if (field === "subdistrict" || field === "zip") {
      search.execute({ query: value })
    }
  }
  const field = (name: keyof ShippingValues, label: string) => (
    <Label className="grid gap-1 font-normal">
      {label}
      <Input
        autoComplete="off"
        disabled={readOnly}
        onChange={(event) => change(name, event.target.value)}
        value={values[name]}
      />
    </Label>
  )

  return (
    <div className="space-y-3 text-sm">
      {readOnly || hasBookedParcel ? null : (
        <div className="grid grid-cols-2 gap-2">
          {(["delivery", "pickup"] as const).map((type) => (
            <Button
              aria-pressed={pickup === (type === "pickup")}
              // Unsaved address edits would be hidden under pickup.
              disabled={form.saving || form.dirty}
              key={type}
              onClick={() => {
                if (pickup !== (type === "pickup")) {
                  form.switchShipping(type)
                }
              }}
              size="sm"
              type="button"
              variant={pickup === (type === "pickup") ? "default" : "outline"}
            >
              {t(`shippingTypes.${type}`)}
            </Button>
          ))}
        </div>
      )}
      {pickup ? <p className="text-muted-foreground">{t("pickup")}</p> : null}
      {readOnly || pickup ? null : (
        <div className="flex gap-2">
          <Textarea
            aria-label={t("paste")}
            onChange={(event) => setPasted(event.target.value)}
            placeholder={t("paste")}
            rows={2}
            value={pasted}
          />
          <Button
            disabled={parse.isPending || !pasted.trim()}
            onClick={() => parse.execute({ text: pasted })}
            size="sm"
            type="button"
            variant="outline"
          >
            {t("fill")}
          </Button>
        </div>
      )}
      {field("name", t("recipient"))}
      {field("phone", t("phone"))}
      {field("email", t("email"))}
      {pickup ? null : (
        <>
          <Label className="grid gap-1 font-normal">
            {t("address")}
            <Textarea
              disabled={readOnly}
              maxLength={500}
              onChange={(event) => change("line1", event.target.value)}
              rows={3}
              value={values.line1}
            />
          </Label>
          {PLACE_FIELDS.map((name) => (
            <div key={name}>{field(name, t(name))}</div>
          ))}
          {suggestions.length > 0 ? (
            <ul className="max-h-48 overflow-y-auto rounded-md border">
              {suggestions.map((place) => (
                <li key={PLACE_FIELDS.map((key) => place[key]).join("|")}>
                  <button
                    className="w-full px-2 py-1 text-start hover:bg-muted"
                    onClick={() => {
                      setValues((current) => ({ ...current, ...place }))
                      setSuggestions([])
                    }}
                    type="button"
                  >
                    {PLACE_FIELDS.map((key) => place[key]).join(" · ")}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <p
            className={
              order.addressConfirmedAt
                ? "text-emerald-700 text-xs dark:text-emerald-400"
                : "text-muted-foreground text-xs"
            }
          >
            {order.addressConfirmedAt ? t("confirmed") : t("unconfirmed")}
          </p>
          {hasBookedParcel ? (
            <p className="text-destructive text-xs">{t("parcelWarning")}</p>
          ) : null}
        </>
      )}
      <Label className="grid gap-1 font-normal">
        {t("note")}
        <Textarea
          disabled={readOnly}
          maxLength={2000}
          onChange={(event) => change("note", event.target.value)}
          rows={3}
          value={values.note}
        />
      </Label>
      {readOnly ? null : (
        <Button
          className="w-full"
          disabled={!(form.dirty || form.confirmable) || form.saving}
          onClick={form.save}
          type="button"
          variant="outline"
        >
          {t("save")}
        </Button>
      )}
    </div>
  )
}
