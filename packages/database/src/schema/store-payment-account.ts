import { sql } from "drizzle-orm"
import { boolean, index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { workspaceModel } from "./workspace"

/** A bank account the store asks customers to transfer to. */
export const storePaymentAccountModel = pgTable(
  "StorePaymentAccount",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    bankName: text().notNull(),
    accountNumber: text().notNull(),
    accountName: text().notNull(),
    /** Phone or tax id registered with PromptPay; the bill shows its QR. */
    promptPayId: text(),
    isActive: boolean().default(true).notNull(),
    isDefault: boolean().default(false).notNull(),
  },
  (table) => [
    index("StorePaymentAccount_workspaceId_idx").on(table.workspaceId),
    uniqueIndex("StorePaymentAccount_workspaceId_default_key")
      .on(table.workspaceId)
      .where(sql`${table.isDefault}`),
  ],
)
