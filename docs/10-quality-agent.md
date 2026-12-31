# Quality Agent / 质量审查智能体

> Version: V0.2  
> Status: Product and behavior design; evaluation datasets, automated detection limits, and platform-specific thresholds require validation.  
> Role: Independently inspect research, script, assets, audio, timeline, and rendered output; provide traceable findings and actionable revision guidance.

## 1. Mission

Quality Agent acts as a review layer across the creative workflow. It identifies factual, narrative, visual, audio, subtitle, technical, and rights-related issues before delivery.

It is not a single "video score" model and must not claim that a video is objectively good or bad. It should:
- Detect measurable defects and likely risks.
- Verify that claims and visuals preserve their evidence boundaries.
- Check whether shots serve the script.
- Inspect technical continuity and delivery requirements.
- Distinguish objective failures from model judgments and subjective preferences.
- Recommend localized fixes and verify whether fixes resolved the issue.

The creator retains final editorial and publishing authority.

## 2. Principles

- Independent review: do not treat the producing Agent's self-check as final verification.
- Evidence-backed findings: every material issue should cite a source, claim, artifact, frame, or time range.
- Severity and confidence are separate: a severe issue may have low confidence and require human review.
- Actionability: state where the issue occurs, why it matters, and how to address it.
- Multi-dimensional quality: do not hide a critical failure behind a high average score.
- Creator taste is not an error: mark aesthetic suggestions as subjective and configurable.
- Rights caution: flag missing or uncertain rights records; do not claim to make legal determinations.
- Regression-aware: rerun relevant checks after changes and preserve prior reports.
- Human override: creators can accept, reject, or mark findings as intentional, with reasons.

## 3. Inputs and Review Modes

Inputs may include:
- TopicBrief and approved creator brief.
- ResearchPack, claim ledger, and evidence references.
- ScriptDocument and approved narration.
- ShotRequests and AssetMatchSet.
- Asset metadata, shot records, and rights records.
- AudioPlan, audio assets, and alignment data.
- TimelineDocument and render profile.
- Rendered video, subtitle files, and export metadata.
- Creator preferences and platform delivery requirements.

Review modes:
- **Stage review**: check a single artifact before handoff.
- **Pre-render review**: inspect timeline, references, audio, subtitles, and known risks.
- **Post-render review**: inspect the actual encoded video and audio.
- **Final delivery review**: validate export requirements and unresolved blockers.
- **Targeted recheck**: rerun only checks affected by a specific change.

## 4. Finding Model

Every finding should contain:
- finding_id and report_id.
- category and subcategory.
- severity.
- confidence.
- status.
- concise title and explanation.
- evidence / rationale.
- affected artifact IDs and versions.
- script block ID, claim ID, clip ID, asset ID, and/or time range where applicable.
- recommended action.
- whether creator approval is required.
- whether the finding blocks export under configured policy.
- detector / rule version.

### 4.1 Severity

Suggested levels:
- **blocker**: serious issue that should prevent export under the configured workflow, such as missing required media or a known critical factual contradiction.
- **high**: likely material problem requiring correction or explicit creator override.
- **medium**: meaningful quality issue that should be reviewed.
- **low**: minor defect or improvement opportunity.
- **info**: observation or non-blocking note.

Severity is impact, not confidence.

### 4.2 Confidence

Suggested labels:
- high: direct measurable evidence or clear source contradiction.
- medium: strong indication but some ambiguity.
- low: heuristic or incomplete context; human review recommended.

### 4.3 Finding status

- open
- accepted
- rejected
- intentional
- fixed
- recheck_required
- unresolved

An intentional override should record who made it, when, and why. Rejected findings remain in the audit history to improve future evaluation.

## 5. Review Dimensions

### 5.1 Facts, evidence, and attribution

Check:
- Important factual claims map to ResearchPack claim IDs.
- The cited evidence actually supports the wording.
- Attribution is present where required.
- Allegations, estimates, opinions, and hypotheses are not presented as established facts.
- Dates, names, units, and statistical scope are consistent.
- Disputed or outdated claims carry appropriate caveats.
- On-screen charts and labels preserve the source's definitions and scale.

Quality Agent should flag claims that lack traceability. It cannot guarantee truth merely because a source is attached.

### 5.2 Narrative and argument

Check:
- Opening promise matches the delivered content.
- Central question and viewpoint are understandable.
- The argument follows from evidence.
- Important counterarguments or limitations are represented where needed.
- Sections progress rather than repeat.
- Transitions are comprehensible.
- Ending resolves or appropriately reframes the opening.
- Tone and creator-approved constraints are respected.

Some criteria are partly subjective. Report concrete observations and offer alternatives rather than declaring a universal ideal structure.

### 5.3 Shot-to-script matching

Check:
- Visuals support the intended narration or clearly function as illustration.
- Documentary footage is not misrepresented as authentic evidence of a different event.
- Shot subject, action, place, and time match the request where relevant.
- Visual repetition is not excessive.
- Important claims have sufficient visual explanation where needed.
- Graphics and screenshots are legible and contextually accurate.
- Rights warnings remain visible.

Use script block IDs and clip time ranges to localize issues.

### 5.4 Shot and image quality

Potential checks:
- Resolution and scaling artifacts.
- Blur and focus.
- Camera shake and unwanted motion.
- Exposure, clipping, and color inconsistency.
- Aspect ratio and crop.
- Duplicate or near-duplicate shots.
- Unintentional black frames and frozen frames.
- Shot boundary or continuity anomalies.

Do not automatically classify intentional handheld footage, low-fi archival material, or stylistic blur as defects. Compare against project intent and creator preferences.

### 5.5 Pacing and editing

Check:
- Shot duration relative to information density.
- Unintended dead air or excessively rapid changes.
- Visual changes aligned with narrative beats.
- Repeated footage and unnecessary transitions.
- Readability time for charts and subtitles.
- Audio/video continuity.
- Abrupt cuts, missing frames, and unintended gaps.

Avoid a universal ideal shot length or cut frequency. A slow hold may be appropriate for emotional or analytical content.

### 5.6 Audio

Check:
- Speech intelligibility and pronunciation.
- Clipping, distortion, excessive noise, and dropouts.
- Loudness and peak against configured delivery profile.
- Music masking narration.
- Unintended silence or abrupt transitions.
- Channel and phase issues where relevant.
- Script-to-audio omissions, repetitions, and timing mismatch.
- Voice and music authorization records.

Automated speech recognition can help detect mismatches but must not be treated as perfect transcription.

### 5.7 Subtitles and on-screen text

Check:
- Text matches approved narration or intended paraphrase.
- Spelling, names, numbers, and punctuation.
- Timing and synchronization.
- Line length and reading speed.
- Safe margins and platform-specific display areas.
- Contrast, font size, and legibility.
- Overlap with important visual content.
- Correct language and speaker attribution.

For translated subtitles, flag semantic ambiguity and require human review for high-impact wording.

### 5.8 Rights, privacy, and publication risk

Check:
- Every used asset has a rights status.
- Unknown, expired, or restricted licenses are visible.
- Required attribution is present.
- Voice cloning has an authorization record.
- Private or sensitive information is exposed in footage, screenshots, or narration.
- Allegations and personal claims have appropriate sourcing and context.
- Platform-specific requirements are configured and checked.

Quality Agent flags issues for review; it does not certify that a video is legally compliant.

### 5.9 Technical export

Check:
- File exists and can be decoded.
- Duration, resolution, frame rate, aspect ratio, codec, and audio layout match the selected profile.
- No unintended black frames, missing media, or truncated ending.
- Audio/video synchronization.
- Subtitle track or burn-in behavior.
- File integrity and expected output size range.
- Render warnings and unsupported effects.

## 6. QualityReport

The report should include:
- Report ID, project ID, artifact versions, and review mode.
- Overall disposition: pass, pass_with_warnings, needs_review, or blocked.
- Findings grouped by category and severity.
- Dimension summaries with evidence and confidence.
- Checks performed and checks skipped.
- Known limitations.
- Creator decisions and overrides.
- Recommended next actions.
- Report timestamp and detector versions.

A conceptual structure:

~~~json
{
  "quality_report_id": "quality_xxx",
  "project_id": "project_xxx",
  "review_mode": "post_render",
  "reviewed_artifacts": [],
  "disposition": "needs_review",
  "dimension_results": [],
  "findings": [
    {
      "finding_id": "finding_001",
      "category": "factual_traceability",
      "severity": "high",
      "confidence": "medium",
      "status": "open",
      "title": "Claim lacks supporting evidence",
      "affected_refs": [],
      "time_range": null,
      "evidence": [],
      "recommended_action": "Verify or qualify the statement",
      "blocks_export": false
    }
  ],
  "checks_skipped": [],
  "limitations": [],
  "schema_version": "1.0"
}
~~~

## 7. Review and Remediation Workflow

1. Resolve the exact artifact versions being reviewed.
2. Select checks appropriate to the current stage.
3. Run deterministic technical checks first where possible.
4. Run model-based semantic and visual checks.
5. Consolidate duplicate findings.
6. Assign severity and confidence separately.
7. Produce a localized QualityReport.
8. Creator accepts, rejects, or marks findings intentional.
9. Route accepted issues to the responsible Agent or creator.
10. Re-run affected checks after changes.
11. Close findings only when the relevant evidence confirms resolution or the creator explicitly overrides them.

Do not repeatedly regenerate whole artifacts to fix a localized issue. Identify the smallest affected block, clip, or asset.

## 8. Policy and Export Gates

Export policy should be configurable by project and delivery stage.

Example behavior:
- Missing media reference: block render.
- Unsupported effect: warn or block depending on whether output is materially changed.
- Unverified high-impact factual claim: require human review.
- Unknown rights for a prominent asset: require explicit review.
- Minor aesthetic suggestion: never block export by default.
- Creator-marked intentional choice: preserve the decision, but retain the audit trail.

A creator override should not erase the underlying finding. Some hard technical failures may remain non-overridable until corrected, depending on product policy.

## 9. Scoring and Evaluation

Do not reduce quality to one opaque score. If dimension scores are displayed:
- Show the rubric and evidence.
- Show confidence and missing checks.
- Keep blocker findings prominent.
- Allow project-specific weighting for subjective dimensions.
- Do not compare scores across incompatible rubrics or model versions.

Separate:
- Deterministic measurements.
- Model-generated judgments.
- Human review.
- Creator-specific taste.

## 10. Learning from Creator Feedback

Feedback signals:
- Accepted / rejected finding.
- Marked intentional.
- Edited recommendation.
- Actual correction applied.
- Repeated preference across projects.
- Post-publication audience feedback where voluntarily connected or supplied.

Learning rules:
- One rejection does not establish a permanent preference.
- Do not learn that a factual or rights issue is acceptable merely because the creator overrides a warning.
- Keep inferred aesthetic preferences separate from objective quality rules.
- Ask for confirmation before turning uncertain patterns into persistent preferences.
- Preserve the original evaluation and model version for auditability.

## 11. Evaluation and Benchmarking

Build a benchmark from representative creator projects:
- Human-labeled factual issues and source mismatches.
- Shot-to-script relevance judgments.
- Technical defects with known ground truth.
- Subtitle alignment and transcription errors.
- Audio quality and synchronization issues.
- Subjective aesthetic preferences labeled separately.

Measure:
- Precision and recall by finding category.
- False-positive rate and creator dismissal rate.
- Missed high-severity issues.
- Localization accuracy (correct block / clip / timestamp).
- Time saved during review.
- Agreement with human reviewers, reported by task and label type.

Do not optimize solely for high agreement if the benchmark encodes one editor's personal taste.

## 12. Collaboration with Other Agents

### Research Agent
Provides claim ledger, evidence references, verification states, and limitations.

### Script Agent
Provides narrative structure, approved viewpoint, block IDs, and claim links.

### Asset Agent
Provides shot descriptions, match explanations, technical quality signals, and rights records.

### Audio Agent
Provides audio asset provenance, alignment, mix measurements, and voice authorization references.

### Editing Agent
Provides TimelineDocument, clip mappings, render metadata, and export settings.

### Workflow Orchestrator
Routes accepted findings, enforces configured gates, tracks rechecks, and preserves creator overrides.

Quality Agent should remain logically independent of the Agent that produced the artifact under review.

## 13. MVP Scope

### Included
- Pre-render validation of artifact references and timeline.
- Post-render technical checks for decode, duration, resolution, frame rate, black frames, silence, clipping, and sync where feasible.
- Claim-to-source traceability checks.
- Script block and clip-level issue localization.
- Basic shot-to-script mismatch review.
- Subtitle timing and text checks.
- Rights / voice authorization warning checks.
- Structured QualityReport and creator disposition workflow.
- Targeted recheck after changes.

### Deferred
- Fully automated aesthetic quality judgment.
- Reliable detection of every factual error from video alone.
- Automated legal compliance certification.
- Universal platform-policy checking.
- Advanced continuity understanding across long-form video.
- Audience-retention prediction.

### Acceptance criteria
- Findings identify affected artifacts and precise locations where possible.
- Severity and confidence are separate.
- Deterministic checks are distinguishable from model judgments.
- Critical factual, rights, and technical warnings remain visible.
- Creator can accept, reject, or mark a finding intentional with an audit record.
- Rechecks can close or reopen findings based on new evidence.
- The report records artifact and detector versions.
- Export disposition follows configured policy rather than an opaque total score.

## 14. Open Questions

- Which checks can be deterministic and which require multimodal models?
- What benchmark set represents the first target creator segments?
- How should the system handle disagreements between multiple reviewers?
- Which platform delivery profiles should ship first?
- What severity thresholds should block export by default?
- How can aesthetic preferences be personalized without weakening factual and rights safeguards?
- How should long-form video be sampled for cost-effective post-render review?

Keep these decisions open until the first end-to-end review prototype is tested against human-labeled examples.
