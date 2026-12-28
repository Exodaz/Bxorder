"use client"

import {
  isOnlinePaymentMethod,
  type OrderStage,
  orderStageOf,
} from "@chatbotx.io/database/partials"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@chatbotx.io/ui/components/ui/avatar"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@chatbotx.io/ui/components/ui/dropdown-menu"
import {
  ChevronDownIcon,
  FileTextIcon,
  MailIcon,
  PlusIcon,
  PrinterIcon,
  SendIcon,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { sendOrderBillAction } from "../../actions/inbox-order.action"
import { getOrderBillLinkAction } from "../../actions/order-page.action"
import {
  formatOrderMoney,
  type StoreCurrencyFormat,
} from "../../lib/order-money"
import type { OrderDetailResource } from "../../schema/public"
import { DeleteOrderDialog } from "../delete-order-dialog"
import { OrderStatusActions } from "../order-status-actions"

const STAGE_CLASSES: Record<OrderStage, string> = {
  awaitingConfirmation: "bg-amber-600 text-white",
  awaitingPayment: "bg-red-600 text-white",
  paid: "bg-amber-500 text-white",
  readyToPack: "bg-blue-600 text-white",
  packed: "bg-indigo-600 text-white",
  shipped: "bg-emerald-600 text-white",
  done: "bg-emerald-800 text-white",
  cancelled: "bg-red-900 text-white",
}

export function OrderHeader({
  workspaceId,
  order,
  store,
  contact,
  canViewActivityLog,
}: {
  canViewActivityLog: boolean
  workspaceId: string
  order: OrderDetailResource
  store: StoreCurrencyFormat
  contact: { fullName: string | null; avatar: string | null } | null
}) {
  const t = useTranslations()
  const format = useFormatter()
  const router = useRouter()
  const [dialog, setDialog] = useState<"send" | "history" | "delete" | null>(
    null,
  )
  const chat = order.conversationId
    ? `/space/${workspaceId}/inbox?conversationId=${order.conversationId}`
    : null
  const name = contact?.fullName ?? order.customerName
  const stage = orderStageOf(order)

  const billLink = useAction(
    getOrderBillLinkAction.bind(null, workspaceId, order.id),
    { onError: toastActionError(t("orders.page.failed")) },
  )
  const viewBill = async () => {
    // Opened on the click itself, or the browser blocks it as a popup.
    const tab = window.open("", "_blank")
    const result = await billLink.executeAsync()
    if (result?.data && tab) {
      tab.opener = null
      tab.location.href = result.data.url
    } else {
      tab?.close()
    }
  }
  const send = useAction(
    sendOrderBillAction.bind(null, workspaceId, order.id),
    {
      onSuccess: () => {
        toast.success(t("orders.page.billSent"))
        router.refresh()
      },
      onError: toastActionError(t("orders.page.failed")),
    },
  )
  const copyNumber = async () => {
    await navigator.clipboard.writeText(String(order.number))
    toast.success(t("orders.page.copied"))
  }

  return (
    <header className="flex flex-wrap items-center gap-2 print:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="sm" variant="outline">
              {t("orders.page.bill", { number: order.number })}
              <ChevronDownIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="start" className="min-w-48">
          <DropdownMenuItem
            onClick={() =>
              window.open(
                `/space/${workspaceId}/shipping-labels?ids=${order.id}`,
                "_blank",
                "noopener",
              )
            }
          >
            {t("orders.labels.open")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={copyNumber}>
            {t("orders.page.copyNumber")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDialog("history")}>
            {t("orders.page.history")}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive"
            onClick={() => setDialog("delete")}
          >
            {t("orders.page.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <OrderStatusActions
        awaitingPayment={
          isOnlinePaymentMethod(order.paymentMethod) &&
          order.paymentStatus === "unpaid"
        }
        menuClassName={STAGE_CLASSES[stage]}
        menuLabel={t(`fulfillment.stages.${stage}`)}
        orderId={order.id}
        refundAmount={
          isOnlinePaymentMethod(order.paymentMethod) &&
          order.paymentStatus === "paid"
            ? formatOrderMoney(order.total, order.currency, store)
            : null
        }
        status={order.status}
        workspaceId={workspaceId}
      />
      <Button
        nativeButton={false}
        render={
          <Link
            href={
              chat ? `${chat}&panel=order` : `/space/${workspaceId}/orders/new`
            }
          />
        }
        size="sm"
        variant="outline"
      >
        <PlusIcon />
        {t("orders.page.newOrder")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button size="sm" variant="ghost">
              <Avatar className="size-6">
                <AvatarImage alt="" src={contact?.avatar ?? undefined} />
                <AvatarFallback>{name?.slice(0, 1) ?? "?"}</AvatarFallback>
              </Avatar>
              <span className="max-w-48 truncate">
                {name ?? t("orders.page.noCustomer")}
              </span>
              <ChevronDownIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="start" className="min-w-56">
          {chat ? (
            <DropdownMenuItem render={<Link href={chat} />}>
              {t("orders.page.openChat")}
            </DropdownMenuItem>
          ) : null}
          {name ? (
            <DropdownMenuItem
              render={
                <Link
                  href={`/space/${workspaceId}/orders?keyword=${encodeURIComponent(name)}`}
                />
              }
            >
              {t("orders.page.otherOrders")}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="ms-auto flex flex-wrap items-center gap-2">
        <Button
          disabled={billLink.isPending}
          onClick={viewBill}
          size="sm"
          type="button"
          variant="outline"
        >
          <FileTextIcon />
          {t("orders.page.viewBill")}
        </Button>
        <Button
          disabled={
            send.isPending || !order.contactId || order.status === "cancelled"
          }
          onClick={() => setDialog("send")}
          size="sm"
          type="button"
          variant="outline"
        >
          <SendIcon />
          {t("orders.page.sendBill")}
        </Button>
        {chat ? (
          <Button
            nativeButton={false}
            render={<Link href={chat} />}
            size="sm"
            variant="outline"
          >
            <MailIcon />
            {t("orders.page.message")}
          </Button>
        ) : null}
        <Button
          onClick={() => window.print()}
          size="sm"
          type="button"
          variant="outline"
        >
          <PrinterIcon />
          {t("orders.page.print")}
        </Button>
      </div>

      <Dialog
        onOpenChange={(open) => !open && setDialog(null)}
        open={dialog === "send"}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orders.page.sendBillTitle")}</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">
            {t("orders.page.sendBillDescription")}
          </p>
          <DialogFooter>
            <Button
              onClick={() => {
                send.execute()
                setDialog(null)
              }}
              type="button"
            >
              {t("orders.page.sendBill")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        onOpenChange={(open) => !open && setDialog(null)}
        open={dialog === "history"}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orders.page.history")}</DialogTitle>
          </DialogHeader>
          <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
            {order.history.map((entry) => (
              <li key={entry.id}>
                <span className="text-muted-foreground">
                  {format.dateTime(new Date(entry.createdAt), {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>{" "}
                {t(`orders.statuses.${entry.toStatus}`)}
                {entry.actorUser?.name ? ` · ${entry.actorUser.name}` : null}
                {entry.note ? ` · ${entry.note}` : null}
              </li>
            ))}
          </ul>
          {canViewActivityLog ? (
            <Link
              className="text-sm underline"
              href={`/space/${workspaceId}/activity-log?orderNumber=${order.number}`}
            >
              {t("activityLog.title")}
            </Link>
          ) : null}
        </DialogContent>
      </Dialog>
      {dialog === "delete" ? (
        <DeleteOrderDialog
          onDeleted={() => router.push(`/space/${workspaceId}/orders`)}
          onOpenChange={(open) => !open && setDialog(null)}
          open
          orderId={order.id}
          orderNumber={order.number}
          workspaceId={workspaceId}
        />
      ) : null}
    </header>
  )
}
