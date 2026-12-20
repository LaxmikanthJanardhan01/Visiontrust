import type { Disposition, Severity } from './common';

export interface AuditReport {
  id: string;
  title: string;
  createdAtUtc: string;
  datasetName: string;
  modelName: string;
  overallDisposition: Disposition;
  riskScore: number;
  confidence: number;
  findingsSummary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  findings: Array<{
    id: string;
    module: string;
    assetRef: string;
    severity: Severity;
    disposition: Disposition;
    reason: string;
  }>;
  coverageNotes: string[];
  limitations: string[];
  passportId: string;
  isDemo: boolean;
}
