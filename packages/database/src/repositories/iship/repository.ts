import {
  and,
  type DatabaseClient,
  db,
  desc,
  eq,
  inArray,
  sql,
} from "../../client"
import {
  type IshipShipmentStatus,
  integrationIshipModel,
  ishipShipmentModel,
} from "../../schema"

type OrderRef = { workspaceId: string; orderId: string }
type IntegrationValues = Omit<
  typeof integrationIshipModel.$inferInsert,
  "workspaceId" | "encryptedAuth" | "id"
>

export const ishipRepository = {
  async findIntegration(workspaceId: string, tx: DatabaseClient = db) {
    const [row] = await tx
      .select()
      .from(integrationIshipModel)
      .where(eq(integrationIshipModel.workspaceId, workspaceId))
      .limit(1)
    return row
  },

  async upsertIntegration(
    input: {
      workspaceId: string
      encryptedAuth: typeof integrationIshipModel.$inferInsert.encryptedAuth
      tokenExpiresAt: Date | null
    },
    tx: DatabaseClient = db,
  ) {
    const { workspaceId, ...values } = input
    await tx.insert(integrationIshipModel).values(input).onConflictDoUpdate({
      target: integrationIshipModel.workspaceId,
      set: values,
    })
  },

  async updateIntegration(
    input: { workspaceId: string; values: IntegrationValues },
    tx: DatabaseClient = db,
  ) {
    await tx
      .update(integrationIshipModel)
      .set(input.values)
      .where(eq(integrationIshipModel.workspaceId, input.workspaceId))
  },

  async deleteIntegration(workspaceId: string, tx: DatabaseClient = db) {
    await tx
      .delete(integrationIshipModel)
      .where(eq(integrationIshipModel.workspaceId, workspaceId))
  },

  /** The order's parcels, newest first; cancelled ones included. */
  async listShipments(input: OrderRef, tx: DatabaseClient = db) {
    return await tx
      .select()
      .from(ishipShipmentModel)
      .where(
        and(
          eq(ishipShipmentModel.workspaceId, input.workspaceId),
          eq(ishipShipmentModel.orderId, input.orderId),
        ),
      )
      .orderBy(desc(ishipShipmentModel.createdAt))
  },

  /** Nothing when the order already has a parcel that is not cancelled. */
  async insertShipment(
    values: typeof ishipShipmentModel.$inferInsert,
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .insert(ishipShipmentModel)
      .values(values)
      .onConflictDoNothing()
      .returning()
    return row
  },

  async updateShipment(
    input: {
      workspaceId: string
      id: string
      values: Partial<typeof ishipShipmentModel.$inferInsert>
    },
    tx: DatabaseClient = db,
  ) {
    await tx
      .update(ishipShipmentModel)
      .set(input.values)
      .where(
        and(
          eq(ishipShipmentModel.workspaceId, input.workspaceId),
          eq(ishipShipmentModel.id, input.id),
        ),
      )
  },

  async deleteShipment(
    input: { workspaceId: string; id: string },
    tx: DatabaseClient = db,
  ) {
    await tx
      .delete(ishipShipmentModel)
      .where(
        and(
          eq(ishipShipmentModel.workspaceId, input.workspaceId),
          eq(ishipShipmentModel.id, input.id),
        ),
      )
  },

  /** The couriers the workspace has booked parcels with. */
  async listUsedCouriers(workspaceId: string, tx: DatabaseClient = db) {
    return await tx
      .selectDistinct({
        code: ishipShipmentModel.courierCode,
        name: ishipShipmentModel.courierName,
      })
      .from(ishipShipmentModel)
      .where(eq(ishipShipmentModel.workspaceId, workspaceId))
  },

  /** Parcels still on their way, the longest unchecked first. */
  async listOpenShipments(
    input: { statuses: IshipShipmentStatus[]; limit: number },
    tx: DatabaseClient = db,
  ) {
    return await tx
      .select({
        workspaceId: ishipShipmentModel.workspaceId,
        orderId: ishipShipmentModel.orderId,
      })
      .from(ishipShipmentModel)
      .where(inArray(ishipShipmentModel.status, input.statuses))
      .orderBy(sql`${ishipShipmentModel.checkedAt} ASC NULLS FIRST`)
      .limit(input.limit)
  },
}
