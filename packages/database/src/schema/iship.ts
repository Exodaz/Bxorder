import { sql } from "drizzle-orm"
import {
  index,
  integer,
  jsonb,
  numeric,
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
import { orderModel } from "./order"
import { workspaceModel } from "./workspace"

/**
 * The iShip account a workspace books parcels with, one per workspace.
 *
 * `encryptedAuth` holds `{ accessToken }` encrypted with `iship:{workspaceId}`
 * as AAD. The account's password is exchanged for the token and never stored.
 */
export const integrationIshipModel = pgTable(
  "IntegrationIship",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    encryptedAuth: jsonb().$type<CredentialEncrypted>().notNull(),
    tokenExpiresAt: timestamp(timestampConfig),
    senderName: text(),
    senderPhone: text(),
    senderAddress: text(),
    senderSubdistrict: text(),
    senderDistrict: text(),
    senderProvince: text(),
    senderZip: text(),
    courierCode: text(),
    categoryId: integer().default(99).notNull(),
    weightGrams: integer().default(1000).notNull(),
    widthCm: integer().default(20).notNull(),
    lengthCm: integer().default(30).notNull(),
    heightCm: integer().default(10).notNull(),
  },
  (table) => [
    uniqueIndex("IntegrationIship_workspaceId_key").on(table.workspaceId),
  ],
)

export type IshipShipmentStatus =
  | "creating"
  | "unknown"
  | "created"
  | "shipping"
  | "delivered"
  | "problem"
  | "returned"
  | "cancelled"

/** A parcel booked with iShip for an order. At most one is not cancelled. */
export const ishipShipmentModel = pgTable(
  "IshipShipment",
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
    courierCode: text().notNull(),
    courierName: text().notNull(),
    refCode: text(),
    trackingNumber: text(),
    codAmount: numeric({ precision: 12, scale: 2, mode: "number" }).notNull(),
    status: text().$type<IshipShipmentStatus>().notNull(),
    statusText: text(),
    checkedAt: timestamp(timestampConfig),
    /** When its label was last printed. */
    labelPrintedAt: timestamp(timestampConfig),
  },
  (table) => [
    uniqueIndex("IshipShipment_orderId_active_key")
      .on(table.orderId)
      .where(sql`${table.status} <> 'cancelled'`),
    index("IshipShipment_orderId_idx").on(table.orderId),
    index("IshipShipment_workspaceId_idx").on(table.workspaceId),
    index("IshipShipment_status_checkedAt_idx").on(
      table.status,
      table.checkedAt,
    ),
  ],
)
