export * as AISDKNative from "./aisdk-native.js"

import { isRecord } from "@opencode-ai/ai/utils/record"

export interface Mapping {
  readonly package: string
  readonly settings: Readonly<Record<string, unknown>>
  readonly headers?: Readonly<Record<string, string>>
  readonly body?: Readonly<Record<string, unknown>>
}

export interface MapInput {
  readonly packageName: string | undefined
  readonly settings: Readonly<Record<string, unknown>>
  readonly modelID: string
  readonly providerID: string
}

export function map(input: MapInput): Mapping | undefined {
  const baseSettings = mapBaseSettings(input.settings)
  switch (input.packageName) {
    case "@ai-sdk/anthropic":
      return {
        package: "@opencode-ai/ai/providers/anthropic",
        settings: {
          ...baseSettings,
          ...mapAPIKey(input.settings),
          ...(typeof input.settings.authToken === "string" ? { authToken: input.settings.authToken } : {}),
          ...mapProviderOptions(input.settings, ["apiKey", "authToken", "baseURL"]),
        },
      }
    case "@ai-sdk/openai":
      return {
        package: "@opencode-ai/ai/providers/openai",
        settings: {
          ...baseSettings,
          ...mapAPIKey(input.settings),
          ...(typeof input.settings.organization === "string" ? { organization: input.settings.organization } : {}),
          ...(typeof input.settings.project === "string" ? { project: input.settings.project } : {}),
          ...(isStringRecord(input.settings.queryParams) ? { queryParams: input.settings.queryParams } : {}),
          ...mapProviderOptions(input.settings, ["apiKey", "baseURL", "organization", "project", "queryParams"]),
        },
      }
    case "@ai-sdk/openai-compatible":
      if (typeof input.settings.baseURL !== "string") return
      return {
        package: "@opencode-ai/ai/providers/openai-compatible",
        settings: {
          ...baseSettings,
          ...mapAPIKey(input.settings),
          provider: input.providerID,
          ...mapProviderOptions(input.settings, ["apiKey", "baseURL"]),
        },
      }
  }
}

function mapProviderOptions(settings: Readonly<Record<string, unknown>>, excluded: ReadonlyArray<string>) {
  const options = Object.fromEntries(Object.entries(settings).filter(([name]) => !excluded.includes(name)))
  if (Object.keys(options).length === 0) return {}
  return { providerOptions: options }
}

function mapBaseSettings(settings: Readonly<Record<string, unknown>>) {
  return {
    ...(typeof settings.baseURL === "string" ? { baseURL: settings.baseURL } : {}),
  }
}

function mapAPIKey(settings: Readonly<Record<string, unknown>>) {
  return typeof settings.apiKey === "string" ? { apiKey: settings.apiKey } : {}
}

function isStringRecord(value: unknown): value is Readonly<Record<string, string>> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === "string")
}
