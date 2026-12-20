export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export type Disposition = 'ACCEPT' | 'REVIEW' | 'QUARANTINE' | 'UNAVAILABLE';
export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AccessTier = 0 | 1 | 2;

export type WorkflowStageId =
  | 'data'
  | 'model'
  | 'inference'
  | 'shift'
  | 'provenance'
  | 'report';

export interface ActivityEvent {
  id: string;
  timestamp: string;
  module: 'DATA' | 'MODEL' | 'INFERENCE' | 'SHIFT' | 'PROVENANCE' | 'TRUST' | 'ADMIN';
  action: string;
  actor: string;
  assetRef: string;
  disposition: Disposition;
  summary: string;
  isDemo: boolean;
}

export interface ApiResponseMeta {
  isDemo: boolean;
  sourceLabel: string;
  generatedAt: string;
}
