import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { Provider } from "@opencode-ai/core/provider"

describe("Provider", () => {
  test("loads bundled native provider entrypoints", async () => {
    const packages = [
      "@opencode-ai/ai/providers/anthropic",
      "@opencode-ai/ai/providers/openai",
      "@opencode-ai/ai/providers/openai/chat",
      "@opencode-ai/ai/providers/openai/responses",
      "@opencode-ai/ai/providers/openai-compatible",
    ]

    for (const specifier of packages) {
      const loaded = await Effect.runPromise(Provider.loadPackage(specifier))
      expect(loaded.model).toBeFunction()
    }
  })
})
