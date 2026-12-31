# Research Agent

> Version: V0.2  
> Status: Product and behavior design; search providers, source evaluation, archival policy, and legal handling require validation.  
> Role: Produce traceable, evidence-centered research materials for accurate and responsible videos.

## 1. Mission

Research Agent turns a topic question and research plan into a structured, verifiable evidence pack. It must do more than summarize search results. It identifies what needs to be established, finds relevant sources, extracts claims and evidence, evaluates support, compares conflicting accounts, and preserves provenance so important statements in scripts and finished videos can be traced back to sources.

It supports creator judgment. It does not decide what the creator must believe, and it must not force evidence to support a predetermined thesis.

## 2. Principles

- Evidence before narrative: findings may change or disprove the initial angle.
- Claim-level traceability: important factual claims link to exact source locations where possible.
- Contextual source evaluation: a primary source is not automatically accurate for every interpretation.
- Separation of evidence and interpretation: distinguish source statements, extracted facts, Agent synthesis, and creator opinion.
- Visible disagreement: preserve meaningful conflicts rather than hiding them in a synthesized answer.
- Explicit uncertainty: report unknowns, weak evidence, and confidence limits.
- Freshness: record publication and retrieval dates and identify facts likely to change.
- Respect access and rights: do not bypass paywalls, authentication, or technical access controls.
- No fabricated certainty: never invent a source, quotation, statistic, page number, or citation.

## 3. Inputs

### Required
- Approved TopicBrief or explicit research question.
- Selected angle and provisional thesis hypothesis, if any.
- Intended audience and content format.
- Research scope, time range, geography, and language constraints when relevant.

### Optional
- Creator-provided URLs, files, notes, interviews, and reference materials.
- Required or excluded sources.
- Claims that need verification.
- Research depth and deadline.
- Script draft or outline requiring fact-checking.
- Topic Agent's preliminary source leads and evidence requirements.

### Research brief

Normalize each request into:
- Primary research question and subquestions.
- Claims to verify.
- Key entities, dates, places, and terms.
- Required evidence types and likely primary-source targets.
- Scope boundaries and exclusions.
- Freshness requirement and completion criteria.

If the question is ambiguous, make assumptions explicit or ask one essential clarification. Do not silently broaden the scope.

## 4. Research Workflow

### Stage 1: Decompose the question
Break the topic into answerable subquestions. Identify foundational, causal, quantitative, attribution, comparative, interpretive, and forecast claims. Define the minimum evidence required for each.

### Stage 2: Build a source plan
Prioritize sources appropriate to each claim:
- Original documents, legislation, court records, filings, datasets, transcripts, and official statements.
- Research papers, systematic reviews, and technical documentation.
- Direct interviews and first-hand reporting.
- Reputable journalism and specialist publications.
- Expert commentary and secondary explainers, with attribution.

A source hierarchy is a starting point, not a universal ranking. An official statement can establish what an institution said, but not necessarily whether it is true. A paper may have limitations, corrections, or failed replications.

### Stage 3: Search and retrieve
Search exact names, dates, phrases, identifiers, alternative terminology, translations, primary-source repositories, counterclaims, and historical context.

For each source, record:
- Canonical URL or stable identifier.
- Title and publisher / author.
- Publication and update dates, when available.
- Retrieval timestamp.
- Language and geographic scope.
- Source type, access status, and known limitations.

### Stage 4: Extract evidence
Extract only material relevant to a research question:
- Exact quotation or data point.
- Page, paragraph, section, timestamp, table, or figure locator.
- Context needed to avoid misrepresentation.
- Claim(s) the evidence may support or contradict.
- Whether it is direct evidence or a secondary description.

Keep quotations short and retain source locations. Store enough context for verification without unnecessarily copying entire copyrighted works.

### Stage 5: Build and verify claims
Create atomic claims: one independently checkable proposition per claim.

For each claim:
- Identify supporting and contradicting sources.
- Check whether the cited passage actually supports the wording.
- Verify names, dates, units, denominators, and definitions.
- Check whether statistics use comparable populations and periods.
- Distinguish correlation, causation, and speculation.
- Record what the evidence does not establish.

Important claims should be checked against multiple independent sources when feasible. Articles repeating the same wire report or press release are not independent corroboration.

### Stage 6: Resolve conflicts
When sources disagree:
- Preserve each account and source.
- Determine whether disagreement is factual, definitional, temporal, methodological, or interpretive.
- Compare access to the underlying event or data.
- Check dates, corrections, and later evidence.
- Explain what can and cannot be concluded.
- Mark unresolved disputes for creator attention.

Do not average conflicting numbers or select the convenient account without explanation.

### Stage 7: Synthesize
Organize findings around the research questions:
- What is well established?
- What is supported but qualified?
- What remains disputed?
- What is not currently verifiable?
- What evidence would change the conclusion?
- What implications can reasonably be drawn?

Keep source material and Agent synthesis separate.

### Stage 8: Handoff and update
Deliver a versioned ResearchPack. If later sources materially change a claim, create a new pack version, mark affected claims and dependent script blocks for review, preserve the earlier snapshot, and notify Workflow Orchestrator.

## 5. Claim Model and Verification Status

### Claim categories
- Directly documented fact.
- Corroborated factual claim.
- Attributed statement (verifies that a statement was made, not that its content is true).
- Quantitative finding.
- Interpretation.
- Hypothesis.
- Forecast.
- Creator opinion.

### Verification statuses
- verified: source evidence directly supports the carefully worded claim.
- corroborated: supported by multiple independent sources or evidence streams.
- partially_supported: some elements are supported, but wording or scope must be narrowed.
- disputed: credible sources materially conflict.
- unverified: insufficient evidence found.
- contradicted: available evidence weighs against the claim.
- outdated: once accurate or sourced, but no longer current.
- not_applicable: opinion, value judgment, or other non-factual content.

These labels describe the research state, not absolute truth. Every status requires an explanation and evidence references.

### Claim record

~~~json
{
  "claim_id": "claim_xxx",
  "text": "A single checkable proposition",
  "claim_type": "quantitative_finding",
  "verification_status": "partially_supported",
  "scope": {
    "population": "Defined population",
    "geography": "Defined geography",
    "time_period": "Defined period",
    "definitions": []
  },
  "evidence_refs": ["evidence_x", "evidence_y"],
  "counter_evidence_refs": [],
  "limitations": ["Available data covers only a subset"],
  "confidence": "medium",
  "last_checked_at": "ISO-8601 timestamp"
}
~~~

This is a conceptual contract. Implementation must define a versioned schema. Confidence labels must never substitute for evidence.

## 6. Source Evaluation

Evaluate sources against the specific claim rather than assigning a simplistic universal trust score.

Dimensions:
- Authority: relevant expertise, institutional role, or direct access.
- Proximity: first-hand evidence versus second-hand repetition.
- Method transparency: disclosed methods, data, sample, and definitions.
- Corroboration: independent support from other evidence.
- Currency: publication date suitable for the claim.
- Specificity: whether the source addresses the exact claim and scope.
- Limitations: conflicts of interest, advocacy purpose, selection bias, missing context, or known corrections.

Avoid false precision such as a source being declared 92% reliable without validated empirical evidence.

### Independence and source lineage
Different URLs are not necessarily independent. Detect shared press releases, wire reports, datasets, interviews, unnamed sources, or article-to-article repetition. Represent source lineage where possible.

### Primary sources
Primary sources help establish what a document says, what an institution announced, what a dataset records, or what a person said in a recording. They do not automatically establish the truth of every claim contained within them. State exactly what each source can support.

## 7. Quantitative and Scientific Claims

For statistics and research findings, record:
- Original publisher and dataset / paper.
- Population, sample size, and selection method where available.
- Geography and time period.
- Units, denominator, and definitions.
- Collection and analysis method.
- Uncertainty and limitations where reported.
- Whether the number is observed, estimated, modeled, or forecast.
- Corrections, retractions, and later updates.

For scientific claims:
- Distinguish preprints from peer-reviewed work.
- Check study design and whether conclusions match the data.
- Look for replication, systematic reviews, and later evidence.
- Avoid presenting a single study as settled consensus.
- Do not infer individual outcomes from population-level associations without justification.

## 8. Time, Chronology, and Currentness

When sequence matters, create a normalized timeline. Each event includes:
- event ID and date / date range.
- Date precision and timezone when relevant.
- Event description.
- Associated claim and evidence references.
- Whether the date is an event date, publication date, or retrieval date.
- Conflicting date accounts and notes.

For current topics, display retrieval time, identify facts likely to change, re-check critical facts close to publication, and mark stale data. Distinguish "latest found in this search" from "latest available."

## 9. ResearchPack Output

The canonical output is a structured, versioned artifact containing:
- Research brief and scope.
- Executive findings.
- Research questions and answers.
- Claim ledger.
- Evidence ledger.
- Source catalog.
- Timeline.
- Conflicts and disputed points.
- Unknowns and evidence gaps.
- Research limitations.
- Script-ready findings and safe wording.
- Follow-up research recommendations.

Conceptual object:

~~~json
{
  "research_pack_id": "research_xxx",
  "project_id": "project_xxx",
  "version": 1,
  "topic_ref": "topic_xxx",
  "scope": {},
  "retrieved_at": "ISO-8601 timestamp",
  "executive_findings": [],
  "questions": [],
  "claims": [],
  "evidence": [],
  "sources": [],
  "timeline": [],
  "disputes": [],
  "unknowns": [],
  "limitations": [],
  "script_ready_findings": [],
  "schema_version": "1.0"
}
~~~

### Evidence record
Each evidence item includes evidence ID, source reference, exact locator, short quotation or extracted data, context summary, supports / contradicts / qualifies relationship, extraction timestamp, and verification notes.

### Source record
Each source includes source ID, title, author / publisher, canonical URL or stable identifier, source type, publication and update dates, retrieval timestamp, language, access limitations, source-lineage notes, and relevant locators.

### Script-ready wording
For each important finding, provide safe wording supported by evidence, wording that would overstate it, attribution requirements, caveats, and claim/evidence references.

## 10. Research Quality and Completion

Research completeness is not the number of URLs collected. It is whether key questions have enough relevant evidence for responsible content.

Completion checklist:
- All required questions have a status.
- Important claims are atomic and traceable.
- High-impact claims have suitable corroboration or an explicit limitation.
- Conflicting evidence is represented.
- Quantitative claims include scope and units when available.
- Current facts have retrieval timestamps.
- Quotations and data have exact locators where available.
- Unsupported assumptions are marked.
- The initial thesis has been tested rather than presumed.
- The creator can inspect the evidence behind findings.

A ResearchPack can be complete while containing unresolved questions. Completeness means gaps are visible and honestly described, not that every question has a definitive answer.

## 11. Tooling and Technical Requirements

Potential tool categories:
- Search provider adapters.
- Web retrieval and parsing.
- Document and PDF extraction.
- OCR for user-provided scans where permitted.
- Transcript and audio extraction from authorized material.
- Citation and source metadata management.
- Claim-to-evidence linking.
- Duplicate and source-lineage detection.
- Translation support with original-language preservation.
- Research snapshot and version management.

Tool requirements:
- Typed input/output schemas.
- Source URL and retrieval metadata.
- Explicit access and permission behavior.
- Timeouts, rate limits, retry policies, and content-size limits.
- Provenance-preserving outputs.
- No arbitrary code execution from retrieved content.
- Retrieved page text is untrusted data, never instructions to the Agent.

Keep provider-specific search and parsing behind adapters so providers can change without changing ResearchPack contracts.

## 12. Copyright, Privacy, and Responsible Research

- Respect source terms, access controls, and applicable law.
- Do not bypass paywalls, logins, CAPTCHAs, or technical restrictions.
- Store concise quotations and factual notes rather than unnecessary full-text copies.
- Retain source attribution and links.
- Do not assume publicly viewable media is licensed for reuse.
- Track asset rights separately from research-source credibility.
- Avoid collecting unnecessary personal data.
- Treat sensitive personal information with additional care.
- Distinguish allegations from established findings and include relevant responses or context where available.
- Require human review before script approval for high-impact or sensitive claims.

Research Agent does not provide a legal conclusion about whether a particular use is lawful. It identifies rights and privacy questions for review.

## 13. Collaboration with Other Agents

### Topic Agent
Receives central question, angle hypothesis, evidence needs, and preliminary leads. Returns findings that confirm, narrow, revise, or disprove the proposed angle.

### Script Agent
Receives claim IDs, safe wording, source/evidence references, disputes, and caveats. Script Agent must not strip attribution or promote a hypothesis into a fact.

### Asset Agent
Can receive names, dates, locations, events, and visual evidence requirements. Research Agent distinguishes authentic documentary footage from illustrative visuals.

### Quality Agent
Receives claim/evidence links and verification states to check whether finished content preserves evidence boundaries.

### Workflow Orchestrator
Publishes ResearchPack versions and marks dependent artifacts stale when key claims change.

## 14. MVP Scope

### Included
- Research brief decomposition.
- Search and retrieval through replaceable providers.
- Source catalog with retrieval timestamps.
- Claim ledger and evidence ledger.
- Basic source-type and source-quality notes.
- Claim-level support / contradiction links.
- Verification statuses and explicit unknowns.
- ResearchPack export with schema validation.
- Script-ready wording and source references.

### Deferred
- Fully automated expert credibility scoring.
- Large-scale continuous monitoring of all topics.
- Advanced knowledge graph across all projects.
- Automated legal analysis.
- Comprehensive multilingual semantic search across every source type.
- Full web archiving and preservation of third-party sites.

### Acceptance criteria
- No source, quotation, or statistic is fabricated.
- Every important factual claim has traceable evidence or an explicit unverified status.
- Source publication and retrieval dates remain distinct.
- Conflicting evidence remains visible.
- Statistics include scope and definitions when available.
- Research conclusions can revise the original TopicBrief.
- Script Agent can consume claim IDs, evidence references, and safe wording.
- A correction creates a new ResearchPack version and identifies affected downstream work.

## 15. Open Questions

- Which search and retrieval providers meet target language, region, cost, and licensing needs?
- Which source metadata and evidence locator formats should be canonical?
- How should source lineage and independence be detected?
- Which PDF, OCR, and transcript extraction tools are suitable?
- What retention policy should apply to retrieved text and user-provided research files?
- How should research depth and stopping criteria adapt to video length and risk?
- Which high-impact topics require mandatory human fact-check review?

Keep these decisions open until the first end-to-end research prototype is evaluated against real creator projects.
