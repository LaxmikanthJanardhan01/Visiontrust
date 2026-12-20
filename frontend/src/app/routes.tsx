import { Link, Route, Routes } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { MainLayout } from '../layouts/MainLayout';
import {
  DashboardOverviewPage,
  RecentActivityPage,
  SecurityOverviewPage,
} from '../features/dashboard/DashboardPages';
import {
  DatasetAuditPage,
  DatasetDetailsPage,
  DatasetFindingsPage,
  DatasetManagementPage,
  DatasetUploadPage,
  SampleExplorerPage,
} from '../features/datasets/DatasetPages';
import {
  ModelAuditHistoryPage,
  ModelDetailsPage,
  ModelRegistrationPage,
  ModelRegistryPage,
  ModelVerificationPage,
} from '../features/models/ModelPages';
import {
  InferenceConsolePage,
  InferenceHistoryPage,
  InferenceReceiptsPage,
  ReceiptDetailsPage,
  ReceiptVerificationPage,
} from '../features/inference/InferencePages';
import {
  DistributionComparisonPage,
  ReferenceProfilesPage,
  ShiftDashboardPage,
  ShiftFindingsPage,
} from '../features/shift/ShiftPages';
import {
  CustodyHistoryPage,
  DatasetLineagePage,
  ModelLineagePage,
  ProvenanceVerificationPage,
} from '../features/provenance/ProvenancePages';
import {
  LedgerBlockDetailsPage,
  LedgerExplorerPage,
  MerkleCheckpointsPage,
  TrustPassportPage,
} from '../features/ledger/LedgerPages';
import { ReportDetailsPage, ReportsDashboardPage } from '../features/reports/ReportPages';
import {
  ActorManagementPage,
  ApiKeyManagementPage,
  LoginPage,
  SettingsPage,
  UserManagementPage,
} from '../features/administration/AdminPages';
import { EmptyState } from '../components/EmptyState';

export function AppRoutes() {
  return (
    <Routes>
      {/* 38. Login (Auth Layout) */}
      <Route
        path="/login"
        element={
          <AuthLayout>
            <LoginPage />
          </AuthLayout>
        }
      />

      {/* Main Console Layout (Routes 1–37) */}
      <Route
        path="*"
        element={
          <MainLayout>
            <Routes>
              {/* Dashboard (1–3) */}
              <Route path="/" element={<DashboardOverviewPage />} />
              <Route path="/security" element={<SecurityOverviewPage />} />
              <Route path="/activity" element={<RecentActivityPage />} />

              {/* Dataset Assurance (4–9) */}
              <Route path="/datasets" element={<DatasetManagementPage />} />
              <Route path="/datasets/upload" element={<DatasetUploadPage />} />
              <Route path="/datasets/findings" element={<DatasetFindingsPage />} />
              <Route path="/datasets/samples" element={<SampleExplorerPage />} />
              <Route path="/datasets/:datasetId" element={<DatasetDetailsPage />} />
              <Route path="/datasets/:datasetId/audit" element={<DatasetAuditPage />} />

              {/* Model Assurance (10–14) */}
              <Route path="/models" element={<ModelRegistryPage />} />
              <Route path="/models/register" element={<ModelRegistrationPage />} />
              <Route path="/models/history" element={<ModelAuditHistoryPage />} />
              <Route path="/models/:modelId" element={<ModelDetailsPage />} />
              <Route path="/models/:modelId/verify" element={<ModelVerificationPage />} />

              {/* Inference Assurance (15–19) */}
              <Route path="/inference" element={<InferenceConsolePage />} />
              <Route path="/inference/history" element={<InferenceHistoryPage />} />
              <Route path="/inference/receipts" element={<InferenceReceiptsPage />} />
              <Route path="/inference/receipts/:receiptId" element={<ReceiptDetailsPage />} />
              <Route path="/inference/verify" element={<ReceiptVerificationPage />} />

              {/* Distribution Shift (20–23) */}
              <Route path="/shift" element={<ShiftDashboardPage />} />
              <Route path="/shift/profiles" element={<ReferenceProfilesPage />} />
              <Route path="/shift/compare" element={<DistributionComparisonPage />} />
              <Route path="/shift/findings" element={<ShiftFindingsPage />} />

              {/* Provenance & Integrity (24–31) */}
              <Route path="/provenance/custody" element={<CustodyHistoryPage />} />
              <Route path="/provenance/datasets" element={<DatasetLineagePage />} />
              <Route path="/provenance/models" element={<ModelLineagePage />} />
              <Route path="/provenance/verify" element={<ProvenanceVerificationPage />} />
              <Route path="/ledger" element={<LedgerExplorerPage />} />
              <Route path="/ledger/blocks/:blockIndex" element={<LedgerBlockDetailsPage />} />
              <Route path="/ledger/checkpoints" element={<MerkleCheckpointsPage />} />
              <Route path="/trust-passport" element={<TrustPassportPage />} />

              {/* Reports (32–33) */}
              <Route path="/reports" element={<ReportsDashboardPage />} />
              <Route path="/reports/:reportId" element={<ReportDetailsPage />} />

              {/* Administration (34–37) */}
              <Route path="/admin/actors" element={<ActorManagementPage />} />
              <Route path="/admin/users" element={<UserManagementPage />} />
              <Route path="/admin/api-keys" element={<ApiKeyManagementPage />} />
              <Route path="/admin/settings" element={<SettingsPage />} />

              <Route
                path="*"
                element={
                  <EmptyState
                    title="Page Not Found"
                    description="The requested VISIONTRUST route does not exist."
                    action={
                      <Link
                        to="/"
                        className="rounded-lg bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--text-on-accent)]"
                      >
                        Return to Dashboard
                      </Link>
                    }
                  />
                }
              />
            </Routes>
          </MainLayout>
        }
      />
    </Routes>
  );
}
