"use client"

import { isManuallySettledPaymentMethod } from "@chatbotx.io/database/partials"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { useQueryClient } from "@tanstack/react-query"
import { Undo2Icon, UploadIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useRef } from "react"
import { toast } from "sonner"
import { uploadOrderSlipAction } from "@/features/order-slips/actions/order-slip.action"
import { orderSlipsQueryKey } from "@/features/order-slips/query-key"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import {
  setOrderPaymentMethodAction,
  undoOrderPaymentAction,
} from "../../actions/correct-order.action"
import type { OrderDetailResource } from "../../schema/public"
import { ConfirmButton } from "./confirm-button"

export type ReceivingAccount = {
  id: string
  bankName: string
  accountNumber: string
}

const SLIP_MAX_BYTES = 5 * 1024 * 1024

const base64Of = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "")
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

/** What may still be corrected about an open order's payment. */
export function OrderPaymentActions({
  workspaceId,
  order,
  accounts,
  booked,
}: {
  /** A booked parcel holds what the courier collects. */
  booked: boolean
  workspaceId: string
  order: OrderDetailResource
  accounts: ReceivingAccount[]
}) {
  const t = useTranslations("orders.page")
  const router = useRouter()
  const queryClient = useQueryClient()
  const picker = useRef<HTMLInputElement>(null)

  const callbacks = {
    onSuccess: () => {
      toast.success(t("saved"))
      router.refresh()
    },
    onError: toastActionError(t("failed")),
  }
  const undo = useAction(
    undoOrderPaymentAction.bind(null, workspaceId, order.id),
    callbacks,
  )
  const change = useAction(
    setOrderPaymentMethodAction.bind(null, workspaceId, order.id),
    callbacks,
  )
  const upload = useAction(uploadOrderSlipAction.bind(null, workspaceId), {
    onSuccess: async () => {
      toast.success(t("saved"))
      await queryClient.invalidateQueries({
        queryKey: orderSlipsQueryKey(order.id),
      })
    },
    onError: toastActionError(t("failed")),
  })

  const open = order.status !== "concluded" && order.status !== "cancelled"
  if (!(open && isManuallySettledPaymentMethod(order.paymentMethod))) {
    return null
  }

  if (order.paymentStatus === "paid") {
    return (
      <ConfirmButton
        description={t("undoPaymentHint")}
        disabled={undo.isPending}
        onConfirm={() => undo.execute()}
        size="sm"
        title={t("undoPayment")}
        variant="outline"
      >
        <Undo2Icon />
        {t("undoPayment")}
      </ConfirmButton>
    )
  }

  // The order keeps a copy of the account, so it is matched by its number.
  const current =
    order.paymentMethod === "cod"
      ? "cod"
      : (accounts.find(
          (account) =>
            account.accountNumber === order.paymentAccount?.accountNumber,
        )?.id ?? "")
  const send = async (file: File | undefined) => {
    if (!file) {
      return
    }
    if (file.size > SLIP_MAX_BYTES) {
      toast.error(t("slipTooLarge"))
      return
    }
    upload.execute({ id: order.id, image: await base64Of(file) })
  }

  return (
    <div className="space-y-2">
      <label className="grid gap-1" htmlFor="order-payment-method">
        {t("changeMethod")}
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          disabled={booked || change.isPending}
          id="order-payment-method"
          onChange={(event) => {
            const chosen = event.target.value
            change.execute(
              chosen === "cod"
                ? { paymentMethod: "cod" }
                : { paymentMethod: "bankTransfer", paymentAccountId: chosen },
            )
          }}
          value={current}
        >
          {current === "" ? <option value="">—</option> : null}
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.bankName} {account.accountNumber}
            </option>
          ))}
          <option value="cod">{t("cod")}</option>
        </select>
      </label>
      {order.paymentMethod === "bankTransfer" ? (
        <>
          <input
            accept="image/jpeg,image/png,image/webp"
            aria-label={t("uploadSlip")}
            className="hidden"
            onChange={async (event) => {
              const input = event.target
              await send(input.files?.[0])
              input.value = ""
            }}
            ref={picker}
            type="file"
          />
          <Button
            disabled={upload.isPending}
            onClick={() => picker.current?.click()}
            size="sm"
            type="button"
            variant="outline"
          >
            <UploadIcon />
            {t("uploadSlip")}
          </Button>
        </>
      ) : null}
    </div>
  )
}
