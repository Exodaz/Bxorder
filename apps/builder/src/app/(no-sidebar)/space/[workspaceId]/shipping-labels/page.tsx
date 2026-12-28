import { orderLabelService } from "@chatbotx.io/business"
import { ShippingLabels } from "@/features/orders/components/shipping-labels"
import {
  orderCallerOfAction,
  orderScopeForCaller,
} from "@/features/orders/lib/order-access"
import { resolveGuardedWorkspaceId } from "@/lib/auth/require-workspace-permission"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"

const ID = /^\d+$/
const MAX_LABELS = 100

/** Parcel labels on their own page, so printing carries nothing else. */
export default async function ShippingLabelsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>
  searchParams: Promise<{ ids?: string }>
}) {
  const workspaceId = await resolveGuardedWorkspaceId(params, "ecommerce")
  const member = await getCurrentUserAndTargetWorkspace(workspaceId)
  const ids = ((await searchParams).ids ?? "")
    .split(",")
    .filter((id) => ID.test(id))
    .slice(0, MAX_LABELS)
  if (!member) {
    return null
  }
  const result = await orderLabelService.list({
    workspaceId,
    orderIds: ids,
    scope: await orderScopeForCaller(
      orderCallerOfAction({
        workspace: member.targetWorkspace,
        workspaceMember: member.targetWorkspaceMember,
        user: member.user,
      }),
    ),
  })

  return <ShippingLabels {...result} />
}
