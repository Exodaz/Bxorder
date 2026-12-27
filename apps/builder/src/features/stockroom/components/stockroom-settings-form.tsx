"use client"

import { InputField } from "@chatbotx.io/ui/components/form/input-field"
import { SwitchField } from "@chatbotx.io/ui/components/form/switch-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Loader2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useFormatter, useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { DisconnectIntegrationDialog } from "@/features/common/components/disconnect-integration-dialog"
import { SettingRow } from "@/features/ecommerce-settings/components/setting-row"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { useRequestResolver } from "@/lib/validation/use-request-resolver"
import { connectStockroomAction } from "../actions/connect-stockroom.action"
import { disconnectStockroomAction } from "../actions/disconnect-stockroom.action"
import { syncStockroomAction } from "../actions/sync-stockroom.action"
import {
  type ConnectStockroomRequest,
  connectStockroomRequest,
  type StockroomStatus,
} from "../schema/public"
import { StockroomCounts } from "./stockroom-counts"

const FEATURE_NAME = "Stockroom"

/** The Stockroom tab: connect the warehouse, or show the connection and its sync. */
export function StockroomSettingsForm({
  workspaceId,
  status,
}: {
  workspaceId: string
  status: StockroomStatus
}) {
  return status.connected ? (
    <ConnectedStockroom status={status} workspaceId={workspaceId} />
  ) : (
    <ConnectStockroom workspaceId={workspaceId} />
  )
}

function ConnectStockroom({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("stockroom")
  const tCommon = useTranslations()
  const router = useRouter()
  const { execute, isPending } = useAction(
    connectStockroomAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        toast.success(
          tCommon("messages.connectSuccess", { feature: FEATURE_NAME }),
        )
        router.refresh()
      },
      onError: toastActionError(
        tCommon("messages.connectFailed", { feature: FEATURE_NAME }),
      ),
    },
  )
  const resolver = useRequestResolver<ConnectStockroomRequest>({
    schema: connectStockroomRequest,
    toRequest: (values) => values,
  })
  const form = useForm<ConnectStockroomRequest>({
    resolver,
    defaultValues: {
      apiUrl: "",
      apiKey: "",
      reservationHours: 24,
      postEnabled: false,
    },
  })
  const onSubmit = form.handleSubmit((values) =>
    execute(connectStockroomRequest.parse(values)),
  )

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={onSubmit}>
        <SettingRow description={t("apiUrl.hint")} label={t("apiUrl.label")}>
          <InputField
            autoComplete="off"
            name="apiUrl"
            placeholder="https://stock.example.com/api/v1"
            type="url"
          />
        </SettingRow>
        <SettingRow description={t("apiKey.hint")} label={t("apiKey.label")}>
          <InputField autoComplete="off" name="apiKey" type="password" />
        </SettingRow>
        <SettingRow
          description={t("reservationHours.hint")}
          label={t("reservationHours.label")}
        >
          <InputField name="reservationHours" type="number" />
        </SettingRow>
        <SettingRow
          description={t("postEnabled.hint")}
          label={t("postEnabled.label")}
        >
          <SwitchField name="postEnabled" />
        </SettingRow>
        <div className="flex justify-end">
          <Button disabled={isPending} type="submit">
            {isPending ? <Loader2Icon className="animate-spin" /> : null}
            {tCommon("actions.connect")}
          </Button>
        </div>
      </form>
    </Form>
  )
}

function ConnectedStockroom({
  workspaceId,
  status,
}: {
  workspaceId: string
  status: StockroomStatus
}) {
  const t = useTranslations("stockroom")
  const tCommon = useTranslations()
  const format = useFormatter()
  const router = useRouter()
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const { execute: sync, isPending: isSyncing } = useAction(
    syncStockroomAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        toast.success(t("synced"))
        router.refresh()
      },
      onError: toastActionError(t("syncError")),
    },
  )
  const { execute: disconnect, isPending: isDisconnecting } = useAction(
    disconnectStockroomAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        setDisconnectOpen(false)
        toast.success(
          tCommon("messages.disconnectSuccess", { feature: FEATURE_NAME }),
        )
        router.refresh()
      },
      onError: toastActionError(tCommon("messages.unknownError")),
    },
  )

  return (
    <div className="space-y-4">
      <StockroomCounts stock={status.stock} />
      <SettingRow
        description={t("apiUrl.connectedHint")}
        label={t("apiUrl.label")}
      >
        <div className="space-y-2">
          <Input readOnly value={status.apiUrl ?? ""} />
          <p className="text-muted-foreground text-sm">
            {status.lastSyncedAt
              ? t("lastSynced", {
                  time: format.relativeTime(status.lastSyncedAt),
                  count: status.skuCount,
                })
              : t("neverSynced")}
          </p>
          <p className="text-muted-foreground text-sm">
            {t(status.postEnabled ? "postEnabled.on" : "postEnabled.off")}
          </p>
          {status.syncError ? (
            <p className="text-destructive text-sm">{status.syncError}</p>
          ) : null}
          <div className="flex gap-2">
            <Button
              disabled={isSyncing}
              onClick={() => sync()}
              size="sm"
              type="button"
            >
              {isSyncing ? <Loader2Icon className="animate-spin" /> : null}
              {t("syncNow")}
            </Button>
            <DisconnectIntegrationDialog
              featureLabel={FEATURE_NAME}
              isPending={isDisconnecting}
              onConfirm={() => disconnect()}
              onOpenChange={setDisconnectOpen}
              open={disconnectOpen}
            />
          </div>
        </div>
      </SettingRow>
    </div>
  )
}
