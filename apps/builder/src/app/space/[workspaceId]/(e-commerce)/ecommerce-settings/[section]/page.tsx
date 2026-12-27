import {
  ecommerceOpenHoursService,
  flowService,
  getOrderAdSignals,
  getOrderMessageTemplates,
  inboxService,
  ishipService,
  paymentProviderService,
  shopifyIntegrationService,
  stockroomService,
  wooCommerceIntegrationService,
} from "@chatbotx.io/business"
import { notFound, redirect } from "next/navigation"
import { AdSignalsSettingsForm } from "@/features/ecommerce-settings/components/ad-signals-settings-form"
import { CheckoutSettingsForm } from "@/features/ecommerce-settings/components/checkout-settings-form"
import { EcommerceSettingsSidebar } from "@/features/ecommerce-settings/components/ecommerce-settings-sidebar"
import { GeneralSettingsForm } from "@/features/ecommerce-settings/components/general-settings-form"
import { PaymentSettingsForm } from "@/features/ecommerce-settings/components/payment-settings-form"
import { ShippingSettingsForm } from "@/features/ecommerce-settings/components/shipping-settings-form"
import { getEcommerceSettings } from "@/features/ecommerce-settings/lib/get-ecommerce-settings"
import {
  ecommerceSettingsSections,
  externalStoreHiddenSections,
  movedEcommerceSettingsSections,
} from "@/features/ecommerce-settings/lib/sections"
import { IshipSettingsForm } from "@/features/iship/components/iship-settings-form"
import { ShopifySettingsForm } from "@/features/shopify/components/shopify-settings-form"
import { StockroomSettingsForm } from "@/features/stockroom/components/stockroom-settings-form"
import { WooCommerceSettingsForm } from "@/features/woocommerce/components/woocommerce-settings-form"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

async function IshipSection({ workspaceId }: { workspaceId: string }) {
  const status = await ishipService.getStatus(workspaceId)
  // The settings still open when iShip cannot be reached.
  const couriers = status.connected
    ? await ishipService.listCouriers(workspaceId).catch(() => [])
    : []
  return (
    <IshipSettingsForm
      couriers={couriers}
      status={status}
      workspaceId={workspaceId}
    />
  )
}

export default async function EcommerceSettingsSectionPage({
  params,
}: {
  params: Promise<{ workspaceId: string; section: string }>
}) {
  const { workspaceId, section: rawSection } = await params
  const movedTo = movedEcommerceSettingsSections[rawSection]
  if (movedTo) {
    redirect(`/space/${workspaceId}/ecommerce-settings/${movedTo}`)
  }
  const { data: section } = ecommerceSettingsSections.safeParse(rawSection)
  if (!section) {
    notFound()
  }
  await assertCurrentUserCanAccessChatbot(workspaceId)

  const settings = await getEcommerceSettings(workspaceId)
  const [shopifyStatus, wooCommerceStatus] = await Promise.all([
    shopifyIntegrationService.getStatus(workspaceId),
    wooCommerceIntegrationService.getStatus(workspaceId),
  ])
  const sellsFromConnectedStore =
    (settings.general.storeSource === "shopify" && shopifyStatus.connected) ||
    (settings.general.storeSource === "woocommerce" &&
      wooCommerceStatus.connected)
  // A connected external store owns payment and delivery.
  const hiddenSections = sellsFromConnectedStore
    ? externalStoreHiddenSections
    : []
  if (hiddenSections.includes(section)) {
    redirect(`/space/${workspaceId}/ecommerce-settings/general`)
  }

  return (
    <div className="flex min-h-0 flex-1">
      <EcommerceSettingsSidebar
        active={section}
        hiddenSections={hiddenSections}
        workspaceId={workspaceId}
      />
      <div className="min-w-0 max-w-5xl flex-1 space-y-4 p-4">
        {section === "general" ? (
          <GeneralSettingsForm
            flowOptions={
              await flowService.listPublishedOptions({ workspaceId })
            }
            openHours={await ecommerceOpenHoursService.list(workspaceId)}
            settings={settings}
            workspaceId={workspaceId}
          />
        ) : null}
        {section === "payments" ? (
          <PaymentSettingsForm
            connectedProviders={(
              await paymentProviderService.list(workspaceId)
            ).map((connection) => connection.provider)}
            settings={settings}
            workspaceId={workspaceId}
          />
        ) : null}
        {section === "shipping" ? (
          <ShippingSettingsForm settings={settings} workspaceId={workspaceId} />
        ) : null}
        {section === "checkout" ? (
          <CheckoutSettingsForm
            flowOptions={
              await flowService.listPublishedOptions({ workspaceId })
            }
            orderMessages={{
              templates: await getOrderMessageTemplates(workspaceId),
              whatsappInboxes: await inboxService.listChannelOptionsByWorkspace(
                { workspaceId, channel: "whatsapp" },
              ),
              zaloInboxes: await inboxService.listChannelOptionsByWorkspace({
                workspaceId,
                channel: "zalo",
              }),
            }}
            settings={settings}
            workspaceId={workspaceId}
          />
        ) : null}
        {section === "adSignals" ? (
          <AdSignalsSettingsForm
            adSignals={await getOrderAdSignals(workspaceId)}
            workspaceId={workspaceId}
          />
        ) : null}
        {section === "shopify" ? (
          <ShopifySettingsForm
            status={shopifyStatus}
            workspaceId={workspaceId}
          />
        ) : null}
        {section === "stockroom" ? (
          <StockroomSettingsForm
            status={await stockroomService.getStatus(workspaceId)}
            workspaceId={workspaceId}
          />
        ) : null}
        {section === "iship" ? (
          <IshipSection workspaceId={workspaceId} />
        ) : null}
        {section === "woocommerce" ? (
          <WooCommerceSettingsForm
            status={wooCommerceStatus}
            workspaceId={workspaceId}
          />
        ) : null}
      </div>
    </div>
  )
}
