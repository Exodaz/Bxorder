import { db } from "@chatbotx.io/database/client"
import {
  type StorePaymentAccountValues,
  storePaymentAccountRepository,
} from "@chatbotx.io/database/repositories"
import { BaseService } from "../base.service"
import { ChatbotXException, notFoundException } from "../errors"

const notFound = () => notFoundException("Bank account does not exist.")

class StorePaymentAccountService extends BaseService {
  async list(workspaceId: string) {
    return await storePaymentAccountRepository.list(workspaceId)
  }

  /** The first account is the default one, so an order always has a choice. */
  async create(input: StorePaymentAccountValues & { workspaceId: string }) {
    return await db.transaction(async (tx) => {
      const existing = await storePaymentAccountRepository.list(
        input.workspaceId,
        tx,
      )
      const isDefault = input.isDefault || existing.length === 0
      if (isDefault) {
        await storePaymentAccountRepository.clearDefault(input.workspaceId, tx)
      }
      return await storePaymentAccountRepository.create(
        { ...input, isDefault },
        tx,
      )
    })
  }

  async update(input: {
    workspaceId: string
    id: string
    values: Partial<StorePaymentAccountValues>
  }) {
    return await db.transaction(async (tx) => {
      if (input.values.isDefault) {
        await storePaymentAccountRepository.clearDefault(input.workspaceId, tx)
      }
      const row = await storePaymentAccountRepository.update(input, tx)
      if (!row) {
        throw notFound()
      }
      return row
    })
  }

  /** The account a new order asks for, copied onto it. */
  async snapshot(input: { workspaceId: string; id: string }) {
    const account = await storePaymentAccountRepository.find(input)
    if (!account?.isActive) {
      throw new ChatbotXException(
        "That bank account is not available.",
        "orderBillUnavailable",
        400,
      )
    }
    const { bankName, accountNumber, accountName, promptPayId } = account
    return { bankName, accountNumber, accountName, promptPayId }
  }

  async delete(input: { workspaceId: string; id: string }) {
    if (!(await storePaymentAccountRepository.delete(input))) {
      throw notFound()
    }
  }
}

export const storePaymentAccountService = new StorePaymentAccountService()
