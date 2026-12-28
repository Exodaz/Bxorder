import { findThaiBank } from "../lib/thai-banks"

/** The bank's mark on its own colour; nothing for a bank not in the list. */
export function BankLogo({
  bankName,
  size = 40,
}: {
  bankName: string
  size?: number
}) {
  const bank = findThaiBank(bankName)
  if (!bank) {
    return null
  }
  return (
    // biome-ignore lint/performance/noImgElement: a small static SVG, nothing for the image optimizer to do
    <img
      alt=""
      className="shrink-0 rounded-md"
      height={size}
      src={`/banks/${bank.code}.svg`}
      style={{ backgroundColor: bank.color }}
      width={size}
    />
  )
}
