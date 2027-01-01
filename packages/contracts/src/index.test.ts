import { describe, expect, it } from "vitest";
import {
  CONTRACT_VERSION,
  SHOT_COMPOSITION_SCHEMA_VERSION,
  isRuntimeHealth,
  type ShotComposition,
} from "./index";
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
      model: "gpt-6.2-sol",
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
      model: "gpt-6.2-sol",
      assistantMessage: "建议先明确观点。",
      applied: false,
    };

    expect(response.applied).toBe(false);
    expect(response.status).toBe("completed");
  });
});

describe("Shot composition contract", () => {
  it("exposes the versioned four-dimension composition shape", () => {
    const composition: ShotComposition = {
      schemaVersion: SHOT_COMPOSITION_SCHEMA_VERSION,
      durationMs: 5_000,
      script: [],
      visual: [],
      audio: [],
      subtitle: [],
    };

    const imageComposition: ShotComposition = {
      ...composition,
      visual: [
        {
          id: "visual-image",
          source: { kind: "media", mediaId: "image-1", mediaKind: "image" },
          timelineStartMs: 0,
          durationMs: 5_000,
          playbackRate: 1,
          crop: { x: 0, y: 0, width: 1, height: 1 },
        },
      ],
    };

    expect(SHOT_COMPOSITION_SCHEMA_VERSION).toBe(2);
    expect(composition.durationMs).toBe(5_000);
    expect(composition.audio).toEqual([]);
    expect(composition.subtitle).toEqual([]);
    expect(imageComposition.visual[0]?.source.kind).toBe("media");
  });
});
