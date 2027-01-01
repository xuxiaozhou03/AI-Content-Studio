import { describe, expect, it } from "vitest";
import { buildMediaShotRanges, selectLongestMediaShotRanges } from "./mediaShotRanges";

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


describe("selectLongestMediaShotRanges", () => {
  const ranges = [
    { index: 1, startMs: 0, endMs: 1_000, durationMs: 1_000 },
    { index: 2, startMs: 1_000, endMs: 5_000, durationMs: 4_000 },
    { index: 3, startMs: 5_000, endMs: 7_000, durationMs: 2_000 },
    { index: 4, startMs: 7_000, endMs: 13_000, durationMs: 6_000 },
  ];

  it("selects the longest ranges but returns them in source order", () => {
    expect(selectLongestMediaShotRanges(ranges, 2).map((range) => range.index)).toEqual([2, 4]);
  });

  it("does not mutate the input and rejects invalid limits", () => {
    const original = [...ranges];
    expect(selectLongestMediaShotRanges(ranges, 0)).toEqual([]);
    expect(selectLongestMediaShotRanges(ranges, 1.5)).toEqual([]);
    expect(ranges).toEqual(original);
  });
});
