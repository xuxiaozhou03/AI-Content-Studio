import json
import unittest
from pathlib import Path

from runtime.creator_identity.engine import CreatorIdentityEngine
from runtime.creator_identity.evaluation import (
    STRUCTURAL_THRESHOLDS,
    EvaluationCase,
    evaluate_evidence,
)
from runtime.creator_identity.models import (
    CreatorAsset,
    EvidenceStatus,
    FeedbackDecision,
    SourceKind,
    StyleObservation,
)
from runtime.creator_identity.pipeline import CreatorIdentityPipeline


class FixtureAnalysisProvider:
    provider_id = "fixture-analysis-provider"

    def analyze(self, asset: CreatorAsset) -> list[StyleObservation]:
        if asset.asset_id == "reference-01":
            return [
                StyleObservation(
                    dimension="narrative",
                    summary="开场先提出反常识问题。",
                    source_excerpt="参考作品开头通过问题制造认知反差。",
                    confidence=0.9,
                    applicability="只作为叙事方法参考。",
                )
            ]
        return [
            StyleObservation(
                dimension="thinking",
                summary="先给出判断，再解释原因。",
                source_excerpt="个人作品开场先给判断，后续逐层展开理由。",
                confidence=0.84,
                applicability="观点型内容；需要具体论据支撑。",
            )
        ]


def make_asset(
    asset_id: str,
    source_kind: SourceKind = SourceKind.PRACTICE,
) -> CreatorAsset:
    return CreatorAsset(
        asset_id=asset_id,
        title=asset_id,
        source_kind=source_kind,
        rights_note="本人原创或已获得分析许可。",
        analysis_allowed=True,
    )


def make_observation(summary: str = "先给判断，再展开原因。") -> StyleObservation:
    return StyleObservation(
        dimension="thinking",
        summary=summary,
        source_excerpt="作品开头先提出判断，后续给出解释。",
        confidence=0.82,
        applicability="观点型视频。",
    )


class CreatorIdentityEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = CreatorIdentityEngine()

    def test_reference_learning_never_creates_personal_hypothesis(self) -> None:
        asset = make_asset("reference-01", SourceKind.REFERENCE)
        evidence = self.engine.ingest_asset(asset, [make_observation()])
        self.engine.record_feedback(
            evidence[0].evidence_id,
            FeedbackDecision.ACCEPTED,
            "可借鉴，但不是我的个人风格。",
        )

        snapshot = self.engine.get_snapshot()
        self.assertEqual(snapshot.hypotheses, {})
        self.assertEqual(len(snapshot.reference_methods), 1)

    def test_reference_methods_are_versioned_and_rollbackable(self) -> None:
        evidence = self.engine.ingest_asset(
            make_asset("reference-01", SourceKind.REFERENCE),
            [make_observation()],
        )
        self.engine.record_feedback(
            evidence[0].evidence_id,
            FeedbackDecision.ACCEPTED,
            "仅作为参考方法保存。",
        )
        self.assertEqual(self.engine.get_snapshot().version, 2)
        self.assertEqual(len(self.engine.get_snapshot().reference_methods), 1)

        self.engine.rollback(1)
        snapshot = self.engine.get_snapshot()

        self.assertEqual(snapshot.version, 3)
        self.assertEqual(snapshot.reference_methods, {})

    def test_single_practice_asset_cannot_become_stable_rule(self) -> None:
        evidence = self.engine.ingest_asset(make_asset("practice-01"), [make_observation()])
        self.engine.record_feedback(
            evidence[0].evidence_id,
            FeedbackDecision.ACCEPTED,
            "这符合我的表达习惯。",
        )
        hypothesis_id = next(iter(self.engine.get_snapshot().hypotheses))

        with self.assertRaisesRegex(ValueError, "两份不同个人作品"):
            self.engine.promote_hypothesis(hypothesis_id)

    def test_two_distinct_practice_assets_can_promote_a_stable_rule(self) -> None:
        first = self.engine.ingest_asset(make_asset("practice-01"), [make_observation()])
        second = self.engine.ingest_asset(
            make_asset("practice-02"),
            [make_observation("先提出判断，再用案例支撑。")],
        )
        for item in first + second:
            self.engine.record_feedback(
                item.evidence_id,
                FeedbackDecision.ACCEPTED,
                "在不同作品中重复出现。",
            )

        hypothesis_id = next(iter(self.engine.get_snapshot().hypotheses))
        version = self.engine.promote_hypothesis(hypothesis_id)
        snapshot = self.engine.get_snapshot()

        self.assertEqual(version, 2)
        self.assertTrue(snapshot.hypotheses[hypothesis_id].stable)

    def test_rejecting_evidence_demotes_a_stable_rule(self) -> None:
        first = self.engine.ingest_asset(make_asset("practice-01"), [make_observation()])
        second = self.engine.ingest_asset(make_asset("practice-02"), [make_observation()])
        for item in first + second:
            self.engine.record_feedback(
                item.evidence_id,
                FeedbackDecision.ACCEPTED,
                "已确认。",
            )
        hypothesis_id = next(iter(self.engine.get_snapshot().hypotheses))
        self.engine.promote_hypothesis(hypothesis_id)

        self.engine.record_feedback(
            first[0].evidence_id,
            FeedbackDecision.REJECTED,
            "重新检查后发现这是单个项目的限制。",
        )
        snapshot = self.engine.get_snapshot()

        self.assertFalse(snapshot.hypotheses[hypothesis_id].stable)
        self.assertEqual(snapshot.hypotheses[hypothesis_id].source_asset_ids, ["practice-02"])

    def test_profile_can_rollback_to_a_previous_version(self) -> None:
        first = self.engine.ingest_asset(make_asset("practice-01"), [make_observation()])
        second = self.engine.ingest_asset(make_asset("practice-02"), [make_observation()])
        for item in first + second:
            self.engine.record_feedback(
                item.evidence_id,
                FeedbackDecision.ACCEPTED,
                "确认。",
            )
        hypothesis_id = next(iter(self.engine.get_snapshot().hypotheses))
        self.engine.promote_hypothesis(hypothesis_id)

        new_version = self.engine.rollback(1)
        snapshot = self.engine.get_snapshot()

        self.assertEqual(new_version, 3)
        self.assertEqual(snapshot.hypotheses, {})

    def test_pipeline_preserves_asset_provenance(self) -> None:
        pipeline = CreatorIdentityPipeline(self.engine, FixtureAnalysisProvider())
        asset = make_asset("reference-01", SourceKind.REFERENCE)
        evidence = pipeline.analyze_asset(asset)

        self.assertEqual(evidence[0].source_kind, SourceKind.REFERENCE)
        self.assertEqual(evidence[0].source_asset_id, asset.asset_id)
        self.assertEqual(evidence[0].status, EvidenceStatus.PENDING)

    def test_analysis_permission_is_required(self) -> None:
        asset = CreatorAsset(
            asset_id="restricted-reference",
            title="未经许可的参考作品",
            source_kind=SourceKind.REFERENCE,
            rights_note="来源许可未确认。",
            analysis_allowed=False,
        )

        with self.assertRaisesRegex(PermissionError, "尚未获得分析许可"):
            self.engine.ingest_asset(asset, [make_observation()])

    def test_evaluation_fixture_contains_source_and_dimension_annotations(self) -> None:
        fixture_path = (
            Path(__file__).parent / "fixtures" / "creator_identity_eval.json"
        )
        cases = json.loads(fixture_path.read_text(encoding="utf-8"))

        self.assertGreaterEqual(len(cases), 3)
        self.assertTrue(
            all(
                {"case_id", "source_kind", "dimension", "expected_property"} <= case.keys()
                for case in cases
            )
        )

    def test_evaluation_reports_dimension_provenance_and_traceability(self) -> None:
        evidence = self.engine.ingest_asset(make_asset("practice-01"), [make_observation()])
        item = evidence[0]
        report = evaluate_evidence(
            [
                EvaluationCase(
                    evidence_id=item.evidence_id,
                    expected_dimension="thinking",
                    expected_source_kind=SourceKind.PRACTICE,
                )
            ],
            {item.evidence_id: item},
            {"practice-01": make_asset("practice-01")},
        )

        self.assertEqual(report.total_cases, 1)
        self.assertEqual(report.dimension_accuracy, 1.0)
        self.assertEqual(report.provenance_accuracy, 1.0)
        self.assertEqual(report.traceability_completeness, 1.0)
        self.assertGreaterEqual(
            report.provenance_accuracy,
            STRUCTURAL_THRESHOLDS["provenance_accuracy"],
        )
        self.assertGreaterEqual(
            report.traceability_completeness,
            STRUCTURAL_THRESHOLDS["traceability_completeness"],
        )


if __name__ == "__main__":
    unittest.main()
