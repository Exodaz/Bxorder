"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@chatbotx.io/ui/components/ui/dialog"
import { useTranslations } from "next-intl"
import { type ComponentProps, type ReactNode, useState } from "react"

/** A button whose action runs only once confirmed. */
export function ConfirmButton({
  children,
  title,
  description,
  onConfirm,
  ...props
}: {
  children: ReactNode
  title: string
  description: string
  onConfirm: () => void
} & Omit<ComponentProps<typeof Button>, "onClick" | "title">) {
  const t = useTranslations("orders")
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button {...props} onClick={() => setOpen(true)} type="button">
        {children}
      </Button>
      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose
              render={<Button variant="outline">{t("cancel")}</Button>}
            />
            <Button
              onClick={() => {
                setOpen(false)
                onConfirm()
              }}
              type="button"
            >
              {t("continue")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
