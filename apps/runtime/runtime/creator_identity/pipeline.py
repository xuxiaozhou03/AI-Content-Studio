from typing import Protocol

from .engine import CreatorIdentityEngine
from .models import CreatorAsset, StyleEvidence, StyleObservation


class AnalysisProvider(Protocol):
    """Provider contract for local or remote multimodal analysis adapters."""

    provider_id: str

    def analyze(self, asset: CreatorAsset) -> list[StyleObservation]:
        """Return observations with source excerpts and applicability notes."""


class CreatorIdentityPipeline:
    def __init__(
        self,
        engine: CreatorIdentityEngine,
        provider: AnalysisProvider,
    ) -> None:
        self._engine = engine
        self._provider = provider

    def analyze_asset(self, asset: CreatorAsset) -> list[StyleEvidence]:
        observations = self._provider.analyze(asset)
        return self._engine.ingest_asset(asset, observations)
