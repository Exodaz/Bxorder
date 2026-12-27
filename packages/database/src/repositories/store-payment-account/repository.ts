import {
  and,
  asc,
  type DatabaseClient,
  db,
  eq,
} from "@chatbotx.io/database/client"
import { storePaymentAccountModel } from "@chatbotx.io/database/schema"
import { createId } from "@chatbotx.io/utils"

export type StorePaymentAccountValues = {
  bankName: string
  accountNumber: string
  accountName: string
  promptPayId?: string | null
  isActive?: boolean
  isDefault?: boolean
}

const owned = (input: { workspaceId: string; id: string }) =>
  and(
    eq(storePaymentAccountModel.workspaceId, input.workspaceId),
    eq(storePaymentAccountModel.id, input.id),
  )

export const storePaymentAccountRepository = {
  async list(workspaceId: string, tx: DatabaseClient = db) {
    return await tx
      .select()
      .from(storePaymentAccountModel)
      .where(eq(storePaymentAccountModel.workspaceId, workspaceId))
      .orderBy(asc(storePaymentAccountModel.createdAt))
  },

  async find(
    input: { workspaceId: string; id: string },
    tx: DatabaseClient = db,
  ) {
    const [row] = await tx
      .select()
      .from(storePaymentAccountModel)
      .where(owned(input))
      .limit(1)
    return row
  },

  async clearDefault(workspaceId: string, tx: DatabaseClient) {
    await tx
      .update(storePaymentAccountModel)
      .set({ isDefault: false })
      .where(eq(storePaymentAccountModel.workspaceId, workspaceId))
  },

  async create(
    input: StorePaymentAccountValues & { workspaceId: string },
    tx: DatabaseClient,
  ) {
    const [row] = await tx
      .insert(storePaymentAccountModel)
      .values({ id: createId(), ...input })
      .returning()
    return row
  },

  async update(
    input: {
      workspaceId: string
      id: string
      values: Partial<StorePaymentAccountValues>
    },
    tx: DatabaseClient,
  ) {
    const [row] = await tx
      .update(storePaymentAccountModel)
      .set(input.values)
      .where(owned(input))
      .returning()
    return row
  },

  async delete(
    input: { workspaceId: string; id: string },
    tx: DatabaseClient = db,
  ) {
    const rows = await tx
      .delete(storePaymentAccountModel)
      .where(owned(input))
      .returning({ id: storePaymentAccountModel.id })
    return rows.length > 0
  },
}
