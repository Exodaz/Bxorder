import { getIdFromParams } from "@chatbotx.io/utils"
import { notFound } from "next/navigation"
import { LiveSaleBoardView } from "@/features/live-sales/components/live-sale-board"
import { requireWorkspacePermission } from "@/lib/auth/require-workspace-permission"

export default async function LiveSalePage(props: {
  params: Promise<{ workspaceId: string; liveSaleId: string }>
}) {
  const params = await props.params
  const workspaceId = getIdFromParams(params, "workspaceId")
  const liveSaleId = getIdFromParams(params, "liveSaleId")
  if (!(workspaceId && liveSaleId)) {
    return notFound()
  }
  await requireWorkspacePermission(workspaceId, "ecommerce")
  return <LiveSaleBoardView liveSaleId={liveSaleId} workspaceId={workspaceId} />
}
