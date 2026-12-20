export type ActorRole = 'admin' | 'auditor' | 'contributor' | 'model_authority' | 'verifier';

export interface ActorRecord {
  actorId: string;
  organization: string;
  role: ActorRole;
  publicKeyFingerprint: string;
  publicKeyPemPreview: string;
  status: 'ACTIVE' | 'REVOKED';
  createdAtUtc: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: ActorRole;
  status: 'ACTIVE' | 'DISABLED';
  lastActiveUtc: string;
}

export interface ApiKeyRecord {
  id: string;
  label: string;
  prefix: string;
  role: ActorRole;
  ownerEmail: string;
  status: 'ACTIVE' | 'REVOKED';
  createdAtUtc: string;
  lastUsedUtc: string | null;
}

export interface WorkspaceSettings {
  apiBaseUrl: string;
  demoModeEnabled: boolean;
  offlineStrictMode: boolean;
  defaultAccessTier: 0 | 1 | 2;
  quarantineRiskThreshold: number;
  reviewRiskThreshold: number;
  requirePinnedSignerKey: boolean;
}
