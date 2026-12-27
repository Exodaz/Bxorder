"use client"

import generatePayload from "promptpay-qr"
import QRCode from "react-qr-code"

/** A PromptPay QR for the exact amount, built in the browser. */
export function PromptPayQr({
  promptPayId,
  amount,
}: {
  promptPayId: string
  amount: number
}) {
  return (
    <div className="mx-auto w-fit rounded-md bg-white p-3">
      <QRCode size={200} value={generatePayload(promptPayId, { amount })} />
    </div>
  )
}
