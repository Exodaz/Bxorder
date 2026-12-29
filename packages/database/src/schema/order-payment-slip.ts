import { index, integer, jsonb, pgTable, text } from "drizzle-orm/pg-core"
import type { SlipVerification } from "../partials/ecommerce"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { orderModel } from "./order"
import { workspaceModel } from "./workspace"

export const orderPaymentSlipModel = pgTable(
  "OrderPaymentSlip",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    orderId: bigintAsString()
      .notNull()
      .references(() => orderModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    /** Private storage key: never a public URL. */
    objectKey: text().notNull(),
    mimeType: text().notNull(),
    size: integer().notNull(),
    /** The text of the slip's QR, to spot the same slip sent twice. */
    qrData: text(),
    source: text().$type<"bill" | "chat" | "page">().notNull(),
    /** Null until a verification was tried. */
    verification: jsonb().$type<SlipVerification>(),
  },
  (table) => [
    index("OrderPaymentSlip_orderId_idx").on(table.orderId),
    index("OrderPaymentSlip_workspaceId_qrData_idx").on(
      table.workspaceId,
      table.qrData,
    ),
  ],
)
