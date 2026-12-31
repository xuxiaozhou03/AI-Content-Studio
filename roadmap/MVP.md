# MVP 开发路线图

> Version: V0.3  
> Status: Proposed sequence; target platform, first creator segment, and release scope still require product acceptance.  
> Guiding principle: validate one complete, observable, recoverable creator workflow before expanding Agent autonomy.

## 1. MVP Goal

Validate whether a creator can start from a topic idea, use AI to research and draft a script, acquire media from approved external sources into a local library, index and evaluate shots, produce an advanced automated edit through an OpenCut-first workflow, and review it before export.

The MVP prioritizes a complete video-production loop. Advanced automatic editing is the product target and will be delivered progressively; the first release must establish a reliable end-to-end editing workflow and OpenCut integration path, without claiming to replace every capability of a mature professional editor. It should prove that project context, structured artifacts, downloaded asset references, and creator decisions can flow through one desktop workflow.

## 2. Scope Guardrails

Do not make the first release depend on:
- Fully autonomous multi-Agent conversations.
- A professional-grade nonlinear editor.
- Production dependence on unverified or undocumented OpenCut automation APIs; OpenCut remains the preferred engine direction, but integration depth must follow capability verification.
- Direct reuse of Captae internals before license and integration review.
- Every TTS model, every video platform, or every media format.
- Automatic copyright clearance or legal certification.
- Automated publishing without creator confirmation.

Prefer one target creator segment, one primary operating system if necessary, a small set of media formats, one text-model provider adapter, and one reliable rendering path.

## 3. Phase 0: Product and Technical Validation

### Product validation
- Select the first creator segment and representative video format.
- Confirm the minimum useful workflow and expected output.
- Test the three-column desktop workspace with clickable prototypes.
- Define progressive advanced-editing quality levels, OpenCut integration acceptance tests, and what can be delegated to supported OpenCut workflows.

### Technical validation
- Validate desktop shell, local file permissions, and packaging.
- Prove background task persistence, cancellation, restart recovery, and error reporting.
- Test one model call through Model Gateway.
- Test one approved external media acquisition/download path, local media indexing, and an OpenCut project/automation spike; use FFmpeg for supporting media operations as needed.
- Define initial Project, Asset, Task, AgentRun, and Artifact persistence.
- Review third-party code and model licenses before adoption.

**Exit criteria:** a thin end-to-end prototype can create a project, persist a task, call a model, process a local media file, and render a short preview without losing state.

## 4. Phase 1: Desktop Workspace and Agent Runtime Foundation

### Desktop and project
- Project create / open / rename / archive.
- Three-column workspace: flow navigation, work area, Agent assistant.
- Local project database and file-reference conventions.
- Basic asset import and metadata probing.
- Task center with progress, logs, failure states, and recovery prompts.

### Runtime and safety
- Agent Contract and versioned Artifact envelope.
- WorkflowRun, AgentRun, ToolCall, ApprovalRequest, and Task persistence.
- Model Gateway with one text model adapter.
- Tool Registry with typed input/output schemas.
- Context Builder for project brief and selected artifact references.
- Permission checks, risk levels, approval, cancellation, retry, and execution limits.
- Event-driven UI updates and idempotent task start commands.

**Exit criteria:** a single Agent can run through the Runtime, call an authorized tool, save a structured artifact, survive application restart, and show an inspectable run history.

## 5. Phase 2: Topic, Research, and Script Workflow

- Topic Agent accepts a creator idea and returns several distinct angles with explainable evaluation.
- Research Agent returns a source catalog, claim ledger, evidence references, disputes, and unknowns.
- Script Agent generates an argument map, beat sheet, block-based narration, and ShotRequests.
- TopicBrief, ResearchPack, and ScriptDocument use versioned schemas.
- Creator can edit, approve, reject, lock, compare versions, and rerun individual steps.
- Upstream changes mark dependent artifacts as needing review.

**Exit criteria:** a creator can move from idea to an approved, source-traceable script and visual plan without copying chat history between Agents.

## 6. Phase 3: External Acquisition, Local Asset Indexing, and Matching

- One approved external-source discovery/download adapter; record provider, source URL, retrieval time, and acquisition provenance.
- Download inbox / managed local library and manual import of already downloaded media.
- Validate provider rules, URL safety, source authorization, and rights status before acquisition where possible.
- Local video / audio / image import with stable asset IDs.
- Technical metadata, thumbnails, proxies, and preview generation.
- ASR / subtitle extraction for the first target language.
- Transcript full-text search with timecodes.
- Keyframe sampling and one replaceable visual embedding pipeline.
- Basic shot segmentation and searchable shot records.
- Basic multi-dimensional shot evaluation (technical quality, visual signals, event/highlight cues, and script relevance) with confidence and evidence; do not collapse into one universal score.
- ShotRequest-to-asset matching with preview, time range, reason, and rights status.
- Manual tagging, correction, and match approval.

**Exit criteria:** a creator can acquire approved external media into the local library, index it, and find/approve useful, correctly timed shots for a meaningful portion of script ShotRequests.

## 7. Phase 4: Audio and OpenCut-First Advanced Automatic Editing

### Audio
- Creator recording import and/or one selected TTS provider.
- Block-level audio generation or import.
- Basic pronunciation controls and alignment.
- Music / SFX cue references and basic stem handling.
- Voice and media rights metadata.

### Editing
- Versioned Studio EditingPlan / TimelineDocument with documented timebase and creative-intent references.
- OpenCut-first integration spike and adapter prototype; verify project format, editing APIs, scripting / Headless / MCP support, preview and export path.
- Agent-generated shot order, timing, framing, transitions, narration, music, SFX, and subtitles.
- Progressive automatic-editing capabilities: reliable full-sequence assembly first, then narrative pacing and shot-language decisions, then richer visual/audio treatments.
- FFmpeg / ffprobe for supporting media operations, not as the primary editing experience.
- Section-level preview, creator review, locked regions, version tracking, and render task monitoring.
- Exportable media and retained Studio/OpenCut project data where supported.

**Exit criteria:** approved script, downloaded/approved shots, and audio can produce a complete, playable, editable video version through the verified OpenCut-first path or an explicitly documented fallback. Unsupported features and missing assets are visible rather than silently omitted.

## 8. Phase 5: Quality Review and Delivery

- Pre-render checks for missing references, invalid timeline, and rights warnings.
- Post-render checks for decode, duration, resolution, frame rate, black frames, silence, clipping, and synchronization where feasible.
- Claim-to-source traceability checks.
- Basic shot-to-script and subtitle review.
- Structured QualityReport with severity, confidence, location, and recommended action.
- Creator can accept, reject, or mark findings intentional.
- Recheck affected regions after changes.
- Final export confirmation remains with the creator.

**Exit criteria:** a creator can inspect a complete draft, understand its factual / technical / rights warnings, fix or explicitly override findings, and export a deliverable.

## 9. Cross-Phase Non-Functional Requirements

These requirements apply throughout MVP development:
- Non-destructive handling of original media.
- Versioned schemas and artifacts.
- Traceability from output to input, model, tool, and human edits.
- Background tasks do not block the UI.
- Task states persist across application restart.
- Explicit file and cloud-data permissions.
- API keys and sensitive data are not written to ordinary logs.
- Tool calls have timeouts, limits, and auditable outcomes.
- High-impact actions require approval.
- Backup, restore, and database migration are tested.
- License and usage-rights uncertainty remains visible.

## 10. MVP Success Metrics

Set numeric targets only after baseline testing. Measure:
- Idea-to-approved-script completion rate and elapsed time.
- Research claim traceability and factual correction rate.
- Asset search success / acceptance rate and manual selection time.
- Share of ShotRequests with usable candidate footage.
- Percentage of first-draft timeline segments retained by the creator.
- Time from approved script to playable preview.
- Agent result acceptance, edit, and rejection rates.
- Total creator time to complete a video.
- Repeat usage across subsequent projects.

Do not use views alone as a measure of topic or Agent quality; distribution, packaging, and platform conditions also affect performance.

## 11. Release Gates

Before external release:
- Privacy and local file security review.
- Task persistence, cancellation, and recovery tests.
- Backup / restore and migration tests.
- Model, code, and model-weight license review.
- Voice authorization and media-rights workflow.
- Export stability and media compatibility.
- Clear limitations for automated factual, aesthetic, and rights checks.

## 12. Decisions Required Before Implementation Commitment

- First target operating system.
- First creator segment and video format.
- Local-only versus optional cloud model policy.
- First supported media formats and languages.
- Whether MVP requires a playable render or may initially hand off to an external editor.
- Initial TTS strategy: creator recording, generic TTS, or authorized creator voice.
- Which Captae capabilities, if any, can be reused.
- Which OpenCut release and automation/project integration surface is production-viable.

Keep these decisions explicit. Do not treat candidate technologies or research prototypes as selected dependencies until validated.
