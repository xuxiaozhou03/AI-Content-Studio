# Editing Agent / 剪辑智能体

> Version: V0.3  
> Status: Product and behavior design; timeline interchange format, renderer, and editor integrations require validation.  
> Role: Turn approved script, selected footage, and audio assets into an advanced, editable, reproducible video edit, using OpenCut as the preferred editing-engine direction.

## 1. Mission

Editing Agent translates creative intent into a high-quality edit. It coordinates shot selection, narrative structure, pacing, camera-language continuity, narration, music, sound effects, subtitles, transitions, framing, and visual treatment. The product target is advanced automatic editing—not merely assembling a playable rough cut. OpenCut is the preferred editing-engine direction, subject to capability and integration validation.

It is not an autonomous editor that silently makes irreversible decisions. The Agent is the primary operator of the editing engine. It plans and executes structured edit operations, inspects previews, validates results, and iterates. The creator primarily supplies creative intent, reviews meaningful checkpoints, locks important decisions, and gives feedback; manual timeline manipulation remains available but is not the default workflow.

## 2. Core Principles

- OpenCut-first, adapter-based integration: prioritize OpenCut for the editing experience and automation where its current version supports it; preserve a canonical Studio editing intent/timeline contract so the product is not hard-locked to undocumented or unstable APIs.
- Non-destructive editing: source assets remain unchanged.
- Script traceability: timeline clips link to script blocks and ShotRequests.
- Agent-operated editing: the Agent performs normal timeline operations through typed commands/API; the UI is primarily for visualization, review, approval, and exceptional manual intervention.\n- Human control: creators can lock clips, timing, and transitions.
- Reproducibility: render settings, asset versions, and engine versions are recorded.
- Incremental updates: local changes should not rebuild unaffected sections unnecessarily.
- Graceful degradation: unsupported effects should be flagged, not silently dropped.
- Rights awareness: timeline carries asset rights warnings through to export review.

## 3. Inputs

Required:
- Approved ScriptDocument and its current version.
- Approved AssetMatchSet / shot references with source asset IDs and in/out points.
- Audio assets and alignment data where available.
- Project sequence settings or explicit defaults.
- Creator editing instructions and constraints.

Optional:
- Editing style preferences and reference examples.
- Subtitle document and style configuration.
- Music / SFX cue plan.
- Existing timeline and creator edits.
- Target platform, aspect ratio, frame rate, and export requirements.

If required shot or audio matches are missing, Editing Agent may create placeholders and identify gaps. It must not invent media references.

## 4. Editing Workflow

1. **Resolve inputs**: validate artifact versions, asset references, rights warnings, and sequence settings.
2. **Build narrative map**: map script blocks and narration intervals to timeline sections.
3. **Select shots**: use approved matches; propose alternatives only where allowed.
4. **Set timing**: align shots to narration, action, and intended information density.
5. **Construct tracks**: video, narration, music, SFX, ambience, subtitles, and graphics.
6. **Design transitions**: use cuts and transitions based on narrative function, not decoration.
7. **Check pacing**: inspect shot duration, repetition, dead air, visual coverage, and audio continuity.
8. **Generate timeline**: validate all references, durations, track overlaps, and timebase.
9. **Preview**: render low-resolution / partial previews for review.
10. **Creator review**: edit, lock, reorder, replace, or approve sections.
11. **Render**: create final-quality output through Media Pipeline.
12. **Quality handoff**: submit render and timeline metadata to Quality Agent.

## 5. Timeline Intermediate Representation

The internal timeline is the stable boundary between Agent logic and rendering/editor tools.

### 5.1 Sequence

Sequence fields:
- sequence_id and version.
- width / height and pixel aspect ratio.
- frame rate as rational numerator / denominator.
- timebase and duration.
- audio sample rate and channel layout.
- color space / transfer characteristics where supported.
- background / fill settings.
- target output profile.

Use rational frame rates (e.g. numerator / denominator), not floating-point approximations. Store edit positions in a canonical timebase and define conversion rules for frame boundaries.

### 5.2 Tracks

Track fields:
- track_id and type (video, dialogue, music, SFX, ambience, subtitle, graphics).
- order / compositing layer.
- mute / solo / visibility.
- gain and pan where relevant.
- track-level effects.
- locked state and creator ownership.

### 5.3 Clips

A clip should contain:
- clip_id and track_id.
- source asset / derived asset reference.
- source in / out points.
- timeline start / end or duration.
- playback speed and time remapping where supported.
- transform: position, scale, crop, rotation, opacity.
- audio gain / pan / fade where relevant.
- effect references.
- linked script block, ShotRequest, and approved match IDs.
- provenance and rights references.
- creator lock and review state.

### 5.4 Transitions and effects

Represent transitions and effects as typed, versioned operations with parameters and capability requirements. Examples:
- cut, dissolve, fade.
- crop, scale, position, opacity.
- volume automation and audio fades.
- subtitle burn-in and simple graphics.
- supported color adjustments.

Unknown effects must remain visible as unsupported nodes or warnings. Do not silently approximate an effect if the result materially changes the intended look.

## 6. Timing and Synchronization

The timeline must coordinate:
- Narration block and word / phrase alignment.
- Shot duration and action timing.
- Music and SFX cue positions.
- Subtitle timing.
- Transition duration.
- Frame-rate and audio sample-rate conversion.

Rules:
- Preserve source in/out boundaries and avoid negative or out-of-range values.
- Handle variable-frame-rate source media explicitly.
- Use a declared timebase for all stored positions.
- Avoid cumulative floating-point drift.
- Maintain sync through proxy generation and render.
- Flag gaps, overlaps, and unintended silence.
- Allow intentional J-cuts / L-cuts and audio overlap where configured.

Narration alignment is a guide, not an absolute editing law. A shot may lead or trail speech when it improves comprehension or rhythm.

## 7. Pacing and Visual Rhythm

Editing Agent should evaluate pacing in context rather than apply a fixed shot length.

Signals may include:
- Narration density and sentence boundaries.
- Shot changes and visual information changes.
- Motion / action peaks.
- Emotional intensity and narrative beat boundaries.
- Repeated or near-duplicate visuals.
- Long static sections and unsupported narration.
- Music rhythm, where relevant and rights-cleared.

The Agent may suggest:
- Shorter cuts for dense sequences or rapid comparisons.
- Longer holds for complex information, emotional moments, or visual comprehension.
- Insert shots and cutaways to clarify narration.
- Reduced visual changes when the viewer needs time to read a chart or subtitle.

Do not optimize for rapid cuts by default. The purpose is clear, compelling storytelling, not maximum cut frequency.

## 8. Subtitle and Graphics Integration

Subtitles should be generated from approved narration and aligned audio, then stored as editable timed text.

Support:
- SRT / WebVTT import and export where appropriate.
- Word / phrase timing when available.
- Speaker labels when needed.
- Style presets, safe margins, and line-length constraints.
- Creator correction and review.
- Separate subtitle track and optional burn-in render.

Graphics may include:
- Titles and lower thirds.
- Charts, maps, labels, callouts, and source notes.
- Simple explanatory diagrams.
- Image overlays and annotations.

Any factual graphic must retain its source or claim references. Avoid making a chart look more precise than the underlying data supports.

## 9. EditingPlan and TimelineDocument

Editing Agent may first produce an EditingPlan describing proposed sections, then generate a versioned TimelineDocument.

Conceptual TimelineDocument:

~~~json
{
  "timeline_id": "timeline_xxx",
  "project_id": "project_xxx",
  "version": 1,
  "sequence": {
    "width": 1920,
    "height": 1080,
    "frame_rate": {"num": 30, "den": 1},
    "timebase": {"num": 1, "den": 30},
    "audio_sample_rate": 48000
  },
  "tracks": [],
  "clips": [],
  "transitions": [],
  "effects": [],
  "script_ref": "script_xxx",
  "asset_match_refs": [],
  "audio_refs": [],
  "render_profile_ref": null,
  "schema_version": "1.0"
}
~~~

This is a conceptual contract. A production schema must define units, rounding, overlap semantics, source-media interpretation, and supported effects precisely.

## 10. Preview and Rendering Pipeline

Separate timeline construction from rendering.

Logical stages:
- Timeline validation.
- Media availability and rights-warning check.
- Proxy / source resolution.
- Decode and transform.
- Composite video tracks.
- Mix audio tracks.
- Render subtitles and graphics.
- Encode output.
- Generate thumbnails and review metadata.
- Run post-render validation.

FFmpeg is a candidate rendering foundation, not an assumed complete editor. Complex transitions, text layout, color management, and platform-specific behavior need prototype validation.

Render jobs must be asynchronous, cancellable, resumable where technically possible, and resource-limited. Record command parameters and tool version for reproducibility.

## 11. OpenCut-First Engine Strategy

OpenCut is the preferred editing-engine and editing-workspace direction. Studio's Editing Agent should operate it programmatically; the creator should not need to manually perform routine editing operations. Integration should be prioritized, but its actual implementation depth must follow verified capabilities of the selected release.

### 11.1 Integration priorities

1. Verify the current repository, release maturity, supported platforms, project format, and license.
2. Verify whether project creation, timeline manipulation, media relinking, preview, rendering, scripting, Headless mode, MCP, and plugin interfaces are actually implemented and stable.
3. Build an OpenCut Agent Control Adapter that exposes safe, typed, observable operations to Studio's Editing Agent and translates its versioned EditingPlan / TimelineDocument into supported OpenCut project structures or APIs.
4. Support an Agent edit loop: Agent plan → validate → execute typed editor operations → preview/render → inspect and quality-check → revise → commit version. Preserve creator locks and any explicit manual edits; the user should not be required to perform routine clip placement, trimming, captioning, or audio arrangement.
5. Keep FFmpeg / ffprobe available for media probing, proxies, transcodes, extraction, and fallback rendering tasks; they are supporting media primitives, not the primary editing product experience.

### 11.2 Capability fallback

Do not assume roadmap items or planned APIs are already available. If a required OpenCut automation capability is missing, use the safest supported project-file integration or interchange path; otherwise provide a clear manual handoff. Do not reverse-engineer undocumented formats as a production dependency without an explicit risk decision.

### 11.3 Architectural boundary

Studio retains ownership of creative intent, script/shot/audio references, rights metadata, workflow state, and version history. OpenCut owns the supported editing-engine functions and editor state. Studio's Agent owns the editing decisions and invokes those functions through the adapter; the human-facing editor is the review and intervention surface. The adapter maps between them and records compatibility/version information. This keeps the product OpenCut-first without making every Agent or domain object depend directly on OpenCut internals.

## 12. Creator Editing Experience

The Editing workspace should support:
- Timeline preview and playback.
- Track visibility, mute, solo, and lock.
- Clip trim, move, replace, and reorder.
- Basic transitions and transforms.
- Script-block to timeline navigation.
- Shot alternatives and match reasons.
- Audio waveform and subtitle display.
- Section-level preview rendering.
- Version comparison and rollback.
- Locked regions that Agent regeneration cannot change.
- Clear warnings for missing media, unsupported effects, and rights uncertainty.

Agent-generated edits, creator-approved decisions, and explicit manual overrides should be distinguishable. The default path is Agent execution with human review—not manual editing with occasional AI assistance.

## 13. Versioning and Change Impact

Every meaningful timeline revision creates a new version or recoverable edit history.

When upstream inputs change:
- Script text changes may affect narration timing and subtitle alignment.
- ShotRequest changes may invalidate selected shots.
- Asset replacement may affect clip source and rights metadata.
- Audio regeneration may affect sync and mix.
- Sequence setting changes may require a full re-render.

Mark affected clips or regions stale, preserve creator edits, and propose the smallest safe update. Never silently overwrite locked or manually edited sections.

## 14. Quality Gates Before Export

Before final export:
- All media references resolve.
- No unintended black frames or missing clips.
- No accidental gaps or overlaps.
- Audio and video remain synchronized.
- Subtitles fit safe areas and match approved narration.
- Aspect ratio, frame rate, resolution, and codec match export settings.
- Rights warnings are surfaced.
- Unsupported effects are disclosed.
- Render completes and output can be decoded.

Quality Agent performs the independent final review; Editing Agent's self-check is not a substitute.

## 15. MVP Scope

### Included
- Versioned EditingPlan and Studio timeline/creative-intent contract.
- OpenCut integration spike and Agent Control Adapter prototype as the preferred editing-engine path.
- Basic multi-track sequence: video, narration, music, SFX, subtitles.
- Agent-generated shot order, clip timing, framing, transitions, and audio arrangement.
- Script block, ShotRequest, asset, and rights reference links.
- Agent-operated preview/iteration, creator review, locked regions, undo/redo, and version history through verified OpenCut capabilities or a documented fallback.
- FFmpeg / ffprobe for supporting media processing where needed.
- Export to a common video format and retain source project data.

### Deferred / Progressive Capability
- Matching every feature of a mature professional nonlinear editor.
- Advanced motion graphics, compositing, complex keyframe animation, and speed ramps until validated.
- Fully autonomous aesthetic judgment without creator review.
- Universal interchange with every professional editor.

Advanced automatic editing is the accepted product target. It should be delivered progressively: first reliable end-to-end automated edits, then stronger narrative pacing and shot-language decisions, then richer visual/audio treatments and deeper automation.

### Acceptance criteria
- OpenCut is the preferred engine direction, and the adapter can detect/report the selected version's supported capabilities.
- Timeline positions use a documented timebase.
- Every clip links to a valid source and optional script block.
- Missing or unsupported media/effects are surfaced.
- Creator-locked clips are preserved.
- Preview and final render are reproducible from recorded settings.
- The Agent can produce a complete, reviewable edit rather than only a sequence of unrelated clips.
- OpenCut integration limitations and fallback behavior are explicit; unsupported automation is never represented as available.
- Quality Agent can inspect the timeline and rendered output.

## 16. Open Questions

- Should the canonical timeline use frame-based ticks, rational time, or a hybrid representation?
- Which interchange formats should be supported in MVP?
- How should variable-frame-rate media be normalized?
- Is FFmpeg sufficient for the first renderer, or is a dedicated compositing layer needed?
- Which editor should be the first manual-refinement target?
- What level of timeline editing must be built into Studio versus delegated to an external editor?
- How should render caching and partial re-rendering work?

Keep these decisions open until a prototype can round-trip representative timelines and render them reliably.
