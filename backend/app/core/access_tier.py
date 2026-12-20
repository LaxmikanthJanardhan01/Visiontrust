"""AccessTier definitions, resource bounds, and explicit UNAVAILABLE check semantics."""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum


class AccessTier(IntEnum):
    """Explicit visibility levels permitted during model/pipeline inspection."""

    BLACK_BOX = 0
    WEIGHTS = 1
    INTERNALS = 2


@dataclass(frozen=True)
class AccessTierPolicy:
    """Capabilities and resource ceilings associated with a granted AccessTier."""

    tier: AccessTier
    label: str
    allowed_checks: tuple[str, ...]
    max_model_mb: int
    max_behavioral_probes: int
    inference_timeout_sec: int


TIER_POLICIES: dict[AccessTier, AccessTierPolicy] = {
    AccessTier.BLACK_BOX: AccessTierPolicy(
        tier=AccessTier.BLACK_BOX,
        label="Tier 0 (Black-Box Identity & Behavioral Probes)",
        allowed_checks=(
            "file_sha256",
            "onnx_structure_check",
            "behavioral_fingerprint",
            "golden_input_battery",
            "black_box_entropy_probe",
        ),
        max_model_mb=512,
        max_behavioral_probes=200,
        inference_timeout_sec=15,
    ),
    AccessTier.WEIGHTS: AccessTierPolicy(
        tier=AccessTier.WEIGHTS,
        label="Tier 1 (Weights & Computational Graph)",
        allowed_checks=(
            "file_sha256",
            "onnx_structure_check",
            "behavioral_fingerprint",
            "golden_input_battery",
            "black_box_entropy_probe",
            "weight_digest",
            "graph_topology_hash",
            "layer_numerical_stats",
        ),
        max_model_mb=512,
        max_behavioral_probes=200,
        inference_timeout_sec=20,
    ),
    AccessTier.INTERNALS: AccessTierPolicy(
        tier=AccessTier.INTERNALS,
        label="Tier 2 (Internals & Deep Sensitivity)",
        allowed_checks=(
            "file_sha256",
            "onnx_structure_check",
            "behavioral_fingerprint",
            "golden_input_battery",
            "black_box_entropy_probe",
            "weight_digest",
            "graph_topology_hash",
            "layer_numerical_stats",
            "internal_activation_stats",
            "trigger_sensitivity_analysis",
        ),
        max_model_mb=512,
        max_behavioral_probes=400,
        inference_timeout_sec=30,
    ),
}

CHECK_REQUIRED_TIER: dict[str, AccessTier] = {
    "file_sha256": AccessTier.BLACK_BOX,
    "onnx_structure_check": AccessTier.BLACK_BOX,
    "behavioral_fingerprint": AccessTier.BLACK_BOX,
    "golden_input_battery": AccessTier.BLACK_BOX,
    "black_box_entropy_probe": AccessTier.BLACK_BOX,
    "weight_digest": AccessTier.WEIGHTS,
    "graph_topology_hash": AccessTier.WEIGHTS,
    "layer_numerical_stats": AccessTier.WEIGHTS,
    "internal_activation_stats": AccessTier.INTERNALS,
    "trigger_sensitivity_analysis": AccessTier.INTERNALS,
}


def evaluate_check_availability(
    *,
    declared_tier: int | AccessTier,
    check_name: str,
) -> dict[str, str | int | bool | None]:
    """Return whether a check can run under declared_tier or must report UNAVAILABLE."""
    granted = AccessTier(int(declared_tier))
    required = CHECK_REQUIRED_TIER.get(check_name)
    if required is None:
        return {
            "check_name": check_name,
            "available": False,
            "status": "UNAVAILABLE",
            "required_tier": None,
            "granted_tier": int(granted),
            "code": "UNKNOWN_CHECK",
            "reason": f"Check '{check_name}' is not registered in the VISIONTRUST capability matrix.",
        }

    if granted < required:
        return {
            "check_name": check_name,
            "available": False,
            "status": "UNAVAILABLE",
            "required_tier": int(required),
            "granted_tier": int(granted),
            "code": "INSUFFICIENT_ACCESS_TIER",
            "reason": (
                f"Check '{check_name}' requires AccessTier {int(required)} ({TIER_POLICIES[required].label}), "
                f"but model was granted AccessTier {int(granted)}."
            ),
        }

    return {
        "check_name": check_name,
        "available": True,
        "status": "AVAILABLE",
        "required_tier": int(required),
        "granted_tier": int(granted),
        "code": None,
        "reason": None,
    }
