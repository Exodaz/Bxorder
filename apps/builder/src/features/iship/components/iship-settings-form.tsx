"use client"

import { InputField } from "@chatbotx.io/ui/components/form/input-field"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { Loader2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { DisconnectIntegrationDialog } from "@/features/common/components/disconnect-integration-dialog"
import { SettingRow } from "@/features/ecommerce-settings/components/setting-row"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import { useRequestResolver } from "@/lib/validation/use-request-resolver"
import {
  connectIshipAction,
  disconnectIshipAction,
  saveIshipSettingsAction,
} from "../actions/iship.action"
import {
  type ConnectIshipRequest,
  connectIshipRequest,
  type IshipSettingsRequest,
  type IshipStatus,
  ishipSettingsRequest,
} from "../schema/public"

const FEATURE_NAME = "iShip"

const SETTING_FIELDS = [
  "senderName",
  "senderPhone",
  "senderAddress",
  "senderSubdistrict",
  "senderDistrict",
  "senderProvince",
  "senderZip",
] as const
const NUMBER_FIELDS = [
  "categoryId",
  "weightGrams",
  "widthCm",
  "lengthCm",
  "heightCm",
] as const

type Couriers = Array<{ code: string; name: string }>

/** The iShip tab: sign in once, then the sender and parcel defaults. */
export function IshipSettingsForm({
  workspaceId,
  status,
  couriers,
}: {
  workspaceId: string
  status: IshipStatus
  couriers: Couriers
}) {
  return status.connected && status.settings ? (
    <ParcelDefaults
      couriers={couriers}
      settings={status.settings}
      workspaceId={workspaceId}
    />
  ) : (
    <ConnectIship workspaceId={workspaceId} />
  )
}

function ConnectIship({ workspaceId }: { workspaceId: string }) {
  const t = useTranslations("iship")
  const tCommon = useTranslations()
  const router = useRouter()
  const { execute, isPending } = useAction(
    connectIshipAction.bind(null, workspaceId),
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
  const resolver = useRequestResolver<ConnectIshipRequest>({
    schema: connectIshipRequest,
    toRequest: (values) => values,
  })
  const form = useForm<ConnectIshipRequest>({
    resolver,
    defaultValues: { phone: "", password: "" },
  })

  return (
    <Form {...form}>
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => execute(values))}
      >
        <SettingRow description={t("phone.hint")} label={t("phone.label")}>
          <InputField
            autoComplete="off"
            inputMode="tel"
            name="phone"
            type="tel"
          />
        </SettingRow>
        <SettingRow
          description={t("password.hint")}
          label={t("password.label")}
        >
          <InputField
            autoComplete="new-password"
            name="password"
            type="password"
          />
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

function ParcelDefaults({
  workspaceId,
  settings,
  couriers,
}: {
  workspaceId: string
  settings: NonNullable<IshipStatus["settings"]>
  couriers: Couriers
}) {
  const t = useTranslations("iship")
  const tCommon = useTranslations()
  const router = useRouter()
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const save = useAction(saveIshipSettingsAction.bind(null, workspaceId), {
    onSuccess: () => {
      toast.success(t("saved"))
      router.refresh()
    },
    onError: toastActionError(t("failed")),
  })
  const disconnect = useAction(disconnectIshipAction.bind(null, workspaceId), {
    onSuccess: () => {
      setDisconnectOpen(false)
      toast.success(
        tCommon("messages.disconnectSuccess", { feature: FEATURE_NAME }),
      )
      router.refresh()
    },
    onError: toastActionError(tCommon("messages.unknownError")),
  })
  const resolver = useRequestResolver<IshipSettingsRequest>({
    schema: ishipSettingsRequest,
    toRequest: (values) => values,
  })
  const form = useForm<IshipSettingsRequest>({
    resolver,
    defaultValues: settings,
  })

  return (
    <Form {...form}>
      <form
        className="space-y-4"
        onSubmit={form.handleSubmit((values) =>
          save.execute(ishipSettingsRequest.parse(values)),
        )}
      >
        {SETTING_FIELDS.map((name) => (
          <SettingRow description={null} key={name} label={t(`fields.${name}`)}>
            <InputField name={name} />
          </SettingRow>
        ))}
        <SettingRow description={null} label={t("fields.courierCode")}>
          <select
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            {...form.register("courierCode")}
          >
            <option value="">—</option>
            {couriers.map((courier) => (
              <option key={courier.code} value={courier.code}>
                {courier.name}
              </option>
            ))}
          </select>
        </SettingRow>
        {NUMBER_FIELDS.map((name) => (
          <SettingRow
            description={name === "categoryId" ? t("categoryHint") : null}
            key={name}
            label={t(`fields.${name}`)}
          >
            <InputField name={name} type="number" />
          </SettingRow>
        ))}
        <div className="flex justify-between gap-2">
          <DisconnectIntegrationDialog
            featureLabel={FEATURE_NAME}
            isPending={disconnect.isPending}
            onConfirm={() => disconnect.execute()}
            onOpenChange={setDisconnectOpen}
            open={disconnectOpen}
          />
          <Button disabled={save.isPending} type="submit">
            {save.isPending ? <Loader2Icon className="animate-spin" /> : null}
            {tCommon("actions.save")}
          </Button>
        </div>
      </form>
    </Form>
  )
}
