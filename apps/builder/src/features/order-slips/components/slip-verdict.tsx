"use client"

import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { useFormatter, useTranslations } from "next-intl"
import type { OrderSlipView } from "../schema/public"

const PROBLEM_KEYS = {
  amount: "problems.amount",
  receiver: "problems.receiver",
  receiverUnknown: "problems.receiverUnknown",
  duplicate: "problems.duplicate",
  tooOld: "problems.tooOld",
} as const

/** What verification said about one slip, and the way to ask again. */
export function SlipVerdict({
  verification,
  pending,
  onVerify,
}: {
  verification: OrderSlipView["verification"]
  pending: boolean
  onVerify: () => void
}) {
  const t = useTranslations("orderSlips")
  const format = useFormatter()

  if (verification?.state === "notSlip") {
    return <p className="text-destructive text-xs">{t("notSlip")}</p>
  }
  if (verification?.state === "verified") {
    const passed = verification.problems.length === 0
    return (
      <div className="grid gap-0.5 text-xs">
        <Badge className="w-fit" variant={passed ? "default" : "destructive"}>
          {passed ? t("passed") : t("needsLook")}
        </Badge>
        <span className="text-muted-foreground tabular-nums">
          {[
            format.number(verification.amount ?? 0, {
              style: "currency",
              currency: "THB",
            }),
            verification.transferredAt
              ? format.dateTime(new Date(verification.transferredAt), {
                  dateStyle: "short",
                  timeStyle: "short",
                })
              : null,
            verification.receiverName,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {verification.problems.map((problem) => (
          <span className="text-destructive" key={problem}>
            {t(PROBLEM_KEYS[problem])}
          </span>
        ))}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {verification ? (
        <span className="text-muted-foreground">
          {t("notChecked", { code: verification.errorCode ?? "" })}
        </span>
      ) : null}
      <Button
        disabled={pending}
        onClick={onVerify}
        size="sm"
        type="button"
        variant="outline"
      >
        {t("verify")}
      </Button>
    </div>
  )
}
