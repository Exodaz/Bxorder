import { sql } from "drizzle-orm"
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import type {
  LiveCommentState,
  LiveSalePaymentMethod,
  LiveSaleStatus,
} from "../partials/live-sale"
import {
  bigintAsString,
  money,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { channelPostModel } from "./channel-post"
import { contactModel } from "./contact"
import { orderModel } from "./order"
import { productModel } from "./product"
import { productVariantModel } from "./product-variant"
import { workspaceModel } from "./workspace"

const cascade = { onDelete: "cascade", onUpdate: "cascade" } as const
const setNull = { onDelete: "set null", onUpdate: "cascade" } as const

/** One selling session on a live broadcast. */
export const liveSaleModel = pgTable(
  "LiveSale",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, cascade),
    /** The broadcast; null while the sale is prepared before going live. */
    channelPostId: bigintAsString().references(
      () => channelPostModel.id,
      setNull,
    ),
    title: text().notNull(),
    status: text().$type<LiveSaleStatus>().notNull().default("open"),
    autoCapture: boolean().notNull().default(true),
    /** Every product's own SKU is a code, beside the items put on the sale. */
    useSkuCodes: boolean().notNull().default(false),
    paymentMethod: text().$type<LiveSalePaymentMethod>().notNull(),
    /** A `StorePaymentAccount`; copied onto each bill when it is made. */
    paymentAccountId: bigintAsString(),
    shippingTotal: money().notNull().default(0),
    closedAt: timestamp(timestampConfig),
  },
  (table) => [
    uniqueIndex("LiveSale_open_post_key")
      .on(table.channelPostId)
      .where(sql`${table.status} = 'open'`),
    index("LiveSale_workspaceId_idx").on(table.workspaceId),
    index("LiveSale_channelPostId_idx").on(table.channelPostId),
  ],
)

/** A product on sale in one session, under the code customers type. */
export const liveSaleItemModel = pgTable(
  "LiveSaleItem",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, cascade),
    liveSaleId: bigintAsString()
      .notNull()
      .references(() => liveSaleModel.id, cascade),
    productId: bigintAsString()
      .notNull()
      .references(() => productModel.id, cascade),
    variantId: bigintAsString().references(
      () => productVariantModel.id,
      cascade,
    ),
    /** Lower case, as it is matched. */
    code: text().notNull(),
    price: money().notNull(),
  },
  (table) => [
    uniqueIndex("LiveSaleItem_sale_code_key").on(table.liveSaleId, table.code),
    index("LiveSaleItem_workspaceId_idx").on(table.workspaceId),
    index("LiveSaleItem_productId_idx").on(table.productId),
    index("LiveSaleItem_variantId_idx").on(table.variantId),
  ],
)

/** A customer's comment during a sale, and the bill it became. */
export const liveSaleCommentModel = pgTable(
  "LiveSaleComment",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, cascade),
    liveSaleId: bigintAsString()
      .notNull()
      .references(() => liveSaleModel.id, cascade),
    /** The platform's comment id: a redelivered comment adds nothing. */
    externalCommentId: text().notNull(),
    /** With `messageCreatedAt`, what a private reply answers. */
    messageId: bigintAsString().notNull(),
    messageCreatedAt: timestamp(timestampConfig).notNull(),
    conversationId: bigintAsString().notNull(),
    contactId: bigintAsString()
      .notNull()
      .references(() => contactModel.id, cascade),
    contactInboxId: bigintAsString().notNull(),
    inboxId: bigintAsString().notNull(),
    text: text().notNull(),
    state: text().$type<LiveCommentState>().notNull().default("new"),
    itemId: bigintAsString().references(() => liveSaleItemModel.id, setNull),
    quantity: integer(),
    orderId: bigintAsString().references(() => orderModel.id, setNull),
    /** Why it is a draft: an order error code. */
    reason: text(),
    /** Why the bill did not reach the customer. */
    sendError: text(),
  },
  (table) => [
    uniqueIndex("LiveSaleComment_sale_comment_key").on(
      table.liveSaleId,
      table.externalCommentId,
    ),
    index("LiveSaleComment_sale_createdAt_idx").on(
      table.liveSaleId,
      table.createdAt,
    ),
    index("LiveSaleComment_workspaceId_idx").on(table.workspaceId),
    index("LiveSaleComment_contactId_idx").on(table.contactId),
    index("LiveSaleComment_itemId_idx").on(table.itemId),
    index("LiveSaleComment_orderId_idx").on(table.orderId),
  ],
)
