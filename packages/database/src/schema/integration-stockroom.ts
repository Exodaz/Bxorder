import { sql } from "drizzle-orm"
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import type { CredentialEncrypted } from "../partials/credential"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { productModel } from "./product"
import { workspaceModel } from "./workspace"

/**
 * The Stockroom warehouse a workspace takes its stock from, one per workspace.
 *
 * `encryptedAuth` holds `{ apiKey }` encrypted with `stockroom:{workspaceId}`
 * as AAD; nothing ever reads it back out to a client.
 */
export const integrationStockroomModel = pgTable(
  "IntegrationStockroom",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    /** Base address of the API, such as `https://host/api/v1`. */
    apiUrl: text().notNull(),
    encryptedAuth: jsonb().$type<CredentialEncrypted>().notNull(),
    /** Sends order changes back to Stockroom. Off until it can receive them. */
    postEnabled: boolean().default(false).notNull(),
    /** Unpaid bank-transfer orders are cancelled after this. 0 keeps them. */
    reservationHours: integer().default(24).notNull(),
    lastSyncedAt: timestamp(timestampConfig),
    syncError: text(),
    skuCount: integer().default(0).notNull(),
  },
  (table) => [
    uniqueIndex("IntegrationStockroom_workspaceId_key").on(table.workspaceId),
  ],
)

/** Which product mirrors which Stockroom product. */
export const stockroomProductModel = pgTable(
  "StockroomProduct",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    /** Null once a person deleted the product: sync does not bring it back. */
    productId: bigintAsString().references(() => productModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    stockroomProductId: text().notNull(),
  },
  (table) => [
    uniqueIndex("StockroomProduct_workspaceId_stockroomProductId_key").on(
      table.workspaceId,
      table.stockroomProductId,
    ),
    index("StockroomProduct_productId_idx")
      .on(table.productId)
      .where(sql`${table.productId} IS NOT NULL`),
  ],
)
