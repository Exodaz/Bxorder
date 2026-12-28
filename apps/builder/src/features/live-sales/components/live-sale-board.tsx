"use client"

import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { GripVerticalIcon, Trash2Icon } from "lucide-react"
import Link from "next/link"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { formatOrderMoney } from "@/features/orders/lib/order-money"
import { orpc } from "@/lib/orpc/query"
import type { LiveSaleBoard } from "../schema/public"
import { AddItemForm } from "./add-item-form"
import { BroadcastSelect } from "./sale-terms"

/** How often the screen asks for new comments while a sale is open. */
const POLL_MS = 3000

type Comment = LiveSaleBoard["comments"][number]
type Item = LiveSaleBoard["items"][number]

/** A comment a member may still put on an item. */
const isAssignable = (comment: Comment) =>
  !comment.orderId && comment.state !== "dismissed"

/**
 * The selling screen: the live's comments on the left, the items on the right.
 * A comment is billed by itself when it matches a code, or by dragging it onto
 * an item (or choosing one in its list).
 */
export function LiveSaleBoardView({
  workspaceId,
  liveSaleId,
}: {
  workspaceId: string
  liveSaleId: string
}) {
  const t = useTranslations("liveSales")
  const queryClient = useQueryClient()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )
  const [tab, setTab] = useState<"all" | "unmatched">("all")
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const ref = { workspaceId, id: liveSaleId }

  const boardOptions = orpc.liveSalesAPI.getLiveSaleAPI.queryOptions({
    input: ref,
  })
  const board = useQuery({
    ...boardOptions,
    refetchInterval: (query) =>
      query.state.data?.sale.status === "open" ? POLL_MS : false,
  })
  const store = useQuery(
    orpc.ordersAPI.getOrderFormContextAPI.queryOptions({
      input: { workspaceId },
      staleTime: 60_000,
    }),
  )

  const done = {
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: boardOptions.queryKey }),
    onError: (error: Error) => toast.error(error.message),
  }
  const update = useMutation(
    orpc.liveSalesAPI.updateLiveSaleAPI.mutationOptions(done),
  )
  const addItem = useMutation(
    orpc.liveSalesAPI.addLiveSaleItemAPI.mutationOptions(done),
  )
  const removeItem = useMutation(
    orpc.liveSalesAPI.removeLiveSaleItemAPI.mutationOptions(done),
  )
  const assign = useMutation(
    orpc.liveSalesAPI.assignLiveCommentAPI.mutationOptions(done),
  )
  const resolve = useMutation(
    orpc.liveSalesAPI.resolveLiveCommentAPI.mutationOptions(done),
  )

  if (!board.data) {
    return board.error ? (
      <p className="text-destructive text-sm">{board.error.message}</p>
    ) : null
  }
  const { sale, items, comments, summary } = board.data
  const money = (amount: number) =>
    store.data
      ? formatOrderMoney(amount, store.data.currency, store.data)
      : String(amount)
  const isOpen = sale.status === "open"
  const busy = assign.isPending || resolve.isPending
  const shown =
    tab === "all"
      ? comments
      : comments.filter((comment) => comment.state === "unmatched")

  const dragged = comments.find((comment) => comment.id === draggedId)

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggedId(null)
    if (over) {
      assign.mutate({
        workspaceId,
        commentId: String(active.id),
        itemId: String(over.id),
      })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          className="text-muted-foreground text-sm hover:underline"
          href={`/space/${workspaceId}/live-sales`}
        >
          {t("title")}
        </Link>
        <h1 className="font-semibold text-lg">{sale.title}</h1>
        <div className="w-64">
          <BroadcastSelect
            onChange={(value) =>
              update.mutate({ ...ref, channelPostId: value || null })
            }
            value={sale.channelPostId ?? ""}
            workspaceId={workspaceId}
          />
        </div>
        <span className="ml-auto flex items-center gap-2 text-sm">
          <Switch
            aria-label={t("autoCapture")}
            checked={sale.autoCapture}
            onCheckedChange={(autoCapture) =>
              update.mutate({ ...ref, autoCapture })
            }
          />
          {t("autoCapture")}
        </span>
        <Button
          disabled={update.isPending}
          onClick={() =>
            update.mutate({ ...ref, status: isOpen ? "closed" : "open" })
          }
          type="button"
          variant={isOpen ? "outline" : "default"}
        >
          {isOpen ? t("close") : t("reopen")}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Summary label={t("paidBills")} value={String(summary.paidBills)} />
        <Summary label={t("unpaidBills")} value={String(summary.unpaidBills)} />
        <Summary label={t("totalSales")} value={money(summary.sales)} />
      </div>

      <DndContext
        collisionDetection={pointerWithin}
        onDragCancel={() => setDraggedId(null)}
        onDragEnd={onDragEnd}
        onDragStart={({ active }) => setDraggedId(String(active.id))}
        sensors={sensors}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,24rem)_1fr]">
          <section className="space-y-2">
            <div className="flex gap-2">
              {(["all", "unmatched"] as const).map((key) => (
                <Button
                  key={key}
                  onClick={() => setTab(key)}
                  size="sm"
                  type="button"
                  variant={tab === key ? "default" : "outline"}
                >
                  {t(`tabs.${key}`)}
                </Button>
              ))}
            </div>
            <ul className="max-h-[70vh] space-y-2 overflow-y-auto">
              {shown.map((comment) => (
                <CommentRow
                  busy={busy}
                  comment={comment}
                  items={items}
                  key={comment.id}
                  onAssign={(itemId) =>
                    assign.mutate({
                      workspaceId,
                      commentId: comment.id,
                      itemId,
                    })
                  }
                  onResolve={(decision) =>
                    resolve.mutate({
                      workspaceId,
                      commentId: comment.id,
                      decision,
                    })
                  }
                  workspaceId={workspaceId}
                />
              ))}
              {shown.length === 0 ? (
                <li className="text-muted-foreground text-sm">
                  {t("noComments")}
                </li>
              ) : null}
            </ul>
          </section>

          <section className="space-y-2">
            <AddItemForm
              currency={store.data?.currency ?? "USD"}
              money={money}
              onAdd={async (item) => {
                await addItem.mutateAsync({ ...ref, ...item })
              }}
              pending={addItem.isPending}
              workspaceId={workspaceId}
            />
            {items.map((item) => (
              <ItemRow
                item={item}
                key={item.id}
                money={money}
                onRemove={() => removeItem.mutate({ ...ref, itemId: item.id })}
              />
            ))}
          </section>
        </div>
        {/* Outside the scrolling list, which would clip the card. */}
        <DragOverlay>
          {dragged ? (
            <div className="rounded-lg border bg-background p-3 text-sm shadow-lg">
              <p className="font-medium">{dragged.customerName}</p>
              <p className="break-words">{dragged.text}</p>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="font-semibold text-2xl tabular-nums">{value}</p>
    </div>
  )
}

function CommentRow({
  comment,
  items,
  busy,
  workspaceId,
  onAssign,
  onResolve,
}: {
  comment: Comment
  items: Item[]
  busy: boolean
  workspaceId: string
  onAssign: (itemId: string) => void
  onResolve: (decision: "merge" | "separate" | "dismiss") => void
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
        "space-y-1 rounded-lg border bg-background p-3 text-sm",
        isDragging && "opacity-40",
      )}
      ref={setNodeRef}
    >
      <div className="flex items-center gap-2">
        {canAssign ? (
          <button
            aria-label={t("drag")}
            className="cursor-grab touch-none text-muted-foreground"
            type="button"
            {...attributes}
            {...listeners}
          >
            <GripVerticalIcon aria-hidden className="size-4" />
          </button>
        ) : null}
        <span className="truncate font-medium">{comment.customerName}</span>
        <span className="ml-auto text-muted-foreground text-xs">
          {format.dateTime(comment.createdAt, { timeStyle: "short" })}
        </span>
      </div>
      <p className="break-words">{comment.text}</p>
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
      {canAssign && comment.state !== "waitingMerge" && items.length > 0 ? (
        <select
          aria-label={t("assign")}
          className="h-8 w-full rounded-md border bg-transparent px-2 text-xs"
          disabled={busy}
          onChange={(event) => onAssign(event.target.value)}
          value=""
        >
          <option disabled value="">
            {t("assign")}
          </option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.code.toUpperCase()} · {item.name}
            </option>
          ))}
        </select>
      ) : null}
    </li>
  )
}

function ItemRow({
  item,
  money,
  onRemove,
}: {
  item: Item
  money: (amount: number) => string
  onRemove: () => void
}) {
  const t = useTranslations("liveSales")
  const { setNodeRef, isOver } = useDroppable({ id: item.id })
  const soldOut = item.available !== null && item.available <= 0
  const count = (value: number | null) => value ?? "∞"

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg border p-3",
        soldOut && "border-destructive/50 bg-destructive/10",
        isOver && "ring-2 ring-primary",
      )}
      ref={setNodeRef}
    >
      {item.imageUrl ? (
        // biome-ignore lint/performance/noImgElement: a small product thumbnail from storage
        <img
          alt=""
          className="size-12 rounded-md object-cover"
          height={48}
          src={item.imageUrl}
          width={48}
        />
      ) : (
        <div className="size-12 rounded-md bg-muted" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{item.name}</p>
        <p className="text-muted-foreground text-sm">
          {[item.variantLabel, item.code.toUpperCase()]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <dl className="grid grid-cols-4 gap-4 text-right">
        {[
          [t("price"), money(item.price)],
          [t("stock"), count(item.stock)],
          [t("reserved"), item.reserved],
          [t("available"), count(item.available)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Button
        aria-label={t("removeItem")}
        onClick={onRemove}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Trash2Icon aria-hidden className="size-4" />
      </Button>
    </div>
  )
}
