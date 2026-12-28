import {
  type ActivityAction,
  activityActions,
  activityActorTypes,
  activityCategories,
} from "@chatbotx.io/database/partials"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@chatbotx.io/ui/components/ui/table"
import { cn } from "@chatbotx.io/ui/lib/utils"
import Link from "next/link"
import { getFormatter, getTranslations } from "next-intl/server"
import type { z } from "zod"
import type {
  ActivityLogFilterRequest,
  activityLogResource,
} from "../schema/public"
import { DownloadActivityLogButton } from "./download-button"

type Entry = z.infer<typeof activityLogResource>

const show = (value: unknown): string => {
  if (value === null || value === undefined || value === "") {
    return "—"
  }
  if (Array.isArray(value)) {
    return value.map(show).join(", ")
  }
  return typeof value === "object" ? JSON.stringify(value) : String(value)
}

const changeLines = (changes: Entry["changes"]) =>
  Object.entries(changes ?? {}).map(([field, { before, after }]) => {
    if (before === undefined && after === undefined) {
      return field
    }
    return before === undefined
      ? `${field}: ${show(after)}`
      : `${field}: ${show(before)} → ${show(after)}`
  })

const isKnownAction = (action: string): action is ActivityAction =>
  activityActions.safeParse(action).success

export async function ActivityLogView({
  workspaceId,
  filter,
  entries,
  total,
  page,
  pageCount,
  timeZone,
}: {
  workspaceId: string
  filter: ActivityLogFilterRequest
  entries: Entry[]
  total: number
  page: number
  pageCount: number
  timeZone: string
}) {
  const t = await getTranslations("activityLog")
  const format = await getFormatter()
  const base = `/space/${workspaceId}`
  const href = (change: Record<string, string | number | undefined>) => {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries({ ...filter, ...change })) {
      if (value !== undefined) {
        query.set(key, String(value))
      }
    }
    return `${base}/activity-log?${query}`
  }

  return (
    <div className="w-full space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-semibold text-xl">{t("title")}</h1>
        <DownloadActivityLogButton filter={filter} workspaceId={workspaceId} />
      </div>

      <nav className="flex flex-wrap gap-1">
        {[undefined, ...activityCategories.options].map((category) => (
          <Link
            className={cn(
              "rounded-md border px-3 py-1 text-sm",
              filter.category === category
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted",
            )}
            href={href({ category, page: undefined })}
            key={category ?? "all"}
          >
            {category ? t(`categories.${category}`) : t("all")}
          </Link>
        ))}
      </nav>

      <form
        action={`${base}/activity-log`}
        className="flex flex-wrap items-end gap-2"
      >
        {filter.category ? (
          <input name="category" type="hidden" value={filter.category} />
        ) : null}
        <label className="grid gap-1 text-sm" htmlFor="log-orderNumber">
          {t("orderNumber")}
          <Input
            className="w-32"
            defaultValue={filter.orderNumber}
            id="log-orderNumber"
            inputMode="numeric"
            name="orderNumber"
          />
        </label>
        <label className="grid gap-1 text-sm" htmlFor="log-from">
          {t("from")}
          <Input
            defaultValue={filter.from}
            id="log-from"
            name="from"
            type="date"
          />
        </label>
        <label className="grid gap-1 text-sm" htmlFor="log-to">
          {t("to")}
          <Input defaultValue={filter.to} id="log-to" name="to" type="date" />
        </label>
        <label className="grid gap-1 text-sm" htmlFor="log-actor">
          {t("actor")}
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            defaultValue={filter.actorType ?? ""}
            id="log-actor"
            name="actorType"
          >
            <option value="">{t("all")}</option>
            {activityActorTypes.options.map((actor) => (
              <option key={actor} value={actor}>
                {t(`actors.${actor}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">{t("search")}</Button>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("time")}</TableHead>
            <TableHead>{t("category")}</TableHead>
            <TableHead>{t("action")}</TableHead>
            <TableHead>{t("actor")}</TableHead>
            <TableHead>{t("orderNumber")}</TableHead>
            <TableHead>{t("details")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.length === 0 ? (
            <TableRow>
              <TableCell className="text-muted-foreground" colSpan={6}>
                {t("empty")}
              </TableCell>
            </TableRow>
          ) : null}
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="whitespace-nowrap align-top">
                {format.dateTime(entry.createdAt, {
                  dateStyle: "short",
                  timeStyle: "medium",
                  timeZone,
                })}
              </TableCell>
              <TableCell className="align-top">
                {t(`categories.${entry.category}`)}
              </TableCell>
              <TableCell className="align-top">
                {isKnownAction(entry.action)
                  ? t(`actions.${entry.action}`)
                  : entry.action}
                {entry.success ? null : (
                  <Badge className="ms-2" variant="destructive">
                    {t("failedBadge")}
                  </Badge>
                )}
              </TableCell>
              <TableCell className="align-top">
                {entry.actorName ?? t(`actors.${entry.actorType}`)}
              </TableCell>
              <TableCell className="align-top">
                {entry.orderId && entry.action !== "orderDeleted" ? (
                  <Link
                    className="underline"
                    href={`${base}/orders/${entry.orderId}`}
                  >
                    #{entry.orderNumber}
                  </Link>
                ) : (
                  entry.orderNumber && `#${entry.orderNumber}`
                )}
              </TableCell>
              <TableCell className="max-w-md whitespace-pre-wrap break-words align-top text-muted-foreground text-xs">
                {[entry.subject, ...changeLines(entry.changes), entry.message]
                  .filter(Boolean)
                  .join("\n")}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{t("total", { total })}</span>
        <div className="flex gap-2">
          {page > 1 ? (
            <Link className="underline" href={href({ page: page - 1 })}>
              {t("newer")}
            </Link>
          ) : null}
          {page < pageCount ? (
            <Link className="underline" href={href({ page: page + 1 })}>
              {t("older")}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  )
}
