import type { Disposition } from './common';

export interface InferencePrediction {
  label: string;
  classId: number;
  confidence: number;
  bbox?: [number, number, number, number];
}

export interface InferenceRecord {
  id: string;
  receiptId: string;
  streamId: string;
  sequenceNumber: number;
  modelId: string;
  modelName: string;
  inputFilename: string;
  inputPreviewUri: string;
  inputSha256: string;
  inputPhash: string;
  modelSha256: string;
  preprocConfigHash: string;
  inferenceConfigHash: string;
  outputSha256: string;
  predictions: InferencePrediction[];
  timestampUtc: string;
  disposition: Disposition;
  isDemo: boolean;
}

export interface InferenceReceipt {
  receiptId: string;
  streamId: string;
  sequenceNumber: number;
  nonce: string;
  nonceStatus: 'ISSUED' | 'AUTHENTICATED' | 'REPLAY_BLOCKED';
  inputSha256: string;
  inputPhash: string;
  modelDigestSha256: string;
  preprocConfig: Record<string, unknown>;
  preprocConfigHash: string;
  inferenceConfig: Record<string, unknown>;
  inferenceConfigHash: string;
  outputPayload: InferencePrediction[];
  outputSha256: string;
  prevReceiptHash: string;
  receiptHash: string;
  signerActorId: string;
  pinnedPublicKeyFingerprint: string;
  signatureHex: string;
  timestampUtc: string;
  tamperedFieldDemo?: string;
}

export interface VerificationCheckItem {
  field:
    | 'INPUT_HASH'
    | 'MODEL_HASH'
    | 'PREPROC_CONFIG_HASH'
    | 'INFERENCE_CONFIG_HASH'
    | 'OUTPUT_HASH'
    | 'ED25519_SIGNATURE'
    | 'PINNED_SIGNER_KEY'
    | 'NONCE_REPLAY'
    | 'SEQUENCE_MONOTONICITY'
    | 'TIMESTAMP_ORDER'
    | 'CHAIN_LINK';
  status: 'PASS' | 'FAIL' | 'DEMO_SIMULATED';
  expected: string;
  observed: string;
  detail: string;
}

export interface ReceiptVerificationResult {
  receiptId: string;
  isDemoSimulation: boolean;
  overallStatus: 'DEMO_PASS' | 'DEMO_FAIL' | 'NOT_RUN';
  checks: VerificationCheckItem[];
  verifiedAtUtc: string;
  summary: string;
}
