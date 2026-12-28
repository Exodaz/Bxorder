import { getTranslations } from "next-intl/server"
import { CreateInboxOrderForm } from "@/features/orders/components/inbox/create-inbox-order-form"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

/** An order typed in without a chat. */
export default async function NewOrderPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params
  await assertCurrentUserCanAccessChatbot(workspaceId)
  const t = await getTranslations("orders")

  return (
    <div className="mx-auto w-full max-w-xl space-y-3">
      <h1 className="font-semibold text-lg">{t("page.newOrder")}</h1>
      <CreateInboxOrderForm
        defaultName=""
        defaultPhone=""
        workspaceId={workspaceId}
      />
    </div>
  )
}
