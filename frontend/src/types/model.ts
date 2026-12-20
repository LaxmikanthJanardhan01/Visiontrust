import type { AccessTier, Disposition, Severity } from './common';

export type ModelFormat = 'ONNX' | 'TorchScript' | 'SafeTensors' | 'PyTorchStateDict';

export interface LayerStat {
  layerName: string;
  shape: string;
  paramCount: number;
  mean: number;
  std: number;
  l2Norm: number;
  kurtosis: number;
  status: 'UNCHANGED' | 'MODIFIED' | 'ANOMALOUS';
}

export interface RegisteredModel {
  id: string;
  name: string;
  version: string;
  format: ModelFormat;
  declaredAccessTier: AccessTier;
  fileSha256: string;
  pinnedTrustedSha256: string;
  weightDigestSha256: string | null;
  graphHashSha256: string | null;
  parameterCount: number;
  inputShape: string;
  outputClasses: number;
  disposition: Disposition;
  registeredBy: string;
  registeredAt: string;
  goldenBatteryPassed: number;
  goldenBatteryTotal: number;
  behavioralDistance: number;
  stripMeanEntropy: number | null;
  neuralCleanseAnomalyIndex: number | null;
  unavailableChecks: string[];
  limitations: string[];
  layerStats: LayerStat[];
  isDemo: boolean;
}

export interface ModelAuditHistoryEntry {
  id: string;
  modelId: string;
  modelName: string;
  auditedAt: string;
  accessTier: AccessTier;
  digestMatch: boolean;
  behavioralAgreement: number;
  triggerProbeFlipRate: number;
  severity: Severity;
  disposition: Disposition;
  auditorActor: string;
  summary: string;
}
