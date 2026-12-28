// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vitest"

/** Every procedure of the log asks who is reading before it reads. */
const source = readFileSync(
  join(import.meta.dirname, "../src/features/activity-log/api/public.ts"),
  "utf8",
)

describe("activity log public API", () => {
  test("each handler checks the caller first", () => {
    const handlers = source.split(".handler(").slice(1)

    expect(handlers.length).toBeGreaterThan(0)
    for (const handler of handlers) {
      expect(handler).toContain("await assertMayRead(context)")
    }
  })
})
