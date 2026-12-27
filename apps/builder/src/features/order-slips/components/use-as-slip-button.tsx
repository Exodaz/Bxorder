"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import { QueryClientContext } from "@tanstack/react-query"
import { ReceiptTextIcon } from "lucide-react"
import { useParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useContext, useState } from "react"
import { toast } from "sonner"
import { orderSlipsQueryKey } from "../query-key"

// Loaded on use: every chat bubble with a picture renders this button, and the
// actions bring the server's environment with them.
const slipActions = () => import("../actions/order-slip.action")

type SlipTarget = {
  id: string
  number: number
  total: number
  currency: string
}

/** "Use as slip" under a picture the customer sent. */
export function UseAsSlipButton({
  conversationId,
  messageId,
  messageCreatedAt,
  attachmentId,
}: {
  conversationId: string
  messageId: string
  messageCreatedAt: Date
  attachmentId: string
}) {
  const t = useTranslations("orderSlips")
  const queryClient = useContext(QueryClientContext)
  // Absent outside a workspace page (e.g. a bubble drawn on its own).
  const workspaceId = useParams<{ workspaceId?: string }>()?.workspaceId
  const [orders, setOrders] = useState<SlipTarget[] | null>(null)

  const load = async (open: boolean) => {
    if (!(open && workspaceId)) {
      return
    }
    setOrders(null)
    const { listSlipTargetOrdersAction } = await slipActions()
    const result = await listSlipTargetOrdersAction(workspaceId, {
      conversationId,
    })
    setOrders(result?.data ?? [])
  }
  const add = async (orderId: string) => {
    if (!workspaceId) {
      return
    }
    const { addOrderSlipAction } = await slipActions()
    const result = await addOrderSlipAction(workspaceId, {
      id: orderId,
      messageId,
      messageCreatedAt,
      attachmentId,
    })
    if (result?.serverError || result?.validationErrors) {
      toast.error(t("failed"))
      return
    }
    toast.success(t("added"))
    await queryClient?.invalidateQueries({
      queryKey: orderSlipsQueryKey(orderId),
    })
  }

  if (!workspaceId) {
    return null
  }

  return (
    <DropdownMenu onOpenChange={load}>
      <DropdownMenuTrigger
        render={
          <Button className="w-fit" size="sm" type="button" variant="ghost" />
        }
      >
        <ReceiptTextIcon />
        {t("useAsSlip")}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        {orders === null ? (
          <DropdownMenuItem disabled>…</DropdownMenuItem>
        ) : null}
        {orders?.length === 0 ? (
          <DropdownMenuItem disabled>{t("noOrder")}</DropdownMenuItem>
        ) : null}
        {orders?.map((order) => (
          <DropdownMenuItem key={order.id} onClick={() => add(order.id)}>
            #{order.number} · {order.total.toLocaleString()} {order.currency}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
