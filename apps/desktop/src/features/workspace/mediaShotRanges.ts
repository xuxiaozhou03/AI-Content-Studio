export interface MediaShotRange {
  index: number;
  startMs: number;
  endMs: number;
  durationMs: number;
}

/**
 * Scene-change timestamps mark the beginning of a new shot.
 * Convert them into half-open source ranges [startMs, endMs).
 */
export function buildMediaShotRanges(
  sceneChanges: Array<{ timestampMs: number }> | null | undefined,
  durationMs: number | null | undefined,
  minimumShotDurationMs = 200,
): MediaShotRange[] {
  if (!Number.isFinite(durationMs) || !durationMs || durationMs <= 0) return [];
  if (!Number.isFinite(minimumShotDurationMs) || minimumShotDurationMs < 0) return [];

  const cuts = [...new Set(
    (sceneChanges ?? [])
      .map((scene) => scene.timestampMs)
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > 0 && timestamp < durationMs),
  )].sort((left, right) => left - right);

  const boundaries = [0];
  for (const cut of cuts) {
    const previous = boundaries[boundaries.length - 1]!;
    if (cut - previous >= minimumShotDurationMs && durationMs - cut >= minimumShotDurationMs) {
      boundaries.push(cut);
    }
  }
  boundaries.push(durationMs);

  return boundaries.slice(0, -1).flatMap((startMs, index) => {
    const endMs = boundaries[index + 1]!;
    const rangeDurationMs = endMs - startMs;
    return rangeDurationMs >= minimumShotDurationMs
      ? [{ index: index + 1, startMs, endMs, durationMs: rangeDurationMs }]
      : [];
  });
}


/**
 * Bound automatic multi-modal analysis cost while preserving source-timeline order.
 * Longer ranges are prioritized because they contain more usable temporal evidence.
 */
export function selectLongestMediaShotRanges(
  ranges: MediaShotRange[],
  limit = 8,
): MediaShotRange[] {
  if (!Number.isSafeInteger(limit) || limit <= 0) return [];
  return [...ranges]
    .sort((left, right) => right.durationMs - left.durationMs || left.startMs - right.startMs)
    .slice(0, limit)
    .sort((left, right) => left.startMs - right.startMs);
}
