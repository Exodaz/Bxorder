import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({ insert: vi.fn() }))

vi.unmock("../src/activity-log/service")
vi.mock("@chatbotx.io/database/repositories/activity-log", () => ({
  activityLogRepository: { insert: mocks.insert },
}))

const { activityChanges, activityLogService } = await import(
  "../src/activity-log/service"
)

const entry = {
  workspaceId: "1",
  category: "order" as const,
  action: "orderPlaced" as const,
}
const written = () => mocks.insert.mock.calls[0]?.[0]?.[0]
const storage = globalThis as { __chatbotxAuditStorage?: unknown }
const actingAs = (actor: Record<string, string> | undefined) => {
  storage.__chatbotxAuditStorage = { getStore: () => actor }
}

beforeEach(() => {
  vi.clearAllMocks()
  actingAs(undefined)
})

describe("activityLogService.record", () => {
  test("names the signed-in member", async () => {
    actingAs({ userId: "5" })
    await activityLogService.record(entry)

    expect(written()).toMatchObject({ actorType: "user", actorUserId: "5" })
  })

  test("tells an API token apart from its owner's clicks", async () => {
    actingAs({ userId: "5", source: "api-token:9" })
    await activityLogService.record(entry)

    expect(written()).toMatchObject({ actorType: "api" })
  })

  test("is the system when no request made it", async () => {
    await activityLogService.record(entry)

    expect(written()).toMatchObject({ actorType: "system", actorUserId: null })
  })

  test("never fails the work it describes", async () => {
    mocks.insert.mockRejectedValueOnce(new Error("full"))

    await expect(activityLogService.record(entry)).resolves.toBeUndefined()
  })

  test("fails with the transaction it is part of", async () => {
    mocks.insert.mockRejectedValueOnce(new Error("full"))

    await expect(activityLogService.record(entry, {} as never)).rejects.toThrow(
      "full",
    )
  })
})

describe("activityChanges", () => {
  test("keeps only what differs", () => {
    expect(
      activityChanges({ name: "a", note: null }, { name: "b", note: null }),
    ).toEqual({ name: { before: "a", after: "b" } })
  })

  test("is nothing when nothing differs", () => {
    expect(activityChanges({ name: "a" }, { name: "a" })).toBeNull()
  })
})

describe("activityLogService.recordMessage", () => {
  test("keeps no link, which may open a bill", async () => {
    await activityLogService.recordMessage(
      { id: "9", number: 10_001, workspaceId: "1" },
      { text: "Your bill: https://shop.test/b/secret thanks" },
    )

    expect(written()).toMatchObject({ message: "Your bill: [link] thanks" })
  })
})
