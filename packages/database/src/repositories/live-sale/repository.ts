import {
  and,
  asc,
  type DatabaseClient,
  db,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from "@chatbotx.io/database/client"
import {
  channelPostModel,
  contactModel,
  liveSaleCommentModel,
  liveSaleItemModel,
  liveSaleModel,
  orderItemModel,
  orderModel,
  productModel,
  productVariantModel,
} from "@chatbotx.io/database/schema"

export type LiveSaleValues = Omit<
  typeof liveSaleModel.$inferInsert,
  "id" | "createdAt" | "updatedAt" | "workspaceId"
>
export type LiveSaleItemValues = typeof liveSaleItemModel.$inferInsert
export type LiveSaleCommentValues = typeof liveSaleCommentModel.$inferInsert
export type LiveSaleModel = typeof liveSaleModel.$inferSelect
export type LiveSaleCommentModel = typeof liveSaleCommentModel.$inferSelect

/** A sale's comments the screen reads at once, newest first. */
const COMMENT_LIMIT = 500

type SaleRef = { workspaceId: string; liveSaleId: string }

const ofSale = (ref: SaleRef) =>
  and(
    eq(liveSaleModel.workspaceId, ref.workspaceId),
    eq(liveSaleModel.id, ref.liveSaleId),
  )

const livePostColumns = {
  id: channelPostModel.id,
  channel: channelPostModel.channel,
  contentType: channelPostModel.contentType,
  caption: channelPostModel.caption,
  liveStatus: channelPostModel.liveStatus,
  publishedAt: channelPostModel.publishedAt,
}

/** Broadcasts, and the videos and reels of a Facebook Page. */
const sellablePost = (workspaceId: string) =>
  and(
    eq(channelPostModel.workspaceId, workspaceId),
    or(
      eq(channelPostModel.contentType, "live"),
      and(
        eq(channelPostModel.channel, "messenger"),
        inArray(channelPostModel.contentType, ["video", "reel"]),
      ),
    ),
  )

export const liveSaleRepository = {
  async list(workspaceId: string, tx: DatabaseClient = db) {
    return await tx
      .select()
      .from(liveSaleModel)
      .where(eq(liveSaleModel.workspaceId, workspaceId))
      .orderBy(desc(liveSaleModel.createdAt))
      .limit(100)
  },

  async find(ref: SaleRef, tx: DatabaseClient = db) {
    const [row] = await tx.select().from(liveSaleModel).where(ofSale(ref))
    return row
  },

  async findOpenByPost(
    input: { workspaceId: string; channelPostId: string },
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .select()
      .from(liveSaleModel)
      .where(
        and(
          eq(liveSaleModel.workspaceId, input.workspaceId),
          eq(liveSaleModel.channelPostId, input.channelPostId),
          eq(liveSaleModel.status, "open"),
        ),
      )
    return row
  },

  async insert(
    values: typeof liveSaleModel.$inferInsert,
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx.insert(liveSaleModel).values(values).returning()
    return row
  },

  async update(
    ref: SaleRef,
    values: Partial<LiveSaleValues>,
    tx: DatabaseClient = db,
  ) {
    await tx.update(liveSaleModel).set(values).where(ofSale(ref))
  },

  /** The posts a sale can be tied to: on air first, then newest. */
  async listLivePosts(workspaceId: string, tx: DatabaseClient = db) {
    return await tx
      .select(livePostColumns)
      .from(channelPostModel)
      .where(sellablePost(workspaceId))
      .orderBy(
        sql`${channelPostModel.liveStatus} = 'live' desc nulls last`,
        sql`${channelPostModel.publishedAt} desc nulls last`,
      )
      .limit(60)
  },

  /** One post a sale can be tied to, however old. */
  async findSellablePost(
    input: { workspaceId: string; channelPostId: string },
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .select({
        ...livePostColumns,
        externalPostId: channelPostModel.externalPostId,
        inboxId: channelPostModel.inboxId,
      })
      .from(channelPostModel)
      .where(
        and(
          sellablePost(input.workspaceId),
          eq(channelPostModel.id, input.channelPostId),
        ),
      )
    return row
  },

  /**
   * The active products and enabled variants whose SKU is one of `skus`
   * (lower case). `hasVariants` marks a product that cannot be sold as itself.
   */
  async findBySkus(
    input: { workspaceId: string; skus: string[] },
    tx: DatabaseClient = db,
  ) {
    if (input.skus.length === 0) {
      return []
    }
    const active = and(
      eq(productModel.workspaceId, input.workspaceId),
      eq(productModel.status, "active"),
    )
    const [products, variants] = await Promise.all([
      tx
        .select({
          sku: sql<string>`lower(${productModel.sku})`,
          productId: productModel.id,
          price: productModel.price,
          discount: productModel.discount,
          hasVariants: sql<boolean>`exists (select 1 from ${productVariantModel} where ${productVariantModel.productId} = ${productModel.id} and ${productVariantModel.isEnabled})`,
        })
        .from(productModel)
        .where(
          and(active, inArray(sql`lower(${productModel.sku})`, input.skus)),
        ),
      tx
        .select({
          sku: sql<string>`lower(${productVariantModel.sku})`,
          productId: productModel.id,
          variantId: productVariantModel.id,
          price: productModel.price,
          variantPrice: productVariantModel.price,
          discount: productModel.discount,
        })
        .from(productVariantModel)
        .innerJoin(
          productModel,
          eq(productModel.id, productVariantModel.productId),
        )
        .where(
          and(
            active,
            eq(productVariantModel.isEnabled, true),
            inArray(sql`lower(${productVariantModel.sku})`, input.skus),
          ),
        ),
    ])
    return [
      // A product with variants shares its SKU with none of them for sale.
      ...products.map(({ hasVariants, ...product }) => ({
        ...product,
        variantId: null,
        variantPrice: null,
        sellable: !hasVariants,
      })),
      ...variants.map((variant) => ({ ...variant, sellable: true })),
    ]
  },

  /** A sale's items with what the product says about each now. */
  async listItems(ref: SaleRef, tx: DatabaseClient = db) {
    return await tx
      .select({
        id: liveSaleItemModel.id,
        productId: liveSaleItemModel.productId,
        variantId: liveSaleItemModel.variantId,
        code: liveSaleItemModel.code,
        price: liveSaleItemModel.price,
        name: productModel.name,
        images: productModel.images,
        inventoryPolicy: productModel.inventoryPolicy,
        productQuantity: productModel.inventoryQuantity,
        combination: productVariantModel.combination,
        variantQuantity: productVariantModel.inventoryQuantity,
      })
      .from(liveSaleItemModel)
      .innerJoin(productModel, eq(productModel.id, liveSaleItemModel.productId))
      .leftJoin(
        productVariantModel,
        eq(productVariantModel.id, liveSaleItemModel.variantId),
      )
      .where(
        and(
          eq(liveSaleItemModel.workspaceId, ref.workspaceId),
          eq(liveSaleItemModel.liveSaleId, ref.liveSaleId),
        ),
      )
      .orderBy(asc(liveSaleItemModel.createdAt))
  },

  async updateItem(
    input: SaleRef & { itemId: string; code?: string; price: number },
    tx: DatabaseClient = db,
  ) {
    await tx
      .update(liveSaleItemModel)
      .set({ price: input.price, ...(input.code ? { code: input.code } : {}) })
      .where(
        and(
          eq(liveSaleItemModel.workspaceId, input.workspaceId),
          eq(liveSaleItemModel.liveSaleId, input.liveSaleId),
          eq(liveSaleItemModel.id, input.itemId),
        ),
      )
  },

  /** Which of the platform's comments the sale already holds. */
  async listExternalCommentIds(ref: SaleRef, tx: DatabaseClient = db) {
    const rows = await tx
      .select({ id: liveSaleCommentModel.externalCommentId })
      .from(liveSaleCommentModel)
      .where(
        and(
          eq(liveSaleCommentModel.workspaceId, ref.workspaceId),
          eq(liveSaleCommentModel.liveSaleId, ref.liveSaleId),
        ),
      )
    return new Set(rows.map((row) => row.id))
  },

  async insertItem(values: LiveSaleItemValues, tx: DatabaseClient = db) {
    const [row] = await tx
      .insert(liveSaleItemModel)
      .values(values)
      .onConflictDoNothing()
      .returning()
    return row
  },

  async deleteItem(
    input: SaleRef & { itemId: string },
    tx: DatabaseClient = db,
  ) {
    await tx
      .delete(liveSaleItemModel)
      .where(
        and(
          eq(liveSaleItemModel.workspaceId, input.workspaceId),
          eq(liveSaleItemModel.liveSaleId, input.liveSaleId),
          eq(liveSaleItemModel.id, input.itemId),
        ),
      )
  },

  /** Adds a comment once; a redelivered one returns the stored row. */
  async insertComment(values: LiveSaleCommentValues, tx: DatabaseClient = db) {
    const [row] = await tx
      .insert(liveSaleCommentModel)
      .values(values)
      .onConflictDoNothing()
      .returning()
    if (row) {
      return row
    }
    const [stored] = await tx
      .select()
      .from(liveSaleCommentModel)
      .where(
        and(
          eq(liveSaleCommentModel.liveSaleId, values.liveSaleId),
          eq(liveSaleCommentModel.externalCommentId, values.externalCommentId),
        ),
      )
    return stored
  },

  async findComment(
    input: { workspaceId: string; commentId: string },
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .select()
      .from(liveSaleCommentModel)
      .where(
        and(
          eq(liveSaleCommentModel.workspaceId, input.workspaceId),
          eq(liveSaleCommentModel.id, input.commentId),
        ),
      )
    return row
  },

  /**
   * Changes a comment that has no bill yet; false when it already has one, so
   * one comment never pays for two.
   */
  async updateUnbilledComment(
    input: { workspaceId: string; commentId: string },
    values: Partial<LiveSaleCommentValues>,
    tx: DatabaseClient = db,
  ) {
    const rows = await tx
      .update(liveSaleCommentModel)
      .set(values)
      .where(
        and(
          eq(liveSaleCommentModel.workspaceId, input.workspaceId),
          eq(liveSaleCommentModel.id, input.commentId),
          isNull(liveSaleCommentModel.orderId),
        ),
      )
      .returning({ id: liveSaleCommentModel.id })
    return rows.length > 0
  },

  async setSendError(
    input: { workspaceId: string; commentId: string; sendError: string | null },
    tx: DatabaseClient = db,
  ) {
    await tx
      .update(liveSaleCommentModel)
      .set({ sendError: input.sendError })
      .where(
        and(
          eq(liveSaleCommentModel.workspaceId, input.workspaceId),
          eq(liveSaleCommentModel.id, input.commentId),
        ),
      )
  },

  async listComments(ref: SaleRef, tx: DatabaseClient = db) {
    return await tx
      .select({
        id: liveSaleCommentModel.id,
        text: liveSaleCommentModel.text,
        state: liveSaleCommentModel.state,
        itemId: liveSaleCommentModel.itemId,
        quantity: liveSaleCommentModel.quantity,
        orderId: liveSaleCommentModel.orderId,
        orderNumber: orderModel.number,
        reason: liveSaleCommentModel.reason,
        sendError: liveSaleCommentModel.sendError,
        createdAt: liveSaleCommentModel.messageCreatedAt,
        customerName: contactModel.fullName,
      })
      .from(liveSaleCommentModel)
      .innerJoin(
        contactModel,
        eq(contactModel.id, liveSaleCommentModel.contactId),
      )
      .leftJoin(orderModel, eq(orderModel.id, liveSaleCommentModel.orderId))
      .where(
        and(
          eq(liveSaleCommentModel.workspaceId, ref.workspaceId),
          eq(liveSaleCommentModel.liveSaleId, ref.liveSaleId),
        ),
      )
      .orderBy(desc(liveSaleCommentModel.messageCreatedAt))
      .limit(COMMENT_LIMIT)
  },

  /** The bills the sale made that still stand, each once. */
  async listOrders(
    ref: SaleRef & { contactId?: string },
    tx: DatabaseClient = db,
  ) {
    return await tx
      .selectDistinct({
        id: orderModel.id,
        number: orderModel.number,
        status: orderModel.status,
        paymentStatus: orderModel.paymentStatus,
        total: orderModel.total,
        createdAt: orderModel.createdAt,
      })
      .from(liveSaleCommentModel)
      .innerJoin(orderModel, eq(orderModel.id, liveSaleCommentModel.orderId))
      .where(
        and(
          eq(liveSaleCommentModel.workspaceId, ref.workspaceId),
          eq(liveSaleCommentModel.liveSaleId, ref.liveSaleId),
          ne(orderModel.status, "cancelled"),
          ref.contactId
            ? eq(liveSaleCommentModel.contactId, ref.contactId)
            : undefined,
        ),
      )
      .orderBy(desc(orderModel.createdAt))
  },

  async listOrderItems(orderIds: string[], tx: DatabaseClient = db) {
    if (orderIds.length === 0) {
      return []
    }
    return await tx
      .select({
        orderId: orderItemModel.orderId,
        productId: orderItemModel.productId,
        variantId: orderItemModel.variantId,
        quantity: orderItemModel.quantity,
      })
      .from(orderItemModel)
      .where(inArray(orderItemModel.orderId, orderIds))
  },
}
