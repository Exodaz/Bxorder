import { getIdFromParams } from "@chatbotx.io/utils"
import { notFound } from "next/navigation"
import { LiveSalesView } from "@/features/live-sales/components/live-sales-view"
import { requireWorkspacePermission } from "@/lib/auth/require-workspace-permission"

export default async function LiveSalesPage(props: {
  params: Promise<{ workspaceId: string }>
}) {
  const workspaceId = getIdFromParams(await props.params, "workspaceId")
  if (!workspaceId) {
    return notFound()
  }
  await requireWorkspacePermission(workspaceId, "ecommerce")
  return <LiveSalesView workspaceId={workspaceId} />
}
