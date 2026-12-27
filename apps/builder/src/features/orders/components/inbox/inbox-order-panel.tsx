"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import { ShoppingCartIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { ContactOrdersSection } from "./contact-orders-section"
import { CreateInboxOrderForm } from "./create-inbox-order-form"

/**
 * The Inbox's Order tab: the customer's orders, then the form for a new one.
 * "New Order" starts the form over and brings it into view.
 */
export function InboxOrderPanel({
  workspaceId,
  contactId,
  conversationId,
  defaultName,
  defaultPhone,
}: {
  workspaceId: string
  contactId: string
  conversationId: string | null
  defaultName: string
  defaultPhone: string
}) {
  const t = useTranslations("orders")
  const [draftNumber, setDraftNumber] = useState(0)
  const formRef = useRef<HTMLDivElement>(null)

  return (
    <div className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 font-bold text-lg">
        {t("inboxPanel.orderTitle")}
        <ShoppingCartIcon aria-hidden className="size-4" />
      </h2>
      <Button
        onClick={() => {
          setDraftNumber((current) => current + 1)
          formRef.current?.scrollIntoView({ behavior: "smooth" })
        }}
        type="button"
      >
        {t("inboxPanel.newOrder")}
      </Button>
      <ContactOrdersSection
        contactId={contactId}
        key={contactId}
        workspaceId={workspaceId}
      />
      <div ref={formRef}>
        {conversationId ? (
          <CreateInboxOrderForm
            contactId={contactId}
            conversationId={conversationId}
            defaultName={defaultName}
            defaultPhone={defaultPhone}
            key={`${conversationId}:${contactId}:${draftNumber}`}
            workspaceId={workspaceId}
          />
        ) : null}
      </div>
    </div>
  )
}
