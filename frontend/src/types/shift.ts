import type { Disposition, Severity } from './common';

export interface ReferenceProfile {
  id: string;
  name: string;
  datasetId: string;
  sampleCount: number;
  profileHash: string;
  meanBrightness: number;
  meanContrast: number;
  meanSharpness: number;
  embeddingDim: number;
  createdAt: string;
}

export interface ShiftDimensionMetric {
  dimension: 'Brightness' | 'Contrast' | 'Sharpness' | 'Color Balance' | 'Embedding Manifold';
  ksStatistic: number;
  ksPValueAdjusted: number;
  psi: number;
  wassersteinDistance: number;
  attributionSharePct: number;
  significant: boolean;
}

export interface ShiftHistogramBucket {
  bin: string;
  referenceDensity: number;
  targetDensity: number;
}

export interface ShiftComparison {
  id: string;
  referenceProfileId: string;
  referenceProfileName: string;
  targetDatasetName: string;
  totalShiftScore: number;
  mmdStatistic: number;
  mmdPValue: number;
  energyOodMedian: number;
  unexplainedSharePct: number;
  classification: 'NO_MATERIAL_SHIFT' | 'OPERATIONAL_DRIFT' | 'SUSPICIOUS_MANIPULATION';
  disposition: Disposition;
  dimensions: ShiftDimensionMetric[];
  histograms: Record<'Brightness' | 'Contrast' | 'Sharpness', ShiftHistogramBucket[]>;
  comparedAt: string;
}

export interface ShiftFinding {
  id: string;
  comparisonId: string;
  dimension: string;
  severity: Severity;
  disposition: Disposition;
  confidence: number;
  reason: string;
  evidence: string;
  createdAt: string;
}
