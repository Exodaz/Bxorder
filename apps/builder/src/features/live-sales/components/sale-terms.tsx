"use client"

import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import { useQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { orpc } from "@/lib/orpc/query"

const COD = "cod"
/** Bank transfer to the store's default account. */
const DEFAULT_ACCOUNT = "bank"

/** How a new sale's bills are paid and delivered, and which live it reads. */
export function useSaleTerms() {
  const [channelPostId, setChannelPostId] = useState("")
  const [payment, setPayment] = useState(DEFAULT_ACCOUNT)
  const [shipping, setShipping] = useState("")
  const [useSkuCodes, setUseSkuCodes] = useState(true)
  const isCod = payment === COD
  return {
    channelPostId,
    setChannelPostId,
    payment,
    setPayment,
    shipping,
    setShipping,
    useSkuCodes,
    setUseSkuCodes,
    values: {
      useSkuCodes,
      channelPostId: channelPostId || null,
      paymentMethod: isCod ? ("cod" as const) : ("bankTransfer" as const),
      paymentAccountId: isCod || payment === DEFAULT_ACCOUNT ? null : payment,
      shippingTotal: Number(shipping) || 0,
    },
  }
}

const selectClass =
  "h-9 w-full rounded-md border bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

export function BroadcastSelect({
  workspaceId,
  value,
  onChange,
  id,
}: {
  workspaceId: string
  value: string
  onChange: (value: string) => void
  id?: string
}) {
  const t = useTranslations("liveSales")
  const broadcasts = useQuery(
    orpc.liveSalesAPI.listLiveBroadcastsAPI.queryOptions({
      input: { workspaceId },
      refetchInterval: 30_000,
    }),
  )
  return (
    <select
      aria-label={t("broadcast")}
      className={selectClass}
      id={id}
      onChange={(event) => onChange(event.target.value)}
      value={value}
    >
      <option value="">{t("noBroadcast")}</option>
      {(broadcasts.data?.data ?? []).map((post) => (
        <option key={post.id} value={post.id}>
          {post.liveStatus === "live" ? "● " : ""}
          {`[${t(`postTypes.${post.contentType === "video" || post.contentType === "reel" ? post.contentType : "live"}`)}] `}
          {post.caption?.slice(0, 60) || post.id}
        </option>
      ))}
    </select>
  )
}

export function SaleTermsFields({
  workspaceId,
  terms,
}: {
  workspaceId: string
  terms: ReturnType<typeof useSaleTerms>
}) {
  const t = useTranslations("liveSales")
  const tOrders = useTranslations("orders")
  const id = useId()
  const store = useQuery(
    orpc.ordersAPI.getOrderFormContextAPI.queryOptions({
      input: { workspaceId },
      staleTime: 60_000,
    }),
  )
  return (
    <>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-live`}>{t("broadcast")}</Label>
        <BroadcastSelect
          id={`${id}-live`}
          onChange={terms.setChannelPostId}
          value={terms.channelPostId}
          workspaceId={workspaceId}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-pay`}>{t("payment")}</Label>
        <select
          className={selectClass}
          id={`${id}-pay`}
          onChange={(event) => terms.setPayment(event.target.value)}
          value={terms.payment}
        >
          <option value={DEFAULT_ACCOUNT}>
            {tOrders("paymentMethods.bankTransfer")}
          </option>
          {(store.data?.paymentAccounts ?? []).map((account) => (
            <option key={account.id} value={account.id}>
              {account.bankName} {account.accountNumber}
            </option>
          ))}
          <option value={COD}>{tOrders("paymentMethods.cod")}</option>
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-ship`}>{t("shipping")}</Label>
        <Input
          id={`${id}-ship`}
          inputMode="decimal"
          min={0}
          onChange={(event) => terms.setShipping(event.target.value)}
          type="number"
          value={terms.shipping}
        />
      </div>
      <span className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={terms.useSkuCodes}
          id={`${id}-sku`}
          onCheckedChange={(on) => terms.setUseSkuCodes(on === true)}
        />
        <Label htmlFor={`${id}-sku`}>{t("useSkuCodes")}</Label>
      </span>
    </>
  )
}
