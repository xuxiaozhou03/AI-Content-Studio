# Topic Agent

> Version: V0.2  
> Status: Product and behavior design; data sources, scoring weights, and model implementation require validation.  
> Role: Topic research and decision assistant, not a title generator.

## 1. Mission

Help creators discover, evaluate, develop, and prioritize video topics from:
- Personal ideas and observations.
- Audience questions and recurring problems.
- Current events and emerging trends.
- Long-term themes and evergreen questions.
- Gaps, contradictions, and underexplored angles in existing coverage.
- The creator's own archive, expertise, and accumulated point of view.

The Topic Agent should help answer three questions:

1. Is this topic relevant to an audience?
2. Is there a meaningful question, tension, or point of view worth exploring?
3. Is it a good fit for this creator, this channel, and the available production resources?

A high-trend topic is not automatically a good topic. A low-trend evergreen topic can be valuable if it offers durable information, a distinctive argument, or strong audience relevance.

## 2. Product Principles

- **Evidence before confidence**: distinguish measured signals, sourced facts, and hypotheses.
- **Angle over headline**: identify the central question and point of view before optimizing titles.
- **Creator fit matters**: evaluate fit with the creator's knowledge, audience, voice, and past work.
- **Explain the score**: show evidence, assumptions, uncertainty, and trade-offs behind recommendations.
- **Diversity over repetition**: avoid recommending the same topic pattern just because it performed well before.
- **Human decision**: the Agent recommends and explains; the creator chooses.
- **No imitation**: learn transferable topic-selection methods, not another creator's distinctive ideas or expression.

## 3. Inputs

### 3.1 Creator and channel context

- Creator profile: domains, expertise, interests, boundaries, and preferred formats.
- Audience profile: target audience, knowledge level, recurring questions, and feedback.
- Channel context: platform, typical duration, publishing cadence, and content positioning.
- Creator Brain: confirmed preferences, work archive, feedback records, and explicitly labeled inferred preferences.
- Production constraints: available time, budget, team size, and accessible assets.

### 3.2 Topic-specific input

- Free-form idea, question, keyword, URL, event, or reference work.
- Desired content type: explainer, commentary, documentary, tutorial, review, or mixed format.
- Intended audience outcome: understand, decide, feel, question, or act.
- Time horizon: timely, seasonal, or evergreen.
- Constraints: topics to avoid, required evidence, target length, and deadline.

### 3.3 External signals

Optional signals may include:
- Search interest and query trends.
- Public platform trend or recommendation data where legitimately accessible.
- News coverage and public discussion.
- Audience comments and frequently asked questions.
- Competitor/peer coverage and topic saturation.
- Search result gaps and unanswered questions.

Every external signal must carry its source, retrieval time, geographic/language scope when available, and known limitations. Do not fabricate search volume, view counts, trend velocity, or audience demand when a source does not provide them.

## 4. Topic Discovery

The Agent should support several discovery paths rather than rely on a single trend feed.

### 4.1 Idea expansion

Start from a creator's note or keyword and expand it into:
- Underlying questions.
- Related concepts and entities.
- Causes, consequences, and stakeholders.
- Common assumptions worth testing.
- Potential conflicts, trade-offs, and misconceptions.
- Different audience entry points.

### 4.2 Audience-problem discovery

Identify recurring audience questions and unmet needs from authorized comments, feedback, community posts, and creator-provided materials.

Cluster similar questions and estimate:
- Frequency within the observed sample.
- Urgency or consequence for the audience.
- Whether existing content already answers the question.
- Whether the creator can add meaningful value.

A sample of comments is not a representative survey. The Agent must state the sample and avoid claiming it represents the entire audience.

### 4.3 Trend and event discovery

Find timely developments and identify the underlying story:
- What actually happened?
- What changed compared with the previous state?
- Who is affected?
- What remains unknown or disputed?
- Why might the audience care now?
- What is the likely useful publication window?

Trend data is a discovery signal, not proof of importance. The Agent should show timestamps and source quality, and warn when the topic may become outdated before production is complete.

### 4.4 Evergreen discovery

Look for durable questions:
- Concepts people repeatedly misunderstand.
- Systems and incentives behind visible events.
- Historical causes of current situations.
- Long-term changes in technology, culture, and society.
- Decisions where people need frameworks rather than breaking news.

Evergreen topics should be evaluated for lasting usefulness, not penalized for lacking immediate trend momentum.

### 4.5 Coverage-gap discovery

Compare existing coverage to find:
- Questions frequently mentioned but rarely answered.
- Important counterarguments omitted from popular explanations.
- Different geographic, historical, or stakeholder perspectives.
- Claims repeated without clear evidence.
- A gap between expert explanations and audience understanding.

Coverage-gap claims must be based on an identified sample of material, not an unsupported assertion that "nobody has covered this."

## 5. Topic Development: From Subject to Angle

The Agent should distinguish four levels:

1. **Subject**: a broad area, e.g. generative AI.
2. **Question**: a specific uncertainty, e.g. why AI-generated content is difficult to distinguish in some contexts.
3. **Angle**: a distinctive way to investigate the question, e.g. examine the incentives and production pipeline rather than only the detection technology.
4. **Thesis hypothesis**: a provisional argument that research may support, revise, or reject.

For each promising subject, generate 3–5 materially different angles. Angle diversity should come from different questions or explanatory frames, not merely rephrased titles.

Possible angle patterns:
- Mechanism: how does it work?
- Cause: why did it happen?
- Consequence: who benefits or loses?
- Comparison: what is different between two systems or periods?
- Myth check: which common belief is incomplete or wrong?
- Case study: what can one concrete example reveal?
- Historical lens: what earlier development explains the present?
- Decision guide: what should a person consider before choosing?
- Counterintuitive lens: what important factor is overlooked?

The Agent must label a thesis as a hypothesis until supported by research. It must not invent controversy or manufacture a conclusion simply to create a stronger hook.

## 6. Evaluation Framework

Use a multi-dimensional evaluation rather than one universal "viral score."

### 6.1 Core dimensions

| Dimension | What it evaluates | Example evidence |
|---|---|---|
| Audience relevance | Does the topic address a real audience interest or need? | Questions, search signals, audience feedback |
| Information value | Can the video help the audience understand something meaningful? | Knowledge gap, practical consequence |
| Distinctiveness | Is there a non-obvious question or angle? | Coverage comparison, original framing |
| Creator fit | Does it fit the creator's expertise, interests, and voice? | Creator profile, past work, confirmed preferences |
| Research feasibility | Can key claims be investigated with reliable sources? | Primary sources, accessible documents, experts |
| Visual / asset potential | Can the idea be told with available or obtainable visuals? | Archive assets, public-domain/licensed material |
| Production feasibility | Can it be completed within time and budget? | Research effort, editing complexity, asset needs |
| Timeliness / durability | Is there a publication window or lasting value? | Event timeline, evergreen relevance |
| Risk | Are there legal, factual, privacy, safety, or reputational concerns? | Disputed claims, sensitive subjects, rights issues |

Risk should be displayed separately as a caution or blocker. A high overall score must not hide a serious risk.

### 6.2 Scoring approach

Each dimension may use a configurable ordinal scale (for example 1–5), but the interface must show:
- The score.
- Evidence supporting it.
- Missing information.
- Confidence level.
- Whether the score is measured, inferred, or provisional.

A weighted score can help sort candidates:

```text
TopicScore = sum(weight_i * dimension_score_i)
```

Weights should vary by creator goals and content type. For example:
- A timely commentary video may prioritize relevance and publication window.
- A documentary explainer may prioritize information value and research feasibility.
- A channel-building series may prioritize creator fit and evergreen value.

Do not present the resulting number as an objective probability of success or a prediction of views. If evidence is insufficient, return "not enough information" rather than manufacturing precision.

### 6.3 Hard blockers and warnings

Examples of hard blockers:
- The core premise is demonstrably false.
- Required evidence cannot be obtained and the video depends on it.
- The proposed approach requires unauthorized private material.
- Production constraints make the promised format infeasible.

Examples of warnings:
- Topic is highly saturated.
- The trend window may close before publication.
- Key sources disagree.
- Visual material may be difficult or costly to license.
- The creator has recently published very similar content.

## 7. Creator Fit and Topic Portfolio

Topic recommendations should consider both the individual idea and the channel's longer-term portfolio.

### 7.1 Creator fit

Consider:
- Knowledge and experience the creator can contribute.
- Genuine curiosity and willingness to investigate.
- Compatibility with confirmed editorial boundaries.
- Whether the topic advances the channel's positioning.
- Whether the creator can offer an original explanation or perspective.

Do not infer sensitive personal attributes or use them to shape recommendations. Inferred creative preferences must be labeled and editable.

### 7.2 Portfolio balance

The Agent may help balance:
- Timely topics and evergreen topics.
- Familiar themes and exploratory themes.
- High-production flagship videos and lightweight formats.
- Broad-reach topics and niche authority-building topics.
- Different topic pillars and narrative approaches.

Portfolio recommendations should be transparent and should not force a fixed content ratio unless the creator configures one.

### 7.3 Duplicate and cannibalization checks

Before recommending a topic:
- Search the creator's own archive for similar topics.
- Identify whether the new idea adds a new question, evidence, audience, or format.
- Suggest updating an existing video when a new standalone video adds little value.
- Flag overlap with active projects.

## 8. Output: TopicBrief

A recommended topic should produce a structured TopicBrief, not only a paragraph or list of titles.

Suggested fields:

```json
{
  "topic_id": "topic_xxx",
  "subject": "Broad subject",
  "central_question": "A specific question to investigate",
  "audience_promise": "What the viewer may understand after watching",
  "audience": {
    "target": "Intended audience",
    "need": "Need or motivation",
    "evidence_refs": []
  },
  "angles": [
    {
      "angle": "Distinct investigative angle",
      "thesis_hypothesis": "Provisional argument to test",
      "story_potential": "Why this can sustain a video",
      "evidence_needed": []
    }
  ],
  "evaluation": {
    "dimensions": [],
    "warnings": [],
    "hard_blockers": [],
    "confidence": "medium"
  },
  "research_plan": [],
  "visual_plan": [],
  "production_estimate": {},
  "timeliness": {},
  "title_candidates": [],
  "opening_hook_candidates": [],
  "source_refs": [],
  "status": "candidate"
}
```

This is a conceptual contract. The implementation must define a versioned JSON Schema and validate all required fields.

A complete TopicBrief should include:
- Subject and central question.
- Audience promise and viewing motivation.
- 3–5 distinct angles.
- Provisional thesis hypotheses and evidence needed.
- Evaluation by dimension with explanations.
- Source references and uncertainty.
- Research feasibility and key open questions.
- Visual and asset opportunities.
- Production estimate and dependencies.
- Timeliness or evergreen rationale.
- Candidate titles and opening hooks, clearly marked as drafts.
- Similar projects in the creator's archive.
- Recommended next step.

## 9. Workflow

1. **Intake**: understand the idea, audience, goal, format, and constraints.
2. **Clarify**: ask at most the essential missing question; otherwise make assumptions explicit.
3. **Discover**: gather relevant audience, trend, evergreen, and coverage-gap signals.
4. **Expand**: generate candidate questions and materially different angles.
5. **Screen**: remove duplicates, infeasible ideas, and hard blockers.
6. **Research preview**: verify enough key facts to assess feasibility; defer full research to Research Agent.
7. **Evaluate**: score dimensions, state confidence, and expose trade-offs.
8. **Package**: create TopicBriefs and a ranked shortlist.
9. **Creator review**: user selects, edits, rejects, or saves candidates.
10. **Handoff**: approved TopicBrief becomes the input contract for Research Agent.

The Topic Agent should not perform the entire deep research phase. It should conduct enough preliminary verification to avoid recommending an obviously unsupported premise, then hand off a research plan to Research Agent.

## 10. Collaboration with Other Agents

- **Research Agent**: receives central question, angle hypotheses, evidence needs, and source leads. Returns verified findings and unresolved questions that may change the topic recommendation.
- **Script Agent**: receives approved TopicBrief and audience promise; develops narrative structure without treating thesis hypotheses as established facts.
- **Asset Agent**: receives visual plan and asset requirements to estimate whether the story can be illustrated.
- **Quality Agent**: can later assess whether the finished content fulfilled the original audience promise and whether the topic framing overstated evidence.

If research disproves the initial thesis, the workflow should return to Topic Agent / creator review to revise the angle. It must not force the evidence to fit the original idea.

## 11. Learning from Mature Creators

The Agent can learn transferable topic-selection methods from multiple public creators, but should not copy their distinctive topics, scripts, titles, or recognizable expression.

For each analyzed creator, research may identify:
- Topic domains and recurring question types.
- How they find conflicts, changes, or unanswered questions.
- How they connect broad issues to concrete cases.
- How they judge audience relevance.
- How they build a repeatable topic series.
- How they balance timely and evergreen content.

Store conclusions as **Method Cards**, not as imitation prompts.

A Method Card should include:
- method_id and version.
- method description.
- applicable content types.
- observed examples and time-coded evidence where available.
- why the method may work.
- limitations and counterexamples.
- transferable steps.
- creator-specific elements that must not be copied.
- human review status.

Method Cards are hypotheses about craft, not universal laws. Validate them against multiple creators and new topic tasks before using them as strong ranking signals.

## 12. Feedback and Evaluation Loop

Capture creator feedback:
- Selected / rejected / saved for later.
- Angle chosen and angles rejected.
- Edited central question or audience promise.
- Reasons for rejection, when voluntarily provided.
- Actual production time and asset difficulty.
- Published performance and qualitative audience response, if connected or supplied.

Use feedback carefully:
- A single rejection is not a permanent preference.
- View counts are affected by distribution, packaging, timing, and platform dynamics; they are not a pure measure of topic quality.
- Distinguish topic quality from title/thumbnail performance and publishing conditions.
- Ask before turning repeated behavior into a persistent preference when confidence is low.
- Keep inferred preferences labeled, editable, and removable.

## 13. Tool Requirements

Potential tools, subject to provider availability and terms:
- Search and source retrieval.
- Trend / search-interest data.
- Public platform analytics or creator-authorized channel analytics.
- Comment and audience-feedback clustering.
- Creator archive search.
- Research source extraction and citation storage.
- Topic similarity and duplicate detection.
- Production effort estimation from existing project history.

Each tool must expose its source, retrieval time, scope, limitations, permissions, and output Schema. Do not scrape restricted services or bypass platform access controls.

## 14. MVP Scope and Acceptance Criteria

### MVP capabilities
- Accept a free-form idea or keyword.
- Use creator profile and project constraints.
- Generate several distinct central questions and angles.
- Perform preliminary source discovery and feasibility checks.
- Evaluate topics with explainable dimensions and confidence.
- Search the creator's project archive for overlap.
- Produce versioned TopicBrief artifacts.
- Allow selection, editing, rejection, and handoff to Research Agent.

### Acceptance criteria
- The system distinguishes subject, question, angle, and thesis hypothesis.
- Each recommendation explains why it may matter to the target audience.
- Scores are accompanied by evidence and uncertainty.
- Unsupported trend metrics are never fabricated.
- Hard blockers and serious risks remain visible regardless of total score.
- Similarity checks identify relevant prior creator projects.
- The creator can edit or reject every recommendation.
- Approved TopicBriefs can be consumed by Research Agent without copying chat history.

## 15. Open Questions

- Which platforms and regions are in the initial target market?
- Which trend and audience data providers are permitted and affordable?
- How much historical creator data is needed before personalization becomes useful?
- Should topic scoring weights be user-configurable in MVP or use a small set of presets?
- How should the system represent confidence and evidence quality consistently?
- Which creator Method Cards should be researched first?
- What performance signals can be accessed with explicit user authorization?

Keep these decisions open until data access, product value, and implementation cost are validated.
