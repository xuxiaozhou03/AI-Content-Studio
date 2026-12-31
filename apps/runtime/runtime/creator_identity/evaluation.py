from dataclasses import dataclass

from .models import CreatorAsset, SourceKind, StyleEvidence


STRUCTURAL_THRESHOLDS = {
    "provenance_accuracy": 1.0,
    "traceability_completeness": 1.0,
}


@dataclass(frozen=True)
class EvaluationCase:
    evidence_id: str
    expected_dimension: str
    expected_source_kind: SourceKind


@dataclass(frozen=True)
class EvaluationReport:
    total_cases: int
    dimension_accuracy: float
    provenance_accuracy: float
    traceability_completeness: float


def evaluate_evidence(
    cases: list[EvaluationCase],
    evidence_by_id: dict[str, StyleEvidence],
    assets_by_id: dict[str, CreatorAsset],
) -> EvaluationReport:
    if not cases:
        raise ValueError("评估集不能为空。")

    dimension_correct = 0
    provenance_correct = 0
    traceable = 0

    for case in cases:
        evidence = evidence_by_id.get(case.evidence_id)
        if evidence is None:
            continue

        if evidence.dimension == case.expected_dimension:
            dimension_correct += 1

        asset = assets_by_id.get(evidence.source_asset_id)
        if (
            asset is not None
            and evidence.source_kind is case.expected_source_kind
            and asset.source_kind is case.expected_source_kind
        ):
            provenance_correct += 1

        if (
            asset is not None
            and evidence.source_excerpt.strip()
            and evidence.applicability.strip()
        ):
            traceable += 1

    total = len(cases)
    return EvaluationReport(
        total_cases=total,
        dimension_accuracy=dimension_correct / total,
        provenance_accuracy=provenance_correct / total,
        traceability_completeness=traceable / total,
    )
