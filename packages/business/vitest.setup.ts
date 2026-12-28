import { vi } from "vitest"

// Services note what they did in the store's activity log. Unit tests mock the
// repositories they exercise, not this one; its own tests unmock it.
vi.mock("./src/activity-log/service", () => ({
  activityChanges: vi.fn(() => null),
  activityLogService: {
    record: vi.fn(),
    recordMessage: vi.fn(),
    list: vi.fn(),
    exportCsv: vi.fn(),
  },
}))
