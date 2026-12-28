"use client"

import { orderAdSources } from "@chatbotx.io/database/partials"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@chatbotx.io/ui/components/ui/popover"
import { formatInTimeZone } from "date-fns-tz"
import { ChevronDownIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  useQueryStates,
} from "nuqs"
import { INBOX_ICON_CONFIG } from "@/features/inboxes/components/inbox-icon"
import { shiftDay } from "../lib/day-range"

export type CourierOption = { code: string; name: string }

export const orderFilterParsers = {
  page: parseAsInteger,
  from: parseAsString,
  to: parseAsString,
  channel: parseAsArrayOf(parseAsString, ","),
  paymentMethod: parseAsArrayOf(parseAsString, ","),
  courierCode: parseAsArrayOf(parseAsString, ","),
  labelPrinted: parseAsBoolean,
  adSource: parseAsArrayOf(parseAsString, ","),
}

const CHANNELS = [
  "line",
  "messenger",
  "instagram",
  "whatsapp",
  "tiktok",
  "telegram",
  "zalo",
  "webchat",
] as const

const PAYMENT_METHODS = ["cod", "bankTransfer", "stripe", "paypal"] as const

const trigger = (label: string, active: boolean) => (
  <Button size="sm" type="button" variant={active ? "secondary" : "ghost"}>
    {label}
    <ChevronDownIcon />
  </Button>
)

function CheckFilter({
  label,
  options,
  selected,
  onChange,
  disabled = false,
}: {
  disabled?: boolean
  label: string
  options: { value: string; label: string }[]
  selected: string[]
  onChange: (values: string[] | null) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={trigger(label, selected.length > 0)}
      />
      <DropdownMenuContent align="start" className="min-w-48">
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            checked={selected.includes(option.value)}
            key={option.value}
            onCheckedChange={(checked) => {
              const next = checked
                ? [...selected, option.value]
                : selected.filter((value) => value !== option.value)
              onChange(next.length > 0 ? next : null)
            }}
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function OrdersFilters({
  couriers,
  timeZone,
}: {
  couriers: CourierOption[]
  timeZone: string
}) {
  const t = useTranslations()
  const [filters, setFilters] = useQueryStates(orderFilterParsers, {
    shallow: false,
    clearOnDefault: true,
  })
  // A narrower list starts again from its first page.
  const set = (values: Parameters<typeof setFilters>[0]) =>
    setFilters({ page: null, ...values })

  const today = formatInTimeZone(new Date(), timeZone, "yyyy-MM-dd")
  const presets = [
    { key: "today", from: today, to: today },
    { key: "yesterday", from: shiftDay(today, -1), to: shiftDay(today, -1) },
    { key: "last7Days", from: shiftDay(today, -6), to: today },
    { key: "thisMonth", from: `${today.slice(0, 8)}01`, to: today },
    { key: "allDates", from: null, to: null },
  ] as const

  return (
    <>
      <Popover>
        <PopoverTrigger
          render={trigger(
            t("orders.board.date"),
            Boolean(filters.from || filters.to),
          )}
        />
        <PopoverContent align="start" className="flex w-60 flex-col gap-1 p-2">
          {presets.map((preset) => (
            <Button
              className="justify-start"
              key={preset.key}
              onClick={() => set({ from: preset.from, to: preset.to })}
              size="sm"
              type="button"
              variant={
                filters.from === preset.from && filters.to === preset.to
                  ? "secondary"
                  : "ghost"
              }
            >
              {t(`orders.board.${preset.key}`)}
            </Button>
          ))}
          {(["from", "to"] as const).map((edge) => (
            <label
              className="flex items-center gap-2 text-sm"
              htmlFor={`orders-${edge}`}
              key={edge}
            >
              <span className="w-10 shrink-0">
                {t(`orders.board.${edge === "from" ? "fromDate" : "toDate"}`)}
              </span>
              <Input
                id={`orders-${edge}`}
                onChange={(event) =>
                  set({ [edge]: event.target.value || null })
                }
                type="date"
                value={filters[edge] ?? ""}
              />
            </label>
          ))}
        </PopoverContent>
      </Popover>
      <CheckFilter
        disabled={couriers.length === 0}
        label={t("orders.board.courier")}
        onChange={(courierCode) => set({ courierCode })}
        options={couriers.map((courier) => ({
          value: courier.code,
          label: courier.name,
        }))}
        selected={filters.courierCode ?? []}
      />
      <CheckFilter
        label={t("orders.board.printStatus")}
        onChange={(values) =>
          // One or the other: the last one ticked wins.
          set({
            labelPrinted: values ? values.at(-1) === "printed" : null,
          })
        }
        options={[
          { value: "printed", label: t("orders.board.printed") },
          { value: "notPrinted", label: t("orders.board.notPrinted") },
        ]}
        selected={
          filters.labelPrinted === null
            ? []
            : [filters.labelPrinted ? "printed" : "notPrinted"]
        }
      />
      <CheckFilter
        label={t("orders.board.billType")}
        onChange={(paymentMethod) => set({ paymentMethod })}
        options={PAYMENT_METHODS.map((method) => ({
          value: method,
          label: t(`orders.board.billTypes.${method}`),
        }))}
        selected={filters.paymentMethod ?? []}
      />
      <CheckFilter
        label={t("orders.board.channel")}
        onChange={(channel) => set({ channel })}
        options={CHANNELS.map((channel) => ({
          value: channel,
          label: t(INBOX_ICON_CONFIG[channel].defaultLabelKey),
        }))}
        selected={filters.channel ?? []}
      />
      <CheckFilter
        label={t("orders.adSource.label")}
        onChange={(adSource) => set({ adSource })}
        options={orderAdSources.options.map((source) => ({
          value: source,
          label: t(`orders.adSource.options.${source}`),
        }))}
        selected={filters.adSource ?? []}
      />
    </>
  )
}
