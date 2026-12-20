import type { Disposition, Severity } from './common';

export type DatasetFormat = 'COCO' | 'YOLO' | 'ImageFolder' | 'Manifest';

export interface ContributorSummary {
  contributorId: string;
  totalSamples: number;
  flaggedSamples: number;
  posteriorBadRate: number;
  credibleInterval: [number, number];
  disposition: Disposition;
  topIssue: string;
}

export interface DatasetRecord {
  id: string;
  name: string;
  format: DatasetFormat;
  totalSamples: number;
  classes: string[];
  contributors: ContributorSummary[];
  contentDigestSha256: string;
  imagesOnlyDigestSha256: string;
  disposition: Disposition;
  riskScore: number;
  lastAuditedAt: string;
  exactDuplicates: number;
  nearDuplicates: number;
  labelAnomalies: number;
  oodSamples: number;
  triggerSuspects: number;
  isDemo: boolean;
}

export interface DatasetSample {
  id: string;
  datasetId: string;
  filename: string;
  contributorId: string;
  batchId: string;
  declaredLabel: string;
  predictedNeighborLabel: string;
  imageSha256: string;
  phash: string;
  dimensions: string;
  anomalyType: 'CLEAN' | 'EXACT_DUPLICATE' | 'NEAR_DUPLICATE' | 'LABEL_FLIP' | 'OOD' | 'TRIGGER_PATCH';
  riskScore: number;
  disposition: Disposition;
  previewDataUri: string;
  evidenceNote: string;
}

export interface DatasetFinding {
  id: string;
  datasetId: string;
  sampleId?: string;
  contributorId: string;
  batchId: string;
  detector: 'ExactDuplicate' | 'NearDuplicate' | 'LabelConsensus' | 'RobustOOD' | 'TriggerFreq' | 'SpectralSignature' | 'ActivationClustering' | 'SybilHeuristic';
  attackClass: string;
  severity: Severity;
  confidence: number;
  disposition: Disposition;
  reason: string;
  evidence: Record<string, string | number | boolean>;
  createdAt: string;
}
