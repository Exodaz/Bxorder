import {
  discountCodeService,
  ecommerceSettingsService,
  orderService,
  storePaymentAccountService,
} from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import { isExternalStoreSource } from "@chatbotx.io/database/partials"
import { sumMoney } from "@chatbotx.io/utils/money"
import { notFound } from "next/navigation"
import { OrderDetail } from "@/features/orders/components/order-detail"
import { OrderBoard } from "@/features/orders/components/page/order-board"
import { hasWorkspacePermission } from "@/lib/auth/permission-routes"
import {
  assertCurrentUserCanAccessChatbot,
  getCurrentUserAndTargetWorkspace,
} from "@/lib/auth/utils"

const ORDER_ID_PATTERN = /^\d+$/

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ workspaceId: string; orderId: string }>
}) {
  const { workspaceId, orderId } = await params
  if (!ORDER_ID_PATTERN.test(orderId)) {
    notFound()
  }
  await assertCurrentUserCanAccessChatbot(workspaceId)

  const [order, settings] = await Promise.all([
    orderService.getDetail({ workspaceId, orderId }).catch((error) => {
      if (error instanceof ChatbotXException && error.code === "notFound") {
        return null
      }
      throw error
    }),
    ecommerceSettingsService.get(workspaceId),
  ])
  if (!order) {
    notFound()
  }

  const store = {
    currency: settings.payments.currency,
    currencySymbol: settings.payments.currencySymbol,
    currencyPosition: settings.payments.currencyPosition,
  }

  // A mirrored order is read here and changed on its own store.
  if (isExternalStoreSource(order.source)) {
    return <OrderDetail order={order} store={store} workspaceId={workspaceId} />
  }

  const codeAmount = await discountCodeService.redeemedAmount({
    workspaceId,
    orderId: order.id,
  })

  return (
    <OrderBoard
      accounts={(await storePaymentAccountService.list(workspaceId))
        .filter((account) => account.isActive)
        .map(({ id, bankName, accountNumber }) => ({
          id,
          bankName,
          accountNumber,
        }))}
      canViewActivityLog={hasWorkspacePermission(
        (await getCurrentUserAndTargetWorkspace(workspaceId))
          ?.targetWorkspaceMember.permissions ?? {},
        "superAdmin",
      )}
      contact={order.contact ?? null}
      extraDiscount={Math.max(
        sumMoney([order.couponDiscount, -codeAmount], order.currency),
        0,
      )}
      order={order}
      store={store}
      workspaceId={workspaceId}
    />
  )
}
