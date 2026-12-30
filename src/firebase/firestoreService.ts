import { 
  collection, 
  doc, 
  onSnapshot, 
  setDoc, 
  deleteDoc, 
  getDocs, 
  writeBatch,
  query,
  orderBy,
  limit
} from 'firebase/firestore';
import {
  db,
  isFirestoreQuotaExceeded,
  isQuotaExceededError,
  reportFirestoreConnected,
  reportFirestoreError
} from './firebaseConfig';
import { EngineeringProject, KPIItem, SerahTerimaStandartPartItem, StandartPartAttachment, DesignFeedbackItem, ReviewCostItem, ReviewErrorItem, KPIApprovalRequest, StaffAccount, AuditLog, ActiveSessionPresence, TeamChatMessage, MonitoringColumnConfig, DelayExecutiveSummary, RoleAccessConfig, Analysis4M1EWorkspace, FmeaWorkspace, ExecutiveAnalyticsWorkspace, DfmaWorkspace, Delegation4M1EWorkspace, StaffDailyFocusWorkspace, MeetingBriefWorkspace, KpiComplianceWorkspace } from '../types/engineering';
import {
  enqueueOfflineMutation,
  isNetworkOfflineError,
  OfflineMutationItem,
  OfflineMutationType,
  registerOfflineSyncExecutor
} from '../utils/offlineSyncQueue';
import {
  normalizeMonitoringColumns,
  saveMonitoringColumnsLocally
} from '../utils/monitoringColumns';
import {
  DEFAULT_ROLE_ACCESS_CONFIG,
  normalizeRoleAccessConfig
} from '../utils/roleAccess';
import { normalize4M1EWorkspace, normalizeDelegation4M1EWorkspace } from '../utils/analysis4m1e';
import { normalizeFmeaWorkspace } from '../utils/executiveAnalytics';
import { normalizeExecutiveWorkspace } from '../utils/spcAndEightD';
import { normalizeDfmaWorkspace } from '../utils/dfmaAnalysis';
import { normalizeStaffDailyFocusWorkspace } from '../utils/staffActivityMonitor';
import { normalizeMeetingBriefWorkspace } from '../utils/meetingBrief';
import { normalizeKpiComplianceWorkspace } from '../utils/kpiCompliance';

const PROJECTS_COLLECTION = 'engineering_projects';
const KPI_COLLECTION = 'kpi_records';
const REVIEW_COST_COLLECTION = 'review_cost_records';
const REVIEW_ERROR_COLLECTION = 'review_error_records';
const STANDART_PART_COLLECTION = 'standart_part_handovers';
const DESIGN_FEEDBACK_COLLECTION = 'design_feedback_records';
const KPI_APPROVAL_COLLECTION = 'kpi_approval_requests';
const STAFF_ACCOUNTS_COLLECTION = 'staff_accounts';
const AUDIT_LOGS_COLLECTION = 'activity_audit_logs';
const ACTIVE_SESSIONS_COLLECTION = 'active_sessions';
const TEAM_CHAT_COLLECTION = 'team_chat_messages';
const COLUMN_CONFIGS_COLLECTION = 'monitoring_column_configs';
const DEFAULT_COLUMN_CONFIG_DOC_ID = 'default_monitoring_columns';
const DELAY_RCA_SUMMARY_DOC_ID = 'delay_rca_executive_summaries';
const DELAY_RCA_SUMMARY_LOCAL_KEY = 'eng_delay_rca_summaries';
const ROLE_ACCESS_CONFIG_DOC_ID = 'role_access_permissions';
const ROLE_ACCESS_CONFIG_LOCAL_KEY = 'eng_role_access_config';
const ANALYSIS_4M1E_DOC_ID = 'analysis_4m1e_records';
const ANALYSIS_4M1E_LOCAL_KEY = 'eng_analysis_4m1e_v1';
const DELEGATION_4M1E_DOC_ID = 'delegation_4m1e_tasks';
const DELEGATION_4M1E_LOCAL_KEY = 'eng_delegation_4m1e_v1';
const FMEA_DOC_ID = 'fmea_risk_register';
const FMEA_LOCAL_KEY = 'eng_fmea_register_v1';
const EXECUTIVE_WORKSPACE_DOC_ID = 'executive_analytics_suite';
const EXECUTIVE_WORKSPACE_LOCAL_KEY = 'eng_executive_analytics_suite_v1';
const DFMA_WORKSPACE_DOC_ID = 'dfma_design_workspace';
const DFMA_WORKSPACE_LOCAL_KEY = 'eng_dfma_workspace_v1';
const STAFF_DAILY_FOCUS_DOC_ID = 'staff_daily_focus_notes';
const STAFF_DAILY_FOCUS_LOCAL_KEY = 'eng_staff_daily_focus_v1';
const MEETING_BRIEF_WORKSPACE_DOC_ID = 'meeting_brief_workspace';
const MEETING_BRIEF_WORKSPACE_LOCAL_KEY = 'eng_meeting_brief_workspace_v1';
const KPI_COMPLIANCE_WORKSPACE_DOC_ID = 'kpi_compliance_workspace';
const KPI_COMPLIANCE_WORKSPACE_LOCAL_KEY = 'eng_kpi_compliance_workspace_v1';

async function executeOrQueueOffline(params: {
  type: OfflineMutationType;
  coalesceKey: string;
  label: string;
  payload: Record<string, any>;
  bypassQueue?: boolean;
  runDirect: () => Promise<void>;
}): Promise<void> {
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  if (!params.bypassQueue && (isOffline || isFirestoreQuotaExceeded())) {
    await enqueueOfflineMutation({
      type: params.type,
      coalesceKey: params.coalesceKey,
      label: params.label,
      payload: params.payload,
    });
    return;
  }

  try {
    await params.runDirect();
    reportFirestoreConnected();
  } catch (err) {
    reportFirestoreError(err);
    if (!params.bypassQueue && (isNetworkOfflineError(err) || isQuotaExceededError(err))) {
      await enqueueOfflineMutation({
        type: params.type,
        coalesceKey: params.coalesceKey,
        label: params.label,
        payload: params.payload,
      });
      return;
    }
    throw err;
  }
}

/**
 * Real-time listener untuk semua data proyek monitoring engineering.
 */
export function subscribeToFirestoreProjects(
  onUpdate: (projects: EngineeringProject[], meta?: { fromCache: boolean }) => void,
  onError?: (err: Error) => void
) {
  const colRef = collection(db, PROJECTS_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const projects: EngineeringProject[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as EngineeringProject;
        projects.push(data);
      });
      // Urutkan berdasarkan No
      projects.sort((a, b) => (Number(a.No) || 0) - (Number(b.No) || 0));
      onUpdate(projects, { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore projects listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

function buildProjectDocId(spk?: string): string {
  const sanitized = String(spk || '')
    .trim()
    .replace(/[\/\\#\s]+/g, '_')
    .replace(/^\.+|\.+$/g, '_')
    .slice(0, 120);
  return sanitized || `PROJ_${Date.now()}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, any> = {};
    Object.entries(value as Record<string, any>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  return value;
}

/**
 * Menyimpan atau memperbarui data proyek ke Firestore.
 */
export async function saveProjectToFirestore(
  project: EngineeringProject,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const docId = buildProjectDocId(project.SPK);
  const docRef = doc(db, PROJECTS_COLLECTION, docId);
  const cleanProject = stripUndefinedDeep(project);
  await executeOrQueueOffline({
    type: 'project_save',
    coalesceKey: `project_save:${docId}`,
    label: `Simpan Proyek ${cleanProject.SPK} (${cleanProject['Nama Project']})`,
    payload: { project: cleanProject },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        ...cleanProject,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    },
  });
}

/**
 * Memperbarui status checklist suatu proyek secara langsung.
 */
export async function updateChecklistInFirestore(
  spk: string, 
  checklistKey: string, 
  value: string | number,
  lastModifiedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const docId = buildProjectDocId(spk);
  const docRef = doc(db, PROJECTS_COLLECTION, docId);
  const safeValue = value === undefined ? '' : value;
  await executeOrQueueOffline({
    type: 'checklist_update',
    coalesceKey: `checklist:${docId}:${checklistKey}`,
    label: `Checklist "${checklistKey}" (${spk})`,
    payload: { spk, checklistKey, value: safeValue, lastModifiedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        [checklistKey]: safeValue,
        ...(lastModifiedBy ? { lastModifiedBy, lastModifiedAt: new Date().toISOString() } : {}),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    },
  });
}

/**
 * Memperbarui jadwal target (checklistSchedule) suatu SPK secara terarah (merge)
 * agar tidak menimpa centangan checklist lain yang berubah bersamaan.
 */
export async function updateChecklistScheduleInFirestore(
  spk: string,
  checklistSchedule: Record<string, { planStart: string; planEnd: string; note?: string }>,
  lastModifiedBy?: string,
  scheduleEnabled?: boolean
): Promise<void> {
  const docId = buildProjectDocId(spk);
  const docRef = doc(db, PROJECTS_COLLECTION, docId);
  const cleanSchedule = stripUndefinedDeep(checklistSchedule);
  const nowIso = new Date().toISOString();
  await executeOrQueueOffline({
    type: 'project_save',
    coalesceKey: `schedule:${docId}`,
    label: `Jadwal Checklist (${spk})`,
    payload: { spk, checklistSchedule: cleanSchedule, lastModifiedBy, scheduleEnabled },
    runDirect: async () => {
      await setDoc(
        docRef,
        {
          checklistSchedule: cleanSchedule,
          ...(typeof scheduleEnabled === 'boolean' ? { scheduleEnabled } : {}),
          ...(lastModifiedBy ? { lastModifiedBy, lastModifiedAt: nowIso } : {}),
          updatedAt: nowIso,
        },
        { merge: true }
      );
    },
  });
}

/**
 * Mengaktifkan atau menonaktifkan flag `scheduleEnabled` pada banyak SPK sekaligus
 * menggunakan chunked writeBatch (maks 400 operasi/batch) tanpa menghapus tanggal `checklistSchedule`.
 */
export async function updateScheduleEnabledBatchInFirestore(
  updates: Array<{ spk: string; scheduleEnabled: boolean }>,
  lastModifiedBy?: string
): Promise<void> {
  if (!updates.length) return;
  const nowIso = new Date().toISOString();
  const CHUNK_SIZE = 400;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach(({ spk, scheduleEnabled }) => {
      const docId = buildProjectDocId(spk);
      const docRef = doc(db, PROJECTS_COLLECTION, docId);
      batch.set(
        docRef,
        {
          scheduleEnabled: Boolean(scheduleEnabled),
          ...(lastModifiedBy ? { lastModifiedBy, lastModifiedAt: nowIso } : {}),
          updatedAt: nowIso,
        },
        { merge: true }
      );
    });
    await batch.commit();
  }
}

/**
 * Menghapus proyek dari Firestore berdasarkan nomor SPK.
 */
export async function deleteProjectFromFirestore(
  spk: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const docId = buildProjectDocId(spk);
  const docRef = doc(db, PROJECTS_COLLECTION, docId);
  await executeOrQueueOffline({
    type: 'project_delete',
    coalesceKey: `project_delete:${docId}`,
    label: `Hapus Proyek ${spk}`,
    payload: { spk },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await deleteDoc(docRef);
    },
  });
}

/**
 * Seed initial data ke Firestore jika collection proyek masih kosong.
 */
export async function seedFirestoreIfEmpty(initialProjects: EngineeringProject[]): Promise<void> {
  try {
    if (
      localStorage.getItem('eng_projects_seeded') === 'true' ||
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      isFirestoreQuotaExceeded()
    ) {
      return;
    }
    const colRef = collection(db, PROJECTS_COLLECTION);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty && initialProjects.length > 0) {
      const batch = writeBatch(db);
      initialProjects.forEach((proj) => {
        const docId = buildProjectDocId(proj.SPK);
        const docRef = doc(db, PROJECTS_COLLECTION, docId);
        batch.set(docRef, {
          ...proj,
          updatedAt: new Date().toISOString(),
        });
      });
      await batch.commit();
      console.info(`Seeded ${initialProjects.length} initial projects to Firebase Firestore.`);
    }
    localStorage.setItem('eng_projects_seeded', 'true');
  } catch (err) {
    reportFirestoreError(err);
    console.warn('Could not seed initial projects to Firestore:', err);
  }
}

/**
 * Real-time listener untuk data KPI per tahun tertentu.
 */
export function subscribeToFirestoreKPIs(
  year: string,
  onUpdate: (kpis: Record<number, Record<string, number | null>>) => void
) {
  const colRef = collection(db, KPI_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const kpiMap: Record<number, Record<string, number | null>> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.year === year && data.kpiId !== undefined) {
          try {
            kpiMap[data.kpiId] = typeof data.months === 'string' ? JSON.parse(data.months) : (data.months || {});
          } catch {
            kpiMap[data.kpiId] = data.months || {};
          }
        }
      });
      onUpdate(kpiMap);
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore KPI listener notice:', error.message);
    }
  );
}

/**
 * Menyimpan nilai bulanan KPI ke Firestore.
 */
export async function saveKPIMonthToFirestore(
  year: string,
  kpiId: number,
  allMonths: Record<string, number | null>,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const docId = `${year}_KPI_${kpiId}`;
  const docRef = doc(db, KPI_COLLECTION, docId);
  await executeOrQueueOffline({
    type: 'kpi_save',
    coalesceKey: `kpi:${docId}`,
    label: `Update KPI #${kpiId} (${year})`,
    payload: { year, kpiId, allMonths },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        year,
        kpiId,
        months: JSON.stringify(allMonths),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    },
  });
}

/**
 * Seed KPI data awal jika kosong.
 */
export async function seedKPIsIfEmpty(year: string, kpiList: KPIItem[]): Promise<void> {
  try {
    const seedKey = `eng_kpi_seeded_${year}`;
    if (
      localStorage.getItem(seedKey) === 'true' ||
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      isFirestoreQuotaExceeded()
    ) {
      return;
    }
    const colRef = collection(db, KPI_COLLECTION);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty) {
      const batch = writeBatch(db);
      kpiList.forEach((kpi) => {
        const docId = `${year}_KPI_${kpi.id}`;
        const docRef = doc(db, KPI_COLLECTION, docId);
        batch.set(docRef, {
          year,
          kpiId: kpi.id,
          months: JSON.stringify(kpi.months),
          updatedAt: new Date().toISOString(),
        });
      });
      await batch.commit();
      console.info('Seeded default KPI list to Firestore.');
    }
    localStorage.setItem(seedKey, 'true');
  } catch (err) {
    reportFirestoreError(err);
    console.warn('Could not seed initial KPIs to Firestore:', err);
  }
}

/**
 * Helper aman membuat docId <= 128 karakter untuk key komposit (bulan, customer, project).
 */
function buildCompositeDocId(rawKey: string): string {
  const sanitized = rawKey.replace(/[\/\\#\s]/g, '_');
  if (sanitized.length > 0 && sanitized.length <= 120) {
    return sanitized;
  }
  let hash = 0;
  for (let i = 0; i < rawKey.length; i++) {
    hash = ((hash << 5) - hash + rawKey.charCodeAt(i)) | 0;
  }
  const suffix = Math.abs(hash).toString(36);
  return `${sanitized.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)}_${suffix}`;
}

/**
 * Real-time listener untuk Review Cost (seluruh project & bulan dinamis).
 */
export function subscribeToFirestoreReviewCost(
  onUpdate: (items: ReviewCostItem[]) => void
) {
  const colRef = collection(db, REVIEW_COST_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const list: ReviewCostItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        let exp: Array<{ id: string; desc: string; amount: number }> = [];
        try {
          exp = typeof data.pengeluaran === 'string' ? JSON.parse(data.pengeluaran) : (data.pengeluaran || []);
        } catch {
          exp = data.pengeluaran || [];
        }

        let month = data.month ? String(data.month) : '';
        let customer = data.customer ? String(data.customer) : '';
        let projectName = data.projectName ? String(data.projectName) : '';

        // Fallback parsing bila dokumen lama hanya menyimpan field `key` ("month_customer_projectName")
        if ((!month || !customer || !projectName) && typeof data.key === 'string') {
          const parts = data.key.split('_');
          if (parts.length >= 3) {
            month = month || parts[0];
            customer = customer || parts[1];
            projectName = projectName || parts.slice(2).join('_');
          }
        }

        if (month && customer && projectName) {
          list.push({
            month,
            customer,
            projectName,
            anggaran: Number(data.anggaran || 0),
            pengeluaran: Array.isArray(exp) ? exp : [],
          });
        }
      });
      onUpdate(list);
    },
    (err) => {
      reportFirestoreError(err);
      console.warn('Firestore Review Cost listener notice:', err.message);
    }
  );
}

/**
 * Menyimpan Review Cost ke Firestore.
 */
export async function saveReviewCostToFirestore(
  item: ReviewCostItem
): Promise<void> {
  const key = `${item.month}_${item.customer}_${item.projectName}`;
  const docId = buildCompositeDocId(key);
  const docRef = doc(db, REVIEW_COST_COLLECTION, docId);
  await setDoc(docRef, {
    key,
    month: item.month,
    customer: item.customer,
    projectName: item.projectName,
    anggaran: Number(item.anggaran || 0),
    pengeluaran: JSON.stringify(item.pengeluaran || []),
    updatedAt: new Date().toISOString(),
  }, { merge: true });
}

/**
 * Menghapus Review Cost dari Firestore.
 */
export async function deleteReviewCostFromFirestore(
  item: Pick<ReviewCostItem, 'month' | 'customer' | 'projectName'>
): Promise<void> {
  const key = `${item.month}_${item.customer}_${item.projectName}`;
  const docId = buildCompositeDocId(key);
  const docRef = doc(db, REVIEW_COST_COLLECTION, docId);
  await deleteDoc(docRef);
}

/**
 * Seed initial Review Cost jika koleksi masih kosong dan belum pernah di-seed.
 */
export async function seedReviewCostIfEmpty(
  initialItems: ReviewCostItem[]
): Promise<void> {
  try {
    if (localStorage.getItem('eng_review_cost_seeded') === 'true') {
      return;
    }
    const colRef = collection(db, REVIEW_COST_COLLECTION);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty && initialItems.length > 0) {
      const batch = writeBatch(db);
      initialItems.forEach((item) => {
        const key = `${item.month}_${item.customer}_${item.projectName}`;
        const docId = buildCompositeDocId(key);
        const docRef = doc(db, REVIEW_COST_COLLECTION, docId);
        batch.set(docRef, {
          key,
          month: item.month,
          customer: item.customer,
          projectName: item.projectName,
          anggaran: Number(item.anggaran || 0),
          pengeluaran: JSON.stringify(item.pengeluaran || []),
          updatedAt: new Date().toISOString(),
        });
      });
      await batch.commit();
      console.info(`Seeded ${initialItems.length} initial Review Cost records to Firestore.`);
    }
    localStorage.setItem('eng_review_cost_seeded', 'true');
  } catch (err) {
    console.warn('Could not seed initial Review Cost to Firestore:', err);
  }
}

/**
 * Real-time listener untuk Review Error (seluruh project & bulan dinamis).
 */
export function subscribeToFirestoreReviewError(
  onUpdate: (items: ReviewErrorItem[]) => void
) {
  const colRef = collection(db, REVIEW_ERROR_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const list: ReviewErrorItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        let errs: Array<{ id: string; partName: string; feedback: string }> = [];
        try {
          errs = typeof data.errors === 'string' ? JSON.parse(data.errors) : (data.errors || []);
        } catch {
          errs = data.errors || [];
        }

        let month = data.month ? String(data.month) : '';
        let customer = data.customer ? String(data.customer) : '';
        let projectName = data.projectName ? String(data.projectName) : '';

        if ((!month || !customer || !projectName) && typeof data.key === 'string') {
          const parts = data.key.split('_');
          if (parts.length >= 3) {
            month = month || parts[0];
            customer = customer || parts[1];
            projectName = projectName || parts.slice(2).join('_');
          }
        }

        if (month && customer && projectName) {
          list.push({
            month,
            customer,
            projectName,
            errors: Array.isArray(errs) ? errs : [],
          });
        }
      });
      onUpdate(list);
    },
    (err) => {
      reportFirestoreError(err);
      console.warn('Firestore Review Error listener notice:', err.message);
    }
  );
}

/**
 * Menyimpan Review Error ke Firestore.
 */
export async function saveReviewErrorToFirestore(
  item: ReviewErrorItem
): Promise<void> {
  const key = `${item.month}_${item.customer}_${item.projectName}`;
  const docId = buildCompositeDocId(key);
  const docRef = doc(db, REVIEW_ERROR_COLLECTION, docId);
  await setDoc(docRef, {
    key,
    month: item.month,
    customer: item.customer,
    projectName: item.projectName,
    errors: JSON.stringify(item.errors || []),
    updatedAt: new Date().toISOString(),
  }, { merge: true });
}

/**
 * Menghapus Review Error dari Firestore.
 */
export async function deleteReviewErrorFromFirestore(
  item: Pick<ReviewErrorItem, 'month' | 'customer' | 'projectName'>
): Promise<void> {
  const key = `${item.month}_${item.customer}_${item.projectName}`;
  const docId = buildCompositeDocId(key);
  const docRef = doc(db, REVIEW_ERROR_COLLECTION, docId);
  await deleteDoc(docRef);
}

/**
 * Seed initial Review Error jika koleksi masih kosong dan belum pernah di-seed.
 */
export async function seedReviewErrorIfEmpty(
  initialItems: ReviewErrorItem[]
): Promise<void> {
  try {
    if (localStorage.getItem('eng_review_error_seeded') === 'true') {
      return;
    }
    const colRef = collection(db, REVIEW_ERROR_COLLECTION);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty && initialItems.length > 0) {
      const batch = writeBatch(db);
      initialItems.forEach((item) => {
        const key = `${item.month}_${item.customer}_${item.projectName}`;
        const docId = buildCompositeDocId(key);
        const docRef = doc(db, REVIEW_ERROR_COLLECTION, docId);
        batch.set(docRef, {
          key,
          month: item.month,
          customer: item.customer,
          projectName: item.projectName,
          errors: JSON.stringify(item.errors || []),
          updatedAt: new Date().toISOString(),
        });
      });
      await batch.commit();
      console.info(`Seeded ${initialItems.length} initial Review Error records to Firestore.`);
    }
    localStorage.setItem('eng_review_error_seeded', 'true');
  } catch (err) {
    console.warn('Could not seed initial Review Error to Firestore:', err);
  }
}

/**
 * Real-time listener untuk Serah Terima Standart Part.
 */
export function subscribeToFirestoreStandartParts(
  onUpdate: (items: SerahTerimaStandartPartItem[]) => void
) {
  const colRef = collection(db, STANDART_PART_COLLECTION);
  return onSnapshot(colRef, (snapshot) => {
    if (!snapshot.metadata.fromCache) {
      reportFirestoreConnected();
    }
    const list: SerahTerimaStandartPartItem[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      let staff: string[] = [];
      let parts: string[] = [];
      let attachments: StandartPartAttachment[] = [];
      try {
        staff = typeof data.prepareStaff === 'string' ? JSON.parse(data.prepareStaff) : (data.prepareStaff || []);
      } catch {
        staff = data.prepareStaff || [];
      }
      try {
        parts = typeof data.partNames === 'string' ? JSON.parse(data.partNames) : (data.partNames || []);
      } catch {
        parts = data.partNames || [];
      }
      try {
        attachments =
          typeof data.partAttachments === 'string'
            ? JSON.parse(data.partAttachments)
            : (Array.isArray(data.partAttachments) ? data.partAttachments : []);
      } catch {
        attachments = [];
      }

      list.push({
        id: docSnap.id,
        no: Number(data.no) || 1,
        month: data.month || 'Oktober',
        prepareStaff: staff,
        projectName: data.projectName || '',
        partNames: parts,
        partAttachments: Array.isArray(attachments) ? attachments : [],
        customer: data.customer || '',
        distributionDate: data.distributionDate || '',
        distributionTime: data.distributionTime || '',
        division: data.division || 'Assembly',
        signature: data.signature || '',
        spk: data.spk || '',
        notes: data.notes || '',
        lastModifiedBy: data.lastModifiedBy || '',
        lastModifiedAt: data.lastModifiedAt || ''
      });
    });
    list.sort((a, b) => (a.no || 0) - (b.no || 0));
    onUpdate(list);
  }, (err) => {
    reportFirestoreError(err);
    console.warn('Firestore Standart Part listener notice:', err.message);
  });
}

/**
 * Menyimpan data Serah Terima Standart Part ke Firestore.
 */
export async function saveStandartPartToFirestore(
  item: SerahTerimaStandartPartItem,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const docId = (item.id || `stp_${Date.now()}`).replace(/[\/\\#\s]/g, '_');
  const docRef = doc(db, STANDART_PART_COLLECTION, docId);
  await executeOrQueueOffline({
    type: 'standart_part_save',
    coalesceKey: `standart_part:${docId}`,
    label: `Standart Part (${item.projectName})`,
    payload: { item },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        ...item,
        prepareStaff: JSON.stringify(item.prepareStaff),
        partNames: JSON.stringify(item.partNames),
        partAttachments: JSON.stringify(item.partAttachments || []),
        updatedAt: new Date().toISOString()
      }, { merge: true });
    },
  });
}

/**
 * Menghapus data Serah Terima Standart Part dari Firestore.
 */
export async function deleteStandartPartFromFirestore(
  itemId: string
): Promise<void> {
  const docId = itemId.replace(/[\/\\#\s]/g, '_');
  const docRef = doc(db, STANDART_PART_COLLECTION, docId);
  await deleteDoc(docRef);
}

/**
 * Seed initial data Serah Terima Standart Part jika koleksi masih kosong.
 */
export async function seedStandartPartsIfEmpty(
  initialItems: SerahTerimaStandartPartItem[]
): Promise<void> {
  try {
    if (
      localStorage.getItem('eng_standart_parts_seeded') === 'true' ||
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      isFirestoreQuotaExceeded()
    ) {
      return;
    }
    const colRef = collection(db, STANDART_PART_COLLECTION);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty && initialItems.length > 0) {
      const batch = writeBatch(db);
      initialItems.forEach((item) => {
        const docId = (item.id || `stp_${Date.now()}`).replace(/[\/\\#\s]/g, '_');
        const docRef = doc(db, STANDART_PART_COLLECTION, docId);
        batch.set(docRef, {
          ...item,
          prepareStaff: JSON.stringify(item.prepareStaff),
          partNames: JSON.stringify(item.partNames),
          partAttachments: JSON.stringify(item.partAttachments || []),
          updatedAt: new Date().toISOString()
        });
      });
      await batch.commit();
      console.info(`Seeded ${initialItems.length} initial Standart Part handovers to Firestore.`);
    }
    localStorage.setItem('eng_standart_parts_seeded', 'true');
  } catch (err) {
    reportFirestoreError(err);
    console.warn('Could not seed initial Standart Parts to Firestore:', err);
  }
}

/**
 * Helper aman membuat docId <= 128 karakter untuk Design Feedback.
 */
export function buildDesignFeedbackDocId(month: string, customer: string, projectName: string): string {
  const rawKey = `${month}_${customer}_${projectName}`;
  const sanitized = rawKey.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
  if (sanitized.length > 0 && sanitized.length <= 120) {
    return sanitized;
  }
  let hash = 0;
  for (let i = 0; i < rawKey.length; i++) {
    hash = ((hash << 5) - hash + rawKey.charCodeAt(i)) | 0;
  }
  const suffix = Math.abs(hash).toString(36);
  return `${sanitized.slice(0, 100)}_${suffix}`;
}

/**
 * Real-time listener untuk Feedback Design Quality (Tim Produksi & Kastamer).
 */
export function subscribeToFirestoreDesignFeedback(
  onUpdate: (items: DesignFeedbackItem[]) => void
) {
  const colRef = collection(db, DESIGN_FEEDBACK_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const list: DesignFeedbackItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.month && data.customer && data.projectName) {
          const fbProduksi = String(data.fbProduksi || '');
          const fbKastamer = String(data.fbKastamer || '');
          list.push({
            month: String(data.month),
            customer: String(data.customer),
            projectName: String(data.projectName),
            fbProduksi,
            fbKastamer,
            isNoRevision:
              typeof data.isNoRevision === 'boolean'
                ? data.isNoRevision
                : !fbProduksi.trim() && !fbKastamer.trim(),
          });
        }
      });
      onUpdate(list);
    },
    (err) => {
      reportFirestoreError(err);
      console.warn('Firestore Design Feedback listener notice:', err.message);
    }
  );
}

/**
 * Menyimpan / memperbarui Feedback Design Quality ke Firestore.
 */
export async function saveDesignFeedbackToFirestore(
  item: DesignFeedbackItem
): Promise<void> {
  const docId = buildDesignFeedbackDocId(item.month, item.customer, item.projectName);
  const docRef = doc(db, DESIGN_FEEDBACK_COLLECTION, docId);
  await setDoc(
    docRef,
    {
      month: item.month,
      customer: item.customer,
      projectName: item.projectName,
      fbProduksi: item.fbProduksi || '',
      fbKastamer: item.fbKastamer || '',
      isNoRevision: Boolean(item.isNoRevision),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

/**
 * Menghapus Feedback Design Quality dari Firestore.
 */
export async function deleteDesignFeedbackFromFirestore(
  item: Pick<DesignFeedbackItem, 'month' | 'customer' | 'projectName'>
): Promise<void> {
  const docId = buildDesignFeedbackDocId(item.month, item.customer, item.projectName);
  const docRef = doc(db, DESIGN_FEEDBACK_COLLECTION, docId);
  await deleteDoc(docRef);
}

/**
 * Seed initial Design Feedback jika koleksi masih kosong dan belum pernah di-seed.
 */
export async function seedDesignFeedbackIfEmpty(
  initialItems: DesignFeedbackItem[]
): Promise<void> {
  try {
    if (localStorage.getItem('eng_design_feedback_seeded') === 'true') {
      return;
    }
    const colRef = collection(db, DESIGN_FEEDBACK_COLLECTION);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty && initialItems.length > 0) {
      const batch = writeBatch(db);
      initialItems.forEach((item) => {
        const docId = buildDesignFeedbackDocId(item.month, item.customer, item.projectName);
        const docRef = doc(db, DESIGN_FEEDBACK_COLLECTION, docId);
        batch.set(docRef, {
          month: item.month,
          customer: item.customer,
          projectName: item.projectName,
          fbProduksi: item.fbProduksi || '',
          fbKastamer: item.fbKastamer || '',
          isNoRevision: Boolean(item.isNoRevision),
          updatedAt: new Date().toISOString(),
        });
      });
      await batch.commit();
      console.info(`Seeded ${initialItems.length} initial Design Feedback records to Firestore.`);
    }
    localStorage.setItem('eng_design_feedback_seeded', 'true');
  } catch (err) {
    console.warn('Could not seed initial Design Feedback to Firestore:', err);
  }
}

/**
 * Real-time listener untuk antrean Persetujuan Manager (KPI Approval Requests).
 */
export function subscribeToFirestoreApprovals(
  onUpdate: (items: KPIApprovalRequest[]) => void
) {
  const colRef = collection(db, KPI_APPROVAL_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const list: KPIApprovalRequest[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        let parsedPayload: KPIApprovalRequest['payload'] = {};
        try {
          parsedPayload =
            typeof data.payload === 'string'
              ? JSON.parse(data.payload)
              : (data.payload || {});
        } catch {
          parsedPayload = {};
        }

        if (data.category && data.status) {
          list.push({
            id: String(data.id || docSnap.id),
            category: data.category,
            categoryLabel: String(data.categoryLabel || ''),
            targetLabel: String(data.targetLabel || ''),
            summaryOld: String(data.summaryOld || '-'),
            summaryNew: String(data.summaryNew || '-'),
            requestedBy: String(data.requestedBy || 'Supervisor'),
            requestedAt: String(data.requestedAt || ''),
            status: data.status,
            reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
            reviewedAt: data.reviewedAt ? String(data.reviewedAt) : undefined,
            reviewNote: data.reviewNote ? String(data.reviewNote) : undefined,
            payload: parsedPayload,
          });
        }
      });
      list.sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
      onUpdate(list);
    },
    (err) => {
      reportFirestoreError(err);
      console.warn('Firestore KPI Approvals listener notice:', err.message);
    }
  );
}

/**
 * Menyimpan / memperbarui KPI Approval Request ke Firestore.
 */
export async function saveApprovalToFirestore(
  req: KPIApprovalRequest,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const docId = (req.id || `apr_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, KPI_APPROVAL_COLLECTION, docId);
  await executeOrQueueOffline({
    type: 'approval_save',
    coalesceKey: `approval:${docId}`,
    label: `Pengajuan ACC (${req.targetLabel})`,
    payload: { req },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(
        docRef,
        {
          id: docId,
          category: req.category,
          categoryLabel: req.categoryLabel,
          targetLabel: req.targetLabel,
          summaryOld: req.summaryOld,
          summaryNew: req.summaryNew,
          requestedBy: req.requestedBy,
          requestedAt: req.requestedAt,
          status: req.status,
          reviewedBy: req.reviewedBy || '',
          reviewedAt: req.reviewedAt || '',
          reviewNote: req.reviewNote || '',
          payload: JSON.stringify(req.payload || {}),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    },
  });
}

/**
 * Menghapus KPI Approval Request dari Firestore.
 */
export async function deleteApprovalFromFirestore(requestId: string): Promise<void> {
  const docId = requestId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, KPI_APPROVAL_COLLECTION, docId);
  await deleteDoc(docRef);
}

/**
 * Real-time listener untuk daftar akun staff & PIN pribadi.
 */
export function subscribeToFirestoreStaffAccounts(
  onUpdate: (items: StaffAccount[]) => void
) {
  const colRef = collection(db, STAFF_ACCOUNTS_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const list: StaffAccount[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.name && data.role && data.pin) {
          list.push({
            id: String(data.id || docSnap.id),
            name: String(data.name),
            role: data.role,
            pin: String(data.pin),
            isActive: data.isActive !== false,
            createdAt: String(data.createdAt || ''),
            updatedAt: String(data.updatedAt || ''),
          });
        }
      });
      list.sort((a, b) => {
        const order: Record<string, number> = { Manager: 1, Supervisor: 2, Lead: 3, Designer: 4, Drafter: 5 };
        const diff = (order[a.role] || 9) - (order[b.role] || 9);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      });
      onUpdate(list);
    },
    (err) => {
      reportFirestoreError(err);
      console.warn('Firestore Staff Accounts listener notice:', err.message);
    }
  );
}

/**
 * Menyimpan atau memperbarui akun staff (termasuk pembuatan ulang PIN oleh Manager).
 */
export async function saveStaffAccountToFirestore(staff: StaffAccount): Promise<void> {
  const docId = (staff.id || `stf_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, STAFF_ACCOUNTS_COLLECTION, docId);
  await setDoc(
    docRef,
    {
      ...staff,
      id: docId,
      updatedAt: staff.updatedAt || new Date().toISOString(),
    },
    { merge: true }
  );
}

/**
 * Menghapus akun staff dari Firestore.
 */
export async function deleteStaffAccountFromFirestore(staffId: string): Promise<void> {
  const docId = staffId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, STAFF_ACCOUNTS_COLLECTION, docId);
  await deleteDoc(docRef);
}

/**
 * Seed initial staff accounts jika koleksi masih kosong.
 */
export async function seedStaffAccountsIfEmpty(initialStaff: StaffAccount[]): Promise<void> {
  try {
    if (localStorage.getItem('eng_staff_accounts_seeded') === 'true') {
      return;
    }
    const colRef = collection(db, STAFF_ACCOUNTS_COLLECTION);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty && initialStaff.length > 0) {
      const batch = writeBatch(db);
      initialStaff.forEach((stf) => {
        const docId = stf.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        const docRef = doc(db, STAFF_ACCOUNTS_COLLECTION, docId);
        batch.set(docRef, stf);
      });
      await batch.commit();
      console.info(`Seeded ${initialStaff.length} initial Staff Accounts to Firestore.`);
    }
    localStorage.setItem('eng_staff_accounts_seeded', 'true');
  } catch (err) {
    console.warn('Could not seed initial Staff Accounts to Firestore:', err);
  }
}

/**
 * Real-time listener untuk Jejak Audit Global (Monitoring, Standart Part, KPI, Staff & PIN).
 */
export function subscribeToFirestoreAuditLogs(
  onUpdate: (items: AuditLog[]) => void
) {
  const colRef = collection(db, AUDIT_LOGS_COLLECTION);
  const auditQuery = query(colRef, orderBy('timestamp', 'desc'), limit(800));
  return onSnapshot(
    auditQuery,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const list: AuditLog[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.timestamp && data.activity) {
          list.push({
            id: String(data.id || docSnap.id),
            timestamp: String(data.timestamp),
            user: String(data.user || 'Staff'),
            staffId: data.staffId ? String(data.staffId) : undefined,
            staffName: data.staffName ? String(data.staffName) : undefined,
            staffRole: data.staffRole || undefined,
            module: data.module || undefined,
            actionType: data.actionType || undefined,
            target: data.target ? String(data.target) : undefined,
            activity: String(data.activity),
            year: String(data.year || '-'),
            month: String(data.month || '-'),
            oldValue: data.oldValue ? String(data.oldValue) : undefined,
            newValue: String(data.newValue || '-'),
            migratedFromSpk: data.migratedFromSpk ? String(data.migratedFromSpk) : undefined,
          });
        }
      });
      list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      onUpdate(list);
    },
    (err) => {
      reportFirestoreError(err);
      console.warn('Firestore Audit Logs listener notice:', err.message);
    }
  );
}

/**
 * Menyimpan 1 catatan audit log baru ke Firestore.
 */
export async function saveAuditLogToFirestore(
  log: AuditLog,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const docId = (log.id || `log_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, AUDIT_LOGS_COLLECTION, docId);
  await executeOrQueueOffline({
    type: 'audit_log_save',
    coalesceKey: `audit:${docId}`,
    label: `Audit Log (${log.target || log.module || 'Aktivitas'})`,
    payload: { log },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        ...log,
        id: docId,
      });
    },
  });
}

/**
 * Real-time listener untuk daftar sesi user yang sedang online, login, dan mengedit data.
 */
export function subscribeToFirestoreActiveSessions(
  onUpdate: (sessions: ActiveSessionPresence[]) => void
) {
  const colRef = collection(db, ACTIVE_SESSIONS_COLLECTION);
  const sessionsQuery = query(colRef, orderBy('lastHeartbeat', 'desc'), limit(100));
  return onSnapshot(
    sessionsQuery,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const list: ActiveSessionPresence[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.lastHeartbeat && data.staffName) {
          list.push({
            sessionId: String(data.sessionId || docSnap.id),
            staffId: String(data.staffId || 'viewer'),
            staffName: String(data.staffName || 'Viewer'),
            role: data.role || 'Viewer',
            status: data.status === 'editing' ? 'editing' : 'online',
            currentView: data.currentView || 'monitoring',
            editingTarget: data.editingTarget ? String(data.editingTarget) : undefined,
            deviceLabel: String(data.deviceLabel || 'Desktop / PC'),
            loggedInAt: String(data.loggedInAt || data.lastHeartbeat),
            lastHeartbeat: String(data.lastHeartbeat),
          });
        }
      });

      list.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'editing' ? -1 : 1;
        const aViewer = a.role === 'Viewer' ? 1 : 0;
        const bViewer = b.role === 'Viewer' ? 1 : 0;
        if (aViewer !== bViewer) return aViewer - bViewer;
        return (b.lastHeartbeat || '').localeCompare(a.lastHeartbeat || '');
      });
      onUpdate(list);
    },
    (err) => {
      reportFirestoreError(err);
      console.warn('Firestore Active Sessions listener notice:', err.message);
    }
  );
}

/**
 * Menyimpan atau memperbarui heartbeat kehadiran & aktivitas edit user ke Firestore.
 */
export async function upsertActiveSessionToFirestore(
  session: ActiveSessionPresence
): Promise<void> {
  if ((typeof navigator !== 'undefined' && !navigator.onLine) || isFirestoreQuotaExceeded()) {
    return;
  }
  const docId = (session.sessionId || `sess_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, ACTIVE_SESSIONS_COLLECTION, docId);
  try {
    await setDoc(
      docRef,
      {
        sessionId: docId,
        staffId: session.staffId || 'viewer',
        staffName: session.staffName || 'Viewer (Read-Only)',
        role: session.role || 'Viewer',
        status: session.status,
        currentView: session.currentView,
        editingTarget: session.editingTarget || '',
        deviceLabel: session.deviceLabel || 'Desktop / PC',
        loggedInAt: session.loggedInAt,
        lastHeartbeat: session.lastHeartbeat,
      },
      { merge: true }
    );
  } catch (err) {
    reportFirestoreError(err);
    throw err;
  }
}

/**
 * Menghapus dokumen sesi saat user menutup tab / logout.
 */
export async function removeActiveSessionFromFirestore(sessionId: string): Promise<void> {
  const docId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!docId) return;
  const docRef = doc(db, ACTIVE_SESSIONS_COLLECTION, docId);
  try {
    await deleteDoc(docRef);
  } catch (err) {
    reportFirestoreError(err);
    throw err;
  }
}

export const TEAM_CHAT_RETENTION_DAYS = 7;
export const TEAM_CHAT_RETENTION_MS = TEAM_CHAT_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function isChatMessageExpired(createdAt?: string, nowMs: number = Date.now()): boolean {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  if (Number.isNaN(ts)) return false;
  return nowMs - ts >= TEAM_CHAT_RETENTION_MS;
}

const attemptedExpiredChatDeleteIds = new Set<string>();

/**
 * Menghapus batch pesan chat yang usianya sudah melewati 7 hari (1 minggu) dari Firestore.
 */
export async function purgeExpiredTeamChatMessages(messageIds: string[]): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  if (isFirestoreQuotaExceeded()) return 0;

  const cleanIds = Array.from(
    new Set(
      messageIds
        .map((id) => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120))
        .filter((id) => Boolean(id) && !attemptedExpiredChatDeleteIds.has(id))
    )
  );
  if (cleanIds.length === 0) return 0;

  cleanIds.forEach((id) => attemptedExpiredChatDeleteIds.add(id));

  let deletedCount = 0;
  const BATCH_LIMIT = 400;
  try {
    for (let i = 0; i < cleanIds.length; i += BATCH_LIMIT) {
      const chunk = cleanIds.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      chunk.forEach((docId) => {
        batch.delete(doc(db, TEAM_CHAT_COLLECTION, docId));
      });
      await batch.commit();
      deletedCount += chunk.length;
    }
    reportFirestoreConnected();
    return deletedCount;
  } catch (err) {
    cleanIds.forEach((id) => attemptedExpiredChatDeleteIds.delete(id));
    reportFirestoreError(err);
    console.warn('Firestore Team Chat auto-purge notice:', err);
    return deletedCount;
  }
}

/**
 * Real-time listener untuk pesan Chat Tim Engineering yang sedang online.
 * Pesan berusia >= 7 hari difilter dari tampilan; pembersihan dijalankan berkala di luar listener.
 */
export function subscribeToFirestoreTeamChat(
  onUpdate: (messages: TeamChatMessage[], meta?: { fromCache: boolean }) => void,
  onError?: (err: Error) => void
) {
  const colRef = collection(db, TEAM_CHAT_COLLECTION);
  const chatQuery = query(colRef, orderBy('createdAt', 'desc'), limit(300));
  return onSnapshot(
    chatQuery,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      const nowMs = Date.now();
      const list: TeamChatMessage[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.text && data.createdAt && data.senderName) {
          const createdAtStr = String(data.createdAt);
          if (isChatMessageExpired(createdAtStr, nowMs)) {
            return;
          }
          list.push({
            id: String(data.id || docSnap.id),
            roomId: String(data.roomId || 'global'),
            senderSessionId: String(data.senderSessionId || ''),
            senderStaffId: String(data.senderStaffId || 'viewer'),
            senderName: String(data.senderName || 'User'),
            senderRole: data.senderRole || 'Viewer',
            recipientKey: data.recipientKey ? String(data.recipientKey) : undefined,
            recipientName: data.recipientName ? String(data.recipientName) : undefined,
            text: String(data.text),
            relatedSpk: data.relatedSpk ? String(data.relatedSpk) : undefined,
            replyToId: data.replyToId ? String(data.replyToId) : undefined,
            replyToSender: data.replyToSender ? String(data.replyToSender) : undefined,
            replyToPreview: data.replyToPreview ? String(data.replyToPreview) : undefined,
            createdAt: createdAtStr,
          });
        }
      });

      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onUpdate(list.slice(-300), { fromCache: snapshot.metadata.fromCache });
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore Team Chat listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

/**
 * Mengirim 1 pesan chat baru secara real-time ke Firestore.
 */
export async function sendTeamChatMessageToFirestore(
  message: TeamChatMessage,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  if (options?.bypassQueue && isChatMessageExpired(message.createdAt)) {
    return;
  }

  const docId = (message.id || `msg_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const docRef = doc(db, TEAM_CHAT_COLLECTION, docId);
  const payload: Record<string, string> = {
    id: docId,
    roomId: String(message.roomId || 'global').slice(0, 160),
    senderSessionId: String(message.senderSessionId || 'unknown').slice(0, 120),
    senderStaffId: String(message.senderStaffId || 'viewer').slice(0, 120),
    senderName: String(message.senderName || 'Tamu (Viewer)').slice(0, 120),
    senderRole: String(message.senderRole || 'Viewer').slice(0, 40),
    text: String(message.text).slice(0, 2000),
    createdAt: String(message.createdAt || new Date().toISOString()).slice(0, 64),
  };

  if (message.recipientKey) {
    payload.recipientKey = String(message.recipientKey).slice(0, 120);
  }
  if (message.recipientName) {
    payload.recipientName = String(message.recipientName).slice(0, 120);
  }
  if (message.relatedSpk) {
    payload.relatedSpk = String(message.relatedSpk).slice(0, 120);
  }
  if (message.replyToId) {
    payload.replyToId = String(message.replyToId).slice(0, 120);
  }
  if (message.replyToSender) {
    payload.replyToSender = String(message.replyToSender).slice(0, 120);
  }
  if (message.replyToPreview) {
    payload.replyToPreview = String(message.replyToPreview).slice(0, 240);
  }

  await executeOrQueueOffline({
    type: 'chat_send',
    coalesceKey: `chat:${docId}`,
    label: `Pesan Chat (${message.senderName})`,
    payload: { message },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, payload);
    },
  });
}

/**
 * Menghapus 1 pesan chat dari Firestore.
 */
export async function deleteTeamChatMessageFromFirestore(messageId: string): Promise<void> {
  const docId = messageId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!docId) return;
  const docRef = doc(db, TEAM_CHAT_COLLECTION, docId);
  try {
    await deleteDoc(docRef);
  } catch (err) {
    reportFirestoreError(err);
    throw err;
  }
}

/**
 * Real-time listener untuk konfigurasi kolom dinamis tabel Monitoring Drawing.
 */
export function subscribeToFirestoreColumnConfig(
  onUpdate: (columns: MonitoringColumnConfig[]) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DEFAULT_COLUMN_CONFIG_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      let parsed: unknown = null;
      try {
        parsed =
          typeof data.columnsJson === 'string'
            ? JSON.parse(data.columnsJson)
            : data.columns;
      } catch {
        parsed = null;
      }
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalized = normalizeMonitoringColumns(parsed);
        saveMonitoringColumnsLocally(normalized);
        onUpdate(normalized);
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore column config listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

/**
 * Menyimpan konfigurasi kolom dinamis tabel Monitoring ke Firestore (atau antrean offline IndexedDB).
 */
export async function saveColumnConfigToFirestore(
  columns: MonitoringColumnConfig[],
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const cleanColumns = normalizeMonitoringColumns(columns);
  saveMonitoringColumnsLocally(cleanColumns);

  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DEFAULT_COLUMN_CONFIG_DOC_ID);
  await executeOrQueueOffline({
    type: 'column_config_save',
    coalesceKey: `column_config:${DEFAULT_COLUMN_CONFIG_DOC_ID}`,
    label: `Konfigurasi Kolom Monitoring (${cleanColumns.filter((c) => c.visible).length} aktif)`,
    payload: { columns: cleanColumns, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: DEFAULT_COLUMN_CONFIG_DOC_ID,
        columnsJson: JSON.stringify(cleanColumns),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadDelaySummariesLocally(): Record<string, DelayExecutiveSummary> {
  try {
    const raw = localStorage.getItem(DELAY_RCA_SUMMARY_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDelaySummariesLocally(summaries: Record<string, DelayExecutiveSummary>): void {
  try {
    localStorage.setItem(DELAY_RCA_SUMMARY_LOCAL_KEY, JSON.stringify(summaries));
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreDelaySummaries(
  onUpdate: (summaries: Record<string, DelayExecutiveSummary>) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DELAY_RCA_SUMMARY_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.summariesJson === 'string'
            ? JSON.parse(data.summariesJson)
            : data.summaries;
        if (parsed && typeof parsed === 'object') {
          saveDelaySummariesLocally(parsed);
          onUpdate(parsed as Record<string, DelayExecutiveSummary>);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore delay RCA summary listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveDelaySummariesToFirestore(
  summaries: Record<string, DelayExecutiveSummary>,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  saveDelaySummariesLocally(summaries);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DELAY_RCA_SUMMARY_DOC_ID);
  await executeOrQueueOffline({
    type: 'delay_summary_save',
    coalesceKey: `delay_summary:${DELAY_RCA_SUMMARY_DOC_ID}`,
    label: `Simpan Kesimpulan & Action Plan Analisa Keterlambatan`,
    payload: { summaries, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: DELAY_RCA_SUMMARY_DOC_ID,
        summariesJson: JSON.stringify(summaries),
        updatedBy: updatedBy || 'Engineering',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadRoleAccessLocally(): RoleAccessConfig {
  try {
    const raw = localStorage.getItem(ROLE_ACCESS_CONFIG_LOCAL_KEY);
    if (!raw) return normalizeRoleAccessConfig(DEFAULT_ROLE_ACCESS_CONFIG);
    return normalizeRoleAccessConfig(JSON.parse(raw));
  } catch {
    return normalizeRoleAccessConfig(DEFAULT_ROLE_ACCESS_CONFIG);
  }
}

export function saveRoleAccessLocally(config: RoleAccessConfig): void {
  try {
    localStorage.setItem(ROLE_ACCESS_CONFIG_LOCAL_KEY, JSON.stringify(normalizeRoleAccessConfig(config)));
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreRoleAccess(
  onUpdate: (config: RoleAccessConfig) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, ROLE_ACCESS_CONFIG_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.configJson === 'string'
            ? JSON.parse(data.configJson)
            : data.config;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeRoleAccessConfig(parsed);
          saveRoleAccessLocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore role access config listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveRoleAccessToFirestore(
  config: RoleAccessConfig,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeRoleAccessConfig(config);
  saveRoleAccessLocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, ROLE_ACCESS_CONFIG_DOC_ID);
  await executeOrQueueOffline({
    type: 'role_access_save',
    coalesceKey: `role_access:${ROLE_ACCESS_CONFIG_DOC_ID}`,
    label: 'Simpan Pengaturan Hak Akses Tampilan Role',
    payload: { config: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: ROLE_ACCESS_CONFIG_DOC_ID,
        configJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadAnalysis4M1ELocally(): Analysis4M1EWorkspace {
  try {
    const raw = localStorage.getItem(ANALYSIS_4M1E_LOCAL_KEY);
    if (!raw) return normalize4M1EWorkspace(null);
    return normalize4M1EWorkspace(JSON.parse(raw));
  } catch {
    return normalize4M1EWorkspace(null);
  }
}

export function saveAnalysis4M1ELocally(workspace: Analysis4M1EWorkspace): void {
  try {
    localStorage.setItem(
      ANALYSIS_4M1E_LOCAL_KEY,
      JSON.stringify(normalize4M1EWorkspace(workspace))
    );
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreAnalysis4M1E(
  onUpdate: (workspace: Analysis4M1EWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, ANALYSIS_4M1E_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalize4M1EWorkspace(parsed);
          saveAnalysis4M1ELocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore 4M+1E listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveAnalysis4M1EToFirestore(
  workspace: Analysis4M1EWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalize4M1EWorkspace(workspace);
  saveAnalysis4M1ELocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, ANALYSIS_4M1E_DOC_ID);
  await executeOrQueueOffline({
    type: 'analysis_4m1e_save',
    coalesceKey: `analysis_4m1e:${ANALYSIS_4M1E_DOC_ID}`,
    label: `Simpan Analisa 4M + 1E (${normalized.cases.length} kasus)`,
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: ANALYSIS_4M1E_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadFmeaLocally(): FmeaWorkspace {
  try {
    const raw = localStorage.getItem(FMEA_LOCAL_KEY);
    if (!raw) return normalizeFmeaWorkspace(null);
    return normalizeFmeaWorkspace(JSON.parse(raw));
  } catch {
    return normalizeFmeaWorkspace(null);
  }
}

export function saveFmeaLocally(workspace: FmeaWorkspace): void {
  try {
    localStorage.setItem(FMEA_LOCAL_KEY, JSON.stringify(normalizeFmeaWorkspace(workspace)));
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreFmea(
  onUpdate: (workspace: FmeaWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, FMEA_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeFmeaWorkspace(parsed);
          saveFmeaLocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore FMEA listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveFmeaToFirestore(
  workspace: FmeaWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeFmeaWorkspace(workspace);
  saveFmeaLocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, FMEA_DOC_ID);
  await executeOrQueueOffline({
    type: 'fmea_save',
    coalesceKey: `fmea:${FMEA_DOC_ID}`,
    label: `Simpan Register FMEA (${normalized.items.length} item)`,
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: FMEA_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadExecutiveWorkspaceLocally(): ExecutiveAnalyticsWorkspace {
  try {
    const raw = localStorage.getItem(EXECUTIVE_WORKSPACE_LOCAL_KEY);
    if (!raw) return normalizeExecutiveWorkspace(null);
    return normalizeExecutiveWorkspace(JSON.parse(raw));
  } catch {
    return normalizeExecutiveWorkspace(null);
  }
}

export function saveExecutiveWorkspaceLocally(workspace: ExecutiveAnalyticsWorkspace): void {
  try {
    localStorage.setItem(
      EXECUTIVE_WORKSPACE_LOCAL_KEY,
      JSON.stringify(normalizeExecutiveWorkspace(workspace))
    );
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreExecutiveWorkspace(
  onUpdate: (workspace: ExecutiveAnalyticsWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, EXECUTIVE_WORKSPACE_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeExecutiveWorkspace(parsed);
          saveExecutiveWorkspaceLocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore Executive Workspace listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveExecutiveWorkspaceToFirestore(
  workspace: ExecutiveAnalyticsWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeExecutiveWorkspace(workspace);
  saveExecutiveWorkspaceLocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, EXECUTIVE_WORKSPACE_DOC_ID);
  await executeOrQueueOffline({
    type: 'executive_workspace_save',
    coalesceKey: `executive_workspace:${EXECUTIVE_WORKSPACE_DOC_ID}`,
    label: `Simpan Analisa Eksekutif (8D: ${normalized.eightDReports.length}, SPC: ${normalized.spcDatasets.length})`,
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: EXECUTIVE_WORKSPACE_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadDfmaWorkspaceLocally(): DfmaWorkspace {
  try {
    const raw = localStorage.getItem(DFMA_WORKSPACE_LOCAL_KEY);
    if (!raw) return normalizeDfmaWorkspace(null);
    return normalizeDfmaWorkspace(JSON.parse(raw));
  } catch {
    return normalizeDfmaWorkspace(null);
  }
}

export function saveDfmaWorkspaceLocally(workspace: DfmaWorkspace): void {
  try {
    localStorage.setItem(
      DFMA_WORKSPACE_LOCAL_KEY,
      JSON.stringify(normalizeDfmaWorkspace(workspace))
    );
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreDfmaWorkspace(
  onUpdate: (workspace: DfmaWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DFMA_WORKSPACE_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeDfmaWorkspace(parsed);
          saveDfmaWorkspaceLocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore DFMA Workspace listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveDfmaWorkspaceToFirestore(
  workspace: DfmaWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeDfmaWorkspace(workspace);
  saveDfmaWorkspaceLocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DFMA_WORKSPACE_DOC_ID);
  await executeOrQueueOffline({
    type: 'dfma_workspace_save',
    coalesceKey: `dfma_workspace:${DFMA_WORKSPACE_DOC_ID}`,
    label: `Simpan Workspace DFMA (${normalized.assessments.length} analisa, ${normalized.guidelines.length} panduan)`,
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: DFMA_WORKSPACE_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadMeetingBriefWorkspaceLocally(): MeetingBriefWorkspace {
  try {
    const raw = localStorage.getItem(MEETING_BRIEF_WORKSPACE_LOCAL_KEY);
    if (!raw) return normalizeMeetingBriefWorkspace(null);
    return normalizeMeetingBriefWorkspace(JSON.parse(raw));
  } catch {
    return normalizeMeetingBriefWorkspace(null);
  }
}

export function saveMeetingBriefWorkspaceLocally(workspace: MeetingBriefWorkspace): void {
  try {
    localStorage.setItem(
      MEETING_BRIEF_WORKSPACE_LOCAL_KEY,
      JSON.stringify(normalizeMeetingBriefWorkspace(workspace))
    );
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreMeetingBriefWorkspace(
  onUpdate: (workspace: MeetingBriefWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, MEETING_BRIEF_WORKSPACE_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeMeetingBriefWorkspace(parsed);
          saveMeetingBriefWorkspaceLocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore Meeting Brief Workspace listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveMeetingBriefWorkspaceToFirestore(
  workspace: MeetingBriefWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeMeetingBriefWorkspace(workspace);
  saveMeetingBriefWorkspaceLocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, MEETING_BRIEF_WORKSPACE_DOC_ID);
  await executeOrQueueOffline({
    type: 'meeting_brief_save',
    coalesceKey: `meeting_brief:${MEETING_BRIEF_WORKSPACE_DOC_ID}`,
    label: `Simpan Ringkasan Meeting (${normalized.records.length} arsip)`,
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: MEETING_BRIEF_WORKSPACE_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadDelegation4M1ELocally(): Delegation4M1EWorkspace {
  try {
    const raw = localStorage.getItem(DELEGATION_4M1E_LOCAL_KEY);
    if (!raw) return normalizeDelegation4M1EWorkspace(null);
    return normalizeDelegation4M1EWorkspace(JSON.parse(raw));
  } catch {
    return normalizeDelegation4M1EWorkspace(null);
  }
}

export function saveDelegation4M1ELocally(workspace: Delegation4M1EWorkspace): void {
  try {
    localStorage.setItem(
      DELEGATION_4M1E_LOCAL_KEY,
      JSON.stringify(normalizeDelegation4M1EWorkspace(workspace))
    );
  } catch {
    // Ignore quota errors
  }
}

export function subscribeToFirestoreDelegation4M1E(
  onUpdate: (workspace: Delegation4M1EWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DELEGATION_4M1E_DOC_ID);
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (!docSnap.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!docSnap.exists()) return;
      const data = docSnap.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeDelegation4M1EWorkspace(parsed);
          saveDelegation4M1ELocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore Delegation 4M+1E listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveDelegation4M1EToFirestore(
  workspace: Delegation4M1EWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeDelegation4M1EWorkspace(workspace);
  saveDelegation4M1ELocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, DELEGATION_4M1E_DOC_ID);
  await executeOrQueueOffline({
    type: 'delegation_4m1e_save',
    coalesceKey: `delegation_4m1e:${DELEGATION_4M1E_DOC_ID}`,
    label: `Simpan Delegasi 4M+1E (${normalized.tasks.length} tugas)`,
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: DELEGATION_4M1E_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Manager',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

// ============================================================
// CATATAN FOKUS KERJA HARIAN STAFF
// ============================================================

export function loadStaffDailyFocusLocally(): StaffDailyFocusWorkspace {
  try {
    const raw = localStorage.getItem(STAFF_DAILY_FOCUS_LOCAL_KEY);
    if (raw) {
      return normalizeStaffDailyFocusWorkspace(JSON.parse(raw));
    }
  } catch {
    // Ignore local storage read error
  }
  return normalizeStaffDailyFocusWorkspace();
}

export function saveStaffDailyFocusLocally(workspace: StaffDailyFocusWorkspace): void {
  try {
    localStorage.setItem(
      STAFF_DAILY_FOCUS_LOCAL_KEY,
      JSON.stringify(normalizeStaffDailyFocusWorkspace(workspace))
    );
  } catch {
    // Ignore local storage quota error
  }
}

export function subscribeToFirestoreStaffDailyFocus(
  onUpdate: (workspace: StaffDailyFocusWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, STAFF_DAILY_FOCUS_DOC_ID);
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!snapshot.exists()) {
        onUpdate(loadStaffDailyFocusLocally());
        return;
      }
      const data = snapshot.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeStaffDailyFocusWorkspace(parsed);
          saveStaffDailyFocusLocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore Staff Daily Focus listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveStaffDailyFocusToFirestore(
  workspace: StaffDailyFocusWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeStaffDailyFocusWorkspace(workspace);
  saveStaffDailyFocusLocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, STAFF_DAILY_FOCUS_DOC_ID);
  await executeOrQueueOffline({
    type: 'staff_daily_focus_save',
    coalesceKey: `staff_daily_focus:${STAFF_DAILY_FOCUS_DOC_ID}`,
    label: `Simpan Fokus Kerja Harian (${normalized.notes.length} catatan)`,
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: STAFF_DAILY_FOCUS_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Staff',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

export function loadKpiComplianceLocally(): KpiComplianceWorkspace {
  try {
    const raw = localStorage.getItem(KPI_COMPLIANCE_WORKSPACE_LOCAL_KEY);
    if (raw) {
      return normalizeKpiComplianceWorkspace(JSON.parse(raw));
    }
  } catch {
    // Ignore local storage read error
  }
  return normalizeKpiComplianceWorkspace();
}

export function saveKpiComplianceLocally(workspace: KpiComplianceWorkspace): void {
  try {
    localStorage.setItem(
      KPI_COMPLIANCE_WORKSPACE_LOCAL_KEY,
      JSON.stringify(normalizeKpiComplianceWorkspace(workspace))
    );
  } catch {
    // Ignore local storage quota error
  }
}

export function subscribeToFirestoreKpiCompliance(
  onUpdate: (workspace: KpiComplianceWorkspace) => void,
  onError?: (err: Error) => void
) {
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, KPI_COMPLIANCE_WORKSPACE_DOC_ID);
  return onSnapshot(
    docRef,
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        reportFirestoreConnected();
      }
      if (!snapshot.exists()) {
        onUpdate(loadKpiComplianceLocally());
        return;
      }
      const data = snapshot.data();
      try {
        const parsed =
          typeof data.workspaceJson === 'string'
            ? JSON.parse(data.workspaceJson)
            : data.workspace;
        if (parsed && typeof parsed === 'object') {
          const normalized = normalizeKpiComplianceWorkspace(parsed);
          saveKpiComplianceLocally(normalized);
          onUpdate(normalized);
        }
      } catch {
        // Ignore parse error
      }
    },
    (error) => {
      reportFirestoreError(error);
      console.warn('Firestore KPI Compliance listener notice:', error.message);
      if (onError) onError(error);
    }
  );
}

export async function saveKpiComplianceToFirestore(
  workspace: KpiComplianceWorkspace,
  updatedBy?: string,
  options?: { bypassQueue?: boolean }
): Promise<void> {
  const normalized = normalizeKpiComplianceWorkspace(workspace);
  saveKpiComplianceLocally(normalized);
  const docRef = doc(db, COLUMN_CONFIGS_COLLECTION, KPI_COMPLIANCE_WORKSPACE_DOC_ID);
  await executeOrQueueOffline({
    type: 'kpi_compliance_save',
    coalesceKey: `kpi_compliance:${KPI_COMPLIANCE_WORKSPACE_DOC_ID}`,
    label: 'Simpan Log KPI 6–9 (5R/HSE/Training/SOP)',
    payload: { workspace: normalized, updatedBy },
    bypassQueue: options?.bypassQueue,
    runDirect: async () => {
      await setDoc(docRef, {
        id: KPI_COMPLIANCE_WORKSPACE_DOC_ID,
        workspaceJson: JSON.stringify(normalized),
        updatedBy: updatedBy || 'Staff',
        updatedAt: new Date().toISOString(),
      });
    },
  });
}

// Register background/online replay executor for IndexedDB offline queue
registerOfflineSyncExecutor(async (item: OfflineMutationItem) => {
  switch (item.type) {
    case 'checklist_update':
      await updateChecklistInFirestore(
        item.payload.spk,
        item.payload.checklistKey,
        item.payload.value,
        item.payload.lastModifiedBy,
        { bypassQueue: true }
      );
      break;
    case 'project_save':
      if (!item.payload?.project && item.payload?.spk && item.payload?.checklistSchedule) {
        await updateChecklistScheduleInFirestore(
          item.payload.spk,
          item.payload.checklistSchedule,
          item.payload.lastModifiedBy,
          item.payload.scheduleEnabled
        );
      } else {
        await saveProjectToFirestore(item.payload.project, { bypassQueue: true });
      }
      break;
    case 'project_delete':
      await deleteProjectFromFirestore(item.payload.spk, { bypassQueue: true });
      break;
    case 'kpi_save':
      await saveKPIMonthToFirestore(
        item.payload.year,
        item.payload.kpiId,
        item.payload.allMonths,
        { bypassQueue: true }
      );
      break;
    case 'standart_part_save':
      await saveStandartPartToFirestore(item.payload.item, { bypassQueue: true });
      break;
    case 'approval_save':
      await saveApprovalToFirestore(item.payload.req, { bypassQueue: true });
      break;
    case 'audit_log_save':
      await saveAuditLogToFirestore(item.payload.log, { bypassQueue: true });
      break;
    case 'chat_send':
      await sendTeamChatMessageToFirestore(item.payload.message, { bypassQueue: true });
      break;
    case 'column_config_save':
      await saveColumnConfigToFirestore(
        item.payload.columns,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'delay_summary_save':
      await saveDelaySummariesToFirestore(
        item.payload.summaries,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'role_access_save':
      await saveRoleAccessToFirestore(
        item.payload.config,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'analysis_4m1e_save':
      await saveAnalysis4M1EToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'fmea_save':
      await saveFmeaToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'executive_workspace_save':
      await saveExecutiveWorkspaceToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'dfma_workspace_save':
      await saveDfmaWorkspaceToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'delegation_4m1e_save':
      await saveDelegation4M1EToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'staff_daily_focus_save':
      await saveStaffDailyFocusToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'meeting_brief_save':
      await saveMeetingBriefWorkspaceToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    case 'kpi_compliance_save':
      await saveKpiComplianceToFirestore(
        item.payload.workspace,
        item.payload.updatedBy,
        { bypassQueue: true }
      );
      break;
    default:
      break;
  }
});

export const BACKUP_EXTRA_COLLECTIONS = [
  REVIEW_COST_COLLECTION,
  REVIEW_ERROR_COLLECTION,
  STANDART_PART_COLLECTION,
  DESIGN_FEEDBACK_COLLECTION,
  KPI_APPROVAL_COLLECTION,
  STAFF_ACCOUNTS_COLLECTION,
  COLUMN_CONFIGS_COLLECTION,
] as const;

export type BackupExtraCollectionName = (typeof BACKUP_EXTRA_COLLECTIONS)[number];

export interface FirestoreBackupDocEntry {
  id: string;
  data: Record<string, any>;
}

export interface FirestoreCloudBackupPayload {
  backupVersion: 1 | 2;
  exportedAt: string;
  firebaseProjectId: string;
  projectsCount: number;
  kpiRecordsCount: number;
  totalDocumentsCount?: number;
  collectionCounts?: Record<string, number>;
  projects: EngineeringProject[];
  kpiRecordsRaw: Array<{
    docId: string;
    year: string;
    kpiId: number;
    months: Record<string, number | null>;
  }>;
  kpiYears?: Record<string, KPIItem[]>;
  monitoringColumns?: MonitoringColumnConfig[];
  collections?: Partial<Record<BackupExtraCollectionName, FirestoreBackupDocEntry[]>>;
}

/**
 * Mengambil snapshot lengkap seluruh koleksi utama Firestore untuk Cloud Backup JSON (v2).
 * Format JSON dipilih karena lossless (menjaga tipe angka/null/array/object & ID dokumen asli)
 * sehingga aman di-restore utuh ke Firestore kapan saja.
 */
export async function exportFirestoreBackupPayload(params: {
  firebaseProjectId: string;
  fallbackProjects: EngineeringProject[];
  allYearsData: Record<string, KPIItem[]>;
  monitoringColumns?: MonitoringColumnConfig[];
}): Promise<FirestoreCloudBackupPayload> {
  let projects: EngineeringProject[] = [...params.fallbackProjects];
  const kpiRecordsRaw: FirestoreCloudBackupPayload['kpiRecordsRaw'] = [];
  const collections: Partial<Record<BackupExtraCollectionName, FirestoreBackupDocEntry[]>> = {};
  const collectionCounts: Record<string, number> = {};

  try {
    const [projSnap, kpiSnap, ...extraSnaps] = await Promise.all([
      getDocs(collection(db, PROJECTS_COLLECTION)),
      getDocs(collection(db, KPI_COLLECTION)),
      ...BACKUP_EXTRA_COLLECTIONS.map((colName) =>
        getDocs(collection(db, colName)).catch((err) => {
          console.warn(`Backup skip collection "${colName}":`, err);
          return null;
        })
      ),
    ]);

    if (!projSnap.empty) {
      const fetchedProjects: EngineeringProject[] = [];
      projSnap.forEach((docSnap) => {
        fetchedProjects.push(docSnap.data() as EngineeringProject);
      });
      fetchedProjects.sort((a, b) => (Number(a.No) || 0) - (Number(b.No) || 0));
      projects = fetchedProjects;
    }

    if (!kpiSnap.empty) {
      kpiSnap.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.year && data.kpiId !== undefined) {
          let parsedMonths: Record<string, number | null> = {};
          try {
            parsedMonths =
              typeof data.months === 'string'
                ? JSON.parse(data.months)
                : (data.months || {});
          } catch {
            parsedMonths = {};
          }
          kpiRecordsRaw.push({
            docId: docSnap.id,
            year: String(data.year),
            kpiId: Number(data.kpiId),
            months: parsedMonths,
          });
        }
      });
    }

    BACKUP_EXTRA_COLLECTIONS.forEach((colName, idx) => {
      const snap = extraSnaps[idx];
      if (!snap || snap.empty) {
        collectionCounts[colName] = 0;
        return;
      }
      const docs: FirestoreBackupDocEntry[] = [];
      snap.forEach((docSnap) => {
        docs.push({
          id: docSnap.id,
          data: stripUndefinedDeep(docSnap.data() as Record<string, any>),
        });
      });
      collections[colName] = docs;
      collectionCounts[colName] = docs.length;
    });
  } catch (err) {
    console.warn('Firestore backup read fallback to local state:', err);
  }

  // Fallback jika kpi_records Firestore kosong -> ambil dari state allYearsData
  if (kpiRecordsRaw.length === 0) {
    Object.entries(params.allYearsData || {}).forEach(([year, items]) => {
      (items || []).forEach((kpi) => {
        kpiRecordsRaw.push({
          docId: `${year}_KPI_${kpi.id}`,
          year,
          kpiId: kpi.id,
          months: kpi.months || {},
        });
      });
    });
  }

  kpiRecordsRaw.sort((a, b) =>
    a.year !== b.year ? a.year.localeCompare(b.year) : a.kpiId - b.kpiId
  );

  collectionCounts[PROJECTS_COLLECTION] = projects.length;
  collectionCounts[KPI_COLLECTION] = kpiRecordsRaw.length;
  const totalDocumentsCount = Object.values(collectionCounts).reduce((sum, n) => sum + n, 0);

  return {
    backupVersion: 2,
    exportedAt: new Date().toISOString(),
    firebaseProjectId: params.firebaseProjectId,
    projectsCount: projects.length,
    kpiRecordsCount: kpiRecordsRaw.length,
    totalDocumentsCount,
    collectionCounts,
    projects,
    kpiRecordsRaw,
    kpiYears: params.allYearsData,
    ...(params.monitoringColumns ? { monitoringColumns: params.monitoringColumns } : {}),
    collections,
  };
}

/**
 * Validasi & bulk-upsert data backup JSON v1/v2 (projects, KPI, seluruh koleksi pendukung, & config)
 * ke Firestore menggunakan chunked writeBatch (aman per 400 dokumen).
 */
export async function bulkRestoreBackupToFirestore(
  rawBackup: unknown
): Promise<{
  restoredProjects: number;
  restoredKpiRecords: number;
  restoredExtraDocs: number;
  restoredCollections: number;
  projects: EngineeringProject[];
  kpiRecords: Array<{ year: string; kpiId: number; months: Record<string, number | null> }>;
  monitoringColumns?: MonitoringColumnConfig[];
}> {
  if (!rawBackup || typeof rawBackup !== 'object') {
    throw new Error('Format file JSON tidak valid.');
  }

  const parsed = rawBackup as Partial<FirestoreCloudBackupPayload>;
  const projects: EngineeringProject[] = Array.isArray(parsed.projects)
    ? parsed.projects.filter(
        (p): p is EngineeringProject => Boolean(p && typeof p === 'object' && p.SPK)
      )
    : [];

  const kpiMap = new Map<string, { year: string; kpiId: number; months: Record<string, number | null> }>();

  if (Array.isArray(parsed.kpiRecordsRaw)) {
    parsed.kpiRecordsRaw.forEach((rec) => {
      if (rec && rec.year && rec.kpiId !== undefined) {
        const key = `${rec.year}_KPI_${Number(rec.kpiId)}`;
        kpiMap.set(key, {
          year: String(rec.year),
          kpiId: Number(rec.kpiId),
          months: rec.months && typeof rec.months === 'object' ? rec.months : {},
        });
      }
    });
  }

  if (kpiMap.size === 0 && parsed.kpiYears && typeof parsed.kpiYears === 'object') {
    Object.entries(parsed.kpiYears).forEach(([year, items]) => {
      if (Array.isArray(items)) {
        items.forEach((item) => {
          if (item && item.id !== undefined) {
            const key = `${year}_KPI_${Number(item.id)}`;
            kpiMap.set(key, {
              year: String(year),
              kpiId: Number(item.id),
              months: item.months && typeof item.months === 'object' ? item.months : {},
            });
          }
        });
      }
    });
  }

  const kpiRecords = Array.from(kpiMap.values());
  const restoredColumns =
    Array.isArray(parsed.monitoringColumns) && parsed.monitoringColumns.length > 0
      ? normalizeMonitoringColumns(parsed.monitoringColumns)
      : undefined;

  const extraCollectionsInput =
    parsed.collections && typeof parsed.collections === 'object' ? parsed.collections : {};
  const extraOps: Array<{
    ref: ReturnType<typeof doc>;
    data: Record<string, any>;
    collectionName: string;
  }> = [];

  BACKUP_EXTRA_COLLECTIONS.forEach((colName) => {
    const entries = extraCollectionsInput[colName];
    if (!Array.isArray(entries)) return;
    entries.forEach((entry) => {
      if (!entry || typeof entry.id !== 'string' || !entry.id.trim() || !entry.data || typeof entry.data !== 'object') {
        return;
      }
      const safeId = entry.id.trim().slice(0, 128);
      extraOps.push({
        ref: doc(db, colName, safeId),
        data: stripUndefinedDeep(entry.data),
        collectionName: colName,
      });
    });
  });

  if (projects.length === 0 && kpiRecords.length === 0 && extraOps.length === 0 && !restoredColumns) {
    throw new Error('File backup tidak memiliki data proyek, KPI, koleksi pendukung, atau konfigurasi kolom yang valid untuk di-restore.');
  }

  const nowIso = new Date().toISOString();
  const operations: Array<{
    ref: ReturnType<typeof doc>;
    data: Record<string, any>;
  }> = [];
  const touchedCollections = new Set<string>();

  projects.forEach((proj) => {
    const docId = buildProjectDocId(proj.SPK);
    operations.push({
      ref: doc(db, PROJECTS_COLLECTION, docId),
      data: stripUndefinedDeep({
        ...proj,
        updatedAt: nowIso,
      }),
    });
    touchedCollections.add(PROJECTS_COLLECTION);
  });

  kpiRecords.forEach((rec) => {
    const docId = `${rec.year}_KPI_${rec.kpiId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    operations.push({
      ref: doc(db, KPI_COLLECTION, docId),
      data: {
        year: rec.year,
        kpiId: rec.kpiId,
        months: JSON.stringify(rec.months || {}),
        updatedAt: nowIso,
      },
    });
    touchedCollections.add(KPI_COLLECTION);
  });

  extraOps.forEach((op) => {
    operations.push({ ref: op.ref, data: op.data });
    touchedCollections.add(op.collectionName);
  });

  // Only overwrite default_monitoring_columns from legacy field if not already restored via collections.monitoring_column_configs
  const hasColumnConfigInExtra = extraOps.some(
    (op) => op.collectionName === COLUMN_CONFIGS_COLLECTION && op.ref.id === DEFAULT_COLUMN_CONFIG_DOC_ID
  );
  if (restoredColumns && !hasColumnConfigInExtra) {
    operations.push({
      ref: doc(db, COLUMN_CONFIGS_COLLECTION, DEFAULT_COLUMN_CONFIG_DOC_ID),
      data: {
        id: DEFAULT_COLUMN_CONFIG_DOC_ID,
        columnsJson: JSON.stringify(restoredColumns),
        updatedBy: 'Cloud Backup Restore',
        updatedAt: nowIso,
      },
    });
    touchedCollections.add(COLUMN_CONFIGS_COLLECTION);
  }

  if (restoredColumns) {
    saveMonitoringColumnsLocally(restoredColumns);
  }

  const BATCH_LIMIT = 400;
  for (let i = 0; i < operations.length; i += BATCH_LIMIT) {
    const chunk = operations.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      batch.set(op.ref, op.data, { merge: true });
    });
    await batch.commit();
  }

  return {
    restoredProjects: projects.length,
    restoredKpiRecords: kpiRecords.length,
    restoredExtraDocs: extraOps.length,
    restoredCollections: touchedCollections.size,
    projects,
    kpiRecords,
    ...(restoredColumns ? { monitoringColumns: restoredColumns } : {}),
  };
}

/**
 * Safe copy-before-delete batch migration for renaming SPK document keys in Firestore.
 * Copies every renamed project into its new document ID first, then deletes old document IDs
 * only after all new writes succeed. Also updates changed Standart Part handover docs.
 */
export async function migrateProjectSpksInFirestore(params: {
  renames: Array<{ oldSpk: string; project: EngineeringProject }>;
  changedStandartParts: SerahTerimaStandartPartItem[];
  changedApprovals?: KPIApprovalRequest[];
  changedChatMessages?: Array<{ oldId: string; message: TeamChatMessage }>;
  changedAuditLogs?: AuditLog[];
}): Promise<{
  copiedCount: number;
  deletedCount: number;
  updatedStandartParts: number;
  updatedApprovals: number;
  updatedChatMessages: number;
  updatedAuditLogs: number;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Tidak dapat menjalankan migrasi SPK saat offline. Pastikan koneksi internet aktif.');
  }
  if (isFirestoreQuotaExceeded()) {
    throw new Error('Kuota Firestore sedang penuh. Coba lagi nanti setelah kuota pulih.');
  }

  const nowIso = new Date().toISOString();
  const BATCH_LIMIT = 400;

  // 1. Copy all renamed projects to their NEW document IDs first
  const copyOps = params.renames.map(({ project }) => {
    const newDocId = buildProjectDocId(project.SPK);
    const cleanProject = Object.fromEntries(
      Object.entries(project).filter(([, v]) => v !== undefined)
    ) as EngineeringProject;
    return {
      ref: doc(db, PROJECTS_COLLECTION, newDocId),
      data: {
        ...cleanProject,
        updatedAt: nowIso,
      },
    };
  });

  for (let i = 0; i < copyOps.length; i += BATCH_LIMIT) {
    const chunk = copyOps.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      batch.set(op.ref, op.data, { merge: true });
    });
    await batch.commit();
  }

  // 2. Delete OLD project document IDs only after copy succeeds (and only if docId actually changed)
  const newDocIdSet = new Set(params.renames.map((r) => buildProjectDocId(r.project.SPK)));
  const deleteDocIds: string[] = [];
  const seenDeleteIds = new Set<string>();
  params.renames.forEach(({ oldSpk }) => {
    const oldDocId = buildProjectDocId(oldSpk);
    if (!newDocIdSet.has(oldDocId) && !seenDeleteIds.has(oldDocId)) {
      seenDeleteIds.add(oldDocId);
      deleteDocIds.push(oldDocId);
    }
  });

  for (let i = 0; i < deleteDocIds.length; i += BATCH_LIMIT) {
    const chunk = deleteDocIds.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((docId) => {
      batch.delete(doc(db, PROJECTS_COLLECTION, docId));
    });
    await batch.commit();
  }

  // 3. Batch-update changed Standart Part handover docs
  for (let i = 0; i < params.changedStandartParts.length; i += BATCH_LIMIT) {
    const chunk = params.changedStandartParts.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((item) => {
      const docId = (item.id || `stp_${Date.now()}`).replace(/[\/\\#\s]/g, '_');
      batch.set(
        doc(db, STANDART_PART_COLLECTION, docId),
        {
          spk: item.spk || '',
          updatedAt: nowIso,
        },
        { merge: true }
      );
    });
    await batch.commit();
  }

  // 4. Batch-update changed KPI approval request payloads (if any)
  const changedApprovals = params.changedApprovals || [];
  for (let i = 0; i < changedApprovals.length; i += BATCH_LIMIT) {
    const chunk = changedApprovals.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((req) => {
      const docId = String(req.id).replace(/[\/\\#\s]/g, '_').slice(0, 120);
      batch.set(
        doc(db, KPI_APPROVAL_COLLECTION, docId),
        {
          payload: req.payload,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    });
    await batch.commit();
  }

  // 5. Migrate Team Chat messages safely (create NEW allowlisted doc first, then delete OLD doc)
  // Compatible with firestore.rules allow update: if false on team_chat_messages.
  const changedChatMessages = params.changedChatMessages || [];
  const chatDeleteIds: string[] = [];
  for (let i = 0; i < changedChatMessages.length; i += BATCH_LIMIT) {
    const chunk = changedChatMessages.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach(({ oldId, message }) => {
      const newDocId = String(message.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const payload: Record<string, string> = {
        id: newDocId,
        roomId: String(message.roomId || 'global').slice(0, 160),
        senderSessionId: String(message.senderSessionId || 'unknown').slice(0, 120),
        senderStaffId: String(message.senderStaffId || 'viewer').slice(0, 120),
        senderName: String(message.senderName || 'Tamu (Viewer)').slice(0, 120),
        senderRole: String(message.senderRole || 'Viewer').slice(0, 40),
        text: String(message.text || '-').slice(0, 2000),
        createdAt: String(message.createdAt || nowIso).slice(0, 64),
      };
      if (message.recipientKey) {
        payload.recipientKey = String(message.recipientKey).slice(0, 120);
      }
      if (message.recipientName) {
        payload.recipientName = String(message.recipientName).slice(0, 120);
      }
      if (message.relatedSpk) {
        payload.relatedSpk = String(message.relatedSpk).slice(0, 120);
      }
      if (message.replyToId) {
        payload.replyToId = String(message.replyToId).slice(0, 120);
      }
      if (message.replyToSender) {
        payload.replyToSender = String(message.replyToSender).slice(0, 120);
      }
      if (message.replyToPreview) {
        payload.replyToPreview = String(message.replyToPreview).slice(0, 240);
      }
      batch.set(doc(db, TEAM_CHAT_COLLECTION, newDocId), payload);
      const cleanOldId = String(oldId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      if (cleanOldId && cleanOldId !== newDocId) {
        chatDeleteIds.push(cleanOldId);
      }
    });
    await batch.commit();
  }

  for (let i = 0; i < chatDeleteIds.length; i += BATCH_LIMIT) {
    const chunk = chatDeleteIds.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((oldDocId) => {
      batch.delete(doc(db, TEAM_CHAT_COLLECTION, oldDocId));
    });
    await batch.commit();
  }

  // 6. Batch-update changed Audit Log records (preserving migratedFromSpk)
  const changedAuditLogs = params.changedAuditLogs || [];
  for (let i = 0; i < changedAuditLogs.length; i += BATCH_LIMIT) {
    const chunk = changedAuditLogs.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((log) => {
      const docId = String(log.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const cleanLog = Object.fromEntries(
        Object.entries(log).filter(([, v]) => v !== undefined)
      );
      batch.set(
        doc(db, AUDIT_LOGS_COLLECTION, docId),
        {
          ...cleanLog,
          id: docId,
        },
        { merge: true }
      );
    });
    await batch.commit();
  }

  reportFirestoreConnected();

  return {
    copiedCount: copyOps.length,
    deletedCount: deleteDocIds.length,
    updatedStandartParts: params.changedStandartParts.length,
    updatedApprovals: changedApprovals.length,
    updatedChatMessages: changedChatMessages.length,
    updatedAuditLogs: changedAuditLogs.length,
  };
}


