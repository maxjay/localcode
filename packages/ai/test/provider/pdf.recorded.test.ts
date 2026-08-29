import { describe, expect } from "bun:test"
import { Effect } from "effect"
import { LLM, LLMResponse, Message, ToolDefinition, type LanguageModel } from "../../src/index.js"
import { Anthropic, OpenAI } from "../../src/providers.js"
import { LLMClient } from "../../src/route.js"
import { recordedTests } from "../recorded-test.js"

const CODE = "ORCHID-7391"
const PDF =
  "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA1IDAgUiA+PiA+PiAvQ29udGVudHMgNCAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA3NSA+PgpzdHJlYW0KQlQKL0YxIDE4IFRmCjcyIDcyMCBUZAooUERGIGNhc3NldHRlIHZlcmlmaWNhdGlvbiBjb2RlOiBPUkNISUQtNzM5MSkgVGoKRVQKZW5kc3RyZWFtCmVuZG9iago1IDAgb2JqCjw8IC9UeXBlIC9Gb250IC9TdWJ0eXBlIC9UeXBlMSAvQmFzZUZvbnQgL0hlbHZldGljYSA+PgplbmRvYmoKeHJlZgowIDYKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDA5IDAwMDAwIG4gCjAwMDAwMDAwNTggMDAwMDAgbiAKMDAwMDAwMDExNSAwMDAwMCBuIAowMDAwMDAwMjQxIDAwMDAwIG4gCjAwMDAwMDAzNjUgMDAwMDAgbiAKdHJhaWxlcgo8PCAvU2l6ZSA2IC9Sb290IDEgMCBSID4+CnN0YXJ0eHJlZgo0MzUKJSVFT0YK"

const openai = OpenAI.configure({ apiKey: process.env.OPENAI_API_KEY ?? "fixture" })
const anthropic = Anthropic.configure({ apiKey: process.env.ANTHROPIC_API_KEY ?? "fixture" })

const targets: ReadonlyArray<{
  readonly id: string
  readonly name: string
  readonly provider: string
  readonly protocol: string
  readonly requires: string
  readonly filename: string
  readonly maxTokens: number
  readonly model: LanguageModel
}> = [
  {
    id: "openai",
    name: "OpenAI Responses gpt-4o-mini",
    provider: "openai",
    protocol: "openai-responses",
    requires: "OPENAI_API_KEY",
    filename: "verification.pdf",
    maxTokens: 40,
    model: openai.responses("gpt-4o-mini"),
  },
  {
    id: "anthropic",
    name: "Anthropic Haiku 4.5",
    provider: "anthropic",
    protocol: "anthropic-messages",
    requires: "ANTHROPIC_API_KEY",
    filename: "verification.pdf",
    maxTokens: 40,
    model: anthropic.model("claude-haiku-4-5-20251001"),
  },
]

const recorded = recordedTests({ prefix: "pdf", tags: ["pdf"] })
const prompt = "Return only the verification code from the PDF."
const readPdf = ToolDefinition.make({
  name: "read_pdf",
  description: "Read the attached PDF.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
})

const expectCode = (response: LLMResponse) => {
  expect(response.finishReason.normalized).toBe("stop")
  expect(response.text.toUpperCase()).toContain(CODE)
}

describe("PDF recorded", () => {
  for (const target of targets) {
    recorded.effect.with(
      `reads a user PDF with ${target.name}`,
      {
        id: `${target.id}-user-input`,
        provider: target.provider,
        protocol: target.protocol,
        requires: [target.requires],
        tags: ["user-input"],
      },
      Effect.gen(function* () {
        expectCode(
          yield* LLMClient.generate(
            LLM.request({
              id: `recorded_pdf_${target.id}_user_input`,
              model: target.model,
              cache: "none",
              generation: { maxTokens: target.maxTokens, temperature: 0 },
              messages: [
                Message.user([
                  { type: "media", mediaType: "application/pdf", data: PDF, filename: target.filename },
                  { type: "text", text: prompt },
                ]),
              ],
            }),
          ),
        )
      }),
    )

    recorded.effect.with(
      `reads a PDF tool result with ${target.name}`,
      {
        id: `${target.id}-tool-result`,
        provider: target.provider,
        protocol: target.protocol,
        requires: [target.requires],
        tags: ["tool", "tool-result"],
      },
      Effect.gen(function* () {
        expectCode(
          yield* LLMClient.generate(
            LLM.request({
              id: `recorded_pdf_${target.id}_tool_result`,
              model: target.model,
              system: "Read the PDF returned by the tool and follow the user's response format exactly.",
              cache: "none",
              generation: { maxTokens: target.maxTokens, temperature: 0 },
              messages: [
                Message.user(prompt),
                Message.assistant([{ type: "tool-call", id: "call_pdf_1", name: readPdf.name, input: {} }]),
                Message.tool({
                  id: "call_pdf_1",
                  name: readPdf.name,
                  resultType: "content",
                  result: [
                    { type: "text", text: "PDF read successfully" },
                    {
                      type: "file",
                      uri: `data:application/pdf;base64,${PDF}`,
                      mime: "application/pdf",
                      name: target.filename,
                    },
                  ],
                }),
              ],
              tools: [readPdf],
            }),
          ),
        )
      }),
    )
  }
})
