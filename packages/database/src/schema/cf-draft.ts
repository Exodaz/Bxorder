import { index, integer, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { contactModel } from "./contact"
import { productModel } from "./product"
import { productVariantModel } from "./product-variant"
import { workspaceModel } from "./workspace"

const cascade = { onDelete: "cascade", onUpdate: "cascade" } as const

/** A "CF <code>" a customer wrote, waiting for a member to make the order. */
export const cfDraftModel = pgTable(
  "CfDraft",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, cascade),
    contactId: bigintAsString()
      .notNull()
      .references(() => contactModel.id, cascade),
    productId: bigintAsString()
      .notNull()
      .references(() => productModel.id, cascade),
    variantId: bigintAsString().references(
      () => productVariantModel.id,
      cascade,
    ),
    /** The message it came from: a redelivered one adds nothing. */
    messageId: bigintAsString().notNull(),
    code: text().notNull(),
    quantity: integer().notNull(),
  },
  (table) => [
    uniqueIndex("CfDraft_message_code_key").on(
      table.workspaceId,
      table.messageId,
      table.code,
    ),
    index("CfDraft_workspaceId_contactId_idx").on(
      table.workspaceId,
      table.contactId,
    ),
    index("CfDraft_contactId_idx").on(table.contactId),
    index("CfDraft_productId_idx").on(table.productId),
    index("CfDraft_variantId_idx").on(table.variantId),
  ],
)
