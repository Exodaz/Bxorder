"use client"

import { Alert, AlertDescription } from "@chatbotx.io/ui/components/ui/alert"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { Separator } from "@chatbotx.io/ui/components/ui/separator"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import { useDebouncedCallback } from "@chatbotx.io/ui/hooks/use-debounced-callback"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangleIcon,
  CreditCardIcon,
  PackageIcon,
  UserRoundIcon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useEffect, useId, useState } from "react"
import { toast } from "sonner"
import { deleteCfDraftAction } from "@/features/cf-drafts/actions/cf-draft.action"
import {
  CfRequests,
  cfDraftsQueryKey,
} from "@/features/cf-drafts/components/cf-requests"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { orpc } from "@/lib/orpc/query"
import { createInboxOrderAction } from "../../actions/inbox-order.action"
import { formatOrderMoney } from "../../lib/order-money"
import type { AddressValues } from "./address-fill-dialog"
import { CustomItemButton } from "./create-order/custom-item-button"
import { MoneyInput } from "./create-order/money-input"
import { OrderLineRow } from "./create-order/order-line-row"
import { ProductPicker } from "./create-order/product-picker"
import {
  accountChoice,
  isOnlineChoice,
  lineNeedsPrice,
  quoteLineFor,
  useOrderDraft,
} from "./create-order/use-order-draft"
import { type PlacedOrder, SendBillPrompt } from "./send-bill-prompt"

const PHONE_LOOKUP_DEBOUNCE_MS = 400
const MIN_PHONE_LENGTH = 6

/**
 * The Inbox's "Create order" tab: the customer of the open conversation, the
 * products and agreed prices, delivery and payment, then one call to the same
 * `orderService.place` that `orders.create` uses. Every amount shown is the
 * server's (`orders.quote`). The order starts pending; accepting it sends
 * the customer the confirmation.
 */
export function CreateInboxOrderForm({
  workspaceId,
  conversationId,
  contactId,
  defaultName,
  defaultPhone,
  addressFill,
  onAddressFilled,
}: {
  workspaceId: string
  /** Address fields read from a chat message, to lay over the form once. */
  addressFill?: AddressValues | null
  onAddressFilled?: () => void
  /** Left out on the New order page: no chat, so nothing is messaged. */
  conversationId?: string
  contactId?: string
  defaultName: string
  defaultPhone: string
}) {
  const t = useTranslations("orders")
  const queryClient = useQueryClient()
  const fieldId = useId()
  const router = useRouter()
  const draft = useOrderDraft({ workspaceId, defaultName, defaultPhone })
  const { customer, setCustomer } = draft
  useEffect(() => {
    if (!addressFill) {
      return
    }
    // A part the message did not give keeps what is already typed.
    const given = Object.fromEntries(
      Object.entries(addressFill).filter(([, value]) => value),
    )
    setCustomer((current) => ({ ...current, ...given }))
    onAddressFilled?.()
  }, [addressFill, onAddressFilled, setCustomer])
  const [placed, setPlaced] = useState<PlacedOrder | null>(null)
  /** CF requests already in the form; they are done once the order exists. */
  const [cfAdded, setCfAdded] = useState<
    Array<{ id: string; productId: string }>
  >([])

  const formContext = useQuery(
    orpc.ordersAPI.getOrderFormContextAPI.queryOptions({
      input: { workspaceId },
      staleTime: 60_000,
    }),
  )
  const store = formContext.data
  const currency = store?.currency ?? "USD"
  const money = (amount: number) =>
    store ? formatOrderMoney(amount, store.currency, store) : String(amount)

  // Taking the product out of the form takes its CF request back too.
  const cfInForm = cfAdded
    .filter((added) =>
      draft.lines.some((line) => line.productId === added.productId),
    )
    .map((added) => added.id)

  const quote = draft.quote?.data
  const quoteError = draft.quote?.error
  const totals = quote?.totals
  // A line waiting for its price says so itself; it is not out of stock.
  const unavailable = (quote?.unavailable ?? []).filter(
    (item) =>
      !draft.lines.some(
        (line) =>
          line.productId === item.productId &&
          line.variantId === (item.variantId ?? null) &&
          lineNeedsPrice(line),
      ),
  )
  const accounts = store?.paymentAccounts ?? []
  const defaultAccount =
    accounts.find((account) => account.isDefault) ?? accounts[0]
  const payment =
    draft.payment ?? (defaultAccount ? accountChoice(defaultAccount.id) : "cod")
  const paymentOptions = [
    ...accounts.map((account) => ({
      value: accountChoice(account.id),
      label: `${account.bankName} ${account.accountNumber}`,
    })),
    ...(accounts.length === 0
      ? [{ value: "bankTransfer", label: t("paymentMethods.bankTransfer") }]
      : []),
    { value: "cod", label: t("paymentMethods.cod") },
    // An online payment page needs a customer to belong to.
    ...((conversationId ? store?.onlineMethods : undefined) ?? []).map(
      (method) => ({
        value: method,
        label: t(`paymentMethods.${method}`),
      }),
    ),
  ]
  // Cash on delivery and online money cannot have arrived already.
  const canBePaid = payment !== "cod" && !isOnlineChoice(payment)
  const alreadyPaid = draft.alreadyPaid && canBePaid
  // A transfer still to come needs somewhere to go.
  const missingAccount = payment === "bankTransfer" && !alreadyPaid
  const due = alreadyPaid ? 0 : (totals?.total ?? 0)
  const totalQuantity = draft.lines.reduce(
    (sum, line) => sum + line.quantity,
    0,
  )

  const create = useAction(
    createInboxOrderAction.bind(null, workspaceId, conversationId ?? null),
    {
      onSuccess: ({ data }) => {
        toast.success(t("inboxPanel.created", { number: data?.number ?? "" }))
        queryClient.invalidateQueries({
          queryKey: orpc.ordersAPI.listContactOrdersAPI.key(),
        })
        queryClient.invalidateQueries({
          queryKey: orpc.ordersAPI.findOrderByPhoneAPI.key(),
        })
        if (conversationId && data) {
          setPlaced({
            id: data.id,
            number: data.number,
            total: money(totals?.total ?? 0),
            payment: alreadyPaid
              ? t("inboxPanel.alreadyPaid")
              : (paymentOptions.find((option) => option.value === payment)
                  ?.label ?? ""),
          })
        }
        draft.reset()
        if (!contactId) {
          router.push(`/space/${workspaceId}/orders/${data?.id}`)
          return
        }
        Promise.all(
          cfInForm.map((id) => deleteCfDraftAction(workspaceId, { id })),
        ).then(() => {
          setCfAdded([])
          queryClient.invalidateQueries({
            queryKey: cfDraftsQueryKey(contactId),
          })
        })
      },
      onError: toastActionError(t("inboxPanel.createError")),
    },
  )

  const submit = () => {
    if (draft.lines.length === 0) {
      toast.error(t("inboxPanel.noProducts"))
      return
    }
    create.execute({
      ...draft.toCreateInput(payment),
      markPaid: alreadyPaid,
    })
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <FormSection icon={UserRoundIcon} title={t("inboxPanel.customer")}>
        <CustomerFields
          customer={customer}
          full={!conversationId}
          onChange={setCustomer}
          workspaceId={workspaceId}
        />
      </FormSection>

      <FormSection icon={PackageIcon} title={t("inboxPanel.products")}>
        <div className="overflow-hidden rounded-md border">
          <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_6rem_1.75rem] gap-2 bg-muted px-2 py-1.5 font-medium text-muted-foreground text-xs">
            <span>{t("columns.name")}</span>
            <span className="text-end">
              {t("inboxPanel.quantityShort", { count: totalQuantity })}
            </span>
            <span className="text-end">{t("inboxPanel.unitPrice")}</span>
            <span />
          </div>
          {draft.lines.length === 0 ? (
            <p className="px-2 py-6 text-center text-muted-foreground text-xs">
              {t("inboxPanel.noProducts")}
            </p>
          ) : (
            <ul className="divide-y">
              {draft.lines.map((line) => (
                <OrderLineRow
                  currency={currency}
                  key={line.key}
                  line={line}
                  onChange={(patch) => draft.updateLine(line.key, patch)}
                  onRemove={() => draft.removeLine(line.key)}
                  quoted={quoteLineFor(quote, line)}
                  storeMoney={money}
                />
              ))}
            </ul>
          )}
        </div>
        {unavailable.length > 0 ? (
          <QuoteAlert>
            {unavailable.map((item) => item.name ?? item.productId).join(", ")}
            {": "}
            {t("inboxPanel.productUnavailable")}
          </QuoteAlert>
        ) : null}
        {contactId ? (
          <CfRequests
            added={cfInForm}
            contactId={contactId}
            onAdd={(draftId, line) => {
              draft.addLine(line)
              setCfAdded((current) => [
                ...current.filter((added) => added.id !== draftId),
                { id: draftId, productId: line.productId ?? "" },
              ])
            }}
            workspaceId={workspaceId}
          />
        ) : null}
        <ProductPicker
          currency={currency}
          onPick={draft.addLine}
          storeMoney={money}
          workspaceId={workspaceId}
        />
        <CustomItemButton onAdd={draft.addLine} />
      </FormSection>

      <FormSection icon={CreditCardIcon} title={t("inboxPanel.payment")}>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Label className="font-normal">
            <Checkbox
              checked={draft.freeShipping}
              onCheckedChange={(checked) =>
                draft.setFreeShipping(checked === true)
              }
            />
            {t("inboxPanel.freeShipping")}
          </Label>
          {canBePaid ? (
            <Label className="font-normal">
              <Checkbox
                checked={draft.alreadyPaid}
                onCheckedChange={(checked) =>
                  draft.setAlreadyPaid(checked === true)
                }
              />
              {t("inboxPanel.alreadyPaid")}
            </Label>
          ) : null}
        </div>
        <Select
          items={paymentOptions}
          onValueChange={(next) => {
            if (typeof next === "string") {
              draft.setPayment(next)
            }
          }}
          value={payment}
        >
          <SelectTrigger
            aria-label={t("fields.paymentMethod")}
            className="w-full"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {paymentOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
            <SelectItem disabled value="moneyspace">
              {t("inboxPanel.moneyspaceSoon")}
            </SelectItem>
          </SelectContent>
        </Select>
        <AmountRow
          label={t("inboxPanel.orderValue")}
          value={money(totals?.subtotal ?? 0)}
        />
        <AmountField
          currency={currency}
          disabled={draft.freeShipping}
          id={`${fieldId}-shipping`}
          label={t("fields.deliveryCost")}
          onChange={draft.setShippingFee}
          placeholder={
            draft.freeShipping ? money(0) : money(store?.deliveryCost ?? 0)
          }
          value={draft.freeShipping ? null : draft.shippingFee}
        />
        <AmountField
          currency={currency}
          id={`${fieldId}-discount`}
          label={t("fields.discount")}
          onChange={draft.setDiscount}
          placeholder={money(0)}
          value={draft.discount}
        />
        {totals && totals.discountTotal > 0 ? (
          <AmountRow
            label={t("inboxPanel.productDiscount")}
            value={`− ${money(totals.discountTotal)}`}
          />
        ) : null}
        {totals && totals.taxTotal + totals.serviceFeeTotal > 0 ? (
          <AmountRow
            label={t("fields.otherTaxes")}
            value={money(totals.taxTotal + totals.serviceFeeTotal)}
          />
        ) : null}
        {totals ? (
          <AmountRow label={t("fields.total")} value={money(totals.total)} />
        ) : null}
        {alreadyPaid && totals ? (
          <AmountRow
            label={t("inboxPanel.alreadyPaid")}
            value={`− ${money(totals.total)}`}
          />
        ) : null}
        {quoteError ? (
          <QuoteAlert>
            {errorCodeOf(quoteError) === "orderDiscountTooLarge"
              ? t("inboxPanel.discountTooLarge")
              : t("inboxPanel.quoteError")}
          </QuoteAlert>
        ) : null}
      </FormSection>

      <div className="grid gap-1.5">
        <Label htmlFor={`${fieldId}-note`}>{t("fields.note")}</Label>
        <Textarea
          id={`${fieldId}-note`}
          maxLength={2000}
          onChange={(event) => draft.setNote(event.target.value)}
          rows={2}
          value={draft.note}
        />
      </div>

      <Separator />
      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground">{t("inboxPanel.due")}</span>
        <span className="font-semibold text-destructive text-lg tabular-nums">
          {money(due)}
        </span>
      </div>
      {missingAccount ? (
        <p className="text-destructive text-xs">
          {t("inboxPanel.needsBankAccount")}
        </p>
      ) : null}
      {conversationId ? (
        <p className="text-muted-foreground text-xs">
          {t("inboxPanel.confirmHint")}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button
          disabled={create.isPending}
          onClick={() => {
            draft.reset()
            setCfAdded([])
          }}
          type="button"
          variant="secondary"
        >
          {t("inboxPanel.reset")}
        </Button>
        <Button
          disabled={
            create.isPending ||
            draft.hasIncompleteLine ||
            Boolean(quoteError) ||
            !draft.isQuoteCurrent ||
            missingAccount
          }
          onClick={submit}
          type="button"
        >
          {t("inboxPanel.create")}
        </Button>
      </div>
      {placed ? (
        <SendBillPrompt
          onClose={() => setPlaced(null)}
          placed={placed}
          workspaceId={workspaceId}
        />
      ) : null}
    </div>
  )
}

/** The oRPC error code of a failed quote, when the server named one. */
const errorCodeOf = (error: unknown): string | undefined =>
  typeof error === "object" && error !== null && "code" in error
    ? String((error as { code: unknown }).code)
    : undefined

/** Name, phone and address, with a warning when the phone already ordered. */
function CustomerFields({
  workspaceId,
  customer,
  onChange,
  full,
}: {
  /** Email too, for an order with no chat to ask in. */
  full: boolean
  workspaceId: string
  customer: ReturnType<typeof useOrderDraft>["customer"]
  onChange: (customer: ReturnType<typeof useOrderDraft>["customer"]) => void
}) {
  const t = useTranslations("orders")
  const format = useFormatter()
  // The phone the duplicate check looks up, once the member stops typing.
  const [debouncedPhone, setDebouncedPhone] = useState(customer.phone.trim())
  const lookUpPhone = useDebouncedCallback(
    (next: string) => setDebouncedPhone(next.trim()),
    PHONE_LOOKUP_DEBOUNCE_MS,
  )
  const samePhone = useQuery(
    orpc.ordersAPI.findOrderByPhoneAPI.queryOptions({
      input: { workspaceId, phone: debouncedPhone },
      enabled: debouncedPhone.length >= MIN_PHONE_LENGTH,
      refetchOnWindowFocus: false,
    }),
  )
  const earlierOrder = samePhone.data?.order
  // A phone filled from a chat message is looked up like a typed one.
  useEffect(() => {
    lookUpPhone(customer.phone)
  }, [customer.phone, lookUpPhone])
  const field = (key: keyof typeof customer) => ({
    "aria-label": t(`fields.${key}`),
    placeholder: t(`fields.${key}`),
    value: customer[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      onChange({ ...customer, [key]: event.target.value }),
  })

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Input {...field("name")} />
        <Input {...field("phone")} inputMode="tel" />
      </div>
      {full ? <Input {...field("email")} inputMode="email" /> : null}
      <Input {...field("street")} />
      <div className="grid grid-cols-2 gap-2">
        <Input {...field("subdistrict")} />
        <Input {...field("zip")} inputMode="numeric" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input {...field("city")} />
        <Input {...field("state")} />
      </div>
      {earlierOrder ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertDescription>
            {t("inboxPanel.phoneUsed", {
              number: earlierOrder.number,
              date: format.dateTime(new Date(earlierOrder.createdAt), {
                dateStyle: "short",
                timeStyle: "short",
              }),
            })}
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  )
}

function QuoteAlert({ children }: { children: React.ReactNode }) {
  return (
    <Alert variant="destructive">
      <AlertTriangleIcon />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}

function FormSection({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof UserRoundIcon
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="grid gap-2 rounded-md border bg-card p-3">
      <h3 className="flex items-center gap-2 font-medium">
        <Icon aria-hidden className="size-4 text-muted-foreground" />
        {title}
      </h3>
      {children}
    </section>
  )
}

function AmountRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span>{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  )
}

function AmountField({
  id,
  label,
  value,
  currency,
  placeholder,
  onChange,
  disabled,
}: {
  id: string
  label: string
  value: number | null
  currency: string
  placeholder?: string
  onChange: (value: number | null) => void
  disabled?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label className="font-normal" htmlFor={id}>
        {label}
      </Label>
      <MoneyInput
        className="w-32 text-end tabular-nums"
        currency={currency}
        disabled={disabled}
        id={id}
        onValueChange={onChange}
        placeholder={placeholder}
        value={value}
      />
    </div>
  )
}
