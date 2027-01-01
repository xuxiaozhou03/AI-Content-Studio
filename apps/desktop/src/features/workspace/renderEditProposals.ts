import type { ScriptDocument, ScriptShot } from "../script-studio/model";
import { resolveShotComposition } from "../script-studio/model";

export type ReviewEditField = "script" | "subtitle" | "visual-source" | "audio-mix";

export interface ReviewEditProposal {
  id: string;
  findingId: string;
  shotId: string;
  field: ReviewEditField;
  itemId: string;
  expectedBefore: string;
  proposedAfter: string;
  rationale: string;
  sourceMediaId?: string;
  sourceMediaName?: string;
  sourceStartMs?: number;
  sourceEndMs?: number;
  audioGainDb?: number;
  audioFadeInMs?: number;
  audioFadeOutMs?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function exactText(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export function parseReviewEditProposal(
  raw: string,
  findingId: string,
  shotId: string,
  shot: ScriptShot,
  durationMs: number,
  availableVideoAssets: Array<{ id: string; name: string; durationMs: number | null }> = [],
): ReviewEditProposal | null {
  const normalized = raw.trim().replace(/^\u0060{3}(?:json)?\s*/i, "").replace(/\s*\u0060{3}$/, "");
  let value: unknown;
  try {
    value = JSON.parse(normalized);
  } catch {
    return null;
  }
  if (!isRecord(value) || (value.field !== "script" && value.field !== "subtitle" && value.field !== "visual-source" && value.field !== "audio-mix")) return null;
  const field = value.field;
  const itemId = boundedText(value.itemId, 160);
  const expectedBefore = exactText(value.expectedBefore, 2_000);
  const proposedAfter = boundedText(value.proposedAfter, 2_000);
  const rationale = boundedText(value.rationale, 600);
  if (!itemId || !expectedBefore || !proposedAfter || !rationale || expectedBefore === proposedAfter) return null;

  const composition = resolveShotComposition(shot, durationMs);
  if (field === "visual-source") {
    const sourceMediaId = boundedText(value.sourceMediaId, 160);
    const sourceStartMs = value.sourceStartMs;
    const sourceEndMs = value.sourceEndMs;
    const targetClip = composition.visual.find((clip) => clip.id === itemId);
    const asset = availableVideoAssets.find((candidate) => candidate.id === sourceMediaId);
    if (
      !targetClip ||
      shot.selectionLocked ||
      !asset ||
      !Number.isFinite(asset.durationMs) ||
      !Number.isSafeInteger(sourceStartMs) ||
      !Number.isSafeInteger(sourceEndMs) ||
      (sourceStartMs as number) < 0 ||
      (sourceEndMs as number) <= (sourceStartMs as number) ||
      (sourceEndMs as number) > (asset.durationMs as number) ||
      (sourceEndMs as number) - (sourceStartMs as number) < targetClip.durationMs * targetClip.playbackRate ||
      expectedBefore !== JSON.stringify(targetClip.source) ||
      (targetClip.source.kind === "media" && targetClip.source.mediaId === sourceMediaId)
    ) return null;
    return {
      id: `review-edit-${findingId}-${shotId}-${itemId}`,
      findingId, shotId, field, itemId, expectedBefore, proposedAfter, rationale,
      sourceMediaId,
      sourceMediaName: asset.name,
      sourceStartMs: sourceStartMs as number,
      sourceEndMs: sourceEndMs as number,
    };
  }

  if (field === "audio-mix") {
    const targetClip = composition.audio.find((clip) => clip.id === itemId);
    const audioGainDb = value.audioGainDb;
    const audioFadeInMs = value.audioFadeInMs;
    const audioFadeOutMs = value.audioFadeOutMs;
    const expectedMix = targetClip ? JSON.stringify({
      gainDb: targetClip.gainDb,
      fadeInMs: targetClip.fadeInMs,
      fadeOutMs: targetClip.fadeOutMs,
    }) : "";
    if (
      !targetClip ||
      (targetClip.kind !== "music" && targetClip.kind !== "ambience" && targetClip.kind !== "sound-effect") ||
      expectedBefore !== expectedMix ||
      !Number.isFinite(audioGainDb) ||
      (audioGainDb as number) < -60 ||
      (audioGainDb as number) > 12 ||
      !Number.isSafeInteger(audioFadeInMs) ||
      !Number.isSafeInteger(audioFadeOutMs) ||
      (audioFadeInMs as number) < 0 ||
      (audioFadeOutMs as number) < 0 ||
      (audioFadeInMs as number) > targetClip.durationMs ||
      (audioFadeOutMs as number) > targetClip.durationMs ||
      (audioGainDb === targetClip.gainDb && audioFadeInMs === targetClip.fadeInMs && audioFadeOutMs === targetClip.fadeOutMs)
    ) return null;
    return {
      id: `review-edit-${findingId}-${shotId}-${itemId}`,
      findingId, shotId, field, itemId, expectedBefore, proposedAfter, rationale,
      audioGainDb: audioGainDb as number,
      audioFadeInMs: audioFadeInMs as number,
      audioFadeOutMs: audioFadeOutMs as number,
    };
  }

  const targetExists = field === "script"
    ? composition.script.some((line) => line.id === itemId && line.text === expectedBefore) &&
      !composition.audio.some((clip) =>
        clip.scriptLineIds?.includes(itemId) && clip.source.kind === "media",
      )
    : itemId === "legacy"
      ? !composition.subtitle.length && shot.subtitle === expectedBefore
      : composition.subtitle.some((cue) => cue.id === itemId && cue.text === expectedBefore);
  if (!targetExists) return null;

  return {
    id: `review-edit-${findingId}-${shotId}-${itemId}`,
    findingId,
    shotId,
    field,
    itemId,
    expectedBefore,
    proposedAfter,
    rationale,
  };
}

/** Apply only after explicit creator confirmation and only if the target still equals expectedBefore. */
export function applyReviewEditProposal(
  document: ScriptDocument,
  proposal: ReviewEditProposal,
  availableVideoAssets: Array<{ id: string; name: string; durationMs: number | null }> = [],
): ScriptDocument | null {
  let applied = false;
  const segments = document.segments.map((segment) => {
    if (!segment.shots.some((shot) => shot.id === proposal.shotId)) return segment;
    const shots = segment.shots.map((shot) => {
      if (shot.id !== proposal.shotId || applied) return shot;
      const durationMs = Math.max(1, Math.round(segment.durationSeconds * 1_000));
      const composition = resolveShotComposition(shot, durationMs);

      if (proposal.field === "visual-source") {
        const index = composition.visual.findIndex(
          (clip) => clip.id === proposal.itemId && JSON.stringify(clip.source) === proposal.expectedBefore,
        );
        const asset = availableVideoAssets.find((item) => item.id === proposal.sourceMediaId);
        if (
          index < 0 ||
          shot.selectionLocked ||
          !asset ||
          !Number.isFinite(asset.durationMs) ||
          !Number.isSafeInteger(proposal.sourceStartMs) ||
          !Number.isSafeInteger(proposal.sourceEndMs) ||
          proposal.sourceStartMs < 0 ||
          proposal.sourceEndMs <= proposal.sourceStartMs ||
          proposal.sourceEndMs > (asset.durationMs as number) ||
          proposal.sourceEndMs - proposal.sourceStartMs < composition.visual[index]!.durationMs * composition.visual[index]!.playbackRate
        ) return shot;
        const visual = composition.visual.map((clip, clipIndex) => clipIndex === index
          ? { ...clip, source: { kind: "media" as const, mediaId: proposal.sourceMediaId!, mediaKind: "video" as const, sourceStartMs: proposal.sourceStartMs, sourceEndMs: proposal.sourceEndMs } }
          : clip);
        applied = true;
        return { ...shot, composition: { ...composition, visual } };
      }

      if (proposal.field === "audio-mix") {
        const index = composition.audio.findIndex((clip) =>
          clip.id === proposal.itemId &&
          JSON.stringify({ gainDb: clip.gainDb, fadeInMs: clip.fadeInMs, fadeOutMs: clip.fadeOutMs }) === proposal.expectedBefore &&
          (clip.kind === "music" || clip.kind === "ambience" || clip.kind === "sound-effect")
        );
        const clip = composition.audio[index];
        if (
          index < 0 || !clip ||
          !Number.isFinite(proposal.audioGainDb) ||
          proposal.audioGainDb! < -60 || proposal.audioGainDb! > 12 ||
          !Number.isSafeInteger(proposal.audioFadeInMs) ||
          !Number.isSafeInteger(proposal.audioFadeOutMs) ||
          proposal.audioFadeInMs! < 0 || proposal.audioFadeOutMs! < 0 ||
          proposal.audioFadeInMs! > clip.durationMs || proposal.audioFadeOutMs! > clip.durationMs
        ) return shot;
        const audio = composition.audio.map((item, clipIndex) => clipIndex === index
          ? { ...item, gainDb: proposal.audioGainDb!, fadeInMs: proposal.audioFadeInMs!, fadeOutMs: proposal.audioFadeOutMs! }
          : item);
        applied = true;
        return { ...shot, composition: { ...composition, audio } };
      }

      if (proposal.field === "script") {
        const index = composition.script.findIndex(
          (line) => line.id === proposal.itemId && line.text === proposal.expectedBefore,
        );
        if (index < 0 || composition.audio.some((clip) =>
          clip.scriptLineIds?.includes(proposal.itemId) && clip.source.kind === "media",
        )) return shot;
        const script = composition.script.map((line, lineIndex) =>
          lineIndex === index ? { ...line, text: proposal.proposedAfter } : line,
        );
        applied = true;
        return {
          ...shot,
          script: script.map((line) => line.text).join("\n"),
          composition: { ...composition, script },
        };
      }

      if (proposal.itemId === "legacy") {
        if (composition.subtitle.length || shot.subtitle !== proposal.expectedBefore) return shot;
        applied = true;
        return { ...shot, subtitle: proposal.proposedAfter };
      }

      const index = composition.subtitle.findIndex(
        (cue) => cue.id === proposal.itemId && cue.text === proposal.expectedBefore,
      );
      if (index < 0) return shot;
      const subtitle = composition.subtitle.map((cue, cueIndex) =>
        cueIndex === index ? { ...cue, text: proposal.proposedAfter } : cue,
      );
      applied = true;
      return {
        ...shot,
        subtitle: subtitle.map((cue) => cue.text).join("\n"),
        composition: { ...composition, subtitle },
      };
    });
    return {
      ...segment,
      narration: shots.map((shot) => shot.script.trim()).filter(Boolean).join("\n"),
      shots,
    };
  });
  return applied ? { ...document, segments } : null;
}
