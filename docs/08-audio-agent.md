# Audio Agent

> Version: V0.2  
> Status: Product and behavior design; TTS providers, voice models, licensing, and loudness targets require validation.  
> Role: Turn approved narration and sound direction into controllable, synchronized, rights-aware audio assets.

## 1. Mission

Audio Agent plans, generates, aligns, edits, and checks the audio layer of a video project. It coordinates narration, recorded speech, synthetic speech, music, sound effects, ambience, and mix preparation.

It is not simply a TTS wrapper. It must preserve creator intent, keep voice and music rights traceable, align speech to script blocks, and produce audio assets that Editing Agent can place on a timeline.

## 2. Principles

- Script fidelity: do not silently rewrite approved narration during speech generation.
- Creator control: voice, performance, emotion, pronunciation, and mix remain editable.
- Explicit voice authorization: never clone or imitate an identifiable person's voice without documented permission.
- Rights provenance: track the source and license of music, sound effects, recordings, and voice models.
- Non-destructive processing: preserve original recordings and generated takes.
- Synchronization: align audio to ScriptDocument blocks and word/phrase timestamps where supported.
- Technical quality: evaluate loudness, clipping, noise, intelligibility, and synchronization separately.
- Replaceable engines: use stable internal audio contracts rather than hard-coding one TTS vendor.

## 3. Inputs

Required:
- Approved ScriptDocument with narration blocks and stable block IDs.
- Project language, target platform, and target duration.
- Voice role: creator recording, authorized synthetic voice, or generic licensed voice.
- Creator's audio instructions and constraints.

Optional:
- Creator-provided voice samples and explicit authorization record.
- Pronunciation dictionary and named-entity list.
- AudioPlan or ShotDocument cues.
- Licensed music and sound-effect library.
- Target loudness and delivery format.
- Existing recordings, room tone, ambience, and production stems.

If voice authorization is absent or ambiguous, the Agent must not initiate voice cloning. It may offer a generic licensed voice or creator-recorded workflow.

## 4. Audio Production Workflow

1. Parse narration blocks and preserve block IDs.
2. Normalize text for speech while retaining an exact link to approved script text.
3. Detect names, abbreviations, numbers, foreign words, and pronunciation risks.
4. Prepare voice direction: speaker, pace, pauses, emphasis, and emotional intent.
5. Preview a representative passage and obtain creator approval of voice/performance settings.
6. Generate TTS or import creator recordings.
7. Align generated/recorded speech to script blocks and estimate word/phrase timestamps.
8. Review pronunciation, omissions, repetitions, artifacts, and performance.
9. Design music, ambience, and sound effects around narrative purpose.
10. Mix stems and create a review render.
11. Run technical and editorial quality checks.
12. Publish versioned audio artifacts for Editing Agent.

Generation should be chunked by script block or manageable paragraph. A failure in one chunk should not require regenerating the entire narration.

## 5. Voice and Performance Model

### 5.1 Voice profiles

A VoiceProfile may contain:
- voice_id and display name.
- Provider / model and model version.
- Voice category and language support.
- Authorized owner / licensor where applicable.
- Authorization record reference and permitted use.
- Supported controls: speed, pitch, emotion, style, stability, pronunciation.
- Model constraints and known artifacts.
- Availability: local, cloud, or imported recording.
- Review and approval status.

Voice profiles must distinguish:
- Generic provider voice.
- Creator's own voice with explicit authorization.
- Third-party voice with explicit authorization.
- Human-recorded audio.
- Unknown or unverified provenance (not eligible for cloning).

### 5.2 Voice authorization

For a cloned or custom voice, record:
- Identity of the authorizing person or authorized representative.
- Proof / consent record.
- Permitted project, purpose, platform, territory, and duration.
- Whether commercial use is allowed.
- Whether model training, retention, and future reuse are allowed.
- Revocation and expiry process.
- Restrictions on sensitive, deceptive, or impersonation use.

Authorization to use a recording is not automatically authorization to train a voice model. The two permissions must be separately represented.

### 5.3 Performance direction

Represent performance with structured annotations:
- speaking rate or relative pace.
- pause duration.
- emphasis spans.
- pronunciation overrides.
- emotional intent (e.g. calm, curious, serious) where the engine supports it.
- intensity and delivery notes.
- block-level variation.

Avoid over-directing every sentence. Performance notes should help the voice communicate meaning, not make narration melodramatic.

## 6. Text Normalization and Pronunciation

Maintain both:
- approved_text: exact creator-approved narration.
- speech_text: normalized text passed to the TTS engine.

Normalization may expand abbreviations, convert numbers to spoken forms, or insert pronunciation hints. Every transformation must be reviewable and reversible.

Pronunciation dictionary entries may include:
- term / token.
- preferred spoken form or phoneme.
- language.
- scope (project or creator profile).
- source and review status.

Never silently alter the semantic content of narration. If text normalization changes meaning or ambiguity remains, ask for creator review.

## 7. Audio Assets and Alignment

Each generated or imported audio asset should record:
- audio_asset_id.
- source script block IDs.
- voice profile and model version.
- source recording or generation request reference.
- duration, sample rate, channels, codec, and bit depth.
- generation / import timestamp.
- processing history.
- rights and authorization references.
- review state.

Alignment data may include:
- block-level start/end.
- sentence-level start/end.
- word-level start/end where supported.
- confidence and alignment method.
- unaligned / uncertain spans.

Word timestamps are estimates and may be unreliable for music, overlapping speech, expressive delivery, or languages unsupported by the aligner. Provide a correction interface.

## 8. Music, Sound Effects, and Ambience

Audio Agent should treat sound as storytelling, not decorative filler.

For each cue, specify:
- linked script block or timeline region.
- narrative function: emotion, orientation, transition, emphasis, realism, or ambience.
- desired mood and energy.
- intensity and duration.
- transition / fade behavior.
- source asset or search query.
- license and attribution requirements.
- whether the cue is optional or essential.

Avoid music that overwhelms narration or implies an emotional interpretation inconsistent with the content. For documentary or factual scenes, do not use sound design to imply an event occurred when it did not.

## 9. Mixing and Mastering

Support separate stems:
- narration / dialogue.
- music.
- sound effects.
- ambience / environment.
- optional original production audio.

Core operations:
- trim, fade, gain, pan, and automation.
- noise reduction where appropriate.
- equalization and compression.
- ducking music under speech.
- de-essing and plosive control where needed.
- loudness normalization and peak limiting.
- channel layout and export format conversion.

Do not apply aggressive processing by default. Preserve natural dynamics and avoid artifacts.

### 9.1 Quality measurements

Measure and report separately:
- Integrated loudness (LUFS) where applicable.
- Loudness range where useful.
- True peak / sample peak.
- Clipping and distortion.
- Silence and unintended gaps.
- Noise floor and speech-to-noise issues.
- Speech intelligibility / pronunciation review.
- Channel balance and phase issues where relevant.
- Synchronization with script / video.

Targets should be configurable by delivery platform and format. Do not hard-code a universal loudness target before platform requirements are verified.

## 10. AudioPlan and Data Contracts

AudioPlan is the structured handoff between Script Agent, Audio Agent, and Editing Agent.

Conceptual structure:

~~~json
{
  "audio_plan_id": "audio_plan_xxx",
  "project_id": "project_xxx",
  "script_ref": "script_xxx",
  "voice_assignments": [],
  "narration_blocks": [
    {
      "script_block_id": "block_001",
      "voice_profile_ref": "voice_x",
      "performance_notes": [],
      "pronunciation_refs": [],
      "audio_asset_ref": null
    }
  ],
  "cues": [
    {
      "cue_id": "cue_001",
      "script_block_id": "block_001",
      "cue_type": "music",
      "narrative_function": "emotional_support",
      "source_asset_ref": null,
      "rights_ref": null
    }
  ],
  "mix_settings": {},
  "schema_version": "1.0"
}
~~~

The exact schema must be versioned. Audio Agent outputs asset references and alignment data; Editing Agent decides final timeline placement using approved timeline contracts.

## 11. Creator Review Experience

The Audio workspace should support:
- Voice audition and comparison.
- Block-level generation and regeneration.
- Side-by-side take comparison.
- Pronunciation correction.
- Manual recording import.
- Waveform and transcript alignment.
- Cue timeline and stem controls.
- Mix preview and loudness report.
- Lock approved takes.
- Version history and rollback.
- Rights and authorization status.

Regenerating one block should not silently replace other approved blocks. If a voice profile or script change affects many blocks, show the scope before regenerating.

## 12. Collaboration with Other Agents

### Script Agent
Receives approved narration blocks, block IDs, pronunciation hints, and performance intent. Returns generated or recorded audio references and alignment.

### Asset Agent
May provide existing sound recordings, ambience, and licensed sound effects. Audio Agent verifies rights metadata before use.

### Editing Agent
Receives audio assets, stem references, block alignment, cue intent, and mix preview. Editing Agent places these on the project timeline.

### Quality Agent
Receives audio files and metadata to assess technical quality, synchronization, intelligibility, and rights warnings.

### Workflow Orchestrator
Manages approvals for voice authorization, provider costs, and regeneration actions.

## 13. Candidate Components

Potential candidates from prior research:
- CosyVoice, Fish Speech, GPT-SoVITS, and F5-TTS for speech synthesis / voice adaptation.
- WhisperX and compatible ASR / forced-alignment tools for transcription and timestamps.
- Demucs for source separation.

These are not final selections. Verify current repository activity, code license, model-weight terms, commercial-use restrictions, voice consent requirements, supported languages, hardware requirements, quality, and deployment constraints separately. A permissive code license does not automatically grant commercial rights to model weights or generated voices.

## 14. Reliability, Privacy, and Security

- Do not upload voice samples to cloud providers without explicit user consent and clear disclosure.
- Store voice authorization records with restricted access.
- Do not expose voice samples or generated voice models to other projects by default.
- Support deletion / revocation workflows consistent with provider capabilities and applicable obligations.
- Treat imported audio metadata and transcripts as untrusted content.
- Limit generation cost, duration, and concurrency.
- Persist each generation request and result to avoid accidental duplicate charges.
- Preserve originals and generated takes.
- Do not generate deceptive impersonation or imply endorsement by a person who did not authorize it.

## 15. MVP Scope

### Included
- Script-block-based narration workflow.
- One or more replaceable TTS engines plus manual recording import.
- Voice audition and explicit selection.
- Basic pronunciation dictionary.
- Chunked generation and regeneration.
- Block / sentence alignment where supported.
- Basic music and sound-effect cue references.
- Stem-based mixing and preview export.
- Loudness, peak, clipping, silence, and sync checks.
- Rights and voice authorization metadata.

### Deferred
- Advanced expressive voice direction across all engines.
- Full automatic music composition.
- Automatic soundscape generation for every shot.
- Real-time voice conversion.
- Multi-speaker dramatic performance automation.
- Fully automatic mastering for every platform.

### Acceptance criteria
- Approved narration text is preserved and linked to generated speech.
- Voice cloning is blocked without explicit authorization.
- Each audio take is traceable to voice/model and source block.
- Failed chunks can be retried independently.
- Alignment can be reviewed and corrected.
- Music / SFX rights status is visible.
- Mix output includes technical quality measurements.
- Editing Agent can consume audio asset references and alignment without chat history.

## 16. Open Questions

- Which Chinese TTS engine provides the best naturalness, controllability, latency, and licensing balance?
- Should MVP prioritize generic TTS, creator-owned voice cloning, or creator recording?
- Which voice authorization evidence and revocation model is practical?
- Which ASR / alignment model is reliable for target languages and expressive narration?
- What delivery loudness profiles are required for the first target platforms?
- Which local hardware tiers can support acceptable generation latency?
- How should voice profiles be isolated across projects and users?

Keep these decisions open until a representative Chinese narration benchmark and rights workflow have been tested.
