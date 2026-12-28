import {
  and,
  type DatabaseClient,
  db,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  notExists,
  or,
  sql,
} from "@chatbotx.io/database/client"
import { orderPaymentCorrectionNotes } from "@chatbotx.io/database/partials"
import {
  integrationStockroomModel,
  orderItemModel,
  orderModel,
  orderPaymentSlipModel,
  orderStatusHistoryModel,
  productModel,
  productVariantModel,
  productVariantOptionModel,
  stockroomProductModel,
} from "@chatbotx.io/database/schema"
import { createId } from "@chatbotx.io/utils"

export type IntegrationStockroomValues = Omit<
  typeof integrationStockroomModel.$inferInsert,
  "id" | "createdAt" | "updatedAt" | "workspaceId"
>

export const stockroomRepository = {
  async findIntegration(workspaceId: string, tx: DatabaseClient = db) {
    return await tx.query.integrationStockroomModel.findFirst({
      where: { workspaceId },
    })
  },

  async listIntegrations(tx: DatabaseClient = db) {
    return await tx
      .select({ workspaceId: integrationStockroomModel.workspaceId })
      .from(integrationStockroomModel)
  },

  async upsertIntegration(
    input: { workspaceId: string; values: IntegrationStockroomValues },
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .insert(integrationStockroomModel)
      .values({
        id: createId(),
        workspaceId: input.workspaceId,
        ...input.values,
      })
      .onConflictDoUpdate({
        target: integrationStockroomModel.workspaceId,
        set: { ...input.values, updatedAt: new Date() },
      })
      .returning()
    return row
  },

  async updateIntegration(
    input: {
      workspaceId: string
      values: Partial<IntegrationStockroomValues>
    },
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .update(integrationStockroomModel)
      .set({ ...input.values, updatedAt: new Date() })
      .where(eq(integrationStockroomModel.workspaceId, input.workspaceId))
      .returning()
    return row
  },

  /**
   * Only the connection goes. Links to products stay, so connecting again
   * updates the same products instead of adding copies; links of deleted
   * products go, so those can be imported again.
   */
  async deleteIntegration(workspaceId: string, tx: DatabaseClient = db) {
    await tx
      .delete(stockroomProductModel)
      .where(
        and(
          eq(stockroomProductModel.workspaceId, workspaceId),
          isNull(stockroomProductModel.productId),
        ),
      )
    await tx
      .delete(integrationStockroomModel)
      .where(eq(integrationStockroomModel.workspaceId, workspaceId))
  },

  async listLinks(workspaceId: string, tx: DatabaseClient = db) {
    return await tx
      .select({
        productId: stockroomProductModel.productId,
        stockroomProductId: stockroomProductModel.stockroomProductId,
      })
      .from(stockroomProductModel)
      .where(eq(stockroomProductModel.workspaceId, workspaceId))
  },

  async isLinkedProduct(
    input: { workspaceId: string; productId: string },
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    const [link] = await tx
      .select({ id: stockroomProductModel.id })
      .from(stockroomProductModel)
      .where(
        and(
          eq(stockroomProductModel.workspaceId, input.workspaceId),
          eq(stockroomProductModel.productId, input.productId),
        ),
      )
      .limit(1)
    return Boolean(link)
  },

  /** Only fills an empty SKU: one typed in the shop stays. */
  async fillProductSku(
    input: { productId: string; sku: string },
    tx: DatabaseClient,
  ) {
    await tx
      .update(productModel)
      .set({ sku: input.sku })
      .where(
        and(eq(productModel.id, input.productId), isNull(productModel.sku)),
      )
  },

  /** A new product starts as a draft: a person decides what goes on sale. */
  async createProduct(
    input: {
      workspaceId: string
      stockroomProductId: string
      name: string
      sku: string | null
      price: number
      currency: string
      options: Array<{ name: string; values: string[]; position: number }>
      variants: Array<{
        sku: string
        combination: Record<string, string>
        price: number
      }>
    },
    tx: DatabaseClient,
  ) {
    const productId = createId()
    await tx.insert(productModel).values({
      id: productId,
      workspaceId: input.workspaceId,
      name: input.name,
      sku: input.sku,
      price: input.price,
      currency: input.currency,
      status: "draft",
      inventoryPolicy: "track",
      inventoryQuantity: 0,
    })
    if (input.options.length > 0) {
      await tx.insert(productVariantOptionModel).values(
        input.options.map((option) => ({
          id: createId(),
          productId,
          ...option,
        })),
      )
    }
    await this.createVariants({ productId, variants: input.variants }, tx)
    await tx.insert(stockroomProductModel).values({
      id: createId(),
      workspaceId: input.workspaceId,
      productId,
      stockroomProductId: input.stockroomProductId,
    })
    return productId
  },

  /**
   * A variant without a price is off, so it cannot be ordered for nothing.
   * `enabled: false` keeps all of them off (added to an existing product).
   */
  async createVariants(
    input: {
      productId: string
      variants: Array<{
        sku: string
        combination: Record<string, string>
        price: number
      }>
      enabled?: boolean
    },
    tx: DatabaseClient,
  ) {
    if (input.variants.length === 0) {
      return
    }
    await tx.insert(productVariantModel).values(
      input.variants.map((variant) => ({
        id: createId(),
        productId: input.productId,
        sku: variant.sku,
        combination: variant.combination,
        price: variant.price,
        isEnabled: (input.enabled ?? true) && variant.price > 0,
        inventoryQuantity: 0,
      })),
    )
  },

  /** Call with the product row locked (`productRepository.lockForStock`). */
  async listVariants(productId: string, tx: DatabaseClient) {
    return await tx
      .select({
        id: productVariantModel.id,
        sku: productVariantModel.sku,
        combination: productVariantModel.combination,
        stockAdjustment: productVariantModel.stockAdjustment,
      })
      .from(productVariantModel)
      .where(eq(productVariantModel.productId, productId))
  },

  /** Adds new option values and leaves what the shop has as it is. */
  async appendOptionValues(
    input: {
      productId: string
      options: Array<{ name: string; values: string[]; position: number }>
    },
    tx: DatabaseClient,
  ) {
    const existing = await tx
      .select()
      .from(productVariantOptionModel)
      .where(eq(productVariantOptionModel.productId, input.productId))
    for (const option of input.options) {
      const current = existing.find((row) => row.name === option.name)
      if (!current) {
        await tx.insert(productVariantOptionModel).values({
          id: createId(),
          productId: input.productId,
          ...option,
        })
        continue
      }
      const values = [...new Set([...current.values, ...option.values])]
      if (values.length > current.values.length) {
        await tx
          .update(productVariantOptionModel)
          .set({ values })
          .where(eq(productVariantOptionModel.id, current.id))
      }
    }
  },

  async setStock(
    input: {
      productId: string
      variants: Array<{ id: string; quantity: number }>
    },
    tx: DatabaseClient,
  ) {
    for (const variant of input.variants) {
      await tx
        .update(productVariantModel)
        .set({ inventoryQuantity: variant.quantity })
        .where(eq(productVariantModel.id, variant.id))
    }
    await tx
      .update(productModel)
      .set({
        inventoryPolicy: "track",
        inventoryQuantity: input.variants.reduce(
          (sum, variant) => sum + variant.quantity,
          0,
        ),
      })
      .where(eq(productModel.id, input.productId))
  },

  /**
   * Units Stockroom still counts as on hand but that are spoken for, by SKU:
   * orders waiting or accepted now, and those sent since `since` (the stock
   * being applied may have been read before they left).
   */
  async committedBySku(
    /** `since` null counts every sent order: the warehouse never heard of it. */
    input: { workspaceId: string; productId: string; since: Date | null },
    tx: DatabaseClient,
  ): Promise<Map<string, number>> {
    const sentSince = tx
      .select({ orderId: orderStatusHistoryModel.orderId })
      .from(orderStatusHistoryModel)
      .innerJoin(orderModel, eq(orderModel.id, orderStatusHistoryModel.orderId))
      .where(
        and(
          eq(orderModel.workspaceId, input.workspaceId),
          // Sent and then cancelled: the units are back.
          ne(orderModel.status, "cancelled"),
          inArray(orderStatusHistoryModel.toStatus, ["shipped", "concluded"]),
          input.since
            ? gte(orderStatusHistoryModel.createdAt, input.since)
            : undefined,
        ),
      )
    const rows = await tx
      .select({
        sku: orderItemModel.sku,
        quantity: sql<number>`coalesce(sum(${orderItemModel.quantity}), 0)::int`,
      })
      .from(orderItemModel)
      .innerJoin(orderModel, eq(orderModel.id, orderItemModel.orderId))
      .where(
        and(
          eq(orderItemModel.workspaceId, input.workspaceId),
          eq(orderItemModel.productId, input.productId),
          isNotNull(orderItemModel.sku),
          or(
            inArray(orderModel.status, ["pending", "accepted"]),
            inArray(orderModel.id, sentSince),
          ),
        ),
      )
      .groupBy(orderItemModel.sku)
    return new Map(rows.map((row) => [row.sku as string, row.quantity]))
  },

  /** The order's units of mirrored products, by SKU. */
  async listOrderSkus(
    input: { workspaceId: string; orderId: string },
    tx: DatabaseClient = db,
  ): Promise<Array<{ sku: string; quantity: number }>> {
    const rows = await tx
      .select({ sku: orderItemModel.sku, quantity: orderItemModel.quantity })
      .from(orderItemModel)
      .innerJoin(
        stockroomProductModel,
        eq(stockroomProductModel.productId, orderItemModel.productId),
      )
      .where(
        and(
          eq(orderItemModel.workspaceId, input.workspaceId),
          eq(orderItemModel.orderId, input.orderId),
        ),
      )
    return rows.flatMap((row) =>
      row.sku ? [{ sku: row.sku, quantity: row.quantity }] : [],
    )
  },

  /** Ready stock and ordered units per status, for the mirrored products. */
  async summary(workspaceId: string, tx: DatabaseClient = db) {
    const linked = tx
      .select({ productId: stockroomProductModel.productId })
      .from(stockroomProductModel)
      .where(eq(stockroomProductModel.workspaceId, workspaceId))
    const [stock] = await tx
      .select({
        ready: sql<number>`coalesce(sum(${productModel.inventoryQuantity}), 0)::int`,
      })
      .from(productModel)
      .where(inArray(productModel.id, linked))
    const byStatus = await tx
      .select({
        status: orderModel.status,
        quantity: sql<number>`coalesce(sum(${orderItemModel.quantity}), 0)::int`,
      })
      .from(orderItemModel)
      .innerJoin(orderModel, eq(orderModel.id, orderItemModel.orderId))
      .where(
        and(
          eq(orderItemModel.workspaceId, workspaceId),
          inArray(orderItemModel.productId, linked),
        ),
      )
      .groupBy(orderModel.status)
    const quantityOf = (status: string) =>
      byStatus.find((row) => row.status === status)?.quantity ?? 0
    return {
      ready: stock?.ready ?? 0,
      reserved: quantityOf("pending"),
      ordered: quantityOf("accepted"),
      sent: quantityOf("shipped") + quantityOf("concluded"),
    }
  },

  /**
   * Unpaid bank-transfer bookings older than `before`, made since `since`:
   * orders from before the connection are never cancelled.
   */
  async listStaleReservations(
    input: { workspaceId: string; since: Date; before: Date; limit: number },
    tx: DatabaseClient = db,
  ) {
    return await tx
      .select({ id: orderModel.id })
      .from(orderModel)
      .where(
        and(
          eq(orderModel.workspaceId, input.workspaceId),
          eq(orderModel.status, "pending"),
          eq(orderModel.paymentMethod, "bankTransfer"),
          eq(orderModel.paymentStatus, "unpaid"),
          gte(orderModel.createdAt, input.since),
          lt(orderModel.createdAt, input.before),
          // A customer who sent a slip is waiting for us, not the reverse.
          notExists(
            tx
              .select({ id: orderPaymentSlipModel.id })
              .from(orderPaymentSlipModel)
              .where(eq(orderPaymentSlipModel.orderId, orderModel.id)),
          ),
          // A member corrected its payment: cancelling it is theirs to do.
          notExists(
            tx
              .select({ id: orderStatusHistoryModel.id })
              .from(orderStatusHistoryModel)
              .where(
                and(
                  eq(orderStatusHistoryModel.orderId, orderModel.id),
                  inArray(
                    orderStatusHistoryModel.note,
                    Object.values(orderPaymentCorrectionNotes),
                  ),
                ),
              ),
          ),
        ),
      )
      .limit(input.limit)
  },
}
