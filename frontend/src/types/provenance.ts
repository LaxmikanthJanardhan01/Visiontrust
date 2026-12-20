import type { Disposition, Severity } from './common';

export interface CustodyHop {
  hopIndex: number;
  chainId: string;
  stage: 'data_collection' | 'labelling' | 'curation' | 'training' | 'deployment';
  actorId: string;
  inputDigest: string;
  outputDigest: string;
  description: string;
  nonce: string;
  prevHash: string;
  recordHash: string;
  signatureValid: boolean;
  handoffMatched: boolean;
  timestampUtc: string;
}

export interface LineageNode {
  id: string;
  label: string;
  type: 'contributor' | 'batch' | 'dataset' | 'model' | 'inference';
  disposition: Disposition;
  meta: string;
}

export interface LineageEdge {
  from: string;
  to: string;
  relation: string;
}

export interface LedgerBlock {
  blockIndex: number;
  timestampUtc: string;
  eventType:
    | 'GENESIS'
    | 'DATASET_INGESTED'
    | 'DATASET_AUDITED'
    | 'MODEL_ENROLLED'
    | 'MODEL_AUDITED'
    | 'INFERENCE_RECORDED'
    | 'SHIFT_ANALYZED'
    | 'PASSPORT_ISSUED';
  actorId: string;
  assetRef: string;
  payloadHash: string;
  prevHash: string;
  blockHash: string;
  signatureHex: string;
  payloadSummary: Record<string, string | number | boolean>;
  status: 'VALID' | 'TAMPERED_DEMO';
}

export interface MerkleCheckpoint {
  checkpointId: string;
  firstBlockIndex: number;
  lastBlockIndex: number;
  merkleRoot: string;
  leafCount: number;
  signedByActorId: string;
  signatureHex: string;
  exportedAtUtc: string;
  sampleInclusionProof: {
    targetBlockIndex: number;
    targetHash: string;
    path: Array<{ direction: 'L' | 'R'; siblingHash: string }>;
  };
}

export interface TrustPassport {
  passportId: string;
  generatedAtUtc: string;
  overallDisposition: Disposition;
  overallConfidence: number;
  executiveSummary: string;
  auditedAssets: {
    datasetName: string;
    datasetDigest: string;
    modelName: string;
    modelDigest: string;
    inferenceCount: number;
  };
  moduleDispositions: Record<'DATA' | 'MODEL' | 'INFERENCE' | 'SHIFT' | 'PROVENANCE', Disposition>;
  topFindings: Array<{
    id: string;
    module: string;
    severity: Severity;
    disposition: Disposition;
    reason: string;
  }>;
  coverageStatement: string[];
  limitations: string[];
  recommendations: string[];
  signerActorId: string;
  pinnedPublicKeyFingerprint: string;
  passportDigest: string;
  signatureHex: string;
  isDemo: boolean;
}
