import { AnthropicPlugin } from "./provider/anthropic.js"
import { DynamicProviderPlugin } from "./provider/dynamic.js"
import { OpenAICompatiblePlugin } from "./provider/openai-compatible.js"
import { OpenAIPlugin } from "./provider/openai.js"
import type { PluginInternal } from "./internal.js"

export const ProviderPlugins: PluginInternal.InternalPlugin[] = [
  AnthropicPlugin,
  OpenAICompatiblePlugin,
  OpenAIPlugin,
  DynamicProviderPlugin,
]
