// MSW is opt-in per file: only tests that mock upstream HTTP import
// `@chatbotx.io/vitest-config/setup-msw`.
import base from "@chatbotx.io/vitest-config/node"
import { defineConfig, mergeConfig } from "vitest/config"

export default mergeConfig(
  base,
  defineConfig({ test: { setupFiles: ["./vitest.setup.ts"] } }),
)
