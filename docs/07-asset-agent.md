# Asset Agent / 素材智能体

> Version: V0.3  
> Status: Product and behavior design; media indexing stack, model choices, and third-party integration require validation.  
> Role: Build a searchable, rights-aware media library and match usable assets to the creative intent of a project.

## 1. Mission

Asset Agent builds an Agent-readable media asset system. Media can be acquired from authorized external sources or imported, but acquisition is only the entry point: each video is progressively transformed into structured, searchable intelligence—asset metadata, shot boundaries, keyframes, transcript segments, visual embeddings, time-coded cues, and Agent-generated semantic annotations. Local-first describes where assets and derived intelligence are stored, indexed, analyzed, and reused.

It is not merely a downloader, file manager, or semantic search box. It connects:
- Asset ingestion and technical metadata.
- Transcription and subtitle indexing.
- Visual indexing and shot segmentation.
- Scene / shot understanding and quality signals.\n- Persistent, versioned Agent-understanding artifacts grounded in specific frames, transcript ranges, and source evidence.
- Rights and provenance records.
- Script-to-shot matching and creator feedback.

The Agent recommends candidate assets and exact time ranges. It must explain why a candidate fits, what its limitations are, and whether its usage rights are known.

## 2. Principles

- External-source-first acquisition with local-first management: media is discovered/downloaded from external sources, then stored or referenced in the local library for indexing and reuse.\n- Authorized and policy-aware acquisition: source availability does not imply permission to download, reuse, or publish.
- Non-destructive: never modify or delete source media during indexing or editing.
- One canonical asset identity: derived files and indexes link back to the source asset.
- Multi-signal retrieval: combine text, transcript, visual embeddings, metadata, Agent annotations, and human tags.\n- Separate machine indexes from Agent interpretation: embeddings, transcript, and shot boundaries are durable machine-derived indexes; natural-language explanations, narrative analysis, and creative judgments are separate versioned artifacts with model/prompt provenance.
- Time-range precision: return useful segments, not just whole files.
- Explainable matching: expose why a shot was selected and what remains uncertain.
- Rights-aware: availability in a folder does not mean permission to publish.
- Model replaceability: store model/version metadata and support re-indexing.
- Human correction: allow creators to fix labels, boundaries, descriptions, and rights data.

## 3. Asset Types and Identity

Supported asset categories:
- Video and audio files.
- Still images and graphics.
- Subtitle and transcript files.
- Project files and timeline exports.
- Creator-provided documents and reference material.
- Derived assets such as proxies, thumbnails, waveforms, keyframes, transcripts, and previews.

### 3.1 Asset identity

Each source asset should have:
- asset_id: stable internal identifier.
- project / library scope.
- original path or managed storage reference.
- filename and file extension.
- file size and content hash where practical.
- media type and MIME type.
- import source and import timestamp.
- technical metadata.
- rights record reference.
- indexing status and index version.
- relationship to derived assets.

Do not use a file path as the only identity. Files can move or be renamed. Use a stable ID and content fingerprint strategy; avoid expensive full hashing as a mandatory synchronous import step for very large files.

### 3.2 Duplicate detection

Use a staged approach:
- Fast metadata candidates: size, duration, dimensions, codec, filename.
- Content fingerprint: cryptographic hash when available.
- Optional perceptual similarity for visually or acoustically similar media.

Distinguish exact duplicates from visually similar exports or alternate encodes. Never merge different assets solely because their names or durations match. Preserve provenance and allow the user to resolve uncertain duplicates.

## 4. Ingestion Pipeline

1. User searches or selects an approved external source / provider, or imports an already downloaded file.
2. Validate source availability, provider/platform rules, user authorization, download URL safety, and file type.
3. Download through a source-specific adapter into a managed local inbox or selected library location; record source URL, provider, retrieval time, and acquisition metadata.
4. Create an asset record and enqueue an indexing job.
5. Probe technical metadata with a media probe tool.
6. Generate optional proxy, thumbnail, waveform, and preview files.
7. Extract embedded subtitles or run ASR when needed.
8. Detect shot boundaries and sample representative frames.
9. Generate visual descriptions, tags, and embeddings using configured models.
10. Store indexes and derived-file references.
11. Mark indexing complete or partial and expose failures for retry.

Ingestion must be asynchronous, cancellable, resumable, and resource-aware. UI should remain responsive while large libraries are indexed.

The default product path is **external acquisition/import → local asset library → machine indexing (metadata, shots, frames, transcript, embeddings) → Agent understanding (semantic descriptions, shot language, story function, highlight candidates) → creator correction → cross-project reuse**.\n\nCaptae is a key reference for this architecture: it combines a local asset library, transcript and visual search, and MCP tools/prompts that expose transcript + keyframes to an Agent. Its current workflow should not be overstated as a permanent full natural-language understanding report for every video; Studio should explicitly persist and version its own Agent-generated understanding artifacts. Manual import remains a supported fallback. Acquisition adapters must not bypass provider terms, access controls, or user approval. A public URL or viewable page is not automatically permission to download or republish its media.

### 4.1 Indexing states

Suggested states:
- discovered
- queued
- probing
- generating_derivatives
- transcribing
- segmenting
- visual_indexing
- ready
- partial
- failed
- paused
- cancelled

Persist checkpoints and progress. On application restart, identify interrupted jobs and offer safe resume or retry.

## 5. Metadata and Derived Assets

### Technical metadata
- Duration and timebase.
- Width, height, frame rate, pixel aspect ratio.
- Video/audio codecs and bitrates.
- Audio channels and sample rate.
- Rotation / orientation.
- Creation metadata where reliable.
- File size and container.

### Derived assets
- Proxy media.
- Thumbnail and contact sheet.
- Audio waveform.
- Extracted audio.
- Keyframes and representative shot frames.
- Transcript and subtitle files.
- Shot boundary list.
- Visual embeddings and optional text embeddings.
- Preview clips.

Derived assets must be reproducible from the source where possible. Store generation tool, version, parameters, and source fingerprint.

## 6. Search and Retrieval

Asset search should combine multiple retrieval channels.

### 6.1 Text and metadata search
Search filenames, tags, notes, transcript text, OCR text where enabled, technical metadata, and creator annotations.

### 6.2 Transcript search
Support:
- Keyword and phrase search.
- Semantic search over transcript segments.
- Speaker labels where available and appropriate.
- Exact time ranges.
- Language and transcription confidence.
- Link back to the source audio/video.

ASR output is a machine-generated hypothesis. Important quotations must be checked against the original audio before being used as exact quotes.

### 6.3 Visual search
Support natural-language queries such as:
- "A person walking through a rainy city at night."
- "Close-up of hands repairing an old machine."
- "Wide aerial view of a coastline."

Visual search may use keyframe embeddings and text-image models. A keyframe match is evidence of visual similarity, not proof that the entire shot contains the described action. Return timestamp and preview so the user can verify.

### 6.4 Hybrid retrieval
Combine:
- Query relevance.
- Transcript match.
- Visual similarity.
- Metadata and tags.
- Shot quality signals.
- Rights suitability.
- Creator feedback.

Keep component scores visible where practical. Do not collapse all retrieval signals into an unexplained universal score.

## 7. Shot Segmentation and Shot Records

A shot is a temporal segment within a source asset. It may be created by automatic cut detection and then corrected by a human.

Each Shot record should include:
- shot_id and asset_id.
- start / end time in a declared timebase.
- boundary confidence and segmentation method.
- representative frame references.
- transcript overlap.
- visual description and tags.
- subject, action, setting, and entities when identifiable.
- shot size / camera movement / composition when inferable.
- mood or atmosphere labels when useful.
- technical quality signals.
- model and prompt versions.
- creator edits and review state.

Avoid claiming a camera movement, identity, or event as fact when the model only inferred it from sparse frames.

## 8. Multi-Dimensional Shot Evaluation

Do not define "great shot" with one fixed score. Evaluate separate dimensions:

| Dimension | What it measures | Notes |
|---|---|---|
| Visual aesthetics | Composition, color, light, visual balance | Subjective and style-dependent |
| Event / highlight | Salient action, event intensity, meaningful change | Depends on genre and story |
| Shot language | Shot size, camera movement, subject relationship, expressive function | Often needs temporal context |
| Technical quality | Blur, shake, exposure, resolution, audio defects | Some defects may be intentional |
| Script fit | Relevance to a specific narration block and story purpose | Context-dependent |
| Rights suitability | Whether usage is permitted for the intended distribution | Must not be inferred from visual content |

Each dimension should return score or category, confidence, evidence / reason, and model version. Support creator-specific weighting by task. A technically imperfect archival clip may be more valuable than a beautiful but irrelevant shot.

The system should distinguish:
- Objective-ish signals (resolution, detected blur, clipping).
- Model inferences (mood, action, camera movement).
- Human judgments (aesthetic preference, narrative fit).

## 9. Script-to-Asset Matching

Input:
- Approved ScriptDocument and ShotRequests.
- Project asset library and allowed external sources.
- Rights and format constraints.
- Creator preferences and previously accepted / rejected matches.

Matching pipeline:
1. Parse the visual function and required facts from each ShotRequest.
2. Generate search terms and alternate formulations.
3. Retrieve candidates from transcript, visual, metadata, and tags.
4. Filter by time range, rights constraints, quality needs, and availability.
5. Rank candidates for this specific script block.
6. Produce a shortlist with preview, source asset, exact in/out points, and reasons.
7. Let creator accept, reject, trim, or request alternatives.
8. Save feedback and approved match references for Editing Agent.

### 9.1 Match explanation

Each candidate should explain:
- Which part of the ShotRequest it satisfies.
- Whether the match is semantic, visual, transcript-based, or human-tagged.
- Exact time range and preview.
- Whether it is documentary evidence or illustrative footage.
- Known mismatch, uncertainty, or quality issue.
- Rights status and any restrictions.

Never present illustrative stock footage as authentic footage of a specific event. For factual or historical claims, evidence visuals require provenance checks.

## 10. Rights and Provenance

A rights record should capture:
- Origin / source URL or import source.
- Rights holder or provider where known.
- License type and version.
- Proof or license document reference.
- Permitted use and distribution scope.
- Commercial-use status.
- Attribution requirements.
- Territory, duration, and other restrictions.
- Expiry / review date.
- User confirmation and unresolved questions.

Suggested statuses:
- creator_owned
- licensed
- public_domain_claimed
- open_license
- restricted
- unknown
- review_required

These are workflow labels, not legal determinations. "Publicly accessible" does not mean public domain. If rights are unknown, surface the warning and do not silently mark the asset safe for publication.

Keep source credibility (research evidence) separate from media usage rights (asset permission).

## 11. Asset Library and User Experience

The Asset workspace should support:
- Grid, list, and timeline-oriented browsing.
- Filters by media type, duration, resolution, date, tags, rights, and project.
- Search across transcripts and visual content.
- Contact sheets and preview playback.
- Shot-level results with timecode.
- Manual tagging, correction, and favorites.
- Bulk import and indexing controls.
- Duplicate review.
- Re-index / pause / resume / cancel.
- Show source and derived-file relationships.
- Explain why a result matched a query.

Cross-project library search should respect project permissions and user-selected scopes.

## 12. Data and Index Architecture

Logical entities:
- Asset: source media identity and metadata.
- DerivedAsset: proxy, thumbnail, waveform, transcript, preview.
- Shot: time-bounded segment.
- Frame: sampled image and timestamp.
- TranscriptSegment: text, time range, speaker metadata when available.
- Embedding: vector, model ID, model version, dimensions, source reference.
- Tag / Annotation: machine or human labels.
- RightsRecord: provenance and usage restrictions.
- AssetMatch: link between script block / ShotRequest and candidate shot.
- IndexJob: state, progress, checkpoints, and errors.

Store vectors with model/version metadata. A model upgrade may require rebuilding indexes; never compare vectors from incompatible embedding spaces as if they were equivalent.

For local-first operation, SQLite plus FTS may be a practical MVP baseline, with vector indexing selected after measuring library size and query performance. Keep the storage interface replaceable.

## 13. Candidate Open-Source Components

Potential components from prior research include:
- Captae: local-first media acquisition, asset management, processing, and AI retrieval. Treat it as a reference or integration candidate, not an assumed dependency.
- FFmpeg / ffprobe: media probing, extraction, proxy generation, and rendering primitives.
- Whisper-family ASR / WhisperX: transcription and alignment candidates.
- SigLIP-family image-text embeddings: keyframe semantic retrieval candidates.
- TransNetV2: shot-boundary detection candidate.
- Highlight-detection and video-moment retrieval research implementations: candidates for event/highlight signals.

These are candidates, not final selections. Before adoption, verify current repository activity, license, model-weight terms, platform support, maintenance, performance, and integration interfaces. In particular, re-check Captae's current code and AGPL-3.0-or-later implications with appropriate legal review before linking or distributing code.

## 14. Performance, Privacy, and Reliability

- Index in background queues with concurrency and CPU/GPU limits.
- Avoid decoding every frame at full resolution when sampling is sufficient.
- Use proxies and cached previews for responsive browsing.
- Allow users to pause expensive model inference.
- Keep local paths and personal media private by default.
- Make cloud processing opt-in and disclose what media leaves the device.
- Provide deletion of derived indexes without deleting originals.
- Validate paths and protect against path traversal and unsafe media parsing.
- Treat filenames, subtitles, embedded metadata, and retrieved descriptions as untrusted input.
- Record tool and model versions for reproducibility.

## 15. Collaboration with Other Agents

### Script Agent
Consumes ShotRequests, visual functions, required subjects/actions, authenticity constraints, and priorities. Asset Agent returns candidate shot references and availability notes.

### Research Agent
Can supply factual entities, dates, locations, and evidence visual requirements. Research evidence and illustrative media must remain distinct.

### Audio Agent
May use asset metadata and transcript timing to identify source audio, speech, music, or sound effects for processing.

### Editing Agent
Receives approved asset IDs, shot IDs, exact in/out points, rights warnings, and preferred order. It must use references rather than copying or relocating originals without authorization.

### Quality Agent
Receives shot and asset metadata to evaluate visual match, technical defects, and rights-review flags.

## 16. MVP Scope

### Included
- One minimal external-source discovery/download adapter for an explicitly approved source category.
- Download inbox / managed local library flow with source URL, provider, retrieval timestamp, and acquisition provenance.
- Manual import of already downloaded local files as a fallback.
- Stable asset IDs and basic duplicate detection.
- Technical metadata extraction.
- Thumbnail, proxy, and preview generation.
- ASR / subtitle indexing for supported languages.
- Basic text and transcript search.
- Keyframe sampling and one replaceable visual embedding pipeline.
- Basic shot segmentation and searchable shot records.
- Basic multi-dimensional shot evaluation: technical quality, visual signals, event/highlight cues, and script relevance, each with confidence/evidence rather than one universal score.
- Shot-level candidate retrieval with timestamps.
- Manual tags and creator corrections.
- Basic rights status and provenance fields.
- ShotRequest-to-asset shortlist workflow.

### Deferred
- Broad multi-platform external-source coverage and continuous crawling; begin with a small, explicitly approved source set.
- Full video-level temporal reasoning.
- Reliable automatic identification of people and complex actions.
- Universal aesthetic scoring.
- Fully automated copyright clearance.
- Large-scale cloud asset indexing and team collaboration.

### Acceptance criteria
- External downloads retain source URL, provider, retrieval time, and acquisition metadata.
- Source files remain unchanged by indexing.
- Assets and derived files have stable relationships.
- Search results include exact time ranges and playable previews.
- Transcript search can locate words with timestamps.
- Visual search reports its limitations and supports human verification.
- Shot quality is multi-dimensional and task-dependent.
- Rights uncertainty remains visible.
- Indexing can pause, resume, retry, and recover after restart.
- Editing Agent can consume approved asset/shot references without chat history.

## 17. Open Questions

- Is the first release limited to local files, or does it include authorized online imports?
- Which external source categories and providers are approved for the first download adapter, and what platform terms / rights checks apply?\n- Which platforms, codecs, and media formats are mandatory for MVP?
- Which vector storage approach performs best on target desktop hardware?
- Which visual embedding and shot-boundary models meet quality and license requirements?
- How should shot segmentation adapt to long-form footage, animation, and archival material?
- What is the right balance between local inference and optional cloud models?
- Which Captae capabilities can be reused without unacceptable license or maintenance coupling?
- How should rights evidence and license expiry be surfaced in the creator workflow?

Keep these decisions open until the media indexing and script-to-shot matching prototype is benchmarked on representative creator libraries.
