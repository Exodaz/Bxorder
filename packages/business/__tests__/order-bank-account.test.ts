import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({ list: vi.fn(), find: vi.fn() }))

vi.mock("@chatbotx.io/database/repositories", () => ({
  storePaymentAccountRepository: { list: mocks.list, find: mocks.find },
}))

const { storePaymentAccountService } = await import(
  "../src/store-payment-account/service"
)

const account = {
  id: "7",
  bankName: "Bank",
  accountNumber: "0",
  accountName: "Shop",
  promptPayId: null,
  isActive: true,
  isDefault: true,
}
const ask = (required: boolean, id?: string) =>
  storePaymentAccountService.forOrder({ workspaceId: "1", id, required })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.list.mockResolvedValue([account])
  mocks.find.mockResolvedValue(account)
})

describe("storePaymentAccountService.forOrder", () => {
  test("takes the default account when none is named", async () => {
    await expect(ask(true)).resolves.toMatchObject({ bankName: "Bank" })
  })

  test("refuses money to come with nowhere to go", async () => {
    mocks.list.mockResolvedValue([{ ...account, isActive: false }])

    await expect(ask(true)).rejects.toMatchObject({
      code: "orderBankAccountRequired",
    })
  })

  test("an order already paid needs no account", async () => {
    mocks.list.mockResolvedValue([])

    await expect(ask(false)).resolves.toBeNull()
  })
})
