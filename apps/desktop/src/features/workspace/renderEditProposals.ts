import type { ShotComposition } from "@studio/contracts";
import type { ScriptDocument, ScriptShot } from "../script-studio/model";
import { resolveShotComposition } from "../script-studio/model";

export type ReviewEditField = "script" | "subtitle";

export interface ReviewEditProposal {
  id: string;
  findingId: string;
  shotId: string;
  field: ReviewEditField;
  itemId: string;
  expectedBefore: string;
  proposedAfter: string;
  rationale: string;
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
): ReviewEditProposal | null {
  const normalized = raw.trim().replace(/^\u0060{3}(?:json)?\s*/i, "").replace(/\s*\u0060{3}$/, "");
  let value: unknown;
  try {
    value = JSON.parse(normalized);
  } catch {
    return null;
  }
  if (!isRecord(value) || (value.field !== "script" && value.field !== "subtitle")) return null;
  const field = value.field;
  const itemId = boundedText(value.itemId, 160);
  const expectedBefore = exactText(value.expectedBefore, 2_000);
  const proposedAfter = boundedText(value.proposedAfter, 2_000);
  const rationale = boundedText(value.rationale, 600);
  if (!itemId || !expectedBefore || !proposedAfter || !rationale || expectedBefore === proposedAfter) return null;

  const composition = resolveShotComposition(shot, durationMs);
  const targetExists = field === "script"
    ? composition.script.some((line) => line.id === itemId && line.text === expectedBefore)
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
): ScriptDocument | null {
  let applied = false;
  const segments = document.segments.map((segment) => {
    if (!segment.shots.some((shot) => shot.id === proposal.shotId)) return segment;
    const shots = segment.shots.map((shot) => {
      if (shot.id !== proposal.shotId || applied) return shot;
      const durationMs = Math.max(1, Math.round(segment.durationSeconds * 1_000));
      const composition = resolveShotComposition(shot, durationMs);

      if (proposal.field === "script") {
        const index = composition.script.findIndex(
          (line) => line.id === proposal.itemId && line.text === proposal.expectedBefore,
        );
        if (index < 0) return shot;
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

export function getReviewProposalCurrentValue(
  shot: ScriptShot,
  field: ReviewEditField,
  itemId: string,
  durationMs: number,
): string | null {
  const composition: ShotComposition = resolveShotComposition(shot, durationMs);
  if (field === "script") return composition.script.find((line) => line.id === itemId)?.text ?? null;
  if (itemId === "legacy") return composition.subtitle.length ? null : shot.subtitle;
  return composition.subtitle.find((cue) => cue.id === itemId)?.text ?? null;
}
