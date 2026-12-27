import { and, asc, type DatabaseClient, db, eq } from "../../client"
import { cfDraftModel, productModel } from "../../schema"

export const cfDraftRepository = {
  async insert(
    values: (typeof cfDraftModel.$inferInsert)[],
    tx: DatabaseClient = db,
  ) {
    await tx.insert(cfDraftModel).values(values).onConflictDoNothing()
  },

  async listByContact(
    input: { workspaceId: string; contactId: string },
    tx: DatabaseClient = db,
  ) {
    return await tx
      .select({
        id: cfDraftModel.id,
        code: cfDraftModel.code,
        quantity: cfDraftModel.quantity,
        productId: cfDraftModel.productId,
        variantId: cfDraftModel.variantId,
        productName: productModel.name,
        createdAt: cfDraftModel.createdAt,
      })
      .from(cfDraftModel)
      .innerJoin(productModel, eq(productModel.id, cfDraftModel.productId))
      .where(
        and(
          eq(cfDraftModel.workspaceId, input.workspaceId),
          eq(cfDraftModel.contactId, input.contactId),
        ),
      )
      .orderBy(asc(cfDraftModel.createdAt))
      .limit(50)
  },

  async find(
    input: { workspaceId: string; id: string },
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .select()
      .from(cfDraftModel)
      .where(
        and(
          eq(cfDraftModel.workspaceId, input.workspaceId),
          eq(cfDraftModel.id, input.id),
        ),
      )
      .limit(1)
    return row
  },

  async delete(
    input: { workspaceId: string; id: string },
    tx: DatabaseClient = db,
  ) {
    await tx
      .delete(cfDraftModel)
      .where(
        and(
          eq(cfDraftModel.workspaceId, input.workspaceId),
          eq(cfDraftModel.id, input.id),
        ),
      )
  },
}
