"use client"

import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { type FormEvent, useId, useState } from "react"
import { toast } from "sonner"
import { toastActionError } from "@/lib/errors/safe-action-error-handler"
import {
  createPaymentAccountAction,
  deletePaymentAccountAction,
  updatePaymentAccountAction,
} from "../actions/payment-account.action"
import { THAI_BANKS } from "../lib/thai-banks"
import type { PaymentAccountResource } from "../schema/public"
import { BankLogo } from "./bank-logo"

const FIELDS = [
  "bankName",
  "accountNumber",
  "accountName",
  "promptPayId",
] as const

export function BankAccounts({
  workspaceId,
  accounts,
}: {
  workspaceId: string
  accounts: PaymentAccountResource[]
}) {
  const t = useTranslations("paymentAccounts")
  const tActions = useTranslations("actions")
  const router = useRouter()
  /** `null` is closed; `{}` a new account. */
  const [editing, setEditing] =
    useState<Partial<PaymentAccountResource> | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const options = {
    onSuccess: () => {
      setEditing(null)
      toast.success(t("saved"))
      router.refresh()
    },
    onError: toastActionError(t("failed")),
  }
  const create = useAction(
    createPaymentAccountAction.bind(null, workspaceId),
    options,
  )
  const update = useAction(
    updatePaymentAccountAction.bind(null, workspaceId),
    options,
  )
  const remove = useAction(
    deletePaymentAccountAction.bind(null, workspaceId),
    options,
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-bold text-xl">{t("bankTitle")}</CardTitle>
        <CardAction>
          <Button onClick={() => setEditing({})} size="sm" type="button">
            <PlusIcon />
            {tActions("add")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-2">
        {accounts.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        ) : null}
        {accounts.map((account) => (
          <div
            className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm"
            key={account.id}
          >
            <BankLogo bankName={account.bankName} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {account.bankName} · {account.accountNumber}{" "}
                {account.isDefault ? <Badge>{t("default")}</Badge> : null}
              </p>
              <p className="text-muted-foreground">
                {account.accountName}
                {account.promptPayId
                  ? ` · PromptPay ${account.promptPayId}`
                  : ""}
              </p>
            </div>
            {account.isDefault ? null : (
              <Button
                onClick={() =>
                  update.execute({ id: account.id, isDefault: true })
                }
                size="sm"
                type="button"
                variant="outline"
              >
                {t("makeDefault")}
              </Button>
            )}
            <Switch
              aria-label={t("active")}
              checked={account.isActive}
              onCheckedChange={(isActive) =>
                update.execute({ id: account.id, isActive })
              }
            />
            <Button
              aria-label={tActions("edit")}
              onClick={() => setEditing(account)}
              size="icon"
              type="button"
              variant="ghost"
            >
              <PencilIcon />
            </Button>
            {/* A second click deletes. */}
            {confirming === account.id ? (
              <Button
                onClick={() => remove.execute({ id: account.id })}
                size="sm"
                type="button"
                variant="destructive"
              >
                {t("confirmDelete")}
              </Button>
            ) : (
              <Button
                aria-label={tActions("delete")}
                onClick={() => setConfirming(account.id)}
                size="icon"
                type="button"
                variant="ghost"
              >
                <Trash2Icon />
              </Button>
            )}
          </div>
        ))}
      </CardContent>
      {editing ? (
        <AccountDialog
          account={editing}
          onClose={() => setEditing(null)}
          onSave={(values) => {
            if (editing.id) {
              update.execute({ id: editing.id, ...values })
            } else {
              create.execute(values)
            }
          }}
          pending={create.isPending || update.isPending}
        />
      ) : null}
    </Card>
  )
}

/** A name saved before there was a list stays choosable, so editing keeps it. */
function BankSelect({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (bankName: string) => void
}) {
  const names = THAI_BANKS.map((bank) => bank.name)
  const options = value && !names.includes(value) ? [value, ...names] : names

  return (
    <Select
      onValueChange={(next) => {
        if (typeof next === "string") {
          onChange(next)
        }
      }}
      value={value || null}
    >
      <SelectTrigger className="w-full" id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((name) => (
          <SelectItem key={name} value={name}>
            <span className="flex items-center gap-2">
              <BankLogo bankName={name} size={24} />
              {name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function AccountDialog({
  account,
  pending,
  onSave,
  onClose,
}: {
  account: Partial<PaymentAccountResource>
  pending: boolean
  onSave: (values: {
    bankName: string
    accountNumber: string
    accountName: string
    promptPayId: string | null
  }) => void
  onClose: () => void
}) {
  const t = useTranslations("paymentAccounts")
  const tActions = useTranslations("actions")
  const id = useId()
  const [values, setValues] = useState({
    bankName: account.bankName ?? "",
    accountNumber: account.accountNumber ?? "",
    accountName: account.accountName ?? "",
    promptPayId: account.promptPayId ?? "",
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSave({ ...values, promptPayId: values.promptPayId.trim() || null })
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      open
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("bankTitle")}</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" onSubmit={submit}>
          {FIELDS.map((field) => (
            <div className="grid gap-1.5" key={field}>
              <Label htmlFor={`${id}-${field}`}>{t(field)}</Label>
              {field === "bankName" ? (
                <BankSelect
                  id={`${id}-${field}`}
                  onChange={(bankName) => setValues({ ...values, bankName })}
                  value={values.bankName}
                />
              ) : (
                <Input
                  id={`${id}-${field}`}
                  onChange={(event) =>
                    setValues({ ...values, [field]: event.target.value })
                  }
                  required={field !== "promptPayId"}
                  value={values[field]}
                />
              )}
            </div>
          ))}
          <DialogFooter>
            <Button disabled={pending || !values.bankName} type="submit">
              {tActions("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
