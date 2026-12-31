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
