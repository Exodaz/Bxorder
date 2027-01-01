"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import { useDebouncedCallback } from "@chatbotx.io/ui/hooks/use-debounced-callback"
import { cn } from "@chatbotx.io/ui/lib/utils"
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { RefreshCwIcon, Trash2Icon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { formatOrderMoney } from "@/features/orders/lib/order-money"
import { useWorkspaceRealtimeEvents } from "@/features/realtime/use-workspace-realtime-events"
import { orpc } from "@/lib/orpc/query"
import type { LiveSaleBoard } from "../schema/public"
import { AddItemForm } from "./add-item-form"
import { CommentPanel } from "./comment-panel"
import { BroadcastSelect } from "./sale-terms"

/** Changes arrive by realtime; this only covers a dropped connection. */
const POLL_MS = 10_000

type Item = LiveSaleBoard["items"][number]

/**
 * The selling screen: the live's comments on the left, the items on the right.
 * A comment is billed by itself when it matches a code; a member drags the rest
 * onto an item, or types their code.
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
  const [search, setSearch] = useState("")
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

  const refetch = useDebouncedCallback(
    () => queryClient.invalidateQueries({ queryKey: boardOptions.queryKey }),
    300,
    1500,
  )
  useWorkspaceRealtimeEvents({
    liveSaleChanged: (event) => {
      if (event.data.liveSaleId === liveSaleId) {
        refetch()
      }
    },
  })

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
  // The code bar reports failures itself, all of them together.
  const assignTyped = useMutation(
    orpc.liveSalesAPI.assignLiveCommentAPI.mutationOptions({
      onSettled: done.onSettled,
    }),
  )
  const resolve = useMutation(
    orpc.liveSalesAPI.resolveLiveCommentAPI.mutationOptions(done),
  )

  const pull = useMutation(
    orpc.liveSalesAPI.pullLiveCommentsAPI.mutationOptions({
      ...done,
      onSuccess: ({ queued }) => toast.success(t("pulled", { count: queued })),
    }),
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
  const wanted = search.trim().toLowerCase()
  const shownItems = wanted
    ? items.filter((item) =>
        `${item.code} ${item.name} ${item.variantLabel ?? ""}`
          .toLowerCase()
          .includes(wanted),
      )
    : items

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
        <span className="flex items-center gap-2 text-sm">
          <Switch
            aria-label={t("useSkuCodes")}
            checked={sale.useSkuCodes}
            onCheckedChange={(useSkuCodes) =>
              update.mutate({ ...ref, useSkuCodes })
            }
          />
          {t("useSkuCodes")}
        </span>
        <Button
          disabled={pull.isPending || !(isOpen && sale.channelPostId)}
          onClick={() => pull.mutate({ ...ref })}
          type="button"
          variant="outline"
        >
          <RefreshCwIcon
            aria-hidden
            className={cn("size-4", pull.isPending && "animate-spin")}
          />
          {t("pull")}
        </Button>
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
          <CommentPanel
            busy={busy}
            comments={comments}
            items={items}
            onAssign={(commentId, code) =>
              assignTyped.mutateAsync({ workspaceId, commentId, code })
            }
            onResolve={(commentId, decision) =>
              resolve.mutate({ workspaceId, commentId, decision })
            }
            workspaceId={workspaceId}
          />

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
            {items.length > 0 ? (
              <Input
                aria-label={t("searchItems")}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("searchItems")}
                type="search"
                value={search}
              />
            ) : null}
            {shownItems.map((item) => (
              <ItemRow
                item={item}
                key={item.id}
                money={money}
                onPrice={(price) =>
                  addItem.mutate({
                    ...ref,
                    productId: item.productId,
                    variantId: item.variantId,
                    code: item.code,
                    price,
                  })
                }
                onRemove={() => removeItem.mutate({ ...ref, itemId: item.id })}
                removeLabel={t(
                  sale.useSkuCodes ? "removeOverride" : "removeItem",
                )}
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

function ItemRow({
  item,
  money,
  removeLabel,
  onRemove,
  onPrice,
}: {
  item: Item
  money: (amount: number) => string
  removeLabel: string
  onRemove: () => void
  onPrice: (price: number) => void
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
        aria-label={removeLabel}
        onClick={onRemove}
        size="icon"
        title={removeLabel}
        type="button"
        variant="ghost"
      >
        <Trash2Icon aria-hidden className="size-4" />
      </Button>
      {item.price <= 0 ? (
        <form
          className="flex basis-full items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const price = Number(new FormData(event.currentTarget).get("price"))
            if (price > 0) {
              onPrice(price)
            }
          }}
        >
          <span className="text-destructive text-xs">
            {t("reasons.orderNoPrice")}
          </span>
          <Input
            aria-label={t("price")}
            className="ml-auto w-28"
            min={0.01}
            name="price"
            required
            step="any"
            type="number"
          />
          <Button size="sm" type="submit">
            {t("setPrice")}
          </Button>
        </form>
      ) : null}
    </div>
  )
}
