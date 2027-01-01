import { describe, expect, it } from "vitest";
import { buildMediaShotRanges } from "./mediaShotRanges";

describe("buildMediaShotRanges", () => {
  it("turns scene cuts into half-open shot ranges", () => {
    expect(buildMediaShotRanges(
      [{ timestampMs: 2_000 }, { timestampMs: 5_000 }],
      8_000,
    )).toEqual([
      { index: 1, startMs: 0, endMs: 2_000, durationMs: 2_000 },
      { index: 2, startMs: 2_000, endMs: 5_000, durationMs: 3_000 },
      { index: 3, startMs: 5_000, endMs: 8_000, durationMs: 3_000 },
    ]);
  });

  it("sorts and deduplicates cuts while ignoring invalid boundary cuts", () => {
    expect(buildMediaShotRanges(
      [{ timestampMs: 5_000 }, { timestampMs: 0 }, { timestampMs: 2_000 },
        { timestampMs: 5_000 }, { timestampMs: 9_000 }, { timestampMs: -1 }],
      8_000,
    ).map(({ startMs, endMs }) => [startMs, endMs])).toEqual([
      [0, 2_000], [2_000, 5_000], [5_000, 8_000],
    ]);
  });

  it("drops cuts that would create tiny shot ranges", () => {
    expect(buildMediaShotRanges(
      [{ timestampMs: 80 }, { timestampMs: 1_000 }, { timestampMs: 1_100 }],
      1_500,
      200,
    ).map(({ startMs, endMs }) => [startMs, endMs])).toEqual([
      [0, 1_000], [1_000, 1_500],
    ]);
  });

  it("returns no ranges for unknown duration", () => {
    expect(buildMediaShotRanges([], null)).toEqual([]);
  });
});
