"use client"

import { useDebouncedCallback } from "@chatbotx.io/ui/hooks/use-debounced-callback"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useState } from "react"
import { orpc } from "@/lib/orpc/query"
import type { CreateInboxOrderRequest } from "../../../schema/action"
import type {
  OrderQuoteResponse,
  QuoteOrderPublicRequest,
} from "../../../schema/public"

const QUOTE_DEBOUNCE_MS = 300
const MAX_QUANTITY = 10_000

export type DraftLine = {
  key: string
  /** Null for a custom line: its own name and price, no stock. */
  productId: string | null
  name: string
  variantId: string | null
  variants: Array<{ id: string; label: string; price?: number }>
  /** The product's list price, for one without variants. */
  price?: number
  quantity: number
  /** A price per unit the member typed; null keeps the product's price and discount. */
  agreedPrice: number | null
}

export const isOnlineChoice = (choice: string) =>
  choice === "stripe" || choice === "paypal"

const ACCOUNT_PREFIX = "account:"
export const accountChoice = (id: string) => `${ACCOUNT_PREFIX}${id}`

const paymentOf = (
  choice: string,
): Pick<CreateInboxOrderRequest, "paymentMethod" | "paymentAccountId"> =>
  choice.startsWith(ACCOUNT_PREFIX)
    ? {
        paymentMethod: "bankTransfer",
        paymentAccountId: choice.slice(ACCOUNT_PREFIX.length),
      }
    : {
        paymentMethod: choice as CreateInboxOrderRequest["paymentMethod"],
      }

export type CustomerDraft = {
  name: string
  phone: string
  street: string
  city: string
  state: string
  /** Only the full order form asks for these three. */
  email: string
  subdistrict: string
  zip: string
}

export type QuoteLine = OrderQuoteResponse["lines"][number]

/** The quoted line a draft line became: same product and variant, and the same agreed price when one was typed. */
export const quoteLineFor = (
  quote: OrderQuoteResponse | undefined,
  line: DraftLine,
): QuoteLine | undefined =>
  quote?.lines.find(
    (quoted) =>
      quoted.productId === line.productId &&
      (line.productId !== null || quoted.name === line.name.trim()) &&
      quoted.variantId === line.variantId &&
      (line.agreedPrice === null || quoted.unitPrice === line.agreedPrice),
  )

/** A custom line still missing its name or price is not quoted yet. */
export const isLineComplete = (line: DraftLine): boolean =>
  line.productId !== null ||
  (line.name.trim() !== "" && line.agreedPrice !== null)

export const itemOfLine = (line: DraftLine) => ({
  ...(line.productId
    ? { productId: line.productId }
    : { name: line.name.trim() }),
  variantId: line.variantId,
  quantity: line.quantity,
  unitPrice: line.agreedPrice,
})

/** A product the warehouse sends without a price, and none agreed yet. */
export const lineNeedsPrice = (line: DraftLine): boolean => {
  const listPrice =
    line.variants.find((variant) => variant.id === line.variantId)?.price ??
    line.price
  return line.agreedPrice === null && listPrice !== undefined && listPrice <= 0
}

export const clampQuantity = (quantity: number) =>
  Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(quantity) || 1))

/**
 * What the member has typed into the Inbox's create order form, and what the
 * server says it costs. Money is never computed here: the totals are
 * `orders.quote`'s, asked again a moment after the member stops typing.
 */
export function useOrderDraft({
  workspaceId,
  defaultName,
  defaultPhone,
}: {
  workspaceId: string
  defaultName: string
  defaultPhone: string
}) {
  const emptyCustomer: CustomerDraft = {
    name: defaultName,
    phone: defaultPhone,
    street: "",
    city: "",
    state: "",
    email: "",
    subdistrict: "",
    zip: "",
  }
  const [customer, setCustomer] = useState<CustomerDraft>(emptyCustomer)
  const [lines, setLines] = useState<DraftLine[]>([])
  const [freeShipping, setFreeShipping] = useState(true)
  const [shippingFee, setShippingFee] = useState<number | null>(null)
  const [discount, setDiscount] = useState<number | null>(null)
  /** `cod`, `bankTransfer`, `account:<id>`, `stripe` or `paypal`; null until chosen. */
  const [payment, setPayment] = useState<string | null>(null)
  const [alreadyPaid, setAlreadyPaid] = useState(false)
  const [note, setNote] = useState("")

  const terms: QuoteOrderPublicRequest = useMemo(
    () => ({
      items: lines.filter(isLineComplete).map(itemOfLine),
      shippingTotal: freeShipping ? 0 : shippingFee,
      discountAmount: discount && discount > 0 ? discount : null,
    }),
    [lines, freeShipping, shippingFee, discount],
  )
  const [quotedTerms, setQuotedTerms] = useState(terms)
  const requote = useDebouncedCallback(setQuotedTerms, QUOTE_DEBOUNCE_MS)
  useEffect(() => {
    requote(terms)
  }, [terms, requote])

  const quote = useQuery(
    orpc.ordersAPI.quoteOrderAPI.queryOptions({
      input: { workspaceId, ...quotedTerms },
      enabled: quotedTerms.items.length > 0,
      placeholderData: keepPreviousData,
      refetchOnWindowFocus: false,
      retry: false,
    }),
  )
  const isQuoteCurrent = quotedTerms === terms && !quote.isFetching

  const addLine = (line: DraftLine) =>
    setLines((current) => {
      const same = current.find(
        (item) =>
          line.productId !== null &&
          item.productId === line.productId &&
          item.variantId === line.variantId &&
          item.agreedPrice === null,
      )
      return same
        ? current.map((item) =>
            item.key === same.key
              ? {
                  ...item,
                  quantity: clampQuantity(item.quantity + line.quantity),
                }
              : item,
          )
        : [...current, line]
    })
  const updateLine = (key: string, patch: Partial<DraftLine>) =>
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    )
  const removeLine = (key: string) =>
    setLines((current) => current.filter((line) => line.key !== key))

  const reset = () => {
    setCustomer(emptyCustomer)
    setLines([])
    setFreeShipping(true)
    setShippingFee(null)
    setDiscount(null)
    setPayment(null)
    setAlreadyPaid(false)
    setNote("")
  }

  /** The `orders.create` input the draft stands for. */
  const toCreateInput = (choice: string): CreateInboxOrderRequest => {
    const hasAddress = Boolean(
      customer.street.trim() ||
        customer.subdistrict.trim() ||
        customer.city.trim() ||
        customer.state.trim() ||
        customer.zip.trim(),
    )
    return {
      items: terms.items,
      customerName: customer.name.trim() || null,
      customerPhone: customer.phone.trim() || null,
      customerEmail: customer.email.trim() || null,
      shippingAddress: hasAddress
        ? {
            line1: customer.street.trim() || null,
            line2: customer.subdistrict.trim() || null,
            zip: customer.zip.trim() || null,
            city: customer.city.trim() || null,
            state: customer.state.trim() || null,
          }
        : null,
      shippingTotal: terms.shippingTotal,
      discountAmount: terms.discountAmount,
      ...paymentOf(choice),
      markPaid: alreadyPaid,
      note: note.trim() || null,
    }
  }

  return {
    customer,
    setCustomer,
    lines,
    addLine,
    updateLine,
    removeLine,
    freeShipping,
    setFreeShipping,
    shippingFee,
    setShippingFee,
    discount,
    setDiscount,
    payment,
    setPayment,
    alreadyPaid,
    setAlreadyPaid,
    note,
    setNote,
    quote: lines.length > 0 ? quote : undefined,
    hasIncompleteLine: !lines.every(isLineComplete),
    isQuoteCurrent,
    reset,
    toCreateInput,
  }
}
