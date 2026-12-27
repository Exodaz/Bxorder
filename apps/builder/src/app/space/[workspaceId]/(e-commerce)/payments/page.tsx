import {
  ecommerceSettingsService,
  storePaymentAccountService,
  workspaceService,
} from "@chatbotx.io/business"
import { getIdFromParams } from "@chatbotx.io/utils"
import { notFound } from "next/navigation"
import { BankAccounts } from "@/features/payment-accounts/components/bank-accounts"
import { PaymentGateways } from "@/features/payment-accounts/components/payment-gateways"
import { getPaymentProviders } from "@/features/payment-providers/lib/get-payment-providers"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

export default async function PaymentsPage(props: {
  params: Promise<{ workspaceId: string }>
}) {
  const workspaceId = getIdFromParams(await props.params, "workspaceId")
  if (!workspaceId) {
    return notFound()
  }
  await assertCurrentUserCanAccessChatbot(workspaceId)
  const workspace = await workspaceService.find({ where: { id: workspaceId } })
  if (!workspace) {
    return notFound()
  }
  const [accounts, providers, settings] = await Promise.all([
    storePaymentAccountService.list(workspaceId),
    getPaymentProviders(workspace),
    ecommerceSettingsService.get(workspaceId),
  ])

  return (
    <div className="w-full space-y-4 p-4">
      <BankAccounts accounts={accounts} workspaceId={workspaceId} />
      <PaymentGateways
        connected={providers.data.map((row) => row.provider)}
        enabled={settings.payments.paymentMethods}
        workspaceId={workspaceId}
      />
    </div>
  )
}
