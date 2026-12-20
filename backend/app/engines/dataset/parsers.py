"""Dataset layout parsers (COCO, YOLO, ImageFolder, Manifest) and structural/label validation."""

from __future__ import annotations

import csv
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

from app.core.exceptions import InvalidInputError
from app.security.sandbox import ALLOWED_IMAGE_EXTENSIONS, confine_path

DatasetFormat = Literal["coco", "yolo", "imagefolder", "manifest"]


@dataclass
class ParsedSampleEntry:
    sample_id: str
    rel_path: str
    abs_path: Path
    declared_label: str | None = None
    contributor_id: str | None = None
    batch_id: str | None = None
    expected_width: int | None = None
    expected_height: int | None = None
    bboxes: list[tuple[str | int, float, float, float, float]] = field(default_factory=list)
    normalized_bboxes: list[tuple[int, float, float, float, float]] = field(default_factory=list)
    label_issues: list[dict[str, object]] = field(default_factory=list)


@dataclass
class StructuralIssue:
    issue_type: str
    asset_type: Literal["dataset", "sample"]
    asset_ref: str
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    disposition: Literal["REVIEW", "QUARANTINE"]
    reason: str
    evidence: dict[str, object] = field(default_factory=dict)


@dataclass
class ParsedDatasetLayout:
    format: DatasetFormat
    classes: list[str]
    samples: list[ParsedSampleEntry]
    structural_issues: list[StructuralIssue] = field(default_factory=list)


def _norm_rel(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def parse_contributors_csv(csv_bytes: bytes | None) -> dict[str, tuple[str | None, str | None]]:
    """Parse optional contributor/batch mapping CSV keyed by rel_path, filename, or sample_id."""
    if not csv_bytes:
        return {}
    try:
        text = csv_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise InvalidInputError("contributors_csv must be valid UTF-8 text.", code="INVALID_CSV") from exc

    reader = csv.DictReader(text.splitlines())
    if not reader.fieldnames:
        return {}
    mapping: dict[str, tuple[str | None, str | None]] = {}
    for row in reader:
        contrib = (row.get("contributor_id") or "").strip() or None
        batch = (row.get("batch_id") or "").strip() or None
        for key_col in ("sample_id", "rel_path", "path", "filename"):
            val = (row.get(key_col) or "").strip().replace("\\", "/")
            if val:
                mapping[val] = (contrib, batch)
    return mapping


def _find_all_images(files_root: Path) -> list[Path]:
    return sorted(
        (
            p
            for p in files_root.rglob("*")
            if p.is_file() and p.suffix.lower() in ALLOWED_IMAGE_EXTENSIONS
        ),
        key=lambda p: _norm_rel(p, files_root),
    )


def _apply_contributor_mapping(
    entries: list[ParsedSampleEntry], contrib_map: dict[str, tuple[str | None, str | None]]
) -> None:
    if not contrib_map:
        return
    for entry in entries:
        lookup_keys = (entry.sample_id, entry.rel_path, Path(entry.rel_path).name)
        for key in lookup_keys:
            if key in contrib_map:
                contrib, batch = contrib_map[key]
                entry.contributor_id = entry.contributor_id or contrib
                entry.batch_id = entry.batch_id or batch
                break


def _parse_imagefolder(files_root: Path) -> ParsedDatasetLayout:
    images = _find_all_images(files_root)
    if not images:
        raise InvalidInputError("No supported image files found in archive.", code="NO_IMAGES_FOUND")

    issues: list[StructuralIssue] = []
    entries: list[ParsedSampleEntry] = []
    classes_set: set[str] = set()

    for idx, img_path in enumerate(images, start=1):
        rel = _norm_rel(img_path, files_root)
        parts = rel.split("/")
        # Ignore an outer single dataset wrapper dir if structured like root/class/img.png vs class/img.png
        if len(parts) < 2:
            declared_label = None
            issues.append(
                StructuralIssue(
                    issue_type="MISSING_LABEL",
                    asset_type="sample",
                    asset_ref=f"smp-{idx:04d}",
                    severity="MEDIUM",
                    disposition="REVIEW",
                    reason=f"Image '{rel}' has no class parent directory in imagefolder layout.",
                    evidence={"rel_path": rel},
                )
            )
        else:
            declared_label = parts[-2].strip() or None
            if declared_label:
                classes_set.add(declared_label)
            else:
                issues.append(
                    StructuralIssue(
                        issue_type="MISSING_LABEL",
                        asset_type="sample",
                        asset_ref=f"smp-{idx:04d}",
                        severity="MEDIUM",
                        disposition="REVIEW",
                        reason=f"Image '{rel}' has empty class directory name.",
                        evidence={"rel_path": rel},
                    )
                )

        entries.append(
            ParsedSampleEntry(
                sample_id=f"smp-{idx:04d}",
                rel_path=rel,
                abs_path=img_path,
                declared_label=declared_label,
            )
        )

    if len(classes_set) <= 1 and len(entries) > 1:
        issues.append(
            StructuralIssue(
                issue_type="SINGLE_CLASS_DATASET",
                asset_type="dataset",
                asset_ref="dataset",
                severity="LOW",
                disposition="REVIEW",
                reason="Dataset contains zero or one class label; multi-class label discrimination unavailable.",
                evidence={"classes": sorted(classes_set), "sample_count": len(entries)},
            )
        )

    return ParsedDatasetLayout(
        format="imagefolder",
        classes=sorted(classes_set),
        samples=entries,
        structural_issues=issues,
    )


def _parse_manifest(files_root: Path) -> ParsedDatasetLayout:
    json_candidates = [p for p in files_root.rglob("manifest.json") if p.is_file()]
    csv_candidates = [p for p in files_root.rglob("manifest.csv") if p.is_file()]
    issues: list[StructuralIssue] = []
    entries: list[ParsedSampleEntry] = []
    classes_set: set[str] = set()
    rows: list[dict[str, object]] = []

    if json_candidates:
        manifest_path = json_candidates[0]
        try:
            raw = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception as exc:
            raise InvalidInputError("Invalid manifest.json syntax.", code="INVALID_MANIFEST") from exc
        if isinstance(raw, list):
            rows = [r for r in raw if isinstance(r, dict)]
        elif isinstance(raw, dict) and isinstance(raw.get("samples"), list):
            rows = [r for r in raw["samples"] if isinstance(r, dict)]
        else:
            raise InvalidInputError("manifest.json must be a list or contain 'samples' list.", code="INVALID_MANIFEST")
    elif csv_candidates:
        manifest_path = csv_candidates[0]
        try:
            reader = csv.DictReader(manifest_path.read_text(encoding="utf-8-sig").splitlines())
            rows = [dict(r) for r in reader]
        except Exception as exc:
            raise InvalidInputError("Invalid manifest.csv syntax.", code="INVALID_MANIFEST") from exc
    else:
        raise InvalidInputError(
            "Manifest format requires manifest.json or manifest.csv inside the archive.",
            code="MISSING_MANIFEST",
        )

    if not rows:
        raise InvalidInputError("Manifest contains zero sample entries.", code="EMPTY_MANIFEST")

    manifest_dir = manifest_path.parent
    seen_rel_paths: set[str] = set()

    for idx, row in enumerate(rows, start=1):
        raw_path = str(row.get("path") or row.get("rel_path") or row.get("filename") or "").strip()
        sample_id = str(row.get("sample_id") or f"smp-{idx:04d}").strip()
        label_val = str(row.get("label") or row.get("declared_label") or "").strip() or None
        contrib = str(row.get("contributor_id") or "").strip() or None
        batch = str(row.get("batch_id") or "").strip() or None

        if not raw_path:
            issues.append(
                StructuralIssue(
                    issue_type="INVALID_LABEL_FORMAT",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="MEDIUM",
                    disposition="REVIEW",
                    reason=f"Manifest row {idx} omits image path.",
                    evidence={"row_index": idx},
                )
            )
            continue

        # Confine path relative to files_root (or manifest_dir inside files_root)
        try:
            resolved = confine_path(files_root, raw_path)
            if not resolved.exists() and manifest_dir != files_root:
                resolved = confine_path(manifest_dir, raw_path)
        except InvalidInputError:
            issues.append(
                StructuralIssue(
                    issue_type="PATH_TRAVERSAL_IN_MANIFEST",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="HIGH",
                    disposition="QUARANTINE",
                    reason=f"Manifest row {idx} references unsafe path '{raw_path}'.",
                    evidence={"row_index": idx, "raw_path": raw_path},
                )
            )
            continue

        if not resolved.is_file() or resolved.suffix.lower() not in ALLOWED_IMAGE_EXTENSIONS:
            issues.append(
                StructuralIssue(
                    issue_type="MISSING_IMAGE_FILE",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="HIGH",
                    disposition="QUARANTINE",
                    reason=f"Manifest references missing or non-image file '{raw_path}'.",
                    evidence={"row_index": idx, "raw_path": raw_path},
                )
            )
            continue

        rel = _norm_rel(resolved, files_root)
        seen_rel_paths.add(rel)
        if label_val is None:
            issues.append(
                StructuralIssue(
                    issue_type="MISSING_LABEL",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="MEDIUM",
                    disposition="REVIEW",
                    reason=f"Sample '{rel}' is missing a declared label in manifest.",
                    evidence={"rel_path": rel},
                )
            )
        else:
            classes_set.add(label_val)

        entries.append(
            ParsedSampleEntry(
                sample_id=sample_id,
                rel_path=rel,
                abs_path=resolved,
                declared_label=label_val,
                contributor_id=contrib,
                batch_id=batch,
            )
        )

    for disk_img in _find_all_images(files_root):
        disk_rel = _norm_rel(disk_img, files_root)
        if disk_rel not in seen_rel_paths:
            issues.append(
                StructuralIssue(
                    issue_type="UNINDEXED_IMAGE",
                    asset_type="dataset",
                    asset_ref=disk_rel,
                    severity="LOW",
                    disposition="REVIEW",
                    reason=f"Image file '{disk_rel}' exists in archive but is absent from manifest.",
                    evidence={"rel_path": disk_rel},
                )
            )

    if not entries:
        raise InvalidInputError("No valid image files resolved from manifest.", code="NO_IMAGES_FOUND")

    return ParsedDatasetLayout(
        format="manifest",
        classes=sorted(classes_set),
        samples=entries,
        structural_issues=issues,
    )


def _parse_coco(files_root: Path) -> ParsedDatasetLayout:
    json_files = sorted(
        p for p in files_root.rglob("*.json") if p.is_file() and p.name != "manifest.json"
    )
    if not json_files:
        raise InvalidInputError("COCO format requires an annotation JSON file.", code="MISSING_COCO_JSON")

    coco_path = json_files[0]
    try:
        data = json.loads(coco_path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise InvalidInputError("Invalid COCO annotation JSON syntax.", code="INVALID_COCO_JSON") from exc

    if not isinstance(data, dict) or not isinstance(data.get("images"), list):
        raise InvalidInputError("COCO JSON must contain an 'images' list.", code="INVALID_COCO_JSON")

    categories_raw = data.get("categories")
    annotations_raw = data.get("annotations")
    if not isinstance(categories_raw, list) or not isinstance(annotations_raw, list):
        raise InvalidInputError(
            "COCO JSON must include 'categories' and 'annotations' lists.",
            code="INVALID_COCO_JSON",
        )

    issues: list[StructuralIssue] = []
    cat_map: dict[int, str] = {}
    for cat in categories_raw:
        if isinstance(cat, dict) and isinstance(cat.get("id"), int) and isinstance(cat.get("name"), str):
            cat_map[cat["id"]] = cat["name"]

    if not cat_map:
        issues.append(
            StructuralIssue(
                issue_type="EMPTY_CATEGORIES",
                asset_type="dataset",
                asset_ref="dataset",
                severity="HIGH",
                disposition="QUARANTINE",
                reason="COCO annotation file defines zero valid categories.",
                evidence={"coco_file": _norm_rel(coco_path, files_root)},
            )
        )

    if not annotations_raw:
        issues.append(
            StructuralIssue(
                issue_type="EMPTY_ANNOTATIONS",
                asset_type="dataset",
                asset_ref="dataset",
                severity="MEDIUM",
                disposition="REVIEW",
                reason="COCO annotation file contains zero annotation objects.",
                evidence={"coco_file": _norm_rel(coco_path, files_root)},
            )
        )

    ann_by_image: dict[int, list[dict[str, object]]] = {}
    for ann in annotations_raw:
        if not isinstance(ann, dict):
            continue
        img_id = ann.get("image_id")
        if isinstance(img_id, int):
            ann_by_image.setdefault(img_id, []).append(ann)

    images_on_disk = {_norm_rel(p, files_root): p for p in _find_all_images(files_root)}
    by_basename = {Path(rel).name: p for rel, p in images_on_disk.items()}

    entries: list[ParsedSampleEntry] = []
    seen_rels: set[str] = set()

    for idx, img_meta in enumerate(data["images"], start=1):
        if not isinstance(img_meta, dict):
            continue
        img_id = img_meta.get("id")
        file_name = str(img_meta.get("file_name") or "").strip().replace("\\", "/")
        sample_id = f"coco-{img_id if img_id is not None else idx}"
        if not file_name:
            issues.append(
                StructuralIssue(
                    issue_type="INVALID_LABEL_FORMAT",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="HIGH",
                    disposition="QUARANTINE",
                    reason="COCO image entry missing 'file_name'.",
                    evidence={"image_entry": img_meta},
                )
            )
            continue

        resolved = images_on_disk.get(file_name) or by_basename.get(Path(file_name).name)
        if resolved is None:
            issues.append(
                StructuralIssue(
                    issue_type="MISSING_IMAGE_FILE",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="HIGH",
                    disposition="QUARANTINE",
                    reason=f"COCO references missing image '{file_name}'.",
                    evidence={"file_name": file_name},
                )
            )
            continue

        rel = _norm_rel(resolved, files_root)
        seen_rels.add(rel)
        exp_w = img_meta.get("width") if isinstance(img_meta.get("width"), int) else None
        exp_h = img_meta.get("height") if isinstance(img_meta.get("height"), int) else None

        img_anns = ann_by_image.get(img_id, []) if isinstance(img_id, int) else []
        sample_labels: list[str] = []
        bboxes: list[tuple[str | int, float, float, float, float]] = []

        if not img_anns:
            issues.append(
                StructuralIssue(
                    issue_type="EMPTY_ANNOTATIONS",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="MEDIUM",
                    disposition="REVIEW",
                    reason=f"Image '{rel}' has zero COCO annotations.",
                    evidence={"rel_path": rel},
                )
            )
        else:
            for ann in img_anns:
                cat_id = ann.get("category_id")
                if not isinstance(cat_id, int) or cat_id not in cat_map:
                    issues.append(
                        StructuralIssue(
                            issue_type="INVALID_CLASS_REFERENCE",
                            asset_type="sample",
                            asset_ref=sample_id,
                            severity="HIGH",
                            disposition="QUARANTINE",
                            reason=f"Annotation on '{rel}' references unknown category_id={cat_id!r}.",
                            evidence={"rel_path": rel, "category_id": cat_id},
                        )
                    )
                else:
                    sample_labels.append(cat_map[cat_id])

                bbox = ann.get("bbox")
                if bbox is not None:
                    if not isinstance(bbox, list) or len(bbox) != 4 or not all(isinstance(v, (int, float)) for v in bbox):
                        issues.append(
                            StructuralIssue(
                                issue_type="INVALID_LABEL_FORMAT",
                                asset_type="sample",
                                asset_ref=sample_id,
                                severity="MEDIUM",
                                disposition="REVIEW",
                                reason=f"Malformed COCO bbox on '{rel}'.",
                                evidence={"rel_path": rel, "bbox": str(bbox)},
                            )
                        )
                    else:
                        bx, by, bw, bh = (float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3]))
                        if bw <= 0 or bh <= 0 or bx < 0 or by < 0:
                            issues.append(
                                StructuralIssue(
                                    issue_type="INVALID_LABEL_FORMAT",
                                    asset_type="sample",
                                    asset_ref=sample_id,
                                    severity="MEDIUM",
                                    disposition="REVIEW",
                                    reason=f"Non-positive or negative COCO bbox dimensions on '{rel}'.",
                                    evidence={"rel_path": rel, "bbox": [bx, by, bw, bh]},
                                )
                            )
                        else:
                            bboxes.append((cat_id if isinstance(cat_id, int) else "unknown", bx, by, bw, bh))

        entries.append(
            ParsedSampleEntry(
                sample_id=sample_id,
                rel_path=rel,
                abs_path=resolved,
                declared_label=sample_labels[0] if sample_labels else None,
                expected_width=exp_w,
                expected_height=exp_h,
                bboxes=bboxes,
            )
        )

    for rel in images_on_disk:
        if rel not in seen_rels:
            issues.append(
                StructuralIssue(
                    issue_type="UNINDEXED_IMAGE",
                    asset_type="dataset",
                    asset_ref=rel,
                    severity="LOW",
                    disposition="REVIEW",
                    reason=f"Image '{rel}' on disk is unreferenced in COCO 'images'.",
                    evidence={"rel_path": rel},
                )
            )

    if not entries:
        raise InvalidInputError("No valid COCO image entries resolved.", code="NO_IMAGES_FOUND")

    return ParsedDatasetLayout(
        format="coco",
        classes=sorted(set(cat_map.values())),
        samples=entries,
        structural_issues=issues,
    )


def _parse_yolo(files_root: Path) -> ParsedDatasetLayout:
    images = _find_all_images(files_root)
    if not images:
        raise InvalidInputError("No supported images found in YOLO archive.", code="NO_IMAGES_FOUND")

    issues: list[StructuralIssue] = []
    classes: list[str] = []
    classes_files = sorted(p for p in files_root.rglob("classes.txt") if p.is_file())
    if classes_files:
        classes = [line.strip() for line in classes_files[0].read_text(encoding="utf-8", errors="replace").splitlines() if line.strip()]

    txt_by_stem: dict[str, Path] = {
        p.stem: p
        for p in files_root.rglob("*.txt")
        if p.is_file() and p.name != "classes.txt"
    }

    entries: list[ParsedSampleEntry] = []
    discovered_class_ids: set[int] = set()

    for idx, img_path in enumerate(images, start=1):
        rel = _norm_rel(img_path, files_root)
        sample_id = f"smp-{idx:04d}"
        label_file = txt_by_stem.get(img_path.stem)
        declared_label: str | None = None
        norm_boxes: list[tuple[int, float, float, float, float]] = []

        if label_file is None:
            issues.append(
                StructuralIssue(
                    issue_type="MISSING_LABEL",
                    asset_type="sample",
                    asset_ref=sample_id,
                    severity="MEDIUM",
                    disposition="REVIEW",
                    reason=f"Image '{rel}' has no corresponding YOLO .txt annotation file.",
                    evidence={"rel_path": rel},
                )
            )
        else:
            raw_lines = [ln.strip() for ln in label_file.read_text(encoding="utf-8", errors="replace").splitlines() if ln.strip()]
            if not raw_lines:
                issues.append(
                    StructuralIssue(
                        issue_type="EMPTY_ANNOTATIONS",
                        asset_type="sample",
                        asset_ref=sample_id,
                        severity="MEDIUM",
                        disposition="REVIEW",
                        reason=f"YOLO label file for '{rel}' is empty.",
                        evidence={"rel_path": rel, "label_file": _norm_rel(label_file, files_root)},
                    )
                )
            else:
                for line_no, line in enumerate(raw_lines, start=1):
                    parts = line.split()
                    if len(parts) != 5:
                        issues.append(
                            StructuralIssue(
                                issue_type="INVALID_LABEL_FORMAT",
                                asset_type="sample",
                                asset_ref=sample_id,
                                severity="MEDIUM",
                                disposition="REVIEW",
                                reason=f"Malformed YOLO line {line_no} for '{rel}' (expected 5 fields).",
                                evidence={"rel_path": rel, "line": line},
                            )
                        )
                        continue
                    try:
                        cls_id = int(parts[0])
                        xc, yc, bw, bh = (float(parts[1]), float(parts[2]), float(parts[3]), float(parts[4]))
                    except ValueError:
                        issues.append(
                            StructuralIssue(
                                issue_type="INVALID_LABEL_FORMAT",
                                asset_type="sample",
                                asset_ref=sample_id,
                                severity="MEDIUM",
                                disposition="REVIEW",
                                reason=f"Non-numeric YOLO annotation fields on '{rel}' line {line_no}.",
                                evidence={"rel_path": rel, "line": line},
                            )
                        )
                        continue

                    if cls_id < 0 or (classes and cls_id >= len(classes)):
                        issues.append(
                            StructuralIssue(
                                issue_type="INVALID_CLASS_REFERENCE",
                                asset_type="sample",
                                asset_ref=sample_id,
                                severity="HIGH",
                                disposition="QUARANTINE",
                                reason=f"YOLO class_id={cls_id} out of range for '{rel}' (num_classes={len(classes)}).",
                                evidence={"rel_path": rel, "class_id": cls_id, "num_classes": len(classes)},
                            )
                        )
                        continue

                    if not (0.0 <= xc <= 1.0 and 0.0 <= yc <= 1.0 and 0.0 < bw <= 1.0 and 0.0 < bh <= 1.0):
                        issues.append(
                            StructuralIssue(
                                issue_type="INVALID_LABEL_FORMAT",
                                asset_type="sample",
                                asset_ref=sample_id,
                                severity="MEDIUM",
                                disposition="REVIEW",
                                reason=f"YOLO normalized bbox coordinates out of [0,1] bounds on '{rel}'.",
                                evidence={"rel_path": rel, "coords": [xc, yc, bw, bh]},
                            )
                        )
                        continue

                    discovered_class_ids.add(cls_id)
                    norm_boxes.append((cls_id, xc, yc, bw, bh))
                    if declared_label is None:
                        declared_label = classes[cls_id] if classes else f"class_{cls_id}"

        entries.append(
            ParsedSampleEntry(
                sample_id=sample_id,
                rel_path=rel,
                abs_path=img_path,
                declared_label=declared_label,
                normalized_bboxes=norm_boxes,
            )
        )

    final_classes = classes if classes else [f"class_{cid}" for cid in sorted(discovered_class_ids)]
    return ParsedDatasetLayout(
        format="yolo",
        classes=final_classes,
        samples=entries,
        structural_issues=issues,
    )


def parse_dataset_directory(
    *,
    files_root: Path,
    dataset_format: DatasetFormat,
    contributors_csv_bytes: bytes | None = None,
) -> ParsedDatasetLayout:
    """Parse an extracted dataset directory according to dataset_format."""
    contrib_map = parse_contributors_csv(contributors_csv_bytes)

    if dataset_format == "imagefolder":
        layout = _parse_imagefolder(files_root)
    elif dataset_format == "manifest":
        layout = _parse_manifest(files_root)
    elif dataset_format == "coco":
        layout = _parse_coco(files_root)
    elif dataset_format == "yolo":
        layout = _parse_yolo(files_root)
    else:
        raise InvalidInputError(f"Unsupported dataset format: {dataset_format}", code="UNSUPPORTED_FORMAT")

    _apply_contributor_mapping(layout.samples, contrib_map)
    return layout
