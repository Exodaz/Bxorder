"use client"

import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Checkbox } from "@chatbotx.io/ui/components/ui/checkbox"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { cn } from "@chatbotx.io/ui/lib/utils"
import { useDraggable } from "@dnd-kit/core"
import { GripVerticalIcon, Loader2Icon } from "lucide-react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { toast } from "sonner"
import type { LiveSaleBoard } from "../schema/public"

type Comment = LiveSaleBoard["comments"][number]
type Item = LiveSaleBoard["items"][number]
export type CommentDecision = "merge" | "separate" | "dismiss"

/** A comment a member may still put on an item by its code. */
const isAssignable = (comment: Comment) =>
  !comment.orderId &&
  comment.state !== "dismissed" &&
  comment.state !== "waitingMerge"

/** What needs a member: no code read, or a bill that could not be made. */
const isNotCaptured = (comment: Comment) =>
  comment.state === "unmatched" || comment.state === "draft"

/**
 * The comments, and the code bar: pick one or more, type what the customer
 * meant, press Enter. Arrow keys move to the next comment without the mouse.
 */
export function CommentPanel({
  workspaceId,
  comments,
  items,
  busy,
  onAssign,
  onResolve,
}: {
  workspaceId: string
  comments: Comment[]
  items: Item[]
  busy: boolean
  onAssign: (commentId: string, code: string) => Promise<unknown>
  onResolve: (commentId: string, decision: CommentDecision) => void
}) {
  const t = useTranslations("liveSales")
  const codeInput = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<"all" | "unmatched">("all")
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [code, setCode] = useState("")
  const [applying, setApplying] = useState(false)

  const shown = tab === "all" ? comments : comments.filter(isNotCaptured)
  const waiting = comments.filter(isNotCaptured).length
  // Oldest first, so whoever asked first gets the stock first.
  const targets = comments
    .filter((comment) => selected.has(comment.id) && isAssignable(comment))
    .reverse()

  const focusOn = (commentId: string) => {
    setSelected(new Set([commentId]))
    codeInput.current?.focus()
  }

  const toggle = (commentId: string, on: boolean) => {
    const next = new Set(selected)
    if (on) {
      next.add(commentId)
    } else {
      next.delete(commentId)
    }
    setSelected(next)
  }

  /** The assignable comment `step` rows from the one picked. */
  const move = (step: 1 | -1) => {
    const rows = shown.filter(isAssignable)
    const at = rows.findIndex((comment) => selected.has(comment.id))
    const next = rows[at < 0 ? 0 : at + step]
    if (next) {
      setSelected(new Set([next.id]))
      document
        .getElementById(`live-comment-${next.id}`)
        ?.scrollIntoView({ block: "nearest" })
    }
  }

  const apply = async () => {
    if (!code.trim() || targets.length === 0 || applying) {
      return
    }
    setApplying(true)
    const failed: string[] = []
    // One at a time: each takes stock, and the order of asking must hold.
    for (const comment of targets) {
      try {
        await onAssign(comment.id, code.trim())
      } catch (error) {
        failed.push(
          `${comment.customerName ?? ""}: ${error instanceof Error ? error.message : ""}`,
        )
      }
    }
    setApplying(false)
    if (failed.length > 0) {
      toast.error(failed.join("\n"))
      return
    }
    setCode("")
    // One comment done: pick the next one that still needs a code.
    const done = new Set(targets.map((comment) => comment.id))
    const next = shown.find(
      (comment) => isNotCaptured(comment) && !done.has(comment.id),
    )
    setSelected(new Set(next ? [next.id] : []))
  }

  return (
    <section className="space-y-2">
      <div className="flex gap-2">
        {(["all", "unmatched"] as const).map((key) => (
          <Button
            aria-pressed={tab === key}
            key={key}
            onClick={() => setTab(key)}
            size="sm"
            type="button"
            variant={tab === key ? "default" : "outline"}
          >
            {t(`tabs.${key}`)}
            {key === "unmatched" && waiting > 0 ? (
              <span className="tabular-nums">({waiting})</span>
            ) : null}
          </Button>
        ))}
      </div>

      <form
        className="space-y-1 rounded-lg border bg-muted/40 p-2"
        onSubmit={(event) => {
          event.preventDefault()
          apply()
        }}
      >
        <div className="flex gap-2">
          <Input
            aria-label={t("typeCode")}
            autoComplete="off"
            className="bg-background"
            maxLength={80}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault()
                move(event.key === "ArrowDown" ? 1 : -1)
              }
            }}
            placeholder={t("typeCode")}
            ref={codeInput}
            value={code}
          />
          <Button
            disabled={applying || !code.trim() || targets.length === 0}
            type="submit"
          >
            {applying ? (
              <Loader2Icon aria-hidden className="size-4 animate-spin" />
            ) : null}
            {t("capture")}
          </Button>
        </div>
        <p aria-live="polite" className="text-muted-foreground text-xs">
          {t("selected", { count: targets.length })} · {t("codeHint")}
        </p>
      </form>

      <ul className="max-h-[65vh] space-y-2 overflow-y-auto">
        {shown.map((comment) => (
          <CommentRow
            busy={busy || applying}
            comment={comment}
            items={items}
            key={comment.id}
            onPick={() => focusOn(comment.id)}
            onResolve={(decision) => onResolve(comment.id, decision)}
            onToggle={(on) => toggle(comment.id, on)}
            selected={selected.has(comment.id)}
            workspaceId={workspaceId}
          />
        ))}
        {shown.length === 0 ? (
          <li className="text-muted-foreground text-sm">{t("noComments")}</li>
        ) : null}
      </ul>
    </section>
  )
}

function CommentRow({
  comment,
  items,
  busy,
  selected,
  workspaceId,
  onPick,
  onToggle,
  onResolve,
}: {
  comment: Comment
  items: Item[]
  busy: boolean
  selected: boolean
  workspaceId: string
  onPick: () => void
  onToggle: (on: boolean) => void
  onResolve: (decision: CommentDecision) => void
}) {
  const t = useTranslations("liveSales")
  const format = useFormatter()
  const canAssign = isAssignable(comment)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: comment.id,
    disabled: !canAssign,
  })
  const code = items.find((item) => item.id === comment.itemId)?.code

  return (
    <li
      className={cn(
        "space-y-1 rounded-lg border bg-background p-3 text-sm transition-colors",
        selected && "border-primary bg-primary/5",
        isDragging && "opacity-40",
      )}
      id={`live-comment-${comment.id}`}
      ref={setNodeRef}
    >
      <div className="flex items-center gap-2">
        {canAssign ? (
          <>
            <Checkbox
              aria-label={t("select", { name: comment.customerName ?? "" })}
              checked={selected}
              onCheckedChange={(on) => onToggle(on === true)}
            />
            <button
              aria-label={t("drag")}
              className="cursor-grab touch-none text-muted-foreground"
              type="button"
              {...attributes}
              {...listeners}
            >
              <GripVerticalIcon aria-hidden className="size-4" />
            </button>
          </>
        ) : null}
        <span className="truncate font-medium">{comment.customerName}</span>
        <span className="ml-auto text-muted-foreground text-xs">
          {format.dateTime(comment.createdAt, { timeStyle: "short" })}
        </span>
      </div>
      {canAssign ? (
        <button
          className="block w-full cursor-pointer break-words rounded text-left hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
          onClick={onPick}
          type="button"
        >
          {comment.text}
        </button>
      ) : (
        <p className="break-words">{comment.text}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={comment.state === "ordered" ? "default" : "secondary"}>
          {t(`states.${comment.state}`)}
          {code ? ` · ${code.toUpperCase()} × ${comment.quantity ?? 1}` : ""}
        </Badge>
        {comment.orderId ? (
          <Link
            className="text-primary text-xs hover:underline"
            href={`/space/${workspaceId}/orders/${comment.orderId}`}
          >
            #{comment.orderNumber}
          </Link>
        ) : null}
        {comment.sendError ? (
          <span className="text-destructive text-xs" title={comment.sendError}>
            {t("notSent")}
          </span>
        ) : null}
      </div>
      {comment.state === "draft" && comment.reason ? (
        <p className="text-destructive text-xs">
          {t.has(`reasons.${comment.reason}`)
            ? t(`reasons.${comment.reason}`)
            : comment.reason}
        </p>
      ) : null}
      {comment.state === "waitingMerge" ? (
        <div className="flex flex-wrap gap-2">
          {(["merge", "separate", "dismiss"] as const).map((decision) => (
            <Button
              disabled={busy}
              key={decision}
              onClick={() => onResolve(decision)}
              size="sm"
              type="button"
              variant={decision === "merge" ? "default" : "outline"}
            >
              {t(`decisions.${decision}`)}
            </Button>
          ))}
        </div>
      ) : null}
    </li>
  )
}
