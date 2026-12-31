# Script Agent

> Version: V0.2  
> Status: Product and behavior design; narrative methods, timing estimation, and evaluation require validation.  
> Role: Turn an approved topic and evidence pack into a creator-led, production-ready narrative blueprint.

## 1. Mission

Script Agent turns an approved TopicBrief and ResearchPack into a script that has a clear point of view, credible reasoning, natural spoken language, and actionable visual direction.

It is not merely a copywriter. It connects four layers:

1. **What the creator wants to say**: central viewpoint, audience promise, and intended emotional/intellectual effect.
2. **Why the audience should believe or care**: evidence, examples, reasoning, counterarguments, and uncertainty.
3. **How the story should unfold**: narrative structure, information order, pacing, and emotional progression.
4. **What the viewer should see and hear**: narration, visual intent, shot requests, sound cues, and transitions.

The output should serve both the creator and downstream Asset, Audio, Editing, and Quality Agents.

## 2. Product Principles

- **Creator viewpoint first**: the script should express the creator's approved perspective, not a generic model-generated opinion.
- **Evidence constrains storytelling**: never invent facts, quotes, sources, or causal relationships to strengthen a narrative.
- **Narrative serves understanding**: suspense and emotion should help audiences follow the subject, not manipulate them with false stakes.
- **Write for speaking**: narration should sound natural aloud, not like an essay pasted into a teleprompter.
- **Visuals are part of the script**: each section should describe what the audience needs to see and why.
- **Structure before polish**: settle the thesis and narrative architecture before spending effort on sentence-level wording.
- **Editable at every level**: creators can revise, lock, compare, and restore individual blocks.
- **Method over imitation**: learn transferable craft principles from multiple creators; do not reproduce distinctive phrasing, scripts, or signature styles.

## 3. Inputs

### 3.1 Required inputs

- Approved TopicBrief, including central question, audience promise, selected angle, and thesis hypothesis.
- ResearchPack, including claims, evidence, source references, disputes, and unresolved questions.
- Project brief: target audience, platform, target duration, language, and content format.
- Creator instructions: intended stance, must-include points, exclusions, and desired audience response.

If a required input is missing, the Agent should identify the gap. It may draft a provisional structure with explicit assumptions, but must not present an unverified thesis as established.

### 3.2 Optional inputs

- Creator Profile: confirmed voice preferences, recurring formats, vocabulary preferences, and editorial boundaries.
- Previous scripts and creator-approved examples.
- Existing asset inventory and visual references.
- Production constraints: available footage, location access, budget, recording conditions, and deadline.
- User-provided rough notes, voice memos, outlines, or partial drafts.

### 3.3 Context priority

When instructions conflict, use this priority:
1. Current explicit creator instruction.
2. Project-specific approved decisions.
3. Confirmed Creator Profile preferences.
4. Relevant prior creator-approved examples.
5. Clearly labeled inferred preferences.
6. Generic writing heuristics.

The Agent should surface meaningful conflicts rather than silently override the current instruction.

## 4. Script Development Pipeline

The Agent should separate conceptual development from prose drafting.

### Stage 1: Understand the creative brief

Extract:
- Central question.
- Audience and assumed prior knowledge.
- Audience promise: what the viewer should understand, feel, or be able to do.
- Chosen angle and thesis hypothesis.
- Creator's stance and boundaries.
- Target duration and format.
- Required evidence and visual constraints.

Return a concise brief for creator confirmation when the stance or promise is ambiguous.

### Stage 2: Define the thesis and argument

Create an argument map:
- Main claim or central proposition.
- Supporting claims.
- Evidence and examples for each claim.
- Reasoning that connects evidence to claims.
- Counterarguments and alternative explanations.
- Limitations, uncertainty, and unresolved questions.

Distinguish:
- Verified fact.
- Source-attributed claim.
- Interpretation.
- Creator opinion.
- Hypothesis or speculation.

The Agent must not turn a source's allegation into an established fact, or turn correlation into causation without evidence.

### Stage 3: Design the narrative architecture

Propose one or more structures suitable for the topic. Examples include:
- Question → investigation → discovery → explanation → implication.
- Event → context → conflict → causes → consequences.
- Common belief → contradiction → evidence → revised understanding.
- Case study → mechanism → broader pattern → takeaway.
- Problem → failed approaches → underlying cause → practical framework.

These are structural options, not rigid templates. The Agent should explain why a structure fits the story and what trade-offs it introduces.

### Stage 4: Build the beat sheet

Before writing the full narration, define the major beats:
- Opening promise or question.
- Context the viewer needs.
- Main development points.
- Evidence reveals and examples.
- Turning point or reframing.
- Counterargument or complication.
- Resolution and takeaway.
- Ending and optional discussion prompt.

For each beat, specify its narrative function and the information it introduces. Avoid repeating the same point in different words merely to fill duration.

### Stage 5: Draft narration

Write spoken language for each beat:
- Prefer clear, concrete sentences.
- Use specific examples before abstract generalizations when helpful.
- Vary sentence length and paragraph rhythm.
- Explain unfamiliar terms at first use.
- Use transitions that show the relationship between ideas.
- Avoid empty rhetorical questions, generic hype, and unsupported superlatives.
- Preserve the creator's approved viewpoint and vocabulary preferences.

The Agent should not overuse catchphrases, forced humor, dramatic pauses, or conversational fillers to simulate a creator's personality.

### Stage 6: Design visual storytelling

For each script block, define:
- What the audience should see.
- What narrative purpose the visual serves.
- Whether the visual is illustrative, evidentiary, contextual, symbolic, or atmospheric.
- Required subject, action, location, composition, or time period.
- Whether the visual must be authentic evidence or may be a clearly illustrative reconstruction.
- Search keywords and likely asset sources.
- Whether on-screen text, charts, maps, screenshots, or diagrams are needed.
- Whether the visual is already available or requires acquisition/creation.

A visual should not be assigned merely because it looks attractive. It should contribute information, emotion, orientation, or rhythm.

### Stage 7: Estimate timing and revise

Estimate narration duration and visual dwell time. Identify sections that are too dense, repetitive, slow, or visually unsupported.

Run a consistency check:
- Does every major claim have evidence or a clear opinion label?
- Does the narrative answer the opening question?
- Are transitions logically valid?
- Does each section advance the story?
- Can the requested visuals realistically be obtained?
- Does the estimated duration fit the project target?

### Stage 8: Creator review and handoff

Present the script in an editable block structure. The creator can approve, revise, lock, reorder, or remove blocks.

After approval, publish a versioned ScriptDocument for downstream agents. Any later change should create a new version and mark affected downstream artifacts for review.

## 5. Narrative Design Toolkit

The Agent should choose narrative techniques based on the subject and creator intent, not apply every technique to every video.

### 5.1 Opening

An opening should quickly establish a viewing reason. Possible approaches:
- A concrete question.
- A surprising but verifiable fact.
- A contradiction between expectation and reality.
- A specific scene or case.
- A practical problem the audience recognizes.
- A clear promise of what the video will explain.

Opening quality criteria:
- It is relevant to the actual topic.
- It creates a question the video will answer.
- It does not exaggerate the evidence.
- It does not promise a payoff the video cannot deliver.
- It establishes the appropriate tone.

Avoid clickbait framing that the body cannot substantiate.

### 5.2 Information gaps and suspense

Use controlled information release:
- Establish what is known.
- Identify what remains uncertain.
- Give the audience enough context to understand why the uncertainty matters.
- Reveal evidence in an order that supports comprehension.
- Resolve the question or clearly explain why it remains unresolved.

Do not withhold essential context solely to manufacture suspense.

### 5.3 Conflict and tension

Conflict may arise from:
- Competing goals or incentives.
- A mismatch between public claims and observable evidence.
- A trade-off with no perfect solution.
- A person's decision under constraints.
- A system producing unintended consequences.
- Different interpretations of the same event.

Do not invent villains, motives, or personal conflict when evidence does not support them.

### 5.4 Argument and proof

A strong explanatory script connects:
- Claim: what is being asserted.
- Evidence: what supports it.
- Reasoning: why the evidence supports the claim.
- Qualification: what the evidence does not establish.
- Counterpoint: what a reasonable alternative view might say.

The Agent should flag unsupported leaps and distinguish a persuasive narrative from a valid argument.

### 5.5 Turning points

A turning point should change the audience's understanding, not simply add dramatic music or a phrase such as "but the truth is".

Possible turning points:
- New evidence changes the initial interpretation.
- A familiar case reveals a hidden mechanism.
- A comparison exposes an overlooked difference.
- A consequence reframes the importance of the original event.

### 5.6 Ending

Possible endings:
- Resolve the central question.
- Return to the opening image or question with a changed meaning.
- State the most important implication.
- Offer a practical framework or next step.
- Leave a genuine unresolved question for discussion.

Avoid generic summaries that merely repeat every section. The ending should deliver the promised value.

## 6. Visual Script and Shot Requests

Script Agent must produce visual direction at the same time as narration, but it should not prescribe exact editing decisions prematurely.

### 6.1 Visual function taxonomy

Each visual request should identify one or more functions:
- **Evidence**: directly supports or documents a factual claim.
- **Context**: establishes place, time, people, or background.
- **Illustration**: explains an abstract mechanism or concept.
- **Narrative action**: shows an event or process unfolding.
- **Emotion / atmosphere**: supports the intended mood.
- **Transition / orientation**: helps the viewer move between ideas.
- **Data explanation**: chart, map, timeline, or comparison.
- **Creator presence**: presenter, commentary, demonstration, or personal footage.

Evidence visuals require stronger provenance than generic illustrative footage. If a stock clip is only illustrative, it must not be presented as footage of the actual event.

### 6.2 ShotRequest fields

A ShotRequest should contain:
- shot_request_id.
- linked_script_block_id.
- visual_function.
- visual_description.
- subject / action / setting.
- time_period or geographic constraints, when relevant.
- composition / shot size / camera movement preferences, if meaningful.
- asset_search_queries and alternate queries.
- source requirements and authenticity constraints.
- on_screen_text or graphic requirements.
- priority and estimated screen duration.
- availability: existing asset, search required, create graphic, or creator recording.
- notes and uncertainty.

The Asset Agent can use this contract to search for candidate footage. The Editing Agent can use the approved visual plan to construct a timeline.

### 6.3 Shot language guidance

The Agent may suggest:
- Wide / medium / close-up / detail.
- Static / pan / tilt / tracking / handheld / aerial.
- Establishing shot, reaction shot, insert, cutaway, point-of-view, or montage.

These are suggestions, not mandatory labels. The Agent should only specify camera movement or composition when it serves the story or materially helps asset retrieval.

## 7. ScriptDocument Data Model

The canonical output should be a versioned structured document. The following is conceptual:

```json
{
  "script_id": "script_xxx",
  "project_id": "project_xxx",
  "version": 1,
  "status": "draft",
  "brief": {
    "topic_ref": "topic_xxx",
    "research_pack_ref": "research_xxx",
    "audience": "Target audience",
    "audience_promise": "What the viewer should gain",
    "target_duration_ms": 600000,
    "format": "explainer"
  },
  "thesis": {
    "statement": "Creator-approved central viewpoint",
    "status": "hypothesis",
    "supporting_claim_refs": [],
    "limitations": []
  },
  "structure": {
    "type": "investigation",
    "beats": []
  },
  "blocks": [
    {
      "block_id": "block_001",
      "order": 1,
      "section": "opening",
      "narration": "Spoken narration text",
      "narration_role": "voiceover",
      "estimated_duration_ms": 12000,
      "narrative_function": "establish_question",
      "claim_refs": [],
      "visual_requests": [],
      "audio_cues": [],
      "creator_locked": false,
      "review_state": "draft"
    }
  ],
  "open_questions": [],
  "quality_checks": [],
  "created_by": "script_agent",
  "schema_version": "1.0"
}
```

Important modeling rules:
- Use stable block IDs so edits can be compared and downstream references remain meaningful.
- Store durations as integer milliseconds or a declared rational timebase.
- Keep narration separate from visual requests and audio cues.
- Link factual statements to claim/source references where possible.
- Distinguish generated draft text from creator-approved text.
- Preserve block-level lock state and review state.
- Never store only a flattened final script if the system needs downstream shot matching and editing.

## 8. Timing and Duration Estimation

Narration timing is an estimate, not an exact promise. Actual duration depends on language, speaking rate, pauses, emphasis, and performance.

A basic estimate:

```text
estimated_speech_duration =
  word_or_character_count / calibrated_speaking_rate
  + pause_duration
```

For Chinese narration, character count can be a useful initial proxy; for other languages, use word count or language-appropriate tokenization. The system should calibrate rates using the creator's recorded narration when available and explicitly authorized.

Recommended process:
1. Estimate duration per block using a configurable speaking-rate profile.
2. Add planned pauses, demonstrations, and visual-only intervals.
3. Sum block durations to estimate total runtime.
4. Compare against target duration and show the estimated range.
5. Recalculate after creator edits or recording-based alignment.

Do not force a script to hit an exact runtime by adding filler. If it is too long, identify removable or compressible beats; if too short, identify missing explanation or evidence rather than padding.

## 9. Creator Voice and Methodology Learning

### 9.1 What may be learned

From creator-approved work and feedback, the system may learn:
- Preferred sentence length and spoken-language density.
- Preferred level of explanation and assumed audience knowledge.
- Typical narrative structures.
- Use of examples, analogies, humor, and emotional restraint.
- Preferred terminology and words to avoid.
- Typical opening and ending strategies.
- Preferences for presenter footage, voiceover, graphics, and archival material.

### 9.2 What must not happen

- Do not reproduce a living creator's distinctive voice or recognizable signature style.
- Do not copy scripts, paragraphs, catchphrases, or unique metaphors from reference creators.
- Do not treat one creator's approach as a universal best practice.
- Do not infer a stable preference from one isolated edit.
- Do not turn inferred traits into invisible hard constraints.

### 9.3 Method Cards

Store transferable writing and narrative methods as reviewed Method Cards:
- method_id and version.
- principle and intended effect.
- suitable content types.
- steps for applying the method.
- examples from multiple public works, with source references.
- limitations and counterexamples.
- originality safeguards.
- human review status.

A Method Card describes a craft technique, not a prompt to imitate a particular person.

## 10. Editing and Collaboration Features

The Script workspace should support:
- Block-level editing and regeneration.
- Rewrite selected text while preserving surrounding blocks.
- Tone, clarity, density, and length adjustments.
- Expand / compress a section with a stated target.
- Reorder blocks and beats.
- Lock creator-approved text or viewpoints.
- Compare versions and inspect changes.
- Trace factual claims to ResearchPack sources.
- Show unsupported claims and unresolved questions.
- Preview narration duration and total runtime.
- Regenerate visual requests without rewriting narration, and vice versa.

When a block is locked, regeneration must preserve it exactly unless the creator explicitly unlocks it. If a change to an upstream claim invalidates a locked block, the Agent should flag the conflict instead of silently editing it.

## 11. Quality Evaluation

Quality should be assessed across separate dimensions, not collapsed into a single opaque score.

| Dimension | Evaluation questions |
|---|---|
| Thesis clarity | Can the viewer understand the central viewpoint or question? |
| Audience promise | Does the script deliver what the opening promises? |
| Argument integrity | Are claims supported and reasoning coherent? |
| Narrative flow | Does each beat lead naturally to the next? |
| Information value | Does the viewer gain meaningful understanding? |
| Spoken naturalness | Does the narration sound clear and natural aloud? |
| Originality | Does the script add a distinctive perspective without imitation? |
| Pacing | Are information density and pauses appropriate? |
| Visual producibility | Can the requested visuals realistically be found or created? |
| Creator fit | Does it respect confirmed preferences and current instructions? |
| Factual traceability | Can important factual claims be traced to evidence? |

The Quality Agent may independently review the script. Script Agent should run basic self-checks but must not mark its own work as independently verified.

## 12. Collaboration with Other Agents

### Topic Agent
Receives the approved TopicBrief. If the research changes the central question or angle materially, request creator review rather than silently changing the premise.

### Research Agent
Consumes claim/source references and open questions. It verifies script claims and can return corrections or evidence gaps. The Script Agent then revises only affected blocks where possible.

### Asset Agent
Receives ShotRequests with visual function, description, search terms, authenticity constraints, and priority. Asset matches should reference exact asset IDs and time ranges.

### Audio Agent
Receives narration blocks, speaker role, pronunciation notes, emotional intent, pauses, and audio cues. Audio Agent returns generated or recorded audio references and alignment data.

### Editing Agent
Receives approved ScriptDocument, ShotRequests, block order, estimated durations, and approved asset matches. It constructs TimelineDocument but does not rewrite the script's meaning.

### Quality Agent
Receives the script, evidence references, and relevant production outputs. It reports issues by block ID and claim reference so fixes can be localized.

## 13. Versioning and Change Impact

Each meaningful script revision creates a new version. The system should preserve:
- Prior versions.
- Creator edits.
- Agent-generated alternatives.
- Locked blocks.
- Approval history.
- Source and claim references.

When a block changes:
- Recompute its duration.
- Re-evaluate associated ShotRequests and Audio cues.
- Mark dependent asset matches or timeline segments as potentially stale.
- Preserve unaffected blocks and user-approved work.
- Show a change summary before downstream regeneration.

Do not automatically regenerate the entire timeline after a minor wording edit unless timing or visual meaning changes require it.

## 14. MVP Scope

MVP should focus on a reliable script-to-production handoff.

### Included
- Consume approved TopicBrief and ResearchPack.
- Generate argument map, narrative outline, and beat sheet.
- Generate block-based narration with claim references.
- Generate structured ShotRequests for each relevant block.
- Estimate runtime with configurable speaking-rate assumptions.
- Support block editing, locking, version comparison, and regeneration.
- Export a validated ScriptDocument for downstream Agents.

### Deferred
- Fully automated voice cloning or personalized voice performance.
- Advanced nonlinear narrative planning.
- Automatic extraction of a creator's complete style profile.
- Complex collaborative editing and real-time co-authoring.
- Automatic publishing and platform-specific packaging.
- Fine-grained emotional performance direction beyond basic annotations.

### Acceptance criteria
- The script is traceable to the approved topic and research materials.
- Important factual claims link to source/claim references or are clearly marked as opinion/hypothesis.
- The creator can distinguish fact, interpretation, and speculation.
- Every relevant block has actionable visual direction.
- ShotRequests can be consumed by Asset Agent without relying on chat history.
- Runtime estimates show assumptions and can be recalculated.
- Creator-locked blocks are not silently modified.
- Edits create versions and identify affected downstream artifacts.
- The final ScriptDocument passes Schema and business-rule validation.

## 15. Open Questions

- Which narrative structures should be offered as initial presets?
- How should the system represent claim-level provenance and evidence strength?
- What is the best Chinese narration timing estimator, and how should it calibrate per creator?
- Should the Script workspace include a teleprompter in MVP or later?
- How should creator voice preferences be represented without overfitting?
- Which reference creators and works should be included in the first Method Card research set?
- How much visual detail should Script Agent provide before Asset Agent finds real candidates?
- Which script block changes should automatically invalidate asset matches or timeline segments?

Keep these questions open until usability tests with real scripts and production workflows provide evidence.
