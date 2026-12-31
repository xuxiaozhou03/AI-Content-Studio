from copy import deepcopy
from uuid import uuid4

from .models import (
    CreatorAsset,
    CreatorIdentitySnapshot,
    EvidenceStatus,
    FeedbackDecision,
    FeedbackEvent,
    ProfileVersion,
    ReferenceMethod,
    SourceKind,
    StyleEvidence,
    StyleHypothesis,
    StyleObservation,
)


VALID_DIMENSIONS = {
    "thinking",
    "narrative",
    "assets",
    "visual",
    "audio",
    "editing",
}


class CreatorIdentityEngine:
    """Separates reference methods from personal style hypotheses."""

    def __init__(self) -> None:
        self._assets: dict[str, CreatorAsset] = {}
        self._evidence: dict[str, StyleEvidence] = {}
        self._hypotheses: dict[str, StyleHypothesis] = {}
        self._reference_methods: dict[str, ReferenceMethod] = {}
        self._feedback: list[FeedbackEvent] = []
        self._version = 1
        self._history = [
            ProfileVersion(
                version=1,
                label="初始档案",
                detail="尚未确认稳定个人风格规则。",
            )
        ]
        self._version_snapshots = {
            1: (deepcopy(self._hypotheses), deepcopy(self._reference_methods))
        }

    def get_snapshot(self) -> CreatorIdentitySnapshot:
        return deepcopy(
            CreatorIdentitySnapshot(
                assets=self._assets,
                evidence=self._evidence,
                hypotheses=self._hypotheses,
                reference_methods=self._reference_methods,
                feedback=self._feedback,
                version=self._version,
                history=self._history,
            )
        )

    def ingest_asset(
        self,
        asset: CreatorAsset,
        observations: list[StyleObservation],
    ) -> list[StyleEvidence]:
        if asset.asset_id in self._assets:
            raise ValueError("作品 ID 已存在。")
        if not asset.title.strip() or not asset.rights_note.strip():
            raise ValueError("作品名称和来源/许可说明不能为空。")
        if not asset.analysis_allowed:
            raise PermissionError("该作品尚未获得分析许可。")

        for observation in observations:
            self._validate_observation(observation)

        self._assets[asset.asset_id] = asset
        created: list[StyleEvidence] = []
        for observation in observations:
            evidence = StyleEvidence(
                evidence_id=uuid4().hex,
                dimension=observation.dimension,
                summary=observation.summary.strip(),
                source_asset_id=asset.asset_id,
                source_kind=asset.source_kind,
                source_excerpt=observation.source_excerpt.strip(),
                confidence=observation.confidence,
                applicability=observation.applicability.strip(),
            )
            self._evidence[evidence.evidence_id] = evidence
            created.append(deepcopy(evidence))
        return created

    def record_feedback(
        self,
        evidence_id: str,
        decision: FeedbackDecision,
        reason: str,
    ) -> None:
        evidence = self._evidence.get(evidence_id)
        if evidence is None:
            raise KeyError("找不到对应的风格证据。")
        if not reason.strip():
            raise ValueError("审核原因不能为空。")

        evidence.status = EvidenceStatus(decision.value)
        evidence.review_note = reason.strip()
        self._feedback.append(
            FeedbackEvent(
                event_id=uuid4().hex,
                evidence_id=evidence_id,
                decision=decision,
                reason=reason.strip(),
            )
        )

        if evidence.source_kind is SourceKind.REFERENCE:
            self._apply_reference_feedback(evidence, decision)
            return

        if decision is FeedbackDecision.ACCEPTED:
            self._upsert_practice_hypothesis(evidence)
        else:
            self._remove_rejected_practice_evidence(evidence)

    def promote_hypothesis(self, hypothesis_id: str) -> int:
        hypothesis = self._hypotheses.get(hypothesis_id)
        if hypothesis is None:
            raise KeyError("找不到对应的个人风格假设。")
        if hypothesis.stable:
            raise ValueError("该风格规则已经确认。")

        supporting_evidence = [
            self._evidence[evidence_id]
            for evidence_id in hypothesis.evidence_ids
            if evidence_id in self._evidence
        ]
        distinct_assets = {
            item.source_asset_id
            for item in supporting_evidence
            if item.source_kind is SourceKind.PRACTICE
        }
        if (
            len(distinct_assets) < 2
            or len(supporting_evidence) != len(hypothesis.evidence_ids)
            or any(item.status is not EvidenceStatus.ACCEPTED for item in supporting_evidence)
            or any(item.source_kind is not SourceKind.PRACTICE for item in supporting_evidence)
        ):
            raise ValueError(
                "至少需要来自两份不同个人作品、且均已采纳的证据，才能确认稳定规则。"
            )

        hypothesis.stable = True
        self._record_version(
            "确认个人风格规则",
            hypothesis.statement,
        )
        return self._version

    def rollback(self, target_version: int) -> int:
        saved = self._version_snapshots.get(target_version)
        if saved is None:
            raise KeyError("目标档案版本不存在。")

        self._hypotheses = deepcopy(saved[0])
        self._reference_methods = deepcopy(saved[1])
        self._record_version(
            "回滚个人风格档案",
            "恢复版本 v" + str(target_version) + " 的已确认规则。",
        )
        return self._version

    def _validate_observation(self, observation: StyleObservation) -> None:
        if observation.dimension not in VALID_DIMENSIONS:
            raise ValueError("不支持的风格维度：" + observation.dimension)
        if not observation.summary.strip():
            raise ValueError("风格判断不能为空。")
        if not observation.source_excerpt.strip():
            raise ValueError("证据必须保留可追溯的来源片段。")
        if not observation.applicability.strip():
            raise ValueError("证据必须说明适用范围。")
        if not 0 <= observation.confidence <= 1:
            raise ValueError("置信度必须在 0 到 1 之间。")

    def _apply_reference_feedback(
        self,
        evidence: StyleEvidence,
        decision: FeedbackDecision,
    ) -> None:
        existing = next(
            (
                item
                for item in self._reference_methods.values()
                if evidence.evidence_id in item.evidence_ids
            ),
            None,
        )
        if decision is FeedbackDecision.REJECTED:
            if existing is not None:
                existing.evidence_ids.remove(evidence.evidence_id)
                if not existing.evidence_ids:
                    self._reference_methods.pop(existing.method_id)
                self._record_version(
                    "撤销参考方法",
                    "参考证据被拒绝：" + evidence.summary,
                )
            return

        if existing is not None:
            return
        method = ReferenceMethod(
            method_id=uuid4().hex,
            dimension=evidence.dimension,
            statement=evidence.summary,
            evidence_ids=[evidence.evidence_id],
            source_asset_ids=[evidence.source_asset_id],
        )
        self._reference_methods[method.method_id] = method
        self._record_version(
            "采纳参考方法",
            evidence.summary,
        )

    def _upsert_practice_hypothesis(self, evidence: StyleEvidence) -> None:
        candidate = next(
            (
                item
                for item in self._hypotheses.values()
                if item.dimension == evidence.dimension and not item.stable
            ),
            None,
        )
        if candidate is None:
            candidate = StyleHypothesis(
                hypothesis_id=uuid4().hex,
                dimension=evidence.dimension,
                statement=evidence.summary,
            )
            self._hypotheses[candidate.hypothesis_id] = candidate

        if evidence.evidence_id not in candidate.evidence_ids:
            candidate.evidence_ids.append(evidence.evidence_id)
        if evidence.source_asset_id not in candidate.source_asset_ids:
            candidate.source_asset_ids.append(evidence.source_asset_id)
        candidate.statement = evidence.summary

    def _remove_rejected_practice_evidence(self, evidence: StyleEvidence) -> None:
        affected = [
            item
            for item in self._hypotheses.values()
            if evidence.evidence_id in item.evidence_ids
        ]
        for hypothesis in affected:
            hypothesis.evidence_ids.remove(evidence.evidence_id)
            remaining = [
                self._evidence[item_id]
                for item_id in hypothesis.evidence_ids
                if item_id in self._evidence
                and self._evidence[item_id].status is EvidenceStatus.ACCEPTED
            ]
            if not remaining:
                self._hypotheses.pop(hypothesis.hypothesis_id)
                if hypothesis.stable:
                    self._record_version(
                        "稳定规则撤销",
                        "所有支撑证据均已撤回：" + hypothesis.statement,
                    )
                continue
            hypothesis.source_asset_ids = list(
                dict.fromkeys(item.source_asset_id for item in remaining)
            )
            hypothesis.statement = remaining[0].summary
            if hypothesis.stable:
                hypothesis.stable = False
                self._record_version(
                    "稳定规则退回待验证",
                    "支撑证据被撤回：" + hypothesis.statement,
                )

    def _record_version(self, label: str, detail: str) -> None:
        self._version += 1
        self._history.insert(
            0,
            ProfileVersion(
                version=self._version,
                label=label,
                detail=detail,
            ),
        )
        self._version_snapshots[self._version] = (
            deepcopy(self._hypotheses),
            deepcopy(self._reference_methods),
        )
