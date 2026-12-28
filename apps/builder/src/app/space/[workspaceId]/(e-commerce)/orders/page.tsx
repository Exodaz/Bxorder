import {
  ecommerceSettingsService,
  ishipService,
  orderService,
  workspaceService,
} from "@chatbotx.io/business"
import { resolveExternalStoreLinks } from "@/features/external-store/lib/resolve-store-links"
import { dayRange } from "@/features/orders/lib/day-range"
import { OrdersTable } from "@/features/orders/orders-table"
import { listOrdersSearchParams } from "@/features/orders/schema/query"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

export default async function OrdersPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>
  searchParams: Promise<Record<string, string>>
}) {
  const { workspaceId } = await params
  const search = listOrdersSearchParams.parse(await searchParams)
  await assertCurrentUserCanAccessChatbot(workspaceId)

  const { timezone } = await workspaceService.findById({ id: workspaceId })
  const [orders, settings, couriers] = await Promise.all([
    orderService.list({
      workspaceId,
      page: search.page,
      perPage: search.perPage,
      keyword: search.keyword,
      readyToPack: search.readyToPack,
      slipToReview: search.slipToReview,
      paymentStatus: search.paymentStatus,
      fulfillmentStatus: search.fulfillmentStatus,
      adSource: search.adSource,
      ...dayRange(search.from, search.to, timezone),
      channel: search.channel,
      paymentMethod: search.paymentMethod,
      courierCode: search.courierCode,
      labelPrinted: search.labelPrinted,
    }),
    ecommerceSettingsService.get(workspaceId),
    ishipService.listUsedCouriers(workspaceId),
  ])
  const externalStore = await resolveExternalStoreLinks(
    workspaceId,
    settings.general.storeSource,
  )

  return (
    <OrdersTable
      couriers={couriers}
      externalStore={externalStore}
      orders={orders}
      store={{
        currency: settings.payments.currency,
        currencySymbol: settings.payments.currencySymbol,
        currencyPosition: settings.payments.currencyPosition,
      }}
      timeZone={timezone}
      workspaceId={workspaceId}
    />
  )
}
