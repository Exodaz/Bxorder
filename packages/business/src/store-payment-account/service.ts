import { db } from "@chatbotx.io/database/client"
import {
  type StorePaymentAccountValues,
  storePaymentAccountRepository,
} from "@chatbotx.io/database/repositories"
import { activityLogService } from "../activity-log/service"
import { BaseService } from "../base.service"
import { ChatbotXException, notFoundException } from "../errors"

const notFound = () => notFoundException("Bank account does not exist.")

/** The bank and the number's last four digits, enough to tell accounts apart. */
export const accountLabel = (account: {
  bankName: string
  accountNumber: string
}) => `${account.bankName} •${account.accountNumber.slice(-4)}`

class StorePaymentAccountService extends BaseService {
  async list(workspaceId: string) {
    return await storePaymentAccountRepository.list(workspaceId)
  }

  /** The first account is the default one, so an order always has a choice. */
  async create(input: StorePaymentAccountValues & { workspaceId: string }) {
    const created = await db.transaction(async (tx) => {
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
    await activityLogService.record({
      workspaceId: input.workspaceId,
      category: "settings",
      action: "bankAccountCreated",
      subject: accountLabel(created),
    })
    return created
  }

  async update(input: {
    workspaceId: string
    id: string
    values: Partial<StorePaymentAccountValues>
  }) {
    const updated = await db.transaction(async (tx) => {
      if (input.values.isDefault) {
        await storePaymentAccountRepository.clearDefault(input.workspaceId, tx)
      }
      const row = await storePaymentAccountRepository.update(input, tx)
      if (!row) {
        throw notFound()
      }
      return row
    })
    await activityLogService.record({
      workspaceId: input.workspaceId,
      category: "settings",
      action: "bankAccountChanged",
      subject: accountLabel(updated),
      changes: Object.fromEntries(
        Object.keys(input.values).map((field) => [field, {}]),
      ),
    })
    return updated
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

  /**
   * The account copied onto a new bank transfer order: the one named, else the
   * default. Money still to come (`required`) must have one to go to.
   */
  async forOrder(input: {
    workspaceId: string
    id: string | null | undefined
    required: boolean
  }) {
    if (input.id) {
      return await this.snapshot({
        workspaceId: input.workspaceId,
        id: input.id,
      })
    }
    const active = (await this.list(input.workspaceId)).filter(
      (account) => account.isActive,
    )
    const account = active.find((row) => row.isDefault) ?? active[0]
    if (account) {
      return await this.snapshot({
        workspaceId: input.workspaceId,
        id: account.id,
      })
    }
    if (input.required) {
      throw new ChatbotXException(
        "Add a bank account on the Payments page first.",
        "orderBankAccountRequired",
        400,
      )
    }
    return null
  }

  async delete(input: { workspaceId: string; id: string }) {
    const account = await storePaymentAccountRepository.find(input)
    if (!(await storePaymentAccountRepository.delete(input))) {
      throw notFound()
    }
    await activityLogService.record({
      workspaceId: input.workspaceId,
      category: "settings",
      action: "bankAccountDeleted",
      subject: account ? accountLabel(account) : null,
    })
  }
}

export const storePaymentAccountService = new StorePaymentAccountService()
