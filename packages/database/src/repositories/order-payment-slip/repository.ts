import { and, asc, type DatabaseClient, db, desc, eq, ne } from "../../client"
import { orderModel, orderPaymentSlipModel } from "../../schema"

type SlipRef = { workspaceId: string; orderId: string }

export const orderPaymentSlipRepository = {
  async list(input: SlipRef, tx: DatabaseClient = db) {
    return await tx
      .select()
      .from(orderPaymentSlipModel)
      .where(
        and(
          eq(orderPaymentSlipModel.workspaceId, input.workspaceId),
          eq(orderPaymentSlipModel.orderId, input.orderId),
        ),
      )
      .orderBy(asc(orderPaymentSlipModel.createdAt))
  },

  /** The conversation's unpaid bank transfer orders, newest first. */
  async listAwaitingTransfer(
    input: { workspaceId: string; conversationId: string },
    tx: DatabaseClient = db,
  ) {
    return await tx
      .select({
        id: orderModel.id,
        number: orderModel.number,
        total: orderModel.total,
        currency: orderModel.currency,
      })
      .from(orderModel)
      .where(
        and(
          eq(orderModel.workspaceId, input.workspaceId),
          eq(orderModel.conversationId, input.conversationId),
          eq(orderModel.paymentMethod, "bankTransfer"),
          eq(orderModel.paymentStatus, "unpaid"),
          ne(orderModel.status, "cancelled"),
        ),
      )
      .orderBy(desc(orderModel.createdAt))
      .limit(10)
  },

  async find(input: SlipRef & { id: string }, tx: DatabaseClient = db) {
    const [slip] = await tx
      .select()
      .from(orderPaymentSlipModel)
      .where(
        and(
          eq(orderPaymentSlipModel.workspaceId, input.workspaceId),
          eq(orderPaymentSlipModel.orderId, input.orderId),
          eq(orderPaymentSlipModel.id, input.id),
        ),
      )
      .limit(1)
    return slip
  },

  /** The order number another slip with this QR belongs to, if any. */
  async findOtherOrderByQr(
    input: SlipRef & { qrData: string },
    tx: DatabaseClient = db,
  ): Promise<number | null> {
    const [row] = await tx
      .select({ number: orderModel.number })
      .from(orderPaymentSlipModel)
      .innerJoin(orderModel, eq(orderModel.id, orderPaymentSlipModel.orderId))
      .where(
        and(
          eq(orderPaymentSlipModel.workspaceId, input.workspaceId),
          eq(orderPaymentSlipModel.qrData, input.qrData),
          ne(orderPaymentSlipModel.orderId, input.orderId),
        ),
      )
      .limit(1)
    return row?.number ?? null
  },

  async create(
    values: typeof orderPaymentSlipModel.$inferInsert,
    tx: DatabaseClient = db,
  ) {
    const [slip] = await tx
      .insert(orderPaymentSlipModel)
      .values(values)
      .returning()
    return slip as typeof orderPaymentSlipModel.$inferSelect
  },

  async delete(input: SlipRef & { id: string }, tx: DatabaseClient = db) {
    await tx
      .delete(orderPaymentSlipModel)
      .where(
        and(
          eq(orderPaymentSlipModel.workspaceId, input.workspaceId),
          eq(orderPaymentSlipModel.orderId, input.orderId),
          eq(orderPaymentSlipModel.id, input.id),
        ),
      )
  },
}
