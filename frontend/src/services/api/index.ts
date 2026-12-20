import { API_CONFIG, requestJson } from './client';
import type {
  AuditReport,
  DatasetRecord,
  InferenceReceipt,
  LedgerBlock,
  ReceiptVerificationResult,
  RegisteredModel,
  ShiftComparison,
  TrustPassport,
} from '../../types';

/**
 * Centralized API endpoint descriptors for future FastAPI integration.
 * Components consume DemoStateContext in this frontend-only phase and can switch
 * cleanly to these typed HTTP contracts when the backend is implemented.
 */
export const visionTrustApi = {
  config: API_CONFIG,
  health: () => requestJson<{ status: string; version: string }>('/health'),
  datasets: {
    list: () => requestJson<DatasetRecord[]>('/datasets'),
    get: (id: string) => requestJson<DatasetRecord>(`/datasets/${encodeURIComponent(id)}`),
    audit: (id: string) => requestJson<DatasetRecord>(`/datasets/${encodeURIComponent(id)}/audit`, { method: 'POST' }),
  },
  models: {
    list: () => requestJson<RegisteredModel[]>('/models'),
    get: (id: string) => requestJson<RegisteredModel>(`/models/${encodeURIComponent(id)}`),
    audit: (id: string) => requestJson<RegisteredModel>(`/models/${encodeURIComponent(id)}/audit`, { method: 'POST' }),
  },
  inference: {
    listReceipts: () => requestJson<InferenceReceipt[]>('/provenance/receipts'),
    verifyReceipt: (receiptId: string) =>
      requestJson<ReceiptVerificationResult>('/provenance/verify', {
        method: 'POST',
        body: JSON.stringify({ receiptId }),
      }),
  },
  shift: {
    listComparisons: () => requestJson<ShiftComparison[]>('/shift/comparisons'),
  },
  ledger: {
    listBlocks: () => requestJson<LedgerBlock[]>('/ledger/blocks'),
    verify: () => requestJson<{ valid: boolean; firstBadBlock: number | null }>('/ledger/verify', { method: 'POST' }),
  },
  reports: {
    list: () => requestJson<AuditReport[]>('/reports'),
    getPassport: (runId: string) => requestJson<TrustPassport>(`/reports/${encodeURIComponent(runId)}/passport`),
  },
};
