"use client"

import type { CheckoutPaymentMethod } from "@chatbotx.io/database/partials"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { buttonVariants } from "@chatbotx.io/ui/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { toast } from "sonner"
import { updateEcommerceSettingsAction } from "@/features/ecommerce-settings/actions/update-ecommerce-settings.action"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"

/**
 * The providers a store can take cards with. A new one is a line here (and its
 * connect page); one without `method` is announced but not built yet.
 */
const GATEWAYS: Array<{
  key: string
  name: string
  method?: CheckoutPaymentMethod
}> = [
  { key: "stripe", name: "Stripe", method: "stripe" },
  { key: "paypal", name: "PayPal", method: "paypal" },
  { key: "moneyspace", name: "Moneyspace" },
]

export function PaymentGateways({
  workspaceId,
  connected,
  enabled,
}: {
  workspaceId: string
  connected: string[]
  /** The store's offered payment methods: the on/off switch. */
  enabled: CheckoutPaymentMethod[]
}) {
  const t = useTranslations("paymentAccounts")
  const router = useRouter()
  const save = useAction(
    updateEcommerceSettingsAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        toast.success(t("saved"))
        router.refresh()
      },
      onError: toastActionError(t("failed")),
    },
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-bold text-xl">{t("gatewayTitle")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {GATEWAYS.map(({ key, name, method }) => {
          const isConnected = connected.includes(key)
          return (
            <div
              className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm"
              key={key}
            >
              <span className="min-w-0 flex-1 font-medium">{name}</span>
              {method ? (
                <>
                  <Badge variant={isConnected ? "default" : "outline"}>
                    {t(isConnected ? "connected" : "notConnected")}
                  </Badge>
                  <Link
                    className={buttonVariants({
                      size: "sm",
                      variant: "outline",
                    })}
                    href={`/space/${workspaceId}/settings/integrations/${key}`}
                  >
                    {t("manage")}
                  </Link>
                  <Switch
                    aria-label={t("active")}
                    checked={enabled.includes(method)}
                    disabled={
                      save.isPending ||
                      !(isConnected || enabled.includes(method))
                    }
                    onCheckedChange={(on) =>
                      save.execute({
                        payments: {
                          paymentMethods: on
                            ? [...enabled, method]
                            : enabled.filter((item) => item !== method),
                        },
                      })
                    }
                  />
                </>
              ) : (
                <Badge variant="secondary">{t("comingSoon")}</Badge>
              )}
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
