"""Explainable CPU dataset integrity detectors (duplicates, labels, quality/outliers, integrity)."""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Any, Literal

import numpy as np

from app.engines.dataset.parsers import ParsedSampleEntry, StructuralIssue

DetectorDisposition = Literal["ACCEPT", "REVIEW", "QUARANTINE"]
DetectorSeverity = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]


@dataclass
class DetectedFinding:
    finding_id: str
    detector_id: str
    attack_class: str
    asset_type: Literal["sample", "contributor", "batch", "dataset"]
    asset_ref: str
    contributor_id: str | None
    batch_id: str | None
    severity: DetectorSeverity
    disposition: DetectorDisposition
    raw_score: float
    confidence: float
    reason: str
    evidence: dict[str, Any]
    limitations: list[str] = field(default_factory=list)


def _new_finding_id() -> str:
    return f"find_{uuid.uuid4().hex[:12]}"


def _hamming_hex64(hex_a: str, hex_b: str) -> int:
    return (int(hex_a, 16) ^ int(hex_b, 16)).bit_count()


def run_dataset_assurance_checks(
    *,
    dataset_id: str,
    samples: list[dict[str, Any]],
    parsed_entries: list[ParsedSampleEntry],
    structural_issues: list[StructuralIssue],
    integrity_report: dict[str, Any],
    near_dup_max_hamming: int = 6,
) -> dict[str, Any]:
    """Run deterministic dataset checks and compute evidence-backed disposition."""
    findings: list[DetectedFinding] = []
    sample_flags: dict[str, str] = {s["sample_id"]: "CLEAN" for s in samples}
    sample_risks: dict[str, float] = {s["sample_id"]: 0.0 for s in samples}

    def _mark_sample(sample_id: str, flag: str, risk: float) -> None:
        prev_risk = sample_risks.get(sample_id, 0.0)
        if risk >= prev_risk:
            sample_risks[sample_id] = round(min(1.0, risk), 4)
            sample_flags[sample_id] = flag

    # 1. Post-ingestion modification / manifest tampering check
    if not integrity_report.get("intact", False):
        findings.append(
            DetectedFinding(
                finding_id=_new_finding_id(),
                detector_id="ManifestIntegrity",
                attack_class="post_ingest_modification",
                asset_type="dataset",
                asset_ref=dataset_id,
                contributor_id=None,
                batch_id=None,
                severity="CRITICAL",
                disposition="QUARANTINE",
                raw_score=1.0,
                confidence=1.0,
                reason=(
                    "Dataset files or manifest digest changed after ingestion "
                    f"(modified={len(integrity_report.get('modified_files', []))}, "
                    f"missing={len(integrity_report.get('missing_files', []))}, "
                    f"unexpected={len(integrity_report.get('unexpected_files', []))})."
                ),
                evidence=integrity_report,
                limitations=[
                    "Cryptographic SHA-256 comparison proves file bytes changed relative to ingestion manifest."
                ],
            )
        )
        for mod in integrity_report.get("modified_files", []):
            for s in samples:
                if s["rel_path"] == mod["rel_path"]:
                    _mark_sample(s["sample_id"], "MODIFIED_POST_INGEST", 1.0)

    # 2. Corrupt / unreadable image detection
    corrupt_count = 0
    for s in samples:
        if not s.get("readable", True):
            corrupt_count += 1
            _mark_sample(s["sample_id"], "CORRUPT_IMAGE", 1.0)
            findings.append(
                DetectedFinding(
                    finding_id=_new_finding_id(),
                    detector_id="ImageValidation",
                    attack_class="corrupt_image",
                    asset_type="sample",
                    asset_ref=s["sample_id"],
                    contributor_id=s.get("contributor_id"),
                    batch_id=s.get("batch_id"),
                    severity="HIGH",
                    disposition="QUARANTINE",
                    raw_score=1.0,
                    confidence=1.0,
                    reason=f"Image '{s['rel_path']}' failed content validation: {s.get('validation_error')}",
                    evidence={
                        "rel_path": s["rel_path"],
                        "image_sha256": s["image_sha256"],
                        "error": s.get("validation_error") or "Unreadable",
                    },
                    limitations=["Structural image decode check only; does not assess semantic label accuracy."],
                )
            )

    # 3. Label & annotation structural validation + COCO bbox pixel dimension cross-check
    sample_by_id = {s["sample_id"]: s for s in samples}
    for entry in parsed_entries:
        sample = sample_by_id.get(entry.sample_id)
        if sample and sample.get("readable") and entry.expected_width is not None and entry.expected_height is not None:
            actual_w, actual_h = sample.get("width"), sample.get("height")
            if actual_w != entry.expected_width or actual_h != entry.expected_height:
                _mark_sample(entry.sample_id, "DIMENSION_MISMATCH", 0.75)
                findings.append(
                    DetectedFinding(
                        finding_id=_new_finding_id(),
                        detector_id="LabelAndSchemaValidation",
                        attack_class="annotation_dimension_mismatch",
                        asset_type="sample",
                        asset_ref=entry.sample_id,
                        contributor_id=entry.contributor_id,
                        batch_id=entry.batch_id,
                        severity="MEDIUM",
                        disposition="REVIEW",
                        raw_score=0.75,
                        confidence=1.0,
                        reason=(
                            f"Annotation metadata dimensions ({entry.expected_width}x{entry.expected_height}) "
                            f"differ from actual image pixels ({actual_w}x{actual_h})."
                        ),
                        evidence={
                            "rel_path": entry.rel_path,
                            "annotated_dims": [entry.expected_width, entry.expected_height],
                            "actual_dims": [actual_w, actual_h],
                        },
                        limitations=["Dimension check compares metadata against decoded PIL pixel dimensions."],
                    )
                )
            for cat_ref, bx, by, bw, bh in entry.bboxes:
                if actual_w and actual_h and (bx + bw > actual_w + 1e-3 or by + bh > actual_h + 1e-3):
                    _mark_sample(entry.sample_id, "BBOX_OUT_OF_BOUNDS", 0.7)
                    findings.append(
                        DetectedFinding(
                            finding_id=_new_finding_id(),
                            detector_id="LabelAndSchemaValidation",
                            attack_class="annotation_bbox_overflow",
                            asset_type="sample",
                            asset_ref=entry.sample_id,
                            contributor_id=entry.contributor_id,
                            batch_id=entry.batch_id,
                            severity="MEDIUM",
                            disposition="REVIEW",
                            raw_score=0.7,
                            confidence=1.0,
                            reason=f"COCO bounding box exceeds decoded image dimensions ({actual_w}x{actual_h}).",
                            evidence={
                                "rel_path": entry.rel_path,
                                "category": str(cat_ref),
                                "bbox": [bx, by, bw, bh],
                                "actual_dims": [actual_w, actual_h],
                            },
                            limitations=["Geometric bounds check only."],
                        )
                    )
                    break

    for issue in structural_issues:
        if issue.asset_type == "sample" and issue.asset_ref in sample_risks:
            _mark_sample(
                issue.asset_ref,
                issue.issue_type,
                0.85 if issue.disposition == "QUARANTINE" else 0.55,
            )
        sample_meta = sample_by_id.get(issue.asset_ref, {})
        findings.append(
            DetectedFinding(
                finding_id=_new_finding_id(),
                detector_id="LabelAndSchemaValidation",
                attack_class=issue.issue_type.lower(),
                asset_type=issue.asset_type,
                asset_ref=issue.asset_ref,
                contributor_id=sample_meta.get("contributor_id"),
                batch_id=sample_meta.get("batch_id"),
                severity=issue.severity,
                disposition=issue.disposition,
                raw_score=0.9 if issue.disposition == "QUARANTINE" else 0.55,
                confidence=1.0,
                reason=issue.reason,
                evidence=issue.evidence,
                limitations=[
                    "Structural/schema checks inspect syntax, label references, and dimensions; they do not verify semantic correctness of clean-looking labels."
                ],
            )
        )

    # 4. Exact duplicate detection via SHA-256
    by_sha: dict[str, list[dict[str, Any]]] = {}
    for s in samples:
        by_sha.setdefault(s["image_sha256"], []).append(s)

    exact_dup_count = 0
    for sha_hex, group in by_sha.items():
        if len(group) < 2:
            continue
        exact_dup_count += len(group) - 1
        labels = {str(item.get("declared_label")) for item in group if item.get("declared_label")}
        label_conflict = len(labels) > 1
        sev: DetectorSeverity = "HIGH" if label_conflict else "MEDIUM"
        raw = 0.85 if label_conflict else 0.60
        for item in group:
            _mark_sample(item["sample_id"], "EXACT_DUPLICATE", raw)

        findings.append(
            DetectedFinding(
                finding_id=_new_finding_id(),
                detector_id="ExactDuplicate",
                attack_class="exact_duplicate_label_conflict" if label_conflict else "exact_duplicate",
                asset_type="sample",
                asset_ref=group[0]["sample_id"],
                contributor_id=group[0].get("contributor_id"),
                batch_id=group[0].get("batch_id"),
                severity=sev,
                disposition="REVIEW",
                raw_score=raw,
                confidence=1.0,
                reason=(
                    f"Exact SHA-256 collision across {len(group)} samples"
                    + (f" with conflicting labels {sorted(labels)}." if label_conflict else ".")
                ),
                evidence={
                    "image_sha256": sha_hex,
                    "group_size": len(group),
                    "sample_ids": [g["sample_id"] for g in group],
                    "rel_paths": [g["rel_path"] for g in group],
                    "labels": sorted(labels),
                    "label_conflict": label_conflict,
                },
                limitations=[
                    "Bit-identical SHA-256 duplicates may indicate benign collection repeats or duplicate flooding; review before removal."
                ],
            )
        )

    # 5. Near-duplicate detection via 64-bit perceptual dHash
    readable_hashes = [s for s in samples if s.get("readable") and s.get("image_phash")]
    near_dup_pairs = 0
    seen_near_groups: set[tuple[str, ...]] = set()
    for i in range(len(readable_hashes)):
        for j in range(i + 1, len(readable_hashes)):
            sa, sb = readable_hashes[i], readable_hashes[j]
            if sa["image_sha256"] == sb["image_sha256"]:
                continue
            dist = _hamming_hex64(sa["image_phash"], sb["image_phash"])
            if dist <= near_dup_max_hamming:
                pair_key = tuple(sorted((sa["sample_id"], sb["sample_id"])))
                if pair_key in seen_near_groups:
                    continue
                seen_near_groups.add(pair_key)
                near_dup_pairs += 1
                similarity = round(1.0 - (dist / 64.0), 4)
                conf = round(max(0.5, min(0.95, 1.0 - (dist / 12.0))), 4)
                _mark_sample(sa["sample_id"], "NEAR_DUPLICATE", similarity * 0.7)
                _mark_sample(sb["sample_id"], "NEAR_DUPLICATE", similarity * 0.7)

                findings.append(
                    DetectedFinding(
                        finding_id=_new_finding_id(),
                        detector_id="NearDuplicate",
                        attack_class="near_duplicate",
                        asset_type="sample",
                        asset_ref=sa["sample_id"],
                        contributor_id=sa.get("contributor_id"),
                        batch_id=sa.get("batch_id"),
                        severity="MEDIUM",
                        disposition="REVIEW",
                        raw_score=round(similarity * 0.7, 4),
                        confidence=conf,
                        reason=(
                            f"Perceptual near-duplicate indicator (dHash Hamming distance={dist}/64) "
                            f"between '{sa['rel_path']}' and '{sb['rel_path']}'."
                        ),
                        evidence={
                            "sample_a": sa["sample_id"],
                            "sample_b": sb["sample_id"],
                            "phash_a": sa["image_phash"],
                            "phash_b": sb["image_phash"],
                            "hamming_distance": dist,
                            "similarity": similarity,
                        },
                        limitations=[
                            "Perceptual similarity is an investigation indicator only and does not prove malicious intent; burst frames can naturally match dHash."
                        ],
                    )
                )

    # 6. CPU image quality & statistical outlier anomaly detection
    readable_samples = [s for s in samples if s.get("readable") and s.get("quality_metrics")]
    quality_outlier_count = 0
    metric_keys = ("mean_brightness", "contrast_std", "blur_laplacian_var", "color_imbalance", "aspect_ratio", "pixel_area")
    baselines: dict[str, tuple[float, float]] = {}

    if len(readable_samples) >= 5:
        for key in metric_keys:
            vals = np.array([float(s["quality_metrics"][key]) for s in readable_samples], dtype=np.float64)
            med = float(np.median(vals))
            mad = float(np.median(np.abs(vals - med)))
            # Apply a minimum scale floor so small sample sizes with tight clusters do not flag benign jitter
            min_floor = 12.0 if key == "mean_brightness" else max(abs(med) * 0.12, 1e-3)
            baselines[key] = (med, max(mad, min_floor))

    for s in readable_samples:
        qm = s["quality_metrics"]
        triggered_dims: dict[str, dict[str, float]] = {}
        hard_flags: list[str] = []

        if qm["mean_brightness"] < 8.0 or qm["mean_brightness"] > 247.0:
            hard_flags.append("extreme_exposure")
        if qm["contrast_std"] < 3.0:
            hard_flags.append("near_constant_image")
        if qm["blur_laplacian_var"] < 12.0:
            hard_flags.append("severe_blur")

        max_z = 0.0
        for key, (med, scale) in baselines.items():
            robust_z = abs(0.6745 * (float(qm[key]) - med) / scale)
            if robust_z >= 3.5:
                max_z = max(max_z, robust_z)
                triggered_dims[key] = {
                    "value": round(float(qm[key]), 3),
                    "dataset_median": round(med, 3),
                    "robust_z": round(robust_z, 3),
                }

        if triggered_dims or hard_flags:
            quality_outlier_count += 1
            raw_score = round(min(1.0, max(0.45 if hard_flags else 0.35, max_z / 8.0)), 4)
            conf = round(min(0.85, 0.35 + 0.1 * (len(triggered_dims) + len(hard_flags))), 4)
            _mark_sample(s["sample_id"], "QUALITY_OUTLIER", raw_score)
            findings.append(
                DetectedFinding(
                    finding_id=_new_finding_id(),
                    detector_id="QualityAnomaly",
                    attack_class="statistical_quality_outlier",
                    asset_type="sample",
                    asset_ref=s["sample_id"],
                    contributor_id=s.get("contributor_id"),
                    batch_id=s.get("batch_id"),
                    severity="MEDIUM" if max_z >= 5.0 or len(hard_flags) >= 2 else "LOW",
                    disposition="REVIEW",
                    raw_score=raw_score,
                    confidence=conf,
                    reason=(
                        f"Statistical quality/dimension indicator on '{s['rel_path']}' "
                        f"(flags={hard_flags or list(triggered_dims.keys())})."
                    ),
                    evidence={
                        "rel_path": s["rel_path"],
                        "hard_flags": hard_flags,
                        "outlier_dimensions": triggered_dims,
                        "metrics": qm,
                    },
                    limitations=[
                        "Quality & MAD outlier checks flag statistical anomalies for human review; they do NOT prove dataset poisoning."
                    ],
                )
            )

    # 7. Contributor concentration indicator (only when contributors are present)
    by_contrib: dict[str, list[dict[str, Any]]] = {}
    for s in samples:
        cid = s.get("contributor_id")
        if cid:
            by_contrib.setdefault(cid, []).append(s)

    for cid, c_samples in sorted(by_contrib.items()):
        flagged = [s for s in c_samples if sample_flags.get(s["sample_id"], "CLEAN") != "CLEAN"]
        rate = len(flagged) / len(c_samples)
        if len(c_samples) >= 3 and rate >= 0.50:
            findings.append(
                DetectedFinding(
                    finding_id=_new_finding_id(),
                    detector_id="ContributorConcentration",
                    attack_class="contributor_anomaly_concentration",
                    asset_type="contributor",
                    asset_ref=cid,
                    contributor_id=cid,
                    batch_id=None,
                    severity="MEDIUM" if rate < 0.80 else "HIGH",
                    disposition="REVIEW",
                    raw_score=round(rate, 4),
                    confidence=round(min(0.85, len(c_samples) / (len(c_samples) + 3.0)), 4),
                    reason=(
                        f"Contributor '{cid}' has {len(flagged)}/{len(c_samples)} samples ({rate:.0%}) "
                        "flagged with quality, duplicate, or label indicators."
                    ),
                    evidence={
                        "contributor_id": cid,
                        "total_samples": len(c_samples),
                        "flagged_samples": len(flagged),
                        "flagged_rate": round(rate, 4),
                    },
                    limitations=[
                        "High contributor flag rate is statistical concentration evidence, not confirmation of malicious submission."
                    ],
                )
            )

    # Aggregate overall dataset disposition conservatively
    has_quarantine = any(f.disposition == "QUARANTINE" for f in findings)
    has_review = any(f.disposition == "REVIEW" for f in findings)
    overall_disposition: DetectorDisposition = (
        "QUARANTINE" if has_quarantine else "REVIEW" if has_review else "ACCEPT"
    )
    overall_risk = (
        round(max((f.raw_score for f in findings), default=0.0), 4)
        if findings
        else 0.0
    )
    overall_conf = (
        round(sum(f.confidence for f in findings) / len(findings), 4)
        if findings
        else 0.90
    )

    return {
        "overall_disposition": overall_disposition,
        "risk_score": overall_risk,
        "confidence": overall_conf,
        "findings": findings,
        "sample_flags": sample_flags,
        "sample_risks": sample_risks,
        "summary": {
            "total_samples": len(samples),
            "corrupt_images": corrupt_count,
            "exact_duplicate_excess": exact_dup_count,
            "near_duplicate_pairs": near_dup_pairs,
            "quality_outliers": quality_outlier_count,
            "structural_issues": len(structural_issues),
        },
    }
