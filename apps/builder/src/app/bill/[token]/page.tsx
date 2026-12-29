import {
  billPath,
  billStrings,
  canChangeAddress,
  orderBillService,
  orderSlipService,
  SLIP_MAX_BYTES,
  stockroomService,
} from "@chatbotx.io/business"
import {
  fitSlipImage,
  readSlipQr,
} from "@chatbotx.io/business/order-slip/decode"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AddressForm } from "@/features/bill/address-form"
import { BillView } from "@/features/bill/bill-view"
import { logger } from "@/lib/log"
import { parseBillAddress, searchBillAddress } from "./address-actions"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

/** The customer's bill. The token in the URL is the only credential. */
export default async function BillPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ slip?: string; address?: string }>
}) {
  const { token } = await params
  const bill = await orderBillService.findByToken(token)
  if (!bill) {
    return (
      <p className="p-10 text-center text-muted-foreground">
        {billStrings("THB").notFound}
      </p>
    )
  }
  const { order, settings } = bill
  const slips = await orderSlipService.list({
    workspaceId: order.workspaceId,
    orderId: order.id,
  })
  /** Opens the provider's page; a closed order just shows the bill again. */
  async function pay() {
    "use server"
    const url = await orderBillService.checkoutUrl(token)
    if (url) {
      redirect(url)
    }
  }

  const deadline =
    slips.length > 0 ? null : await stockroomService.reservationDeadline(order)

  async function sendSlip(form: FormData) {
    "use server"
    const file = form.get("slip")
    // Read again: the order may have changed since the page was drawn.
    const current = await orderBillService.findByToken(token)
    let outcome = "error"
    if (current && file instanceof File && file.size <= SLIP_MAX_BYTES) {
      try {
        await orderSlipService.add({
          workspaceId: current.order.workspaceId,
          orderId: current.order.id,
          bytes: new Uint8Array(await file.arrayBuffer()),
          source: "bill",
          readQr: readSlipQr,
          fitImage: fitSlipImage,
        })
        outcome = "sent"
      } catch (error) {
        logger.warn({ err: error }, "bill slip upload refused")
      }
    }
    redirect(`${billPath(token)}?slip=${outcome}`)
  }

  async function saveAddress(form: FormData) {
    "use server"
    const field = (name: string) => String(form.get(name) ?? "")
    const saved = await orderBillService.confirmAddress(token, {
      name: field("name"),
      phone: field("phone"),
      line1: field("line1"),
      subdistrict: field("subdistrict"),
      district: field("district"),
      province: field("province"),
      zip: field("zip"),
    })
    redirect(`${billPath(token)}?address=${saved ? "saved" : "error"}`)
  }

  const query = await searchParams

  return (
    <BillView
      addressFailed={query.address === "error"}
      addressForm={
        canChangeAddress(order) ? (
          <AddressForm
            initial={{
              name: order.customerName ?? "",
              phone: order.customerPhone ?? "",
              line1: order.shippingAddress?.line1 ?? "",
              subdistrict: order.shippingAddress?.line2 ?? "",
              district: order.shippingAddress?.city ?? "",
              province: order.shippingAddress?.state ?? "",
              zip: order.shippingAddress?.zip ?? "",
            }}
            parse={parseBillAddress}
            save={saveAddress}
            search={searchBillAddress}
            strings={billStrings(order.currency)}
          />
        ) : null
      }
      deadline={deadline ?? order.paymentExpiresAt}
      order={order}
      pay={pay}
      sendSlip={sendSlip}
      settings={settings}
      slipCount={slips.length}
      slipFailed={query.slip === "error"}
    />
  )
}
