/**
 * What the customer reads about their bill. A store selling in Thai baht is
 * answered in Thai; `messages/` has no Thai for the builder, so the customer's
 * pages and messages carry their own.
 */
const th = {
  bill: "บิลคำสั่งซื้อ",
  order: "คำสั่งซื้อ",
  total: "ยอดชำระ",
  subtotal: "ค่าสินค้า",
  discount: "ส่วนลด",
  delivery: "ค่าจัดส่ง",
  tax: "ภาษี",
  payTo: "โอนเงินเข้าบัญชี",
  accountName: "ชื่อบัญชี",
  accountNumber: "เลขที่บัญชี",
  scan: "สแกนจ่ายด้วย PromptPay",
  openBill: "ดูรายละเอียดและแจ้งชำระเงินที่นี่",
  paid: "ชำระเงินแล้ว",
  unpaid: "รอชำระเงิน",
  cancelled: "ยกเลิกแล้ว",
  cod: "เก็บเงินปลายทาง",
  payBefore: "กรุณาชำระภายใน",
  payOnline: "ชำระเงินออนไลน์",
  shipping: "สถานะจัดส่ง",
  shippingPending: "รอพัฒนา",
  shipTo: "จัดส่งถึง",
  notFound: "ไม่พบบิลนี้ หรือลิงก์ไม่ถูกต้อง",
}

const en: typeof th = {
  bill: "Order bill",
  order: "Order",
  total: "Total",
  subtotal: "Goods",
  discount: "Discount",
  delivery: "Delivery",
  tax: "Tax",
  payTo: "Transfer to",
  accountName: "Account name",
  accountNumber: "Account number",
  scan: "Scan to pay with PromptPay",
  openBill: "See the bill and report your payment here",
  paid: "Paid",
  unpaid: "Awaiting payment",
  cancelled: "Cancelled",
  cod: "Cash on delivery",
  payBefore: "Please pay before",
  payOnline: "Pay online",
  shipping: "Delivery status",
  shippingPending: "Coming soon",
  shipTo: "Ship to",
  notFound: "This bill was not found, or the link is wrong",
}

export type BillStrings = typeof th

export const billStrings = (currency: string): BillStrings =>
  currency.toUpperCase() === "THB" ? th : en
