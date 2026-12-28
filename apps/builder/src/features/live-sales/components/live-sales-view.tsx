"use client"

import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import { useMutation, useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"
import { orpc } from "@/lib/orpc/query"
import { SaleTermsFields, useSaleTerms } from "./sale-terms"

/** The sales so far, and the form that opens a new one. */
export function LiveSalesView({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("liveSales")
  const format = useFormatter()
  const router = useRouter()
  const titleId = useId()
  const [title, setTitle] = useState("")
  const terms = useSaleTerms()
  const sales = useQuery(
    orpc.liveSalesAPI.listLiveSalesAPI.queryOptions({
      input: { workspaceId },
    }),
  )
  const create = useMutation(
    orpc.liveSalesAPI.createLiveSaleAPI.mutationOptions({
      onSuccess: (sale) =>
        router.push(`/space/${workspaceId}/live-sales/${sale.id}`),
      onError: (error) => toast.error(error.message),
    }),
  )

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_1fr]">
      <form
        className="space-y-3 rounded-lg border p-4"
        onSubmit={(event) => {
          event.preventDefault()
          create.mutate({ workspaceId, title, ...terms.values })
        }}
      >
        <h2 className="font-semibold">{t("newSale")}</h2>
        <div className="grid gap-1.5">
          <Label htmlFor={titleId}>{t("saleName")}</Label>
          <Input
            id={titleId}
            maxLength={200}
            onChange={(event) => setTitle(event.target.value)}
            required
            value={title}
          />
        </div>
        <SaleTermsFields terms={terms} workspaceId={workspaceId} />
        <Button disabled={create.isPending} type="submit">
          {t("open")}
        </Button>
      </form>

      <ul className="space-y-2">
        {(sales.data?.data ?? []).map((sale) => (
          <li key={sale.id}>
            <Link
              className="flex items-center justify-between gap-3 rounded-lg border p-4 hover:bg-muted"
              href={`/space/${workspaceId}/live-sales/${sale.id}`}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{sale.title}</span>
                <span className="text-muted-foreground text-sm">
                  {format.dateTime(sale.createdAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </span>
              <Badge variant={sale.status === "open" ? "default" : "secondary"}>
                {t(`status.${sale.status}`)}
              </Badge>
            </Link>
          </li>
        ))}
        {sales.data?.data.length === 0 ? (
          <li className="text-muted-foreground text-sm">{t("empty")}</li>
        ) : null}
      </ul>
    </div>
  )
}
