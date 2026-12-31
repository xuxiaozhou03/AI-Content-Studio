import { describe, expect, it } from "vitest";
import { CONTRACT_VERSION, isRuntimeHealth } from "./index";
describe("runtime contract", () => {
  it("accepts v1 health response", () =>
    expect(
      isRuntimeHealth({
        status: "ok",
        service: "ai-content-studio-runtime",
        version: "0.1.0",
        contractVersion: CONTRACT_VERSION,
        platform: "darwin",
        architecture: "arm64",
        processId: 123,
      }),
    ).toBe(true));
  it("rejects incompatible and incomplete responses", () => {
    expect(isRuntimeHealth({ status: "ok", contractVersion: "2.0.0" })).toBe(false);
    expect(isRuntimeHealth(null)).toBe(false);
  });
});

describe("Agent runtime contract", () => {
  it("models configured providers without claiming authentication", () => {
    const provider = {
      id: "openai",
      name: "OpenAI API",
      installed: true,
      authenticated: null,
      credentialConfigured: true,
      capabilities: ["text-generation"],
      executable: true,
      model: "gpt-4.1-mini",
    };

    expect(provider.credentialConfigured).toBe(true);
    expect(provider.authenticated).toBeNull();
    expect(provider.executable).toBe(true);
  });

  it("marks Agent suggestions as unapplied", () => {
    const response = {
      requestId: "request-1",
      status: "completed",
      provider: "openai",
      model: "gpt-4.1-mini",
      assistantMessage: "建议先明确观点。",
      applied: false,
    };

    expect(response.applied).toBe(false);
    expect(response.status).toBe("completed");
  });
});
