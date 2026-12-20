import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { INITIAL_DEMO_STATE, type DemoStoreState } from '../data/demoStore';
import { SAMPLE_PREVIEWS } from '../data/sampleImages';
import type {
  AccessTier,
  ActorRole,
  AuditReport,
  DatasetFormat,
  DatasetRecord,
  Disposition,
  InferenceReceipt,
  InferenceRecord,
  MerkleCheckpoint,
  ModelFormat,
  ReceiptVerificationResult,
  ReferenceProfile,
  RegisteredModel,
  ShiftComparison,
  WorkspaceSettings,
} from '../types';

function fakeHex(seed: string, length = 64): string {
  let acc = '';
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  while (acc.length < length) {
    h = Math.imul(h ^ (h >>> 13), 1597334677);
    acc += (h >>> 0).toString(16).padStart(8, '0');
  }
  return acc.slice(0, length);
}

interface DemoStateContextValue {
  state: DemoStoreState;
  uploadDatasetDemo: (input: {
    name: string;
    format: DatasetFormat;
    sampleCount: number;
    contributorId: string;
    classes: string[];
    fileDigest?: string;
  }) => DatasetRecord;
  runDatasetAuditDemo: (datasetId: string) => DatasetRecord | undefined;
  registerModelDemo: (input: {
    name: string;
    version: string;
    format: ModelFormat;
    accessTier: AccessTier;
    fileDigest?: string;
  }) => RegisteredModel;
  runModelVerificationDemo: (modelId: string) => RegisteredModel | undefined;
  runInferenceDemo: (input: {
    modelId: string;
    streamId: string;
    filename: string;
    predictedLabel: string;
    confidence: number;
  }) => { record: InferenceRecord; receipt: InferenceReceipt };
  simulateReceiptVerificationDemo: (receiptId: string, mutateField?: string) => ReceiptVerificationResult;
  createReferenceProfileDemo: (name: string, datasetId: string) => ReferenceProfile;
  runShiftComparisonDemo: (profileId: string, targetName: string, scenario: 'drift' | 'suspicious') => ShiftComparison;
  appendCustodyHopDemo: (input: {
    chainId: string;
    stage: 'data_collection' | 'labelling' | 'curation' | 'training' | 'deployment';
    actorId: string;
    outputDigest: string;
    description: string;
  }) => void;
  toggleLedgerTamperDemo: (blockIndex: number) => void;
  createCheckpointDemo: () => void;
  generateReportDemo: (datasetId: string, modelId: string) => AuditReport;
  addActorDemo: (actorId: string, organization: string, role: ActorRole) => void;
  toggleActorStatusDemo: (actorId: string) => void;
  addUserDemo: (name: string, email: string, role: ActorRole) => void;
  toggleUserStatusDemo: (userId: string) => void;
  createApiKeyDemo: (label: string, role: ActorRole, ownerEmail: string) => string;
  revokeApiKeyDemo: (keyId: string) => void;
  updateSettingsDemo: (patch: Partial<WorkspaceSettings>) => void;
  loginDemo: (email: string) => void;
  logoutDemo: () => void;
  resetDemoStore: () => void;
}

const DemoStateContext = createContext<DemoStateContextValue | null>(null);

export function DemoStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoStoreState>(INITIAL_DEMO_STATE);

  const uploadDatasetDemo = useCallback(
    (input: {
      name: string;
      format: DatasetFormat;
      sampleCount: number;
      contributorId: string;
      classes: string[];
      fileDigest?: string;
    }) => {
      const now = new Date().toISOString();
      const id = `ds-${Date.now().toString(36)}`;
      const digest = input.fileDigest || fakeHex(`${input.name}-${now}`);
      const newDs: DatasetRecord = {
        id,
        name: input.name,
        format: input.format,
        totalSamples: input.sampleCount,
        classes: input.classes.length ? input.classes : ['vehicle', 'pedestrian'],
        contributors: [
          {
            contributorId: input.contributorId || 'Contributor-Demo',
            totalSamples: input.sampleCount,
            flaggedSamples: 0,
            posteriorBadRate: 0.01,
            credibleInterval: [0.001, 0.04],
            disposition: 'ACCEPT',
            topIssue: 'Demo preview uploaded — awaiting audit run',
          },
        ],
        contentDigestSha256: digest,
        imagesOnlyDigestSha256: fakeHex(`img-${digest}`),
        disposition: 'REVIEW',
        riskScore: 0.25,
        lastAuditedAt: now,
        exactDuplicates: 0,
        nearDuplicates: 0,
        labelAnomalies: 0,
        oodSamples: 0,
        triggerSuspects: 0,
        isDemo: true,
      };
      setState((prev) => ({
        ...prev,
        datasets: [newDs, ...prev.datasets],
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: now,
            module: 'DATA',
            action: 'Dataset Preview Uploaded (Demo)',
            actor: prev.activeSessionUser || 'Operator',
            assetRef: newDs.name,
            disposition: 'REVIEW',
            summary: `Registered ${newDs.totalSamples} demo samples (${newDs.format}).`,
            isDemo: true,
          },
          ...prev.activities,
        ],
      }));
      return newDs;
    },
    []
  );

  const runDatasetAuditDemo = useCallback((datasetId: string) => {
    let updated: DatasetRecord | undefined;
    const now = new Date().toISOString();
    setState((prev) => {
      const nextDatasets = prev.datasets.map((ds) => {
        if (ds.id !== datasetId) return ds;
        const nextDisp: Disposition = ds.triggerSuspects > 0 ? 'QUARANTINE' : ds.riskScore > 0.4 ? 'REVIEW' : 'ACCEPT';
        updated = { ...ds, lastAuditedAt: now, disposition: nextDisp };
        return updated;
      });
      return {
        ...prev,
        datasets: nextDatasets,
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: now,
            module: 'DATA',
            action: 'Simulated Dataset Audit Run (Demo)',
            actor: prev.activeSessionUser || 'Operator',
            assetRef: updated?.name || datasetId,
            disposition: updated?.disposition || 'REVIEW',
            summary: 'Refreshed simulated data integrity checks on demo dataset.',
            isDemo: true,
          },
          ...prev.activities,
        ],
      };
    });
    return updated;
  }, []);

  const registerModelDemo = useCallback(
    (input: {
      name: string;
      version: string;
      format: ModelFormat;
      accessTier: AccessTier;
      fileDigest?: string;
    }) => {
      const now = new Date().toISOString();
      const id = `mdl-${Date.now().toString(36)}`;
      const sha = input.fileDigest || fakeHex(`${input.name}-${input.version}`);
      const newModel: RegisteredModel = {
        id,
        name: input.name,
        version: input.version,
        format: input.format,
        declaredAccessTier: input.accessTier,
        fileSha256: sha,
        pinnedTrustedSha256: sha,
        weightDigestSha256: input.accessTier >= 1 ? fakeHex(`w-${sha}`) : null,
        graphHashSha256: input.accessTier >= 1 ? fakeHex(`g-${sha}`) : null,
        parameterCount: input.accessTier >= 1 ? 2450120 : 0,
        inputShape: '[1, 3, 224, 224]',
        outputClasses: 5,
        disposition: input.accessTier === 0 ? 'REVIEW' : 'ACCEPT',
        registeredBy: state.activeSessionUser || 'ModelAuthority-Demo',
        registeredAt: now,
        goldenBatteryPassed: 200,
        goldenBatteryTotal: 200,
        behavioralDistance: 0.00001,
        stripMeanEntropy: 1.35,
        neuralCleanseAnomalyIndex: input.accessTier === 2 ? 1.12 : null,
        unavailableChecks:
          input.accessTier === 0
            ? ['Tier 1 weight digest unavailable (Access Tier 0)', 'Tier 2 trigger reconstruction unavailable']
            : input.accessTier === 1
              ? ['Tier 2 trigger reconstruction unavailable (Access Tier 1)']
              : [],
        limitations: ['Demo Data model enrollment — no real weights executed in browser.'],
        layerStats: [],
        isDemo: true,
      };
      setState((prev) => ({
        ...prev,
        models: [newModel, ...prev.models],
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: now,
            module: 'MODEL',
            action: 'Model Registered (Demo)',
            actor: prev.activeSessionUser || 'Operator',
            assetRef: `${newModel.name} v${newModel.version}`,
            disposition: newModel.disposition,
            summary: `Enrolled ${newModel.format} artifact at Access Tier ${newModel.declaredAccessTier}.`,
            isDemo: true,
          },
          ...prev.activities,
        ],
      }));
      return newModel;
    },
    [state.activeSessionUser]
  );

  const runModelVerificationDemo = useCallback((modelId: string) => {
    let found: RegisteredModel | undefined;
    const now = new Date().toISOString();
    setState((prev) => {
      const target = prev.models.find((m) => m.id === modelId);
      if (!target) return prev;
      found = target;
      const digestMatch = target.fileSha256 === target.pinnedTrustedSha256;
      return {
        ...prev,
        modelHistory: [
          {
            id: `maud-${Date.now()}`,
            modelId: target.id,
            modelName: target.name,
            auditedAt: now,
            accessTier: target.declaredAccessTier,
            digestMatch,
            behavioralAgreement: target.goldenBatteryPassed / Math.max(1, target.goldenBatteryTotal),
            triggerProbeFlipRate: target.disposition === 'QUARANTINE' ? 0.85 : 0.01,
            severity: target.disposition === 'QUARANTINE' ? 'CRITICAL' : target.disposition === 'REVIEW' ? 'MEDIUM' : 'LOW',
            disposition: target.disposition,
            auditorActor: prev.activeSessionUser || 'Auditor-Demo',
            summary: `Demo verification preview completed at Tier ${target.declaredAccessTier}.`,
          },
          ...prev.modelHistory,
        ],
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: now,
            module: 'MODEL',
            action: 'Model Verification Preview (Demo)',
            actor: prev.activeSessionUser || 'Operator',
            assetRef: target.name,
            disposition: target.disposition,
            summary: `Demo check: digestMatch=${String(digestMatch)}, Tier=${target.declaredAccessTier}.`,
            isDemo: true,
          },
          ...prev.activities,
        ],
      };
    });
    return found;
  }, []);

  const runInferenceDemo = useCallback(
    (input: {
      modelId: string;
      streamId: string;
      filename: string;
      predictedLabel: string;
      confidence: number;
    }) => {
      const now = new Date().toISOString();
      const model = state.models.find((m) => m.id === input.modelId) || state.models[0];
      const nextSeq = state.receipts.length + 1;
      const receiptId = `rcpt-demo-${nextSeq.toString().padStart(4, '0')}`;
      const inputSha = fakeHex(`in-${input.filename}-${now}`);
      const outputPayload = [{ label: input.predictedLabel, classId: 0, confidence: input.confidence, bbox: [48, 36, 120, 68] as [number, number, number, number] }];
      const outputSha = fakeHex(JSON.stringify(outputPayload));
      const prevHash = state.receipts[0]?.receiptHash || '0'.repeat(64);
      const nonce = fakeHex(`nonce-${now}-${nextSeq}`, 32);
      const receiptHash = fakeHex(`${receiptId}-${inputSha}-${outputSha}`);

      const record: InferenceRecord = {
        id: `inf-${Date.now()}`,
        receiptId,
        streamId: input.streamId,
        sequenceNumber: nextSeq,
        modelId: model.id,
        modelName: model.name,
        inputFilename: input.filename,
        inputPreviewUri: SAMPLE_PREVIEWS.vehicleClean,
        inputSha256: inputSha,
        inputPhash: fakeHex(inputSha, 16),
        modelSha256: model.fileSha256,
        preprocConfigHash: fakeHex('preproc-v1'),
        inferenceConfigHash: fakeHex('inf-v1'),
        outputSha256: outputSha,
        predictions: outputPayload,
        timestampUtc: now,
        disposition: model.disposition,
        isDemo: true,
      };

      const receipt: InferenceReceipt = {
        receiptId,
        streamId: input.streamId,
        sequenceNumber: nextSeq,
        nonce,
        nonceStatus: 'ISSUED',
        inputSha256: inputSha,
        inputPhash: record.inputPhash,
        modelDigestSha256: model.fileSha256,
        preprocConfig: { resize: [224, 224], colorSpace: 'RGB', norm: 'imagenet' },
        preprocConfigHash: record.preprocConfigHash,
        inferenceConfig: { provider: 'CPUExecutionProvider', batchSize: 1, threshold: 0.5 },
        inferenceConfigHash: record.inferenceConfigHash,
        outputPayload,
        outputSha256: outputSha,
        prevReceiptHash: prevHash,
        receiptHash,
        signerActorId: 'InferenceNode-Demo',
        pinnedPublicKeyFingerprint: 'ed25519:a4c8e12f9b0347d1',
        signatureHex: fakeHex(`sig-${receiptHash}`, 128),
        timestampUtc: now,
      };

      setState((prev) => ({
        ...prev,
        inferenceRecords: [record, ...prev.inferenceRecords],
        receipts: [receipt, ...prev.receipts],
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: now,
            module: 'INFERENCE',
            action: 'Demo Inference Executed',
            actor: prev.activeSessionUser || 'Operator',
            assetRef: receiptId,
            disposition: model.disposition,
            summary: `Generated simulated receipt for ${input.filename} using ${model.name}.`,
            isDemo: true,
          },
          ...prev.activities,
        ],
      }));

      return { record, receipt };
    },
    [state.models, state.receipts]
  );

  const simulateReceiptVerificationDemo = useCallback(
    (receiptId: string, mutateField?: string): ReceiptVerificationResult => {
      const receipt = state.receipts.find((r) => r.receiptId === receiptId) || state.receipts[0];
      const now = new Date().toISOString();
      const baseTampered = Boolean(receipt.tamperedFieldDemo);
      const mutated = mutateField && mutateField !== 'NONE' ? mutateField : undefined;

      const failSet = new Set<string>();
      if (baseTampered) {
        failSet.add('OUTPUT_HASH');
        failSet.add('INFERENCE_CONFIG_HASH');
        failSet.add('NONCE_REPLAY');
        failSet.add('ED25519_SIGNATURE');
      }
      if (mutated === 'INPUT') {
        failSet.add('INPUT_HASH');
        failSet.add('ED25519_SIGNATURE');
      } else if (mutated === 'MODEL') {
        failSet.add('MODEL_HASH');
        failSet.add('ED25519_SIGNATURE');
      } else if (mutated === 'OUTPUT') {
        failSet.add('OUTPUT_HASH');
        failSet.add('ED25519_SIGNATURE');
      } else if (mutated === 'CONFIG') {
        failSet.add('PREPROC_CONFIG_HASH');
        failSet.add('ED25519_SIGNATURE');
      } else if (mutated === 'REPLAY') {
        failSet.add('NONCE_REPLAY');
      } else if (mutated === 'UNTRUSTED_KEY') {
        failSet.add('PINNED_SIGNER_KEY');
        failSet.add('ED25519_SIGNATURE');
      }

      const fields: ReceiptVerificationResult['checks'] = [
        {
          field: 'INPUT_HASH',
          status: failSet.has('INPUT_HASH') ? 'FAIL' : 'PASS',
          expected: receipt.inputSha256.slice(0, 16) + '...',
          observed: failSet.has('INPUT_HASH') ? 'e9990000mismatch...' : receipt.inputSha256.slice(0, 16) + '...',
          detail: failSet.has('INPUT_HASH') ? 'Simulated input byte modification detected.' : 'Demo digest matches signed input hash.',
        },
        {
          field: 'MODEL_HASH',
          status: failSet.has('MODEL_HASH') ? 'FAIL' : 'PASS',
          expected: receipt.modelDigestSha256.slice(0, 16) + '...',
          observed: failSet.has('MODEL_HASH') ? 'deadbeefaltered...' : receipt.modelDigestSha256.slice(0, 16) + '...',
          detail: failSet.has('MODEL_HASH') ? 'Simulated model substitution mismatch.' : 'Matches enrolled model digest (Demo Data).',
        },
        {
          field: 'PREPROC_CONFIG_HASH',
          status: failSet.has('PREPROC_CONFIG_HASH') ? 'FAIL' : 'PASS',
          expected: receipt.preprocConfigHash.slice(0, 16) + '...',
          observed: failSet.has('PREPROC_CONFIG_HASH') ? '1111alteredcfg...' : receipt.preprocConfigHash.slice(0, 16) + '...',
          detail: failSet.has('PREPROC_CONFIG_HASH') ? 'Preprocessing configuration altered after signing.' : 'Canonical preprocessing parameters intact.',
        },
        {
          field: 'INFERENCE_CONFIG_HASH',
          status: failSet.has('INFERENCE_CONFIG_HASH') ? 'FAIL' : 'PASS',
          expected: receipt.inferenceConfigHash.slice(0, 16) + '...',
          observed: failSet.has('INFERENCE_CONFIG_HASH') ? '99999999mismatch...' : receipt.inferenceConfigHash.slice(0, 16) + '...',
          detail: failSet.has('INFERENCE_CONFIG_HASH') ? 'Inference threshold/config mismatch.' : 'Canonical inference config intact.',
        },
        {
          field: 'OUTPUT_HASH',
          status: failSet.has('OUTPUT_HASH') ? 'FAIL' : 'PASS',
          expected: receipt.outputSha256.slice(0, 16) + '...',
          observed: failSet.has('OUTPUT_HASH') ? '0000alteredout...' : receipt.outputSha256.slice(0, 16) + '...',
          detail: failSet.has('OUTPUT_HASH') ? 'Prediction payload altered post-signing.' : 'Canonical output digest intact.',
        },
        {
          field: 'PINNED_SIGNER_KEY',
          status: failSet.has('PINNED_SIGNER_KEY') ? 'FAIL' : 'PASS',
          expected: receipt.pinnedPublicKeyFingerprint,
          observed: failSet.has('PINNED_SIGNER_KEY') ? 'ed25519:untrusted99' : receipt.pinnedPublicKeyFingerprint,
          detail: failSet.has('PINNED_SIGNER_KEY') ? 'Receipt key does not match pinned trust anchor.' : 'Matches pinned signer key (Demo preview).',
        },
        {
          field: 'ED25519_SIGNATURE',
          status: failSet.has('ED25519_SIGNATURE') ? 'FAIL' : 'PASS',
          expected: 'Valid over canonical payload',
          observed: failSet.has('ED25519_SIGNATURE') ? 'SIGNATURE_INVALID' : 'DEMO_SIGNATURE_MATCH',
          detail: failSet.has('ED25519_SIGNATURE') ? 'Simulated signature check failed.' : 'Simulated signature consistent (Demo Data — real Ed25519 runs on backend).',
        },
        {
          field: 'NONCE_REPLAY',
          status: failSet.has('NONCE_REPLAY') ? 'FAIL' : 'PASS',
          expected: 'Fresh ISSUED nonce',
          observed: failSet.has('NONCE_REPLAY') ? 'REPLAY_BLOCKED (already used)' : receipt.nonceStatus,
          detail: failSet.has('NONCE_REPLAY') ? 'Nonce was already consumed by an earlier verification.' : 'Nonce fresh in demo state.',
        },
        {
          field: 'SEQUENCE_MONOTONICITY',
          status: 'PASS',
          expected: `#${receipt.sequenceNumber}`,
          observed: `#${receipt.sequenceNumber}`,
          detail: 'Monotonic sequence verified in demo stream.',
        },
        {
          field: 'TIMESTAMP_ORDER',
          status: 'PASS',
          expected: 'Non-regressing UTC',
          observed: receipt.timestampUtc,
          detail: 'Timestamp monotonic relative to predecessor.',
        },
        {
          field: 'CHAIN_LINK',
          status: 'PASS',
          expected: receipt.prevReceiptHash.slice(0, 14) + '...',
          observed: receipt.prevReceiptHash.slice(0, 14) + '...',
          detail: 'Previous receipt link matches chain history.',
        },
      ];

      const hasFailure = fields.some((f) => f.status === 'FAIL');
      return {
        receiptId: receipt.receiptId,
        isDemoSimulation: true,
        overallStatus: hasFailure ? 'DEMO_FAIL' : 'DEMO_PASS',
        checks: fields,
        verifiedAtUtc: now,
        summary: hasFailure
          ? 'Simulated Verification Failed (Demo Data): one or more integrity bindings failed under the selected scenario.'
          : 'Simulated Verification Preview Passed (Demo Data): no simulated faults present. Connect backend for real cryptographic Ed25519 verification.',
      };
    },
    [state.receipts]
  );

  const createReferenceProfileDemo = useCallback((name: string, datasetId: string) => {
    const now = new Date().toISOString();
    const ds = state.datasets.find((d) => d.id === datasetId) || state.datasets[0];
    const profile: ReferenceProfile = {
      id: `prof-${Date.now().toString(36)}`,
      name,
      datasetId: ds.id,
      sampleCount: ds.totalSamples,
      profileHash: fakeHex(`${name}-${now}`),
      meanBrightness: 0.56,
      meanContrast: 0.22,
      meanSharpness: 0.095,
      embeddingDim: 576,
      createdAt: now,
    };
    setState((prev) => ({
      ...prev,
      referenceProfiles: [profile, ...prev.referenceProfiles],
    }));
    return profile;
  }, [state.datasets]);

  const runShiftComparisonDemo = useCallback(
    (profileId: string, targetName: string, scenario: 'drift' | 'suspicious') => {
      const now = new Date().toISOString();
      const prof = state.referenceProfiles.find((p) => p.id === profileId) || state.referenceProfiles[0];
      const template = state.shiftComparisons[scenario === 'drift' ? 0 : 1];
      const next: ShiftComparison = {
        ...template,
        id: `cmp-${Date.now().toString(36)}`,
        referenceProfileId: prof.id,
        referenceProfileName: prof.name,
        targetDatasetName: targetName,
        comparedAt: now,
      };
      setState((prev) => ({
        ...prev,
        shiftComparisons: [next, ...prev.shiftComparisons],
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: now,
            module: 'SHIFT',
            action: 'Distribution Comparison Preview (Demo)',
            actor: prev.activeSessionUser || 'Operator',
            assetRef: targetName,
            disposition: next.disposition,
            summary: `Classified as ${next.classification} (unexplained ${next.unexplainedSharePct}%).`,
            isDemo: true,
          },
          ...prev.activities,
        ],
      }));
      return next;
    },
    [state.referenceProfiles, state.shiftComparisons]
  );

  const appendCustodyHopDemo = useCallback(
    (input: {
      chainId: string;
      stage: 'data_collection' | 'labelling' | 'curation' | 'training' | 'deployment';
      actorId: string;
      outputDigest: string;
      description: string;
    }) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const last = prev.custodyHops[prev.custodyHops.length - 1];
        const hopIndex = (last?.hopIndex || 0) + 1;
        const inputDigest = last?.outputDigest || '0'.repeat(64);
        const prevHash = last?.recordHash || '0'.repeat(64);
        const recordHash = fakeHex(`${input.chainId}-${hopIndex}-${input.outputDigest}`);
        return {
          ...prev,
          custodyHops: [
            ...prev.custodyHops,
            {
              hopIndex,
              chainId: input.chainId,
              stage: input.stage,
              actorId: input.actorId,
              inputDigest,
              outputDigest: input.outputDigest,
              description: input.description,
              nonce: fakeHex(`hop-${now}`, 32),
              prevHash,
              recordHash,
              signatureValid: true,
              handoffMatched: true,
              timestampUtc: now,
            },
          ],
        };
      });
    },
    []
  );

  const toggleLedgerTamperDemo = useCallback((blockIndex: number) => {
    setState((prev) => ({
      ...prev,
      ledgerBlocks: prev.ledgerBlocks.map((b) =>
        b.blockIndex === blockIndex
          ? { ...b, status: b.status === 'VALID' ? 'TAMPERED_DEMO' : 'VALID' }
          : b
      ),
    }));
  }, []);

  const createCheckpointDemo = useCallback(() => {
    const now = new Date().toISOString();
    setState((prev) => {
      const lastIdx = prev.ledgerBlocks[prev.ledgerBlocks.length - 1]?.blockIndex ?? 0;
      const ckpt: MerkleCheckpoint = {
        checkpointId: `ckpt-${Date.now().toString(36)}`,
        firstBlockIndex: 0,
        lastBlockIndex: lastIdx,
        merkleRoot: fakeHex(`root-${lastIdx}-${now}`),
        leafCount: prev.ledgerBlocks.length,
        signedByActorId: 'Auditor-Primary',
        signatureHex: fakeHex(`ckpt-sig-${now}`, 128),
        exportedAtUtc: now,
        sampleInclusionProof: prev.merkleCheckpoints[0].sampleInclusionProof,
      };
      return {
        ...prev,
        merkleCheckpoints: [ckpt, ...prev.merkleCheckpoints],
      };
    });
  }, []);

  const generateReportDemo = useCallback(
    (datasetId: string, modelId: string) => {
      const now = new Date().toISOString();
      const ds = state.datasets.find((d) => d.id === datasetId) || state.datasets[0];
      const mdl = state.models.find((m) => m.id === modelId) || state.models[0];
      const disp: Disposition =
        ds.disposition === 'QUARANTINE' || mdl.disposition === 'QUARANTINE'
          ? 'QUARANTINE'
          : ds.disposition === 'REVIEW' || mdl.disposition === 'REVIEW'
            ? 'REVIEW'
            : 'ACCEPT';
      const rpt: AuditReport = {
        id: `RPT-${Date.now().toString(36).toUpperCase()}`,
        title: `${ds.name} × ${mdl.name} Assurance Report (Demo)`,
        createdAtUtc: now,
        datasetName: ds.name,
        modelName: mdl.name,
        overallDisposition: disp,
        riskScore: Math.max(ds.riskScore, disp === 'QUARANTINE' ? 0.85 : 0.25),
        confidence: 0.91,
        findingsSummary: {
          total: ds.triggerSuspects > 0 ? 4 : 1,
          critical: disp === 'QUARANTINE' ? 2 : 0,
          high: ds.labelAnomalies > 0 ? 1 : 0,
          medium: disp === 'REVIEW' ? 1 : 0,
          low: 1,
        },
        findings: [
          {
            id: `fnd-${Date.now()}`,
            module: 'DATA',
            assetRef: ds.name,
            severity: ds.disposition === 'QUARANTINE' ? 'CRITICAL' : 'LOW',
            disposition: ds.disposition,
            reason: `Dataset risk score ${Math.round(ds.riskScore * 100)}% (${ds.triggerSuspects} trigger suspects, ${ds.labelAnomalies} label anomalies).`,
          },
          {
            id: `fnd-m-${Date.now()}`,
            module: 'MODEL',
            assetRef: mdl.name,
            severity: mdl.disposition === 'QUARANTINE' ? 'CRITICAL' : 'LOW',
            disposition: mdl.disposition,
            reason: `Access Tier ${mdl.declaredAccessTier} verification verdict: ${mdl.disposition}.`,
          },
        ],
        coverageNotes: ['Frontend Demo Data report — connect backend for signed Trust Passport generation.'],
        limitations: ['Simulated metrics only; not a production cryptographic attestation.'],
        passportId: state.passports[0].passportId,
        isDemo: true,
      };
      setState((prev) => ({
        ...prev,
        reports: [rpt, ...prev.reports],
        activities: [
          {
            id: `act-${Date.now()}`,
            timestamp: now,
            module: 'TRUST',
            action: 'Demo Report Generated',
            actor: prev.activeSessionUser || 'Operator',
            assetRef: rpt.id,
            disposition: disp,
            summary: rpt.title,
            isDemo: true,
          },
          ...prev.activities,
        ],
      }));
      return rpt;
    },
    [state.datasets, state.models, state.passports]
  );

  const addActorDemo = useCallback((actorId: string, organization: string, role: ActorRole) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      actors: [
        {
          actorId,
          organization,
          role,
          publicKeyFingerprint: `ed25519:${fakeHex(actorId, 16)}`,
          publicKeyPemPreview: `MCowBQYDK2VwAyEA${actorId.slice(0, 4)}...==`,
          status: 'ACTIVE',
          createdAtUtc: now,
        },
        ...prev.actors,
      ],
    }));
  }, []);

  const toggleActorStatusDemo = useCallback((actorId: string) => {
    setState((prev) => ({
      ...prev,
      actors: prev.actors.map((a) =>
        a.actorId === actorId ? { ...a, status: a.status === 'ACTIVE' ? 'REVOKED' : 'ACTIVE' } : a
      ),
    }));
  }, []);

  const addUserDemo = useCallback((name: string, email: string, role: ActorRole) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      users: [
        { id: `usr-${Date.now()}`, name, email, role, status: 'ACTIVE', lastActiveUtc: now },
        ...prev.users,
      ],
    }));
  }, []);

  const toggleUserStatusDemo = useCallback((userId: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, status: u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' } : u
      ),
    }));
  }, []);

  const createApiKeyDemo = useCallback((label: string, role: ActorRole, ownerEmail: string) => {
    const now = new Date().toISOString();
    const prefix = `vt_demo_${fakeHex(label + now, 4)}`;
    const fullDemoSecret = `${prefix}_${fakeHex(now, 24)}`;
    setState((prev) => ({
      ...prev,
      apiKeys: [
        {
          id: `key-${Date.now()}`,
          label,
          prefix,
          role,
          ownerEmail,
          status: 'ACTIVE',
          createdAtUtc: now,
          lastUsedUtc: null,
        },
        ...prev.apiKeys,
      ],
    }));
    return fullDemoSecret;
  }, []);

  const revokeApiKeyDemo = useCallback((keyId: string) => {
    setState((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) => (k.id === keyId ? { ...k, status: 'REVOKED' } : k)),
    }));
  }, []);

  const updateSettingsDemo = useCallback((patch: Partial<WorkspaceSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const loginDemo = useCallback((email: string) => {
    setState((prev) => ({ ...prev, activeSessionUser: email }));
  }, []);

  const logoutDemo = useCallback(() => {
    setState((prev) => ({ ...prev, activeSessionUser: null }));
  }, []);

  const resetDemoStore = useCallback(() => {
    setState(INITIAL_DEMO_STATE);
  }, []);

  const value = useMemo<DemoStateContextValue>(
    () => ({
      state,
      uploadDatasetDemo,
      runDatasetAuditDemo,
      registerModelDemo,
      runModelVerificationDemo,
      runInferenceDemo,
      simulateReceiptVerificationDemo,
      createReferenceProfileDemo,
      runShiftComparisonDemo,
      appendCustodyHopDemo,
      toggleLedgerTamperDemo,
      createCheckpointDemo,
      generateReportDemo,
      addActorDemo,
      toggleActorStatusDemo,
      addUserDemo,
      toggleUserStatusDemo,
      createApiKeyDemo,
      revokeApiKeyDemo,
      updateSettingsDemo,
      loginDemo,
      logoutDemo,
      resetDemoStore,
    }),
    [
      state,
      uploadDatasetDemo,
      runDatasetAuditDemo,
      registerModelDemo,
      runModelVerificationDemo,
      runInferenceDemo,
      simulateReceiptVerificationDemo,
      createReferenceProfileDemo,
      runShiftComparisonDemo,
      appendCustodyHopDemo,
      toggleLedgerTamperDemo,
      createCheckpointDemo,
      generateReportDemo,
      addActorDemo,
      toggleActorStatusDemo,
      addUserDemo,
      toggleUserStatusDemo,
      createApiKeyDemo,
      revokeApiKeyDemo,
      updateSettingsDemo,
      loginDemo,
      logoutDemo,
      resetDemoStore,
    ]
  );

  return <DemoStateContext.Provider value={value}>{children}</DemoStateContext.Provider>;
}

export function useDemoState(): DemoStateContextValue {
  const ctx = useContext(DemoStateContext);
  if (!ctx) throw new Error('useDemoState must be used inside DemoStateProvider');
  return ctx;
}
