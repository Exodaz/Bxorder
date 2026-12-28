import { activityLogService } from "@chatbotx.io/business"
import { getIdFromParams } from "@chatbotx.io/utils"
import { notFound } from "next/navigation"
import { ActivityLogView } from "@/features/activity-log/components/activity-log-view"
import { activityLogFilterOf } from "@/features/activity-log/lib/filter"
import { listActivityLogsRequest } from "@/features/activity-log/schema/public"
import { hasWorkspacePermission } from "@/lib/auth/permission-routes"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"

export default async function ActivityLogPage(props: {
  params: Promise<{ workspaceId: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const workspaceId = getIdFromParams(await props.params, "workspaceId")
  if (!workspaceId) {
    return notFound()
  }
  const access = await getCurrentUserAndTargetWorkspace(workspaceId)
  if (
    !hasWorkspacePermission(
      access?.targetWorkspaceMember.permissions ?? {},
      "superAdmin",
    )
  ) {
    return notFound()
  }
  // An empty field of the search form is no filter.
  const query = Object.fromEntries(
    Object.entries(await props.searchParams).filter(([, value]) => value),
  )
  const parsed = listActivityLogsRequest.safeParse(query)
  const { page, perPage, ...filter } = parsed.success
    ? parsed.data
    : listActivityLogsRequest.parse({})
  const where = await activityLogFilterOf(workspaceId, filter)
  const { data, total, pageCount } = await activityLogService.list({
    ...where,
    page,
    perPage,
  })

  return (
    <ActivityLogView
      entries={data}
      filter={filter}
      page={page}
      pageCount={pageCount}
      timeZone={where.timeZone}
      total={total}
      workspaceId={workspaceId}
    />
  )
}
