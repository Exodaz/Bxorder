"use client"

import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"
import { orpc } from "@/lib/orpc/query"
import {
  deleteOrderSlipAction,
  getOrderSlipImageAction,
  listOrderSlipsAction,
  verifyOrderSlipAction,
} from "../actions/order-slip.action"
import { orderSlipsQueryKey } from "../query-key"
import { SlipVerdict } from "./slip-verdict"

/** The slips of one order. Shown as received, never as checked. */
export function OrderSlips({
  workspaceId,
  orderId,
  waiting,
}: {
  workspaceId: string
  orderId: string
  /** The order is still unpaid: the slip is there to be checked. */
  waiting: boolean
}) {
  const t = useTranslations("orderSlips")
  const queryClient = useQueryClient()
  const [image, setImage] = useState<string | null>(null)
  const [verifying, setVerifying] = useState<string | null>(null)
  const router = useRouter()
  const slips = useQuery({
    queryKey: orderSlipsQueryKey(orderId),
    queryFn: async () =>
      (await listOrderSlipsAction(workspaceId, { id: orderId }))?.data ?? [],
  })

  if (!slips.data?.length) {
    return null
  }

  const open = async (slipId: string) => {
    const result = await getOrderSlipImageAction(workspaceId, {
      id: orderId,
      slipId,
    })
    if (result?.data) {
      setImage(`data:${result.data.mimeType};base64,${result.data.base64}`)
    } else {
      toast.error(t("failed"))
    }
  }
  const remove = async (slipId: string) => {
    await deleteOrderSlipAction(workspaceId, { id: orderId, slipId })
    await queryClient.invalidateQueries({
      queryKey: orderSlipsQueryKey(orderId),
    })
  }

  const verify = async (slipId: string) => {
    setVerifying(slipId)
    const result = await verifyOrderSlipAction(workspaceId, {
      id: orderId,
      slipId,
    })
    setVerifying(null)
    if (result?.serverError) {
      toast.error(result.serverError)
    }
    // A slip that passes pays the order: refresh it wherever it shows.
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: orderSlipsQueryKey(orderId),
      }),
      queryClient.invalidateQueries({
        queryKey: orpc.ordersAPI.listContactOrdersAPI.key(),
      }),
    ])
    router.refresh()
  }

  return (
    <div className="grid gap-1 rounded-md border border-dashed p-2">
      {waiting ? <Badge className="w-fit">{t("received")}</Badge> : null}
      {slips.data.map((slip, index) => (
        <div className="grid gap-1" key={slip.id}>
          <div className="flex items-center gap-2">
            <Button
              className="h-auto p-0"
              onClick={() => open(slip.id)}
              type="button"
              variant="link"
            >
              {t("slip", { number: index + 1 })}
            </Button>
            {slip.duplicateOfOrderNumber ? (
              <span className="text-destructive text-xs">
                {t("duplicate", { number: slip.duplicateOfOrderNumber })}
              </span>
            ) : null}
            <Button
              aria-label={t("delete")}
              className="ms-auto"
              onClick={() => remove(slip.id)}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Trash2Icon />
            </Button>
          </div>
          <SlipVerdict
            onVerify={() => verify(slip.id)}
            pending={verifying === slip.id}
            verification={slip.verification}
          />
        </div>
      ))}
      <p className="text-muted-foreground text-xs">{t("checkHint")}</p>
      <Dialog
        onOpenChange={(next) => {
          if (!next) {
            setImage(null)
          }
        }}
        open={image !== null}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
          </DialogHeader>
          {image ? (
            // biome-ignore lint/performance/noImgElement: a private data URL, nothing for the image optimizer to fetch
            <img
              alt={t("title")}
              className="max-h-[70vh] w-full object-contain"
              height={800}
              src={image}
              width={600}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
