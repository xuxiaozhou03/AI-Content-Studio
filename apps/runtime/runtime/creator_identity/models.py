from dataclasses import dataclass, field
from enum import Enum


class SourceKind(str, Enum):
    REFERENCE = "reference"
    PRACTICE = "practice"


class EvidenceStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"


class FeedbackDecision(str, Enum):
    ACCEPTED = "accepted"
    REJECTED = "rejected"


@dataclass(frozen=True)
class CreatorAsset:
    asset_id: str
    title: str
    source_kind: SourceKind
    rights_note: str
    analysis_allowed: bool


@dataclass(frozen=True)
class StyleObservation:
    dimension: str
    summary: str
    source_excerpt: str
    confidence: float
    applicability: str


@dataclass
class StyleEvidence:
    evidence_id: str
    dimension: str
    summary: str
    source_asset_id: str
    source_kind: SourceKind
    source_excerpt: str
    confidence: float
    applicability: str
    status: EvidenceStatus = EvidenceStatus.PENDING
    review_note: str | None = None


@dataclass
class StyleHypothesis:
    hypothesis_id: str
    dimension: str
    statement: str
    evidence_ids: list[str] = field(default_factory=list)
    source_asset_ids: list[str] = field(default_factory=list)
    stable: bool = False


@dataclass
class ReferenceMethod:
    method_id: str
    dimension: str
    statement: str
    evidence_ids: list[str] = field(default_factory=list)
    source_asset_ids: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class FeedbackEvent:
    event_id: str
    evidence_id: str
    decision: FeedbackDecision
    reason: str


@dataclass(frozen=True)
class ProfileVersion:
    version: int
    label: str
    detail: str


@dataclass
class CreatorIdentitySnapshot:
    assets: dict[str, CreatorAsset]
    evidence: dict[str, StyleEvidence]
    hypotheses: dict[str, StyleHypothesis]
    reference_methods: dict[str, ReferenceMethod]
    feedback: list[FeedbackEvent]
    version: int
    history: list[ProfileVersion]
