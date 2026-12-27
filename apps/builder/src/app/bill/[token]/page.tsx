import {
  billStrings,
  ecommerceSettingsService,
  orderBillService,
} from "@chatbotx.io/business"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BillView } from "@/features/bill/bill-view"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

/** The customer's bill. The token in the URL is the only credential. */
export default async function BillPage({
  params,
}: {
  params: Promise<{ token: string }>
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
  const { order } = bill
  const settings = await ecommerceSettingsService.get(order.workspaceId)
  /** Opens the provider's page; a closed order just shows the bill again. */
  async function pay() {
    "use server"
    const url = await orderBillService.checkoutUrl(token)
    if (url) {
      redirect(url)
    }
  }

  return <BillView order={order} pay={pay} settings={settings} />
}
