import { workspaceService } from "@chatbotx.io/business"
import { dayRange } from "@/features/orders/lib/day-range"
import type { ActivityLogFilterRequest } from "../schema/public"

/** The days a caller picked, as instants in the workspace's time zone. */
export const activityLogFilterOf = async (
  workspaceId: string,
  { from, to, ...filter }: ActivityLogFilterRequest,
) => {
  const workspace = await workspaceService.findById({ id: workspaceId })
  return {
    ...filter,
    ...dayRange(from ?? null, to ?? null, workspace.timezone),
    workspaceId,
    timeZone: workspace.timezone,
  }
}
