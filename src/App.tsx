import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Header } from './components/Header';
import { AuthGateModal } from './components/AuthGateModal';
import { MonitoringView } from './components/MonitoringView';
import { KPIView } from './components/KPIView';
import { AppsScriptCodeView } from './components/AppsScriptCodeView';
import { DataModal } from './components/DataModal';
import { UploadModal } from './components/UploadModal';
import { GoogleDriveSyncModal } from './components/GoogleDriveSyncModal';
import { CadViewerModal } from './components/CadViewerModal';
import { FirebaseConfigModal } from './components/FirebaseConfigModal';
import { VercelModal } from './components/VercelModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MobileBottomNav } from './components/MobileBottomNav';
import { CustomerBarcodeView } from './components/CustomerBarcodeView';
import { ThemeSettingsModal } from './components/ThemeSettingsModal';
import { StaffPINAndAuditModal } from './components/StaffPINAndAuditModal';
import { TeamChatPanel } from './components/TeamChatPanel';
import {
  ThemeConfig,
  DEFAULT_THEME_CONFIG,
  loadSavedTheme,
  saveThemeConfig,
  applyThemeToDocument
} from './utils/themeSettings';
import {
  initOfflineSyncRuntime,
  cacheDataInIndexedDB,
  readCachedDataFromIndexedDB,
  getAllPendingMutations
} from './utils/offlineSyncQueue';
import { 
  subscribeToFirestoreProjects, 
  saveProjectToFirestore, 
  updateChecklistInFirestore, 
  updateChecklistScheduleInFirestore,
  updateScheduleEnabledBatchInFirestore,
  deleteProjectFromFirestore, 
  seedFirestoreIfEmpty,
  subscribeToFirestoreKPIs,
  saveKPIMonthToFirestore,
  seedKPIsIfEmpty,
  subscribeToFirestoreReviewCost,
  saveReviewCostToFirestore,
  deleteReviewCostFromFirestore,
  seedReviewCostIfEmpty,
  subscribeToFirestoreReviewError,
  saveReviewErrorToFirestore,
  deleteReviewErrorFromFirestore,
  seedReviewErrorIfEmpty,
  subscribeToFirestoreStandartParts,
  saveStandartPartToFirestore,
  deleteStandartPartFromFirestore,
  seedStandartPartsIfEmpty,
  subscribeToFirestoreDesignFeedback,
  saveDesignFeedbackToFirestore,
  deleteDesignFeedbackFromFirestore,
  seedDesignFeedbackIfEmpty,
  subscribeToFirestoreApprovals,
  saveApprovalToFirestore,
  deleteApprovalFromFirestore,
  subscribeToFirestoreStaffAccounts,
  saveStaffAccountToFirestore,
  deleteStaffAccountFromFirestore,
  seedStaffAccountsIfEmpty,
  subscribeToFirestoreAuditLogs,
  saveAuditLogToFirestore,
  subscribeToFirestoreActiveSessions,
  upsertActiveSessionToFirestore,
  removeActiveSessionFromFirestore,
  subscribeToFirestoreTeamChat,
  sendTeamChatMessageToFirestore,
  deleteTeamChatMessageFromFirestore,
  isChatMessageExpired,
  purgeExpiredTeamChatMessages,
  subscribeToFirestoreColumnConfig,
  saveColumnConfigToFirestore,
  loadDelaySummariesLocally,
  subscribeToFirestoreDelaySummaries,
  saveDelaySummariesToFirestore,
  loadRoleAccessLocally,
  subscribeToFirestoreRoleAccess,
  saveRoleAccessToFirestore,
  loadAnalysis4M1ELocally,
  subscribeToFirestoreAnalysis4M1E,
  saveAnalysis4M1EToFirestore,
  loadFmeaLocally,
  subscribeToFirestoreFmea,
  saveFmeaToFirestore,
  loadExecutiveWorkspaceLocally,
  subscribeToFirestoreExecutiveWorkspace,
  saveExecutiveWorkspaceToFirestore,
  loadDfmaWorkspaceLocally,
  subscribeToFirestoreDfmaWorkspace,
  saveDfmaWorkspaceToFirestore,
  loadDelegation4M1ELocally,
  subscribeToFirestoreDelegation4M1E,
  saveDelegation4M1EToFirestore,
  loadStaffDailyFocusLocally,
  subscribeToFirestoreStaffDailyFocus,
  saveStaffDailyFocusToFirestore,
  loadMeetingBriefWorkspaceLocally,
  subscribeToFirestoreMeetingBriefWorkspace,
  saveMeetingBriefWorkspaceToFirestore,
  loadKpiComplianceLocally,
  subscribeToFirestoreKpiCompliance,
  saveKpiComplianceToFirestore,
  migrateProjectSpksInFirestore
} from './firebase/firestoreService';
import {
  buildMergedLegacySpks,
  buildSpkRenameMap,
  generateNextSequentialSpk,
  getMonthNumberFromIndonesianName,
  remapAnalysis4M1EWorkspace,
  remapApprovalRequests,
  remapAuditLogs,
  remapDelegation4M1EWorkspace,
  remapDfmaWorkspace,
  remapExecutiveWorkspace,
  remapFmeaWorkspace,
  remapMeetingBriefWorkspace,
  remapStaffDailyFocusWorkspace,
  remapStandartPartList,
  remapTeamChatMessages,
  resolveProjectYearAndMonth
} from './utils/spkFormat';
import type { SpkMigrationExecutionResult } from './components/SpkMigrationModal';
import { isFirestoreQuotaExceeded, subscribeFirestoreStatus } from './firebase/firebaseConfig';
import {
  DriveAuthSnapshot,
  getDriveAuthSnapshot,
  subscribeDriveAuthState
} from './firebase/googleDriveService';
import { 
  EngineeringProject, 
  KPIItem, 
  UserRole, 
  StaffAccount,
  ChecklistKey, 
  ReviewCostItem, 
  ReviewErrorItem, 
  DesignFeedbackItem, 
  AuditLog,
  SerahTerimaStandartPartItem,
  KPIApprovalRequest,
  ActiveSessionPresence,
  TeamChatMessage,
  MonitoringColumnConfig,
  ProjectPendingNote,
  DelayFishboneCategory,
  DelaySpkRca,
  DelayExecutiveSummary,
  RoleAccessConfig,
  RoleViewPermissions,
  Analysis4M1EWorkspace,
  FmeaWorkspace,
  ExecutiveAnalyticsWorkspace,
  DfmaWorkspace,
  Delegation4M1EWorkspace,
  StaffDailyFocusNote,
  StaffDailyFocusWorkspace,
  MeetingBriefWorkspace,
  KpiComplianceWorkspace,
  ProjectDriveFile,
  ChecklistScheduleMap,
  MonitoringSubTab
} from './types/engineering';
import { normalizeChecklistSchedule } from './utils/spkSchedule';
import { 
  INITIAL_PROJECTS, 
  INITIAL_STAFF_ACCOUNTS,
  getProjectRequiredChecklists,
  getBaseKPITemplate, 
  INITIAL_REVIEW_COST, 
  INITIAL_REVIEW_ERROR, 
  INITIAL_FEEDBACK, 
  INITIAL_STANDART_PART_HANDOVERS,
  MONTH_FULL_NAMES,
  getCurrentIndonesianMonthName,
  getCurrentYearString,
  getLocalIsoDateString
} from './data/initialData';
import {
  getActiveChecklistKeys,
  getCustomFormColumns,
  loadMonitoringColumnsLocally,
  normalizeMonitoringColumns,
  saveMonitoringColumnsLocally
} from './utils/monitoringColumns';
import {
  getEffectiveRolePermissions,
  isReadOnlyRole,
  normalizeRoleAccessConfig
} from './utils/roleAccess';
import {
  isDelegationAssignedToUser,
  normalizeDelegationTask
} from './utils/analysis4m1e';
import { normalizePendingNotes } from './utils/pendingNotes';
import { I18nProvider, useI18n } from './utils/i18n';
import { CheckCircle2, AlertCircle, Info, Sparkles, Flame, MessageCircle, X } from 'lucide-react';

const LocalizedText: React.FC<{ text: string }> = ({ text }) => {
  const { tx } = useI18n();
  return <>{tx(text)}</>;
};

export default function App() {
  // Authentication Gate State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);
  const [showAuthGate, setShowAuthGate] = useState<boolean>(false);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState<boolean>(false);
  const [isVercelModalOpen, setIsVercelModalOpen] = useState<boolean>(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState<boolean>(false);
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(() => loadSavedTheme());

  // App Navigation & Role State (Default role is Viewer: Read-only)
  const [currentView, setCurrentView] = useState<'monitoring' | 'barcodes' | 'kpi' | 'appsScript'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (
        params.get('customer_barcode') ||
        params.get('customer') ||
        params.get('spk_barcode') ||
        params.get('spk')
      ) {
        return 'barcodes';
      }
    }
    return 'monitoring';
  });
  const [barcodeLookupQuery, setBarcodeLookupQuery] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('customer_barcode') || params.get('customer') || null;
    }
    return null;
  });
  const [spkLookupQuery, setSpkLookupQuery] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('spk_barcode') || params.get('spk') || null;
    }
    return null;
  });
  const [monitoringSubTab, setMonitoringSubTab] = useState<MonitoringSubTab>('drawingProjects');
  const [mobileRolePickerOpen, setMobileRolePickerOpen] = useState<boolean>(false);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(() => {
    try {
      const saved = localStorage.getItem('eng_staff_accounts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error('Error loading staff accounts from localStorage:', e);
    }
    return INITIAL_STAFF_ACCOUNTS;
  });
  const staffAccountsSyncedRef = useRef<boolean>(false);
  const [activeStaff, setActiveStaff] = useState<StaffAccount | null>(() => {
    try {
      const rawSession = localStorage.getItem('eng_active_staff_session');
      if (!rawSession) return null;
      const parsed = JSON.parse(rawSession) as {
        id?: string;
        name?: string;
        role?: UserRole;
        isActive?: boolean;
      };
      if (!parsed || typeof parsed.id !== 'string' || !parsed.id || parsed.isActive === false) {
        return null;
      }
      const fromCache = staffAccounts.find((s) => s.id === parsed.id);
      if (fromCache) {
        return fromCache.isActive ? fromCache : null;
      }
      if (typeof parsed.name === 'string' && typeof parsed.role === 'string' && parsed.role !== 'Viewer') {
        return {
          id: parsed.id,
          name: parsed.name,
          role: parsed.role as StaffAccount['role'],
          pin: '',
          isActive: true,
          createdAt: '',
          updatedAt: ''
        };
      }
    } catch {
      // ignore corrupted session storage
    }
    return null;
  });
  const [guestMode, setGuestMode] = useState<'Viewer' | 'Tamu'>(() => {
    try {
      const saved =
        sessionStorage.getItem('eng_guest_role_mode') ||
        localStorage.getItem('eng_guest_role_mode');
      if (saved === 'Tamu' || saved === 'Viewer') return saved;
    } catch {
      // ignore
    }
    return 'Viewer';
  });
  const userRole: UserRole = activeStaff ? activeStaff.role : guestMode;
  const [roleAccessConfig, setRoleAccessConfig] = useState<RoleAccessConfig>(() =>
    loadRoleAccessLocally()
  );
  const effectiveRolePermissions = useMemo<RoleViewPermissions>(
    () => getEffectiveRolePermissions(userRole, roleAccessConfig),
    [userRole, roleAccessConfig]
  );
  const [staffPinModalState, setStaffPinModalState] = useState<{
    isOpen: boolean;
    tab: 'staff' | 'audit' | 'online' | 'permissions';
  }>({
    isOpen: false,
    tab: 'staff'
  });
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  // Real-Time Online & Editing Presence State
  const [sessionId] = useState<string>(() => {
    try {
      const existing = sessionStorage.getItem('eng_presence_session_id');
      if (existing) return existing;
      const generated = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem('eng_presence_session_id', generated);
      return generated;
    } catch {
      return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
  });
  const [deviceLabel] = useState<string>(() => {
    if (typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)) {
      return 'HP / Mobile';
    }
    return 'Desktop / PC';
  });
  const [sessionLoggedInAt, setSessionLoggedInAt] = useState<string>(() => {
    try {
      const rawSession = localStorage.getItem('eng_active_staff_session');
      if (rawSession) {
        const parsed = JSON.parse(rawSession) as { loggedInAt?: string };
        if (parsed?.loggedInAt) return parsed.loggedInAt;
      }
    } catch {
      // ignore
    }
    return new Date().toISOString();
  });
  const [childEditingTarget, setChildEditingTarget] = useState<string | null>(null);
  const [rawOnlineSessions, setRawOnlineSessions] = useState<ActiveSessionPresence[]>([]);
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());

  // Real-Time Team Chat State
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [activeChatRoomId, setActiveChatRoomId] = useState<string>('global');
  const [chatMessages, setChatMessages] = useState<TeamChatMessage[]>([]);
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [latestUnreadChat, setLatestUnreadChat] = useState<TeamChatMessage | null>(null);
  const [isChatBannerDismissed, setIsChatBannerDismissed] = useState<boolean>(false);
  const [isOfflineBannerVisible, setIsOfflineBannerVisible] = useState<boolean>(false);
  const [viewerNickname, setViewerNickname] = useState<string>(() => {
    try {
      return sessionStorage.getItem('eng_viewer_chat_name') || '';
    } catch {
      return '';
    }
  });

  // Database State (Projects)
  const [projects, setProjects] = useState<EngineeringProject[]>(() => {
    try {
      const saved = localStorage.getItem('eng_projects');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_PROJECTS;
  });
  const [lastSavedProjectSignal, setLastSavedProjectSignal] = useState<{
    spk: string;
    month: string;
    year: string;
    status: string;
    nonce: number;
  } | null>(null);

  // Dynamic Monitoring Columns State (Manager can add, hide, reorder, & delete columns)
  const [monitoringColumns, setMonitoringColumns] = useState<MonitoringColumnConfig[]>(() =>
    loadMonitoringColumnsLocally()
  );
  const activeChecklistKeys = useMemo(
    () => getActiveChecklistKeys(monitoringColumns),
    [monitoringColumns]
  );

  const [delaySummaries, setDelaySummaries] = useState<Record<string, DelayExecutiveSummary>>(() =>
    loadDelaySummariesLocally()
  );

  const [analysis4m1eWorkspace, setAnalysis4m1eWorkspace] = useState<Analysis4M1EWorkspace>(() =>
    loadAnalysis4M1ELocally()
  );

  const [fmeaWorkspace, setFmeaWorkspace] = useState<FmeaWorkspace>(() =>
    loadFmeaLocally()
  );

  const [executiveWorkspace, setExecutiveWorkspace] = useState<ExecutiveAnalyticsWorkspace>(() =>
    loadExecutiveWorkspaceLocally()
  );

  const [dfmaWorkspace, setDfmaWorkspace] = useState<DfmaWorkspace>(() =>
    loadDfmaWorkspaceLocally()
  );

  const [delegation4m1eWorkspace, setDelegation4m1eWorkspace] = useState<Delegation4M1EWorkspace>(() =>
    loadDelegation4M1ELocally()
  );

  const [staffDailyFocusWorkspace, setStaffDailyFocusWorkspace] = useState<StaffDailyFocusWorkspace>(() =>
    loadStaffDailyFocusLocally()
  );

  const [meetingBriefWorkspace, setMeetingBriefWorkspace] = useState<MeetingBriefWorkspace>(() =>
    loadMeetingBriefWorkspaceLocally()
  );

  const [kpiComplianceWorkspace, setKpiComplianceWorkspace] = useState<KpiComplianceWorkspace>(() =>
    loadKpiComplianceLocally()
  );

  // KPI Multi-year State (defaults to current year)
  const [activeYear, setActiveYear] = useState<string>(() => getCurrentYearString());
  const [allYearsData, setAllYearsData] = useState<Record<string, KPIItem[]>>(() => {
    const baseYears: Record<string, KPIItem[]> = {
      '2026': getBaseKPITemplate(),
      '2027': getBaseKPITemplate(),
      '2028': getBaseKPITemplate(),
      '2029': getBaseKPITemplate(),
      '2030': getBaseKPITemplate()
    };
    const currYear = getCurrentYearString();
    if (!baseYears[currYear]) {
      baseYears[currYear] = getBaseKPITemplate();
    }
    return baseYears;
  });

  // Review Cost & Error State
  const [reviewCostList, setReviewCostList] = useState<ReviewCostItem[]>(() => {
    try {
      const saved = localStorage.getItem('eng_review_cost');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Error loading review cost from localStorage:', e);
    }
    return INITIAL_REVIEW_COST;
  });
  const [reviewErrorList, setReviewErrorList] = useState<ReviewErrorItem[]>(() => {
    try {
      const saved = localStorage.getItem('eng_review_error');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Error loading review error from localStorage:', e);
    }
    return INITIAL_REVIEW_ERROR;
  });
  const [feedbackList, setFeedbackList] = useState<DesignFeedbackItem[]>(() => {
    try {
      const saved = localStorage.getItem('eng_design_feedback');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error loading feedback from localStorage:', e);
    }
    return INITIAL_FEEDBACK;
  });

  // Serah Terima Standart Part State
  const [standartPartList, setStandartPartList] = useState<SerahTerimaStandartPartItem[]>(() => {
    try {
      const saved = localStorage.getItem('standart_part_handovers');
      if (saved) {
        const parsed: SerahTerimaStandartPartItem[] = JSON.parse(saved);
        // Clear default dummy part names and placeholder dates if present from initial setup
        return parsed.map((item) => {
          const updated = { ...item };
          if (
            updated.partNames?.some((p) =>
              p.includes('Linear Bearing') ||
              p.includes('Pneumatic Cylinder') ||
              p.includes('Proximity Sensor') ||
              p.startsWith('Standard Part ')
            )
          ) {
            updated.partNames = [];
          }
          if (
            updated.distributionDate === '2026-10-18' ||
            updated.distributionDate === '2026-10-22' ||
            updated.distributionDate === '2026-10-26' ||
            updated.distributionDate === '2026-11-05'
          ) {
            updated.distributionDate = '';
          }
          if (updated.signature) {
            updated.signature = updated.signature.replace(/\(Diserahkan\)/gi, '(Diterima)');
            if (updated.signature.includes('(Lead Eng)') || updated.signature.includes('(Drafter)') || updated.signature.includes('(Manager)')) {
              updated.signature = updated.signature.replace(/\((Lead Eng|Drafter|Manager)\)/gi, '(Diterima)');
            }
          }
          return updated;
        });
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_STANDART_PART_HANDOVERS;
  });

  // Audit Log State (persisted to localStorage)
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const saved = localStorage.getItem('eng_kpi_audit_logs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return [
      {
        id: 'log-1',
        timestamp: '2026-10-15 08:30:12',
        user: 'Andry Setyawan (Manager)',
        activity: 'Verifikasi & Pengesahan target KPI kuartal 4',
        year: '2026',
        month: 'Okt',
        newValue: 'Target Disahkan'
      },
      {
        id: 'log-2',
        timestamp: '2026-10-18 14:15:40',
        user: 'Fadil (Lead Engineer)',
        activity: 'Update capaian aktual On-Time Design',
        year: '2026',
        month: 'Okt',
        newValue: '97%'
      }
    ];
  });

  // KPI Approval Requests State (Supervisor submissions waiting for Manager approval)
  const [approvalRequests, setApprovalRequests] = useState<KPIApprovalRequest[]>(() => {
    try {
      const saved = localStorage.getItem('eng_kpi_approvals');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error('Error loading approval requests from localStorage:', e);
    }
    return [];
  });

  // Modals state
  const [isDataModalOpen, setIsDataModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<EngineeringProject | null>(null);

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadSpk, setUploadSpk] = useState<string | null>(null);
  const [isDriveSyncModalOpen, setIsDriveSyncModalOpen] = useState(false);
  const [driveAuth, setDriveAuth] = useState<DriveAuthSnapshot>(() => getDriveAuthSnapshot());

  useEffect(() => {
    return subscribeDriveAuthState((snap) => setDriveAuth(snap));
  }, []);

  const [isCadModalOpen, setIsCadModalOpen] = useState(false);
  const [cadModalData, setCadModalData] = useState<{ spk: string | null; projectName: string; customer: string }>({
    spk: null,
    projectName: 'Mechanical Assembly Jig Fixture',
    customer: 'PT. Astra International'
  });

  // Toast State
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  // Apply & persist custom primary theme colors across reloads
  useEffect(() => {
    applyThemeToDocument(themeConfig);
    saveThemeConfig(themeConfig);
  }, [themeConfig]);

  // Refs for clean diffing outside React state setters
  const standartPartListRef = useRef<SerahTerimaStandartPartItem[]>(standartPartList);
  standartPartListRef.current = standartPartList;
  const projectsRef = useRef<EngineeringProject[]>(projects);
  projectsRef.current = projects;
  const monitoringColumnsRef = useRef<MonitoringColumnConfig[]>(monitoringColumns);
  monitoringColumnsRef.current = monitoringColumns;
  const activeChecklistKeysRef = useRef<string[]>(activeChecklistKeys);
  activeChecklistKeysRef.current = activeChecklistKeys;

  const currentIdentityKey = activeStaff ? `stf_${activeStaff.id}` : `ses_${sessionId}`;
  const currentChatDisplayName = activeStaff
    ? activeStaff.name
    : viewerNickname.trim() || (guestMode === 'Tamu' ? 'Tamu (Terbatas)' : 'Viewer (Hanya Lihat)');

  const isChatOpenRef = useRef<boolean>(isChatOpen);
  isChatOpenRef.current = isChatOpen;
  const activeChatRoomIdRef = useRef<string>(activeChatRoomId);
  activeChatRoomIdRef.current = activeChatRoomId;
  const currentIdentityKeyRef = useRef<string>(currentIdentityKey);
  currentIdentityKeyRef.current = currentIdentityKey;
  const currentSessionIdRef = useRef<string>(sessionId);
  currentSessionIdRef.current = sessionId;
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const chatInitializedRef = useRef<boolean>(false);
  const hasReceivedServerProjectsRef = useRef<boolean>(false);
  const projectsHydratedRef = useRef<boolean>(false);
  const hasUserMutatedProjectsRef = useRef<boolean>(false);
  const inFlightProjectSavesRef = useRef<
    Map<string, { project: EngineeringProject; savedAt: number }>
  >(new Map());
  const inFlightFieldUpdatesRef = useRef<
    Map<string, { fields: Record<string, string | number>; updatedAt: number }>
  >(new Map());
  const [isProjectsSyncing, setIsProjectsSyncing] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? false : navigator.onLine
  );

  // Initialize Service Worker & IndexedDB Offline Sync Queue Runtime
  // Always hydrate durable IndexedDB project cache on startup before live server arrives
  useEffect(() => {
    let active = true;
    const cleanup = initOfflineSyncRuntime();
    readCachedDataFromIndexedDB<EngineeringProject[]>('eng_projects')
      .then((cached) => {
        if (!active) return;
        if (
          Array.isArray(cached) &&
          cached.length > 0 &&
          !hasReceivedServerProjectsRef.current &&
          !hasUserMutatedProjectsRef.current
        ) {
          setProjects(cached);
        }
      })
      .finally(() => {
        if (active) {
          projectsHydratedRef.current = true;
        }
      });
    return () => {
      active = false;
      cleanup();
    };
  }, []);

  // Real-time Firestore listener for Staff Accounts, Audit Logs, Presence & Team Chat
  useEffect(() => {
    let isMounted = true;
    let unsubStaff: (() => void) | undefined;

    seedStaffAccountsIfEmpty(INITIAL_STAFF_ACCOUNTS).finally(() => {
      if (!isMounted) return;
      unsubStaff = subscribeToFirestoreStaffAccounts((items) => {
        if (items.length > 0) {
          staffAccountsSyncedRef.current = true;
          setStaffAccounts(items);
        }
      });
    });

    const unsubAuditLogs = subscribeToFirestoreAuditLogs((items) => {
      if (items.length > 0) {
        setAuditLogs(items);
      }
    });

    const unsubActiveSessions = subscribeToFirestoreActiveSessions((sessions) => {
      setRawOnlineSessions(sessions);
    });

    const unsubTeamChat = subscribeToFirestoreTeamChat((msgs, meta) => {
      setChatMessages(msgs);

      if (!chatInitializedRef.current) {
        msgs.forEach((m) => seenChatIdsRef.current.add(m.id));
        if (!meta?.fromCache) {
          chatInitializedRef.current = true;
        }
        return;
      }

      const myIdKey = currentIdentityKeyRef.current;
      const mySessionId = currentSessionIdRef.current;
      const newlyUnreadRooms: Record<string, number> = {};
      let latestIncoming: TeamChatMessage | null = null;

      msgs.forEach((m) => {
        if (seenChatIdsRef.current.has(m.id)) return;
        seenChatIdsRef.current.add(m.id);

        const senderKey =
          m.senderStaffId !== 'viewer' && m.senderStaffId !== 'tamu'
            ? `stf_${m.senderStaffId}`
            : `ses_${m.senderSessionId}`;
        const isFromMe = senderKey === myIdKey || m.senderSessionId === mySessionId;
        if (isFromMe) return;

        const isRelevantToMe =
          m.roomId === 'global' ||
          m.roomId.includes(`__${myIdKey}`) ||
          m.recipientKey === myIdKey;
        if (!isRelevantToMe) return;

        const isViewingThisRoom =
          isChatOpenRef.current && activeChatRoomIdRef.current === m.roomId;
        if (!isViewingThisRoom) {
          newlyUnreadRooms[m.roomId] = (newlyUnreadRooms[m.roomId] || 0) + 1;
          latestIncoming = m;
        }
      });

      if (Object.keys(newlyUnreadRooms).length > 0) {
        setUnreadByRoom((prev) => {
          const next = { ...prev };
          Object.entries(newlyUnreadRooms).forEach(([rId, cnt]) => {
            next[rId] = (next[rId] || 0) + cnt;
          });
          return next;
        });

        if (latestIncoming && !isChatOpenRef.current) {
          const incomingMsg: TeamChatMessage = latestIncoming;
          setLatestUnreadChat(incomingMsg);
          setIsChatBannerDismissed(false);
        }
      }
    });

    const tickTimer = setInterval(() => {
      setPresenceNowMs(Date.now());
    }, 10000);

    return () => {
      isMounted = false;
      if (unsubStaff) unsubStaff();
      unsubAuditLogs();
      unsubActiveSessions();
      unsubTeamChat();
      clearInterval(tickTimer);
    };
  }, []);

  // Reset child editing target whenever switching top-level views
  useEffect(() => {
    setChildEditingTarget(null);
  }, [currentView]);

  // Clear unread counter for active chat room whenever panel opens or room changes
  useEffect(() => {
    if (!isChatOpen) return;
    setUnreadByRoom((prev) => {
      if (!prev[activeChatRoomId]) return prev;
      const next = { ...prev };
      delete next[activeChatRoomId];
      return next;
    });
  }, [isChatOpen, activeChatRoomId]);

  const totalUnreadChatCount = Object.values(unreadByRoom).reduce((acc, n) => acc + n, 0);

  // Clear latest unread chat preview when all unread messages are cleared
  useEffect(() => {
    if (totalUnreadChatCount === 0) {
      setLatestUnreadChat(null);
      setIsChatBannerDismissed(false);
    }
  }, [totalUnreadChatCount]);

  // Blink browser tab title while unread incoming chat messages exist
  useEffect(() => {
    const defaultTitle = 'Monitoring Design & Drawing Engineering & KPI';
    if (typeof document === 'undefined') return;
    if (totalUnreadChatCount <= 0) {
      document.title = defaultTitle;
      return;
    }

    let toggle = false;
    document.title = `(${totalUnreadChatCount}) Chat Masuk! • EngMonitor`;
    const timer = setInterval(() => {
      toggle = !toggle;
      document.title = toggle
        ? defaultTitle
        : `🔔 (${totalUnreadChatCount}) Pesan Baru! • Chat Tim`;
    }, 950);

    return () => {
      clearInterval(timer);
      document.title = defaultTitle;
    };
  }, [totalUnreadChatCount]);

  // Periodically prune chat messages older than 7 days (1 week) if tab stays open across boundary
  useEffect(() => {
    const pruneExpiredChat = () => {
      const nowMs = Date.now();
      setChatMessages((prev) => {
        const expired = prev.filter((m) => isChatMessageExpired(m.createdAt, nowMs));
        if (expired.length === 0) return prev;
        purgeExpiredTeamChatMessages(expired.map((m) => m.id)).catch(() => {});
        return prev.filter((m) => !isChatMessageExpired(m.createdAt, nowMs));
      });
      setLatestUnreadChat((prev) =>
        prev && isChatMessageExpired(prev.createdAt, nowMs) ? null : prev
      );
    };

    const timer = setInterval(pruneExpiredChat, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const visibleChatMessages = chatMessages.filter(
    (m) =>
      !isChatMessageExpired(m.createdAt) &&
      (m.roomId === 'global' ||
        m.roomId.includes(`__${currentIdentityKey}`) ||
        m.recipientKey === currentIdentityKey ||
        m.senderSessionId === sessionId ||
        (activeStaff && m.senderStaffId === activeStaff.id))
  );

  const handleChangeViewerNickname = (name: string) => {
    const cleaned = name.trim().slice(0, 40);
    setViewerNickname(cleaned);
    try {
      if (cleaned) {
        sessionStorage.setItem('eng_viewer_chat_name', cleaned);
      } else {
        sessionStorage.removeItem('eng_viewer_chat_name');
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSendChatMessage = async (payload: {
    roomId: string;
    text: string;
    recipientKey?: string;
    recipientName?: string;
    relatedSpk?: string;
    replyTo?: TeamChatMessage | null;
  }) => {
    const newMsg: TeamChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      roomId: payload.roomId,
      senderSessionId: sessionId,
      senderStaffId: activeStaff?.id || (guestMode === 'Tamu' ? 'tamu' : 'viewer'),
      senderName: currentChatDisplayName,
      senderRole: userRole,
      ...(payload.recipientKey ? { recipientKey: payload.recipientKey } : {}),
      ...(payload.recipientName ? { recipientName: payload.recipientName } : {}),
      text: payload.text,
      ...(payload.relatedSpk ? { relatedSpk: payload.relatedSpk } : {}),
      ...(payload.replyTo
        ? {
            replyToId: payload.replyTo.id,
            replyToSender: payload.replyTo.senderName,
            replyToPreview: payload.replyTo.text.slice(0, 180)
          }
        : {}),
      createdAt: new Date().toISOString()
    };

    seenChatIdsRef.current.add(newMsg.id);
    setChatMessages((prev) => [...prev, newMsg].slice(-300));
    try {
      await sendTeamChatMessageToFirestore(newMsg);
    } catch (err) {
      console.warn('Firestore chat send error:', err);
      showToast('Gagal mengirim pesan chat ke server. Periksa koneksi Anda.', 'error');
    }
  };

  const handleDeleteChatMessage = async (messageId: string) => {
    setChatMessages((prev) => prev.filter((m) => m.id !== messageId));
    try {
      await deleteTeamChatMessageFromFirestore(messageId);
    } catch (err) {
      console.warn('Firestore chat delete error:', err);
      showToast('Gagal menghapus pesan chat.', 'error');
    }
  };

  const effectivePresenceView: ActiveSessionPresence['currentView'] =
    currentView === 'monitoring' && monitoringSubTab === 'standartPartHandover'
      ? 'standartPart'
      : currentView;

  const activeEditingTarget: string | null = isDataModalOpen
    ? editingProject
      ? `Edit Proyek ${editingProject.SPK} (${editingProject['Nama Project']})`
      : 'Tambah Proyek Monitoring Baru'
    : isUploadModalOpen
    ? `Upload CAD/PDF (${uploadSpk || 'Proyek'})`
    : childEditingTarget;

  const activeOnlineSessions = rawOnlineSessions.filter((s) => {
    const hb = Date.parse(s.lastHeartbeat);
    return !Number.isNaN(hb) && presenceNowMs - hb <= 150_000;
  });

  const lastPresenceSigRef = useRef<string>('');
  const lastPresenceAtRef = useRef<number>(0);

  // Real-time Heartbeat Publisher & Unload Cleanup (throttled to conserve Firestore quota)
  useEffect(() => {
    const publishPresence = (force = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (isFirestoreQuotaExceeded()) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      const staffId = activeStaff?.id || (guestMode === 'Tamu' ? 'tamu' : 'viewer');
      const staffName = activeStaff
        ? activeStaff.name
        : viewerNickname.trim() || (guestMode === 'Tamu' ? 'Tamu (Terbatas)' : 'Viewer (Hanya Lihat)');
      const role = activeStaff ? activeStaff.role : guestMode;
      const status: ActiveSessionPresence['status'] = activeEditingTarget ? 'editing' : 'online';
      const sig = `${staffId}|${staffName}|${role}|${status}|${effectivePresenceView}|${activeEditingTarget || ''}`;
      const now = Date.now();

      if (!force && sig === lastPresenceSigRef.current && now - lastPresenceAtRef.current < 45_000) {
        return;
      }

      lastPresenceSigRef.current = sig;
      lastPresenceAtRef.current = now;

      const payload: ActiveSessionPresence = {
        sessionId,
        staffId,
        staffName,
        role,
        status,
        currentView: effectivePresenceView,
        editingTarget: activeEditingTarget || undefined,
        deviceLabel,
        loggedInAt: sessionLoggedInAt,
        lastHeartbeat: new Date().toISOString()
      };
      upsertActiveSessionToFirestore(payload).catch((err) =>
        console.warn('Firestore presence upsert notice:', err)
      );
    };

    publishPresence(false);
    const hbInterval = setInterval(() => publishPresence(true), 60_000);
    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        const shouldForce = Date.now() - lastPresenceAtRef.current >= 15_000;
        publishPresence(shouldForce);
      }
    };
    const handleOnlinePresence = () => {
      publishPresence(true);
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnlinePresence);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(hbInterval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnlinePresence);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [
    sessionId,
    activeStaff,
    guestMode,
    viewerNickname,
    activeEditingTarget,
    effectivePresenceView,
    deviceLabel,
    sessionLoggedInAt
  ]);

  useEffect(() => {
    const handleLeave = () => {
      removeActiveSessionFromFirestore(sessionId).catch(() => {});
    };
    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);
    return () => {
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
    };
  }, [sessionId]);

  // Persist Staff Accounts & guard active logged-in staff session
  useEffect(() => {
    try {
      localStorage.setItem('eng_staff_accounts', JSON.stringify(staffAccounts));
    } catch (e) {
      console.error(e);
    }
    if (activeStaff) {
      const matched = staffAccounts.find((s) => s.id === activeStaff.id);
      if (!matched || !matched.isActive) {
        // Wait for live Firestore staff list before invalidating a restored session
        if (!staffAccountsSyncedRef.current) return;
        setActiveStaff(null);
        try {
          localStorage.removeItem('eng_active_staff_session');
        } catch {
          // ignore
        }
        showToast('Akun staff Anda telah dinonaktifkan atau dihapus oleh Manager. Sesi kembali ke Viewer.', 'error');
      } else if (
        matched.pin !== activeStaff.pin ||
        matched.role !== activeStaff.role ||
        matched.name !== activeStaff.name
      ) {
        setActiveStaff(matched);
        try {
          localStorage.setItem(
            'eng_active_staff_session',
            JSON.stringify({
              id: matched.id,
              name: matched.name,
              role: matched.role,
              isActive: matched.isActive,
              loggedInAt: sessionLoggedInAt
            })
          );
        } catch {
          // ignore
        }
      }
    }
  }, [staffAccounts]);

  // Real-time KPI Listener (scoped to activeYear so switching years never resets projects listener)
  useEffect(() => {
    seedKPIsIfEmpty(activeYear, getBaseKPITemplate());
    const unsubKpis = subscribeToFirestoreKPIs(activeYear, (kpiMap) => {
      if (Object.keys(kpiMap).length > 0) {
        setAllYearsData((prev) => {
          const currentList = prev[activeYear] || getBaseKPITemplate();
          const updatedList = currentList.map((item) => {
            if (kpiMap[item.id]) {
              return {
                ...item,
                months: { ...item.months, ...kpiMap[item.id] }
              };
            }
            return item;
          });
          return { ...prev, [activeYear]: updatedList };
        });
      }
    });
    return () => {
      unsubKpis();
    };
  }, [activeYear]);

  // Clear initial cloud sync indicator automatically if offline, quota exceeded, or handshake stalls
  useEffect(() => {
    if (!isProjectsSyncing) return;
    const safetyTimer = window.setTimeout(() => {
      setIsProjectsSyncing(false);
    }, 12000);
    const unsubStatus = subscribeFirestoreStatus((status) => {
      if (status === 'offline' || status === 'quota_exceeded') {
        setIsProjectsSyncing(false);
      }
    });
    return () => {
      window.clearTimeout(safetyTimer);
      unsubStatus();
    };
  }, [isProjectsSyncing]);

  // Real-time Google Firebase Firestore Integration (persistent across KPI year switches)
  useEffect(() => {
    // 1. Seed database jika Firestore masih kosong pada instalasi awal
    seedFirestoreIfEmpty(INITIAL_PROJECTS);

    // 2. Real-time Project Listener dari Firestore (overlay pending offline IndexedDB mutations agar tidak tertimpa)
    const unsubProjects = subscribeToFirestoreProjects(
      async (firestoreProjects, meta) => {
        if (!meta?.fromCache) {
          hasReceivedServerProjectsRef.current = true;
          projectsHydratedRef.current = true;
          setIsProjectsSyncing(false);
        }
        if (firestoreProjects && firestoreProjects.length > 0) {
          const pending = await getAllPendingMutations();
          const merged = [...firestoreProjects];
          pending.forEach((mut) => {
            if (mut.type === 'project_save' && mut.payload?.project) {
              const p = mut.payload.project as EngineeringProject;
              const idx = merged.findIndex((x) => x.SPK === p.SPK);
              if (idx >= 0) merged[idx] = p;
              else merged.unshift(p);
            } else if (mut.type === 'checklist_update' && mut.payload?.spk) {
              const { spk, checklistKey, value, lastModifiedBy } = mut.payload;
              const idx = merged.findIndex((x) => x.SPK === spk);
              if (idx >= 0) {
                merged[idx] = {
                  ...merged[idx],
                  [checklistKey]: value,
                  ...(lastModifiedBy ? { lastModifiedBy } : {}),
                };
              }
            } else if (mut.type === 'project_delete' && mut.payload?.spk) {
              const idx = merged.findIndex((x) => x.SPK === mut.payload.spk);
              if (idx >= 0) merged.splice(idx, 1);
            }
          });
          // Also preserve any optimistic in-flight writes not yet confirmed by the server
          const now = Date.now();
          inFlightProjectSavesRef.current.forEach((entry, spkKey) => {
            if (now - entry.savedAt > 30000) {
              inFlightProjectSavesRef.current.delete(spkKey);
              return;
            }
            const idx = merged.findIndex((x) => x.SPK === entry.project.SPK);
            const serverConfirmed =
              !meta?.fromCache &&
              idx >= 0 &&
              merged[idx].lastModifiedAt === entry.project.lastModifiedAt;
            if (serverConfirmed) {
              inFlightProjectSavesRef.current.delete(spkKey);
              return;
            }
            if (idx >= 0) merged[idx] = entry.project;
            else merged.unshift(entry.project);
          });
          inFlightFieldUpdatesRef.current.forEach((entry, spkKey) => {
            if (now - entry.updatedAt > 20000) {
              inFlightFieldUpdatesRef.current.delete(spkKey);
              return;
            }
            const idx = merged.findIndex((x) => x.SPK === spkKey);
            if (idx >= 0) {
              const allMatch =
                !meta?.fromCache &&
                Object.entries(entry.fields).every(
                  ([k, v]) => (merged[idx] as Record<string, any>)[k] === v
                );
              if (allMatch) {
                inFlightFieldUpdatesRef.current.delete(spkKey);
                return;
              }
              merged[idx] = { ...merged[idx], ...entry.fields };
            }
          });
          setProjects(merged);
        }
      },
      () => {
        setIsProjectsSyncing(false);
      }
    );

    // 4. Real-time Review Cost Listener (seluruh project & bulan dinamis)
    let isCostMounted = true;
    let unsubCost: (() => void) | undefined;
    seedReviewCostIfEmpty(INITIAL_REVIEW_COST).finally(() => {
      if (!isCostMounted) return;
      unsubCost = subscribeToFirestoreReviewCost((items) => {
        if (items.length > 0) {
          setReviewCostList(items);
        } else if (localStorage.getItem('eng_review_cost_seeded') === 'true') {
          setReviewCostList([]);
        }
      });
    });

    // 5. Real-time Review Error Listener (seluruh project & bulan dinamis)
    let isErrorMounted = true;
    let unsubError: (() => void) | undefined;
    seedReviewErrorIfEmpty(INITIAL_REVIEW_ERROR).finally(() => {
      if (!isErrorMounted) return;
      unsubError = subscribeToFirestoreReviewError((items) => {
        if (items.length > 0) {
          setReviewErrorList(items);
        } else if (localStorage.getItem('eng_review_error_seeded') === 'true') {
          setReviewErrorList([]);
        }
      });
    });

    // 6. Real-time Serah Terima Standart Part Listener
    seedStandartPartsIfEmpty(INITIAL_STANDART_PART_HANDOVERS);
    const unsubStandartParts = subscribeToFirestoreStandartParts((items) => {
      if (items && items.length > 0) {
        setStandartPartList(items);
      }
    });

    // 7. Real-time Design Quality Feedback Listener
    let isFeedbackMounted = true;
    let unsubFeedback: (() => void) | undefined;
    seedDesignFeedbackIfEmpty(INITIAL_FEEDBACK).finally(() => {
      if (!isFeedbackMounted) return;
      unsubFeedback = subscribeToFirestoreDesignFeedback((items) => {
        if (items.length > 0) {
          setFeedbackList(items);
        } else if (localStorage.getItem('eng_design_feedback_seeded') === 'true') {
          setFeedbackList([]);
        }
      });
    });

    // 8. Real-time KPI Supervisor Approval Requests Listener
    const unsubApprovals = subscribeToFirestoreApprovals((items) => {
      if (items.length > 0 || localStorage.getItem('eng_kpi_approvals_synced') === 'true') {
        setApprovalRequests(items);
        try {
          localStorage.setItem('eng_kpi_approvals_synced', 'true');
        } catch (e) {
          console.error(e);
        }
      }
    });

    // 9. Real-time Monitoring Column Config Listener
    const unsubColumns = subscribeToFirestoreColumnConfig((cols) => {
      setMonitoringColumns(cols);
    });

    // 10. Real-time Delay Analysis Executive Summary & Action Plan Listener
    const unsubDelaySummaries = subscribeToFirestoreDelaySummaries((summaries) => {
      setDelaySummaries(summaries);
    });

    // 11. Real-time Role Access Permissions Config Listener
    const unsubRoleAccess = subscribeToFirestoreRoleAccess((cfg) => {
      setRoleAccessConfig(cfg);
    });

    // 12. Real-time Analisa 4M + 1E Workspace Listener
    const unsubAnalysis4m1e = subscribeToFirestoreAnalysis4M1E((ws) => {
      setAnalysis4m1eWorkspace(ws);
    });

    // 13. Real-time FMEA Risk Register Listener
    const unsubFmea = subscribeToFirestoreFmea((ws) => {
      setFmeaWorkspace(ws);
    });

    // 14. Real-time Executive Analytics (8D, SPC, Calibration) Listener
    const unsubExecutiveWorkspace = subscribeToFirestoreExecutiveWorkspace((ws) => {
      setExecutiveWorkspace(ws);
    });

    // 15. Real-time DFMA Workspace (Guidelines & Project Assessments) Listener
    const unsubDfmaWorkspace = subscribeToFirestoreDfmaWorkspace((ws) => {
      setDfmaWorkspace(ws);
    });

    // 16. Real-time Delegasi 4M + 1E Workspace Listener
    const unsubDelegation4m1e = subscribeToFirestoreDelegation4M1E((ws) => {
      setDelegation4m1eWorkspace(ws);
    });

    // 17. Real-time Catatan Fokus Kerja Harian Staff Listener
    const unsubStaffDailyFocus = subscribeToFirestoreStaffDailyFocus((ws) => {
      setStaffDailyFocusWorkspace(ws);
    });

    // 18. Real-time Ringkasan Meeting (Manager-only) Workspace Listener
    const unsubMeetingBrief = subscribeToFirestoreMeetingBriefWorkspace((ws) => {
      setMeetingBriefWorkspace(ws);
    });

    // 19. Real-time KPI Compliance Workspace Listener (KPI 6-9: 5R, HSE, Training, SOP)
    const unsubKpiCompliance = subscribeToFirestoreKpiCompliance((ws) => {
      setKpiComplianceWorkspace(ws);
    });

    return () => {
      isCostMounted = false;
      isErrorMounted = false;
      isFeedbackMounted = false;
      unsubProjects();
      if (unsubCost) unsubCost();
      if (unsubError) unsubError();
      unsubStandartParts();
      if (unsubFeedback) unsubFeedback();
      unsubApprovals();
      unsubColumns();
      unsubDelaySummaries();
      unsubRoleAccess();
      unsubAnalysis4m1e();
      unsubFmea();
      unsubExecutiveWorkspace();
      unsubDfmaWorkspace();
      unsubDelegation4m1e();
      unsubStaffDailyFocus();
      unsubMeetingBrief();
      unsubKpiCompliance();
    };
  }, []);

  // Persist projects to localStorage and IndexedDB as durable offline cache
  useEffect(() => {
    if (!projectsHydratedRef.current) return;
    try {
      localStorage.setItem('eng_projects', JSON.stringify(projects));
    } catch (e) {
      console.error(e);
    }
    cacheDataInIndexedDB('eng_projects', projects);
  }, [projects]);

  // Persist Serah Terima Standart Part to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('standart_part_handovers', JSON.stringify(standartPartList));
    } catch (e) {
      console.error(e);
    }
  }, [standartPartList]);

  // Persist Design Quality Feedback to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('eng_design_feedback', JSON.stringify(feedbackList));
    } catch (e) {
      console.error(e);
    }
  }, [feedbackList]);

  // Persist Review Cost & Review Error to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('eng_review_cost', JSON.stringify(reviewCostList));
    } catch (e) {
      console.error(e);
    }
  }, [reviewCostList]);

  useEffect(() => {
    try {
      localStorage.setItem('eng_review_error', JSON.stringify(reviewErrorList));
    } catch (e) {
      console.error(e);
    }
  }, [reviewErrorList]);

  useEffect(() => {
    try {
      localStorage.setItem('eng_kpi_approvals', JSON.stringify(approvalRequests));
    } catch (e) {
      console.error(e);
    }
  }, [approvalRequests]);

  useEffect(() => {
    try {
      localStorage.setItem('eng_kpi_audit_logs', JSON.stringify(auditLogs));
    } catch (e) {
      console.error(e);
    }
  }, [auditLogs]);

  // Enforce page/tab/chat access permissions based on role & Manager role-access configuration
  useEffect(() => {
    if (userRole !== 'Manager' && currentView === 'appsScript') {
      setCurrentView('monitoring');
      return;
    }

    if (!effectiveRolePermissions.teamChat && isChatOpen) {
      setIsChatOpen(false);
    }

    const isCurrentMonitoringAllowed =
      currentView === 'monitoring' &&
      ((monitoringSubTab === 'drawingProjects' && effectiveRolePermissions.monitoringSpk) ||
        (monitoringSubTab === 'spkSchedule' && effectiveRolePermissions.monitoringSpk) ||
        (monitoringSubTab === 'standartPartHandover' && effectiveRolePermissions.standartPart) ||
        (monitoringSubTab === 'delayAnalysis' &&
          effectiveRolePermissions.delayAnalysis &&
          !isReadOnlyRole(userRole)) ||
        (monitoringSubTab === 'delegation4m1e' && !isReadOnlyRole(userRole)) ||
        (monitoringSubTab === 'dfmaGuide' &&
          !isReadOnlyRole(userRole) &&
          (userRole === 'Manager' || effectiveRolePermissions.dfmaGuide)) ||
        (monitoringSubTab === 'analysis4m1e' && userRole === 'Manager') ||
        (monitoringSubTab === 'executiveAnalytics' && userRole === 'Manager') ||
        (monitoringSubTab === 'meetingBrief' && userRole === 'Manager') ||
        (monitoringSubTab === 'managerCommand' && userRole === 'Manager') ||
        (monitoringSubTab === 'staffMonitor' &&
          (userRole === 'Manager' ||
            (userRole === 'Supervisor' && effectiveRolePermissions.staffActivityMonitor))));

    const isCurrentAllowed =
      isCurrentMonitoringAllowed ||
      (currentView === 'barcodes' && effectiveRolePermissions.barcodes) ||
      (currentView === 'kpi' && effectiveRolePermissions.kpiDashboard) ||
      (currentView === 'appsScript' && userRole === 'Manager');

    if (!isCurrentAllowed) {
      if (effectiveRolePermissions.monitoringSpk) {
        setCurrentView('monitoring');
        setMonitoringSubTab('drawingProjects');
      } else if (effectiveRolePermissions.standartPart) {
        setCurrentView('monitoring');
        setMonitoringSubTab('standartPartHandover');
      } else if (effectiveRolePermissions.barcodes) {
        setCurrentView('barcodes');
      } else if (effectiveRolePermissions.kpiDashboard) {
        setCurrentView('kpi');
      }
    }
  }, [userRole, currentView, monitoringSubTab, effectiveRolePermissions, isChatOpen]);

  // Formatting timestamp & active staff actor helpers
  const formatNowTimestamp = (): string => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  const getActorLabel = (): string =>
    activeStaff
      ? `${activeStaff.name} (${activeStaff.role})`
      : guestMode === 'Tamu'
      ? 'Tamu (Read-Only)'
      : 'Viewer (Read-Only)';

  const appendAuditLog = (entry: {
    module: NonNullable<AuditLog['module']>;
    actionType: NonNullable<AuditLog['actionType']>;
    target?: string;
    activity: string;
    oldValue?: string;
    newValue: string;
    year?: string;
    month?: string;
    actorOverride?: string;
  }) => {
    const nowStr = formatNowTimestamp();
    const d = new Date();
    const monthKeys = Object.keys(MONTH_FULL_NAMES);
    const currentMonthName = MONTH_FULL_NAMES[monthKeys[d.getMonth()]] || '-';
    const newLog: AuditLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowStr,
      user: entry.actorOverride || getActorLabel(),
      staffId: activeStaff?.id,
      staffName: activeStaff?.name,
      staffRole: activeStaff?.role || guestMode,
      module: entry.module,
      actionType: entry.actionType,
      target: entry.target,
      activity: entry.activity,
      year: entry.year || String(d.getFullYear()),
      month: entry.month || currentMonthName,
      oldValue: entry.oldValue,
      newValue: entry.newValue
    };

    setAuditLogs((prev) => [newLog, ...prev].slice(0, 500));
    saveAuditLogToFirestore(newLog).catch((err) =>
      console.warn('Firestore audit log save error:', err)
    );
  };

  // Staff Login / Logout & Manager PIN Administration Handlers
  const handleStaffLogin = (staff: StaffAccount) => {
    const loggedInAt = new Date().toISOString();
    setActiveStaff(staff);
    setSessionLoggedInAt(loggedInAt);
    try {
      localStorage.setItem(
        'eng_active_staff_session',
        JSON.stringify({
          id: staff.id,
          name: staff.name,
          role: staff.role,
          isActive: staff.isActive,
          loggedInAt
        })
      );
    } catch {
      // ignore
    }
    showToast(`Login berhasil sebagai ${staff.name} (${staff.role}). Setiap perubahan tercatat atas nama Anda.`, 'success');
  };

  const handleLogoutToViewer = (targetGuestMode: 'Viewer' | 'Tamu' = 'Viewer') => {
    setActiveStaff(null);
    setGuestMode(targetGuestMode);
    try {
      localStorage.removeItem('eng_active_staff_session');
      sessionStorage.setItem('eng_guest_role_mode', targetGuestMode);
      localStorage.setItem('eng_guest_role_mode', targetGuestMode);
    } catch {
      // ignore
    }
    setSessionLoggedInAt(new Date().toISOString());
    showToast(
      targetGuestMode === 'Tamu'
        ? 'Akses beralih ke mode Tamu (Read-Only Terbatas).'
        : 'Akses dikunci ke mode Viewer (Read-Only).',
      'info'
    );
  };

  const handleSwitchGuestMode = (mode: 'Viewer' | 'Tamu') => {
    handleLogoutToViewer(mode);
  };

  const handleSaveRoleAccessConfig = (nextConfig: RoleAccessConfig) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat mengatur hak akses tampilan per role!', 'error');
      return;
    }
    const clean = normalizeRoleAccessConfig(nextConfig);
    const actor = getActorLabel();
    setRoleAccessConfig(clean);
    saveRoleAccessToFirestore(clean, actor).catch((err) =>
      console.warn('Firestore role access save error:', err)
    );
    appendAuditLog({
      module: 'Staff & PIN',
      actionType: 'update',
      target: 'Hak Akses Role Tampilan',
      activity: 'Manager memperbarui matriks hak akses tampilan per role (Tamu, Viewer, Staff)',
      newValue: 'Konfigurasi hak akses role diperbarui'
    });
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('Mode Offline: Matriks hak akses role disimpan lokal & antrean sinkronisasi.', 'info');
    } else {
      showToast('Matriks hak akses role berhasil disimpan & disinkronkan!', 'success');
    }
  };

  const handleAddStaffAccount = (name: string, role: Exclude<UserRole, 'Viewer'>, pin: string) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat menambahkan akun staff baru.', 'error');
      return;
    }
    const cleanName = name.trim();
    const cleanPin = pin.trim();
    if (cleanName.length < 2 || cleanPin.length < 4) {
      showToast('Nama staff minimal 2 karakter dan PIN minimal 4 karakter.', 'error');
      return;
    }
    if (staffAccounts.some((s) => s.pin.toLowerCase() === cleanPin.toLowerCase())) {
      showToast('PIN sudah digunakan oleh staff lain. Pilih PIN unik.', 'error');
      return;
    }
    const nowStr = formatNowTimestamp();
    const newStaff: StaffAccount = {
      id: `stf_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      role,
      pin: cleanPin,
      isActive: true,
      createdAt: nowStr,
      updatedAt: nowStr
    };
    setStaffAccounts((prev) => [...prev, newStaff]);
    saveStaffAccountToFirestore(newStaff).catch((err) =>
      console.warn('Firestore add staff error:', err)
    );
    appendAuditLog({
      module: 'Staff & PIN',
      actionType: 'pin',
      target: `${cleanName} (${role})`,
      activity: `Menambahkan akun staff baru "${cleanName}" (${role})`,
      newValue: 'Akun aktif & PIN pribadi dibuat'
    });
    showToast(`Akun staff ${cleanName} (${role}) berhasil dibuat dengan PIN ${cleanPin}!`, 'success');
  };

  const handleResetStaffPin = (staffId: string, newPin: string) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat membuat ulang PIN staff.', 'error');
      return;
    }
    const target = staffAccounts.find((s) => s.id === staffId);
    if (!target) return;
    const cleanPin = newPin.trim();
    if (cleanPin.length < 4) {
      showToast('PIN baru minimal 4 karakter.', 'error');
      return;
    }
    if (staffAccounts.some((s) => s.id !== staffId && s.pin.toLowerCase() === cleanPin.toLowerCase())) {
      showToast('PIN baru bentrok dengan PIN staff lain.', 'error');
      return;
    }
    const nowStr = formatNowTimestamp();
    const updated: StaffAccount = {
      ...target,
      pin: cleanPin,
      updatedAt: nowStr
    };
    setStaffAccounts((prev) => prev.map((s) => (s.id === staffId ? updated : s)));
    saveStaffAccountToFirestore(updated).catch((err) =>
      console.warn('Firestore reset PIN error:', err)
    );
    appendAuditLog({
      module: 'Staff & PIN',
      actionType: 'pin',
      target: `${target.name} (${target.role})`,
      activity: `Manager membuat ulang PIN pribadi untuk ${target.name}`,
      oldValue: 'PIN sebelumnya',
      newValue: 'PIN baru ditetapkan oleh Manager'
    });
    showToast(`PIN baru untuk ${target.name} berhasil disimpan (${cleanPin}).`, 'success');
  };

  const handleUpdateStaffRole = (staffId: string, newRole: Exclude<UserRole, 'Viewer'>) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat mengubah role akses staff.', 'error');
      return;
    }
    const target = staffAccounts.find((s) => s.id === staffId);
    if (!target || target.role === newRole) return;
    if (target.id === activeStaff?.id) {
      showToast('Tidak dapat mengubah role akun yang sedang digunakan login.', 'error');
      return;
    }
    const activeManagers = staffAccounts.filter((s) => s.role === 'Manager' && s.isActive);
    if (target.role === 'Manager' && target.isActive && newRole !== 'Manager' && activeManagers.length <= 1) {
      showToast('Minimal harus ada 1 akun Manager yang aktif.', 'error');
      return;
    }
    const nowStr = formatNowTimestamp();
    const updated: StaffAccount = {
      ...target,
      role: newRole,
      updatedAt: nowStr
    };
    setStaffAccounts((prev) => prev.map((s) => (s.id === staffId ? updated : s)));
    saveStaffAccountToFirestore(updated).catch((err) =>
      console.warn('Firestore update staff role error:', err)
    );
    appendAuditLog({
      module: 'Staff & PIN',
      actionType: 'update',
      target: `${target.name} (${newRole})`,
      activity: `Manager mengubah role akses ${target.name}`,
      oldValue: target.role,
      newValue: newRole
    });
    showToast(`Role ${target.name} berhasil diubah menjadi ${newRole}.`, 'success');
  };

  const handleToggleStaffActive = (staffId: string) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat mengubah status akun staff.', 'error');
      return;
    }
    const target = staffAccounts.find((s) => s.id === staffId);
    if (!target) return;
    if (target.id === activeStaff?.id) {
      showToast('Tidak dapat menonaktifkan akun Manager yang sedang digunakan.', 'error');
      return;
    }
    const activeManagers = staffAccounts.filter((s) => s.role === 'Manager' && s.isActive);
    if (target.role === 'Manager' && target.isActive && activeManagers.length <= 1) {
      showToast('Minimal harus ada 1 akun Manager yang aktif.', 'error');
      return;
    }
    const nowStr = formatNowTimestamp();
    const nextActive = !target.isActive;
    const updated: StaffAccount = {
      ...target,
      isActive: nextActive,
      updatedAt: nowStr
    };
    setStaffAccounts((prev) => prev.map((s) => (s.id === staffId ? updated : s)));
    saveStaffAccountToFirestore(updated).catch((err) =>
      console.warn('Firestore toggle staff error:', err)
    );
    appendAuditLog({
      module: 'Staff & PIN',
      actionType: 'update',
      target: `${target.name} (${target.role})`,
      activity: `${nextActive ? 'Mengaktifkan' : 'Menonaktifkan'} akun staff ${target.name}`,
      oldValue: target.isActive ? 'Aktif' : 'Nonaktif',
      newValue: nextActive ? 'Aktif' : 'Nonaktif'
    });
    showToast(`Akun ${target.name} sekarang ${nextActive ? 'Aktif' : 'Nonaktif'}.`, 'info');
  };

  const handleDeleteStaffAccount = (staffId: string) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat menghapus akun staff.', 'error');
      return;
    }
    const target = staffAccounts.find((s) => s.id === staffId);
    if (!target) return;
    if (target.id === activeStaff?.id) {
      showToast('Tidak dapat menghapus akun yang sedang login.', 'error');
      return;
    }
    const activeManagers = staffAccounts.filter((s) => s.role === 'Manager' && s.isActive);
    if (target.role === 'Manager' && target.isActive && activeManagers.length <= 1) {
      showToast('Minimal harus ada 1 akun Manager yang aktif.', 'error');
      return;
    }
    if (!window.confirm(`Hapus permanen akun staff "${target.name}" (${target.role})?`)) return;
    setStaffAccounts((prev) => prev.filter((s) => s.id !== staffId));
    deleteStaffAccountFromFirestore(staffId).catch((err) =>
      console.warn('Firestore delete staff error:', err)
    );
    appendAuditLog({
      module: 'Staff & PIN',
      actionType: 'delete',
      target: `${target.name} (${target.role})`,
      activity: `Menghapus akun staff "${target.name}"`,
      oldValue: `${target.name} (${target.role})`,
      newValue: 'Dihapus'
    });
    showToast(`Akun staff ${target.name} telah dihapus.`, 'info');
  };

  // Project CRUD operations (Synchronized with Google Firebase Firestore)
  const handleSaveProject = (formData: Partial<EngineeringProject>, isEdit: boolean) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} hanya bisa melihat dan tidak bisa mengedit data.`, 'error');
      return;
    }
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();

    const normalizedInputSpk = String(formData.SPK || '').trim();

    if (isEdit && editingProject) {
      const nextSpk = normalizedInputSpk || editingProject.SPK;
      const nextRequiredChecklists =
        userRole === 'Manager' && Array.isArray(formData.requiredChecklists)
          ? getProjectRequiredChecklists({ requiredChecklists: formData.requiredChecklists }, activeChecklistKeys)
          : editingProject.requiredChecklists;

      const nextPendingNotes =
        formData.pendingNotes !== undefined
          ? normalizePendingNotes(formData.pendingNotes)
          : normalizePendingNotes(editingProject.pendingNotes);

      const nextDelayCategory =
        formData.delayCategory !== undefined
          ? formData.delayCategory || ''
          : editingProject.delayCategory || '';

      const updatedProject: EngineeringProject = {
        ...editingProject,
        ...formData,
        SPK: nextSpk,
        delayCategory: nextDelayCategory,
        ...(nextRequiredChecklists !== undefined ? { requiredChecklists: nextRequiredChecklists } : {}),
        ...(nextPendingNotes.length > 0 || formData.pendingNotes !== undefined
          ? { pendingNotes: nextPendingNotes }
          : {}),
        lastModifiedBy: actor,
        lastModifiedAt: nowStr
      };
      hasUserMutatedProjectsRef.current = true;
      const editSavedAt = Date.now();
      inFlightProjectSavesRef.current.set(updatedProject.SPK, {
        project: updatedProject,
        savedAt: editSavedAt
      });
      setProjects((prev) =>
        prev.map((p) => (p.SPK === editingProject.SPK ? updatedProject : p))
      );
      const editPeriod = resolveProjectYearAndMonth(updatedProject, new Date().getFullYear());
      setLastSavedProjectSignal({
        spk: updatedProject.SPK,
        month: updatedProject.Bulan || getCurrentIndonesianMonthName(),
        year: String(editPeriod.year),
        status: updatedProject.Status,
        nonce: editSavedAt
      });
      if (nextSpk !== editingProject.SPK) {
        inFlightProjectSavesRef.current.delete(editingProject.SPK);
        deleteProjectFromFirestore(editingProject.SPK).catch(() => {});
      }
      saveProjectToFirestore(updatedProject)
        .then(() => {
          setTimeout(() => {
            const cur = inFlightProjectSavesRef.current.get(updatedProject.SPK);
            if (cur && cur.savedAt === editSavedAt) {
              inFlightProjectSavesRef.current.delete(updatedProject.SPK);
            }
          }, 2500);
        })
        .catch((err) => {
          console.warn('Firestore save error:', err);
          showToast(`Gagal menyimpan SPK ${updatedProject.SPK} ke cloud: ${err?.message || 'Coba lagi'}`, 'error');
        });

      // Detect modified fields for Audit Log
      const customFormCols = getCustomFormColumns(monitoringColumnsRef.current);
      const trackedFields: Array<{ key: string; label: string }> = [
        { key: 'Bulan', label: 'Bulan' },
        { key: 'Nomor PO', label: 'Nomor PO' },
        { key: 'Customer', label: 'Customer' },
        { key: 'Status', label: 'Status' },
        { key: 'Delivery Time', label: 'Delivery Time' },
        { key: 'Nama Project', label: 'Nama Project' },
        { key: 'PIC', label: 'PIC' },
        { key: 'Qty Drawing', label: 'Qty Drawing' },
        { key: 'Permintaan Drawing/Design', label: 'Permintaan Drawing/Design' },
        { key: 'Target Design', label: 'Target Design' },
        { key: 'Tanggal Penyelesaian', label: 'Tanggal Penyelesaian' },
        { key: 'Aktual Engineering', label: 'Aktual Engineering' },
        { key: 'delayCategory', label: 'Kategori Keterlambatan' },
        { key: 'keterangan', label: 'keterangan' },
        ...customFormCols.map((col) => ({ key: col.key, label: col.label }))
      ];
      const oldChanges: string[] = [];
      const newChanges: string[] = [];
      trackedFields.forEach(({ key, label }) => {
        const prevVal = String((editingProject as Record<string, any>)[key] ?? '');
        const nextVal = String((updatedProject as Record<string, any>)[key] ?? '');
        if (prevVal !== nextVal) {
          oldChanges.push(`${label}: ${prevVal || '-'}`);
          newChanges.push(`${label}: ${nextVal || '-'}`);
        }
      });

      const prevReqList = getProjectRequiredChecklists(editingProject, activeChecklistKeys);
      const nextReqList = getProjectRequiredChecklists(updatedProject, activeChecklistKeys);
      if (prevReqList.join(', ') !== nextReqList.join(', ')) {
        oldChanges.push(`Checklist Wajib: ${prevReqList.length} item`);
        newChanges.push(`Checklist Wajib: ${nextReqList.length} item`);
      }

      const prevPending = normalizePendingNotes(editingProject.pendingNotes);
      const nextPending = normalizePendingNotes(updatedProject.pendingNotes);
      if (JSON.stringify(prevPending) !== JSON.stringify(nextPending)) {
        const prevOpen = prevPending.filter((n) => n.status === 'open').length;
        const nextOpen = nextPending.filter((n) => n.status === 'open').length;
        oldChanges.push(`Catatan Pending: ${prevOpen} terbuka (${prevPending.length} total)`);
        newChanges.push(`Catatan Pending: ${nextOpen} terbuka (${nextPending.length} total)`);
      }

      appendAuditLog({
        module: 'Monitoring',
        actionType: 'update',
        target: updatedProject.SPK,
        activity: `Edit proyek ${updatedProject.SPK} (${updatedProject['Nama Project']})`,
        oldValue: oldChanges.length > 0 ? oldChanges.join(' | ') : undefined,
        newValue: newChanges.length > 0 ? newChanges.join(' | ') : 'Data disimpan ulang',
        month: updatedProject.Bulan
      });

      // If Supervisor modified requiredChecklists inside DataModal, submit Manager approval request
      if (userRole === 'Supervisor' && Array.isArray(formData.requiredChecklists)) {
        const proposedList = getProjectRequiredChecklists(
          { requiredChecklists: formData.requiredChecklists },
          activeChecklistKeys
        );
        if (proposedList.join(', ') !== prevReqList.join(', ')) {
          handleSubmitApprovalRequest({
            category: 'checklist_scope',
            categoryLabel: 'Pengaturan Checklist Wajib SPK',
            targetLabel: `${updatedProject.SPK} (${updatedProject['Nama Project']})`,
            summaryOld: `${prevReqList.length}/${activeChecklistKeys.length} item (${prevReqList.join(', ') || 'Tanpa Checklist'})`,
            summaryNew: `${proposedList.length}/${activeChecklistKeys.length} item (${proposedList.join(', ') || 'Tanpa Checklist'})`,
            payload: {
              projectSpk: updatedProject.SPK,
              month: updatedProject.Bulan,
              requiredChecklists: proposedList
            }
          });
        } else {
          showToast(`Data SPK ${updatedProject.SPK} berhasil diperbarui di Firebase.`);
        }
      } else {
        showToast(`Data SPK ${updatedProject.SPK} berhasil diperbarui di Firebase.`);
      }
    } else {
      const targetSpk =
        normalizedInputSpk ||
        (() => {
          const resolved = resolveProjectYearAndMonth(formData, new Date().getFullYear());
          const explicitMonth = getMonthNumberFromIndonesianName(formData.Bulan);
          return generateNextSequentialSpk(
            projectsRef.current,
            resolved.year,
            explicitMonth || resolved.month
          );
        })();
      const existingBySpk = projectsRef.current.find(
        (p) => String(p.SPK || '').trim().toLowerCase() === targetSpk.toLowerCase()
      );

      if (existingBySpk) {
        const mergedRequiredChecklists =
          userRole === 'Manager' && Array.isArray(formData.requiredChecklists)
            ? getProjectRequiredChecklists({ requiredChecklists: formData.requiredChecklists }, activeChecklistKeys)
            : existingBySpk.requiredChecklists;

        const mergedPendingNotes =
          formData.pendingNotes !== undefined
            ? normalizePendingNotes(formData.pendingNotes)
            : normalizePendingNotes(existingBySpk.pendingNotes);

        const mergedDelayCategory =
          formData.delayCategory !== undefined
            ? formData.delayCategory || ''
            : existingBySpk.delayCategory || '';

        const mergedProject: EngineeringProject = {
          ...existingBySpk,
          ...formData,
          SPK: existingBySpk.SPK,
          delayCategory: mergedDelayCategory,
          ...(mergedRequiredChecklists !== undefined ? { requiredChecklists: mergedRequiredChecklists } : {}),
          ...(mergedPendingNotes.length > 0 || formData.pendingNotes !== undefined
            ? { pendingNotes: mergedPendingNotes }
            : {}),
          lastModifiedBy: actor,
          lastModifiedAt: nowStr
        };

        hasUserMutatedProjectsRef.current = true;
        const mergeSavedAt = Date.now();
        inFlightProjectSavesRef.current.set(mergedProject.SPK, {
          project: mergedProject,
          savedAt: mergeSavedAt
        });
        setProjects((prev) =>
          prev.map((p) => (p.SPK === existingBySpk.SPK ? mergedProject : p))
        );
        const mergePeriod = resolveProjectYearAndMonth(mergedProject, new Date().getFullYear());
        setLastSavedProjectSignal({
          spk: mergedProject.SPK,
          month: mergedProject.Bulan || getCurrentIndonesianMonthName(),
          year: String(mergePeriod.year),
          status: mergedProject.Status,
          nonce: mergeSavedAt
        });
        saveProjectToFirestore(mergedProject)
          .then(() => {
            setTimeout(() => {
              const cur = inFlightProjectSavesRef.current.get(mergedProject.SPK);
              if (cur && cur.savedAt === mergeSavedAt) {
                inFlightProjectSavesRef.current.delete(mergedProject.SPK);
              }
            }, 2500);
          })
          .catch((err) => {
            console.warn('Firestore save error:', err);
            showToast(`Gagal menyimpan SPK ${mergedProject.SPK} ke cloud: ${err?.message || 'Coba lagi'}`, 'error');
          });
        appendAuditLog({
          module: 'Monitoring',
          actionType: 'update',
          target: mergedProject.SPK,
          activity: `Perbarui SPK lama ${mergedProject.SPK} (${mergedProject['Nama Project']})`,
          newValue: `${mergedProject.Customer} • PIC: ${mergedProject.PIC} • Qty: ${mergedProject['Qty Drawing']}`,
          month: mergedProject.Bulan
        });
        showToast(`SPK lama ${mergedProject.SPK} berhasil diperbarui tanpa duplikasi (checklist tetap terjaga).`);
        setIsDataModalOpen(false);
        setEditingProject(null);
        return;
      }

      const initialRequired =
        userRole === 'Manager' && Array.isArray(formData.requiredChecklists)
          ? getProjectRequiredChecklists({ requiredChecklists: formData.requiredChecklists }, activeChecklistKeys)
          : [...activeChecklistKeys];

      const customChecklistDefaults: Record<string, any> = {};
      activeChecklistKeys.forEach((key) => {
        customChecklistDefaults[key] = '';
      });
      getCustomFormColumns(monitoringColumnsRef.current).forEach((col) => {
        if (formData[col.key] !== undefined) {
          customChecklistDefaults[col.key] = formData[col.key];
        } else {
          customChecklistDefaults[col.key] = '';
        }
      });

      const newProject: EngineeringProject = {
        ...customChecklistDefaults,
        No: projects.length + 1,
        Bulan: formData.Bulan || getCurrentIndonesianMonthName(),
        SPK: targetSpk,
        'Nomor PO': formData['Nomor PO'] || `PO/${new Date().getFullYear()}/${String(projects.length + 1).padStart(3, '0')}`,
        Customer: formData.Customer || 'Klien Baru',
        Status: (formData.Status as any) || 'In Progress',
        'Delivery Time': formData['Delivery Time'] || getLocalIsoDateString(),
        'Nama Project': formData['Nama Project'] || 'Project Baru',
        PIC: formData.PIC || 'Engineer',
        'Qty Drawing': formData['Qty Drawing'] || 1,
        'Permintaan Drawing/Design': formData['Permintaan Drawing/Design'] || getLocalIsoDateString(),
        'Target Design': formData['Target Design'] || getLocalIsoDateString(),
        'Tanggal Penyelesaian': formData['Tanggal Penyelesaian'] || '',
        'Aktual Engineering': formData['Aktual Engineering'] || '',
        'File CAD Drive': formData['File CAD Drive'] || '',
        'Konsep 3D/2D': '',
        APPROVAL: '',
        '3D': '',
        '2D': '',
        'LIST STANDARD PART': '',
        'list material': '',
        IRD: '',
        Squence: '',
        animation: '',
        dokumentasi: '',
        'layout pengiriman': '',
        'drawing box pengiriman': '',
        simulation: '',
        penawaran: '',
        keterangan: formData.keterangan || '',
        delayCategory: formData.delayCategory || '',
        requiredChecklists: initialRequired,
        scheduleEnabled: Boolean(formData.scheduleEnabled),
        pendingNotes: normalizePendingNotes(formData.pendingNotes),
        lastModifiedBy: actor,
        lastModifiedAt: nowStr
      };

      hasUserMutatedProjectsRef.current = true;
      const newSavedAt = Date.now();
      inFlightProjectSavesRef.current.set(newProject.SPK, {
        project: newProject,
        savedAt: newSavedAt
      });
      setProjects((prev) => [newProject, ...prev]);
      const newPeriod = resolveProjectYearAndMonth(newProject, new Date().getFullYear());
      setLastSavedProjectSignal({
        spk: newProject.SPK,
        month: newProject.Bulan || getCurrentIndonesianMonthName(),
        year: String(newPeriod.year),
        status: newProject.Status,
        nonce: newSavedAt
      });
      saveProjectToFirestore(newProject)
        .then(() => {
          setTimeout(() => {
            const cur = inFlightProjectSavesRef.current.get(newProject.SPK);
            if (cur && cur.savedAt === newSavedAt) {
              inFlightProjectSavesRef.current.delete(newProject.SPK);
            }
          }, 2500);
        })
        .catch((err) => {
          console.warn('Firestore add error:', err);
          showToast(`Gagal menyimpan proyek ${newProject.SPK} ke cloud: ${err?.message || 'Coba lagi'}`, 'error');
        });
      appendAuditLog({
        module: 'Monitoring',
        actionType: 'create',
        target: newProject.SPK,
        activity: `Tambah proyek baru ${newProject.SPK} (${newProject['Nama Project']})`,
        newValue: `${newProject.Customer} • PIC: ${newProject.PIC} • Qty: ${newProject['Qty Drawing']} • Checklist: ${initialRequired.length}/${activeChecklistKeys.length}`,
        month: newProject.Bulan
      });

      if (userRole === 'Supervisor' && Array.isArray(formData.requiredChecklists)) {
        const proposedList = getProjectRequiredChecklists(
          { requiredChecklists: formData.requiredChecklists },
          activeChecklistKeys
        );
        if (proposedList.length !== activeChecklistKeys.length) {
          handleSubmitApprovalRequest({
            category: 'checklist_scope',
            categoryLabel: 'Pengaturan Checklist Wajib SPK',
            targetLabel: `${newProject.SPK} (${newProject['Nama Project']})`,
            summaryOld: `${activeChecklistKeys.length}/${activeChecklistKeys.length} item (Semua Checklist Default)`,
            summaryNew: `${proposedList.length}/${activeChecklistKeys.length} item (${proposedList.join(', ') || 'Tanpa Checklist'})`,
            payload: {
              projectSpk: newProject.SPK,
              month: newProject.Bulan,
              requiredChecklists: proposedList
            }
          });
        } else {
          showToast(`Data proyek SPK ${newProject.SPK} tersimpan ke Google Firebase Firestore!`);
        }
      } else {
        showToast(`Data proyek SPK ${newProject.SPK} tersimpan ke Google Firebase Firestore!`);
      }
    }

    setIsDataModalOpen(false);
    setEditingProject(null);
  };

  const handleDeleteProject = (spk: string) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang berhak menghapus data!', 'error');
      return;
    }
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (window.confirm(`Hapus permanen proyek ${spk}?`)) {
      setProjects((prev) => prev.filter((p) => p.SPK !== spk));
      deleteProjectFromFirestore(spk).catch((err) => console.warn('Firestore delete error:', err));
      appendAuditLog({
        module: 'Monitoring',
        actionType: 'delete',
        target: spk,
        activity: `Hapus permanen proyek ${spk}`,
        oldValue: targetProject
          ? `${targetProject['Nama Project']} (${targetProject.Customer})`
          : spk,
        newValue: 'Dihapus',
        month: targetProject?.Bulan
      });
      showToast(`Proyek ${spk} telah dihapus dari Firebase.`, 'info');
    }
  };

  const handleUpdateRequiredChecklists = (spk: string, requiredKeys: ChecklistKey[]) => {
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (!targetProject) return;

    const cleanKeys = getProjectRequiredChecklists(
      { requiredChecklists: requiredKeys },
      activeChecklistKeys
    );
    const oldKeys = getProjectRequiredChecklists(targetProject, activeChecklistKeys);

    if (userRole === 'Supervisor') {
      if (cleanKeys.join(', ') === oldKeys.join(', ')) {
        showToast('Tidak ada perubahan item checklist yang diajukan.', 'info');
        return;
      }
      handleSubmitApprovalRequest({
        category: 'checklist_scope',
        categoryLabel: 'Pengaturan Checklist Wajib SPK',
        targetLabel: `${spk} (${targetProject['Nama Project']})`,
        summaryOld: `${oldKeys.length}/${activeChecklistKeys.length} item (${oldKeys.join(', ') || 'Tanpa Checklist'})`,
        summaryNew: `${cleanKeys.length}/${activeChecklistKeys.length} item (${cleanKeys.join(', ') || 'Tanpa Checklist'})`,
        payload: {
          projectSpk: spk,
          month: targetProject.Bulan,
          requiredChecklists: cleanKeys
        }
      });
      return;
    }

    if (userRole !== 'Manager') {
      showToast('Hanya Manager atau Supervisor (dengan persetujuan Manager) yang dapat mengatur checklist wajib!', 'error');
      return;
    }

    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();

    const updatedProject: EngineeringProject = {
      ...targetProject,
      requiredChecklists: cleanKeys,
      lastModifiedBy: actor,
      lastModifiedAt: nowStr
    };

    setProjects((prev) => prev.map((p) => (p.SPK === spk ? updatedProject : p)));
    saveProjectToFirestore(updatedProject).catch((err) =>
      console.warn('Firestore checklist scope save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'checklist',
      target: spk,
      activity: `Atur checklist wajib proyek ${spk} (${targetProject['Nama Project']})`,
      oldValue: `${oldKeys.length}/${activeChecklistKeys.length} item wajib`,
      newValue: `${cleanKeys.length}/${activeChecklistKeys.length} item wajib (${cleanKeys.join(', ') || 'Tanpa checklist'})`,
      month: targetProject.Bulan
    });

    showToast(`Checklist wajib ${spk} diperbarui: ${cleanKeys.length} dari ${activeChecklistKeys.length} item aktif.`);
  };

  const handleUpdateChecklistSchedule = async (
    spk: string,
    rawSchedule: ChecklistScheduleMap,
    scheduleEnabled?: boolean
  ) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah jadwal SPK.`, 'error');
      return;
    }
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (!targetProject) return;

    const cleanSchedule = normalizeChecklistSchedule(rawSchedule, activeChecklistKeys);
    const nextEnabled =
      typeof scheduleEnabled === 'boolean'
        ? scheduleEnabled
        : Object.keys(cleanSchedule).length > 0;
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();

    const updatedProject: EngineeringProject = {
      ...targetProject,
      checklistSchedule: cleanSchedule,
      scheduleEnabled: nextEnabled,
      lastModifiedBy: actor,
      lastModifiedAt: nowStr
    };

    hasUserMutatedProjectsRef.current = true;
    inFlightProjectSavesRef.current.set(spk, {
      project: updatedProject,
      savedAt: Date.now()
    });
    setProjects((prev) => prev.map((p) => (p.SPK === spk ? updatedProject : p)));

    try {
      await updateChecklistScheduleInFirestore(
        spk,
        cleanSchedule as Record<string, { planStart: string; planEnd: string; note?: string }>,
        actor,
        nextEnabled
      );
      const count = Object.keys(cleanSchedule).length;
      appendAuditLog({
        module: 'Monitoring',
        actionType: 'update',
        target: spk,
        activity: `Perbarui jadwal checklist SPK ${spk} (${targetProject['Nama Project']})`,
        newValue: `${count} tahapan terjadwal · Schedule ${nextEnabled ? 'Aktif' : 'Nonaktif'}`,
        month: targetProject.Bulan
      });
      showToast(
        nextEnabled
          ? `Jadwal SPK ${spk} disimpan (${count} tahapan · tampil di Schedule SPK).`
          : `Jadwal SPK ${spk} disimpan (disembunyikan dari Schedule SPK).`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('Firestore schedule save error:', err);
      showToast(`Gagal menyimpan jadwal ${spk} ke cloud: ${msg}`, 'error');
    }
  };

  const handleBulkToggleScheduleEnabled = async (
    changes: Array<{ spk: string; scheduleEnabled: boolean }>
  ) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah daftar Schedule SPK.`, 'error');
      return;
    }
    if (!changes.length) return;
    const changeMap = new Map(changes.map((c) => [c.spk, Boolean(c.scheduleEnabled)]));
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const nowMs = Date.now();

    hasUserMutatedProjectsRef.current = true;
    setProjects((prev) =>
      prev.map((p) => {
        if (!changeMap.has(p.SPK)) return p;
        const updated: EngineeringProject = {
          ...p,
          scheduleEnabled: changeMap.get(p.SPK)!,
          lastModifiedBy: actor,
          lastModifiedAt: nowStr
        };
        inFlightProjectSavesRef.current.set(p.SPK, { project: updated, savedAt: nowMs });
        return updated;
      })
    );

    try {
      await updateScheduleEnabledBatchInFirestore(changes, actor);
      const added = changes.filter((c) => c.scheduleEnabled).length;
      const removed = changes.length - added;
      appendAuditLog({
        module: 'Monitoring',
        actionType: 'update',
        target: `${changes.length} SPK`,
        activity: 'Perbarui daftar SPK yang tampil di Schedule SPK',
        newValue: `${added} diaktifkan, ${removed} dinonaktifkan`,
        month: getCurrentIndonesianMonthName()
      });
      const parts: string[] = [];
      if (added > 0) parts.push(`+${added} masuk Schedule`);
      if (removed > 0) parts.push(`-${removed} dikeluarkan`);
      showToast(`Daftar Schedule SPK diperbarui (${parts.join(', ')}).`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('Firestore bulk schedule toggle error:', err);
      showToast(`Gagal memperbarui daftar Schedule SPK: ${msg}`, 'error');
    }
  };

  const handleUpdatePendingNotes = (spk: string, rawNotes: ProjectPendingNote[]) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah catatan pending.`, 'error');
      return;
    }
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (!targetProject) return;

    const cleanNotes = normalizePendingNotes(rawNotes);
    const oldNotes = normalizePendingNotes(targetProject.pendingNotes);
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();

    const updatedProject: EngineeringProject = {
      ...targetProject,
      pendingNotes: cleanNotes,
      lastModifiedBy: actor,
      lastModifiedAt: nowStr
    };

    setProjects((prev) => prev.map((p) => (p.SPK === spk ? updatedProject : p)));
    saveProjectToFirestore(updatedProject).catch((err) =>
      console.warn('Firestore pendingNotes save error:', err)
    );

    const oldOpen = oldNotes.filter((n) => n.status === 'open').length;
    const nextOpen = cleanNotes.filter((n) => n.status === 'open').length;

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: spk,
      activity: `Perbarui catatan pending proyek ${spk} (${targetProject['Nama Project']})`,
      oldValue: `${oldOpen} pending (${oldNotes.length} total)`,
      newValue: `${nextOpen} pending (${cleanNotes.length} total)`,
      month: targetProject.Bulan
    });

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast(`Mode Offline: Catatan pending ${spk} masuk antrean sinkronisasi.`, 'info');
    } else {
      showToast(`Catatan pending ${spk} disimpan (${nextOpen} terbuka).`);
    }
  };

  const handleUpdateDelayCause = (
    spk: string,
    delayCategory: DelayFishboneCategory | '',
    keterangan?: string,
    delayRca?: DelaySpkRca
  ) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah analisa keterlambatan.`, 'error');
      return;
    }
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (!targetProject) return;

    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const nextRca = delayRca
      ? {
          ...delayRca,
          updatedBy: actor,
          updatedAt: nowStr
        }
      : targetProject.delayRca;

    const updatedProject: EngineeringProject = {
      ...targetProject,
      delayCategory,
      ...(keterangan !== undefined ? { keterangan } : {}),
      ...(nextRca ? { delayRca: nextRca } : {}),
      lastModifiedBy: actor,
      lastModifiedAt: nowStr
    };

    setProjects((prev) => prev.map((p) => (p.SPK === spk ? updatedProject : p)));
    saveProjectToFirestore(updatedProject).catch((err) =>
      console.warn('Firestore delay cause save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: spk,
      activity: delayRca
        ? `Simpan analisa 5-Why, kesimpulan & CAPA SPK ${spk}`
        : `Perbarui analisa penyebab keterlambatan ${spk}`,
      oldValue: `${targetProject.delayCategory || 'Otomatis'} | ${targetProject.keterangan || '-'}`,
      newValue: `${delayCategory || 'Otomatis'} | ${updatedProject.keterangan || '-'}${
        nextRca?.actionStatus ? ` | CAPA: ${nextRca.actionStatus}` : ''
      }`,
      month: targetProject.Bulan
    });

    showToast(
      delayRca
        ? `Analisa 5-Why, kesimpulan & CAPA ${spk} berhasil disimpan.`
        : `Analisa penyebab ${spk} berhasil disimpan.`
    );
  };

  const handleSaveDelaySummary = (scopeKey: string, summary: DelayExecutiveSummary) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah kesimpulan & action plan.`, 'error');
      return;
    }
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const nextSummaries: Record<string, DelayExecutiveSummary> = {
      ...delaySummaries,
      [scopeKey]: {
        ...summary,
        updatedBy: actor,
        updatedAt: nowStr
      }
    };
    setDelaySummaries(nextSummaries);
    saveDelaySummariesToFirestore(nextSummaries, actor).catch((err) =>
      console.warn('Firestore delay summary save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: `Analisa Keterlambatan (${scopeKey})`,
      activity: `Perbarui kesimpulan & action plan analisa keterlambatan`,
      newValue: `${summary.actionItems.length} action plan | ${summary.customConclusion ? 'Kesimpulan kustom' : 'Otomatis'}`
    });

    showToast('Kesimpulan & Action Plan analisa keterlambatan disimpan.');
  };

  const handleSaveAnalysis4M1E = (
    nextWorkspace: Analysis4M1EWorkspace,
    activityMessage?: string
  ) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat melihat dan mengelola Analisa 4M + 1E.', 'error');
      return;
    }
    const actor = getActorLabel();
    const stampedWorkspace: Analysis4M1EWorkspace = {
      ...nextWorkspace,
      updatedBy: actor,
      updatedAt: new Date().toISOString()
    };
    setAnalysis4m1eWorkspace(stampedWorkspace);
    saveAnalysis4M1EToFirestore(stampedWorkspace, actor).catch((err) =>
      console.warn('Firestore 4M+1E save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: 'Analisa 4M + 1E (Manager)',
      activity: activityMessage || 'Perbarui data Analisa 4M + 1E',
      newValue: `${stampedWorkspace.cases.length} kasus 4M+1E`
    });
  };

  const handleSaveFmeaWorkspace = (
    nextWorkspace: FmeaWorkspace,
    activityMessage?: string
  ) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat melihat dan mengelola Register FMEA.', 'error');
      return;
    }
    const actor = getActorLabel();
    const stampedWorkspace: FmeaWorkspace = {
      ...nextWorkspace,
      updatedBy: actor,
      updatedAt: new Date().toISOString()
    };
    setFmeaWorkspace(stampedWorkspace);
    saveFmeaToFirestore(stampedWorkspace, actor).catch((err) =>
      console.warn('Firestore FMEA save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: 'Analisa Eksekutif / FMEA (Manager)',
      activity: activityMessage || 'Perbarui data Register FMEA',
      newValue: `${stampedWorkspace.items.length} item FMEA`
    });
  };

  const handleSaveExecutiveWorkspace = (
    nextWorkspace: ExecutiveAnalyticsWorkspace,
    activityMessage?: string
  ) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat melihat dan mengelola RCA 8D, Six Sigma SPC & Kalibrasi.', 'error');
      return;
    }
    const actor = getActorLabel();
    const stampedWorkspace: ExecutiveAnalyticsWorkspace = {
      ...nextWorkspace,
      updatedBy: actor,
      updatedAt: new Date().toISOString()
    };
    setExecutiveWorkspace(stampedWorkspace);
    saveExecutiveWorkspaceToFirestore(stampedWorkspace, actor).catch((err) =>
      console.warn('Firestore Executive Workspace save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: 'Analisa Eksekutif / 8D & SPC (Manager)',
      activity: activityMessage || 'Perbarui data RCA 8D / Six Sigma SPC',
      newValue: `8D: ${stampedWorkspace.eightDReports.length}, SPC: ${stampedWorkspace.spcDatasets.length}`
    });
  };

  const handleSaveDfmaWorkspace = (
    nextWorkspace: DfmaWorkspace,
    activityMessage?: string
  ) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat membuat, mengedit, atau menyetujui analisa DFMA.', 'error');
      return;
    }
    const actor = getActorLabel();
    const stampedWorkspace: DfmaWorkspace = {
      ...nextWorkspace,
      updatedBy: actor,
      updatedAt: new Date().toISOString()
    };
    setDfmaWorkspace(stampedWorkspace);
    saveDfmaWorkspaceToFirestore(stampedWorkspace, actor).catch((err) =>
      console.warn('Firestore DFMA Workspace save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: 'DFMA & Panduan Desain (Manager)',
      activity: activityMessage || 'Perbarui data DFMA & Design Guidelines',
      newValue: `${stampedWorkspace.assessments.length} analisa, ${stampedWorkspace.guidelines.length} panduan`
    });
  };

  const handleSaveDelegation4M1E = (
    nextWorkspace: Delegation4M1EWorkspace,
    activityMessage?: string
  ) => {
    if (isReadOnlyRole(userRole)) {
      showToast('Akses Dibatasi: Tamu/Viewer tidak dapat mengubah tugas Delegasi 4M+1E.', 'error');
      return;
    }

    const actor = getActorLabel();
    const nowIso = new Date().toISOString();
    let validatedTasks = nextWorkspace.tasks || [];

    // Enforce field-level authority when non-Manager saves
    if (userRole !== 'Manager') {
      validatedTasks = delegation4m1eWorkspace.tasks.map((prevTask) => {
        const incoming = validatedTasks.find((t) => t.id === prevTask.id);
        if (!incoming) return prevTask;

        const isOwn = isDelegationAssignedToUser(prevTask, activeStaff);
        const allowSupervisorNote = userRole === 'Supervisor';
        if (!isOwn && !allowSupervisorNote) return prevTask;

        const safeStatus =
          isOwn &&
          (incoming.status === 'open' ||
            incoming.status === 'in_progress' ||
            incoming.status === 'pending_verification') &&
          prevTask.status !== 'closed'
            ? incoming.status
            : prevTask.status;

        return normalizeDelegationTask({
          ...prevTask,
          status: safeStatus,
          progressPct: isOwn && prevTask.status !== 'closed' ? incoming.progressPct : prevTask.progressPct,
          executionNote: isOwn ? incoming.executionNote : prevTask.executionNote,
          supervisorNote: allowSupervisorNote ? incoming.supervisorNote : prevTask.supervisorNote,
          submittedAt: isOwn ? incoming.submittedAt : prevTask.submittedAt,
          updatedBy: actor,
          updatedAt: nowIso
        });
      });
    }

    const stampedWorkspace: Delegation4M1EWorkspace = {
      tasks: validatedTasks,
      updatedBy: actor,
      updatedAt: nowIso
    };
    setDelegation4m1eWorkspace(stampedWorkspace);
    saveDelegation4M1EToFirestore(stampedWorkspace, actor).catch((err) =>
      console.warn('Firestore Delegation 4M+1E save error:', err)
    );

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: 'Delegasi 4M + 1E',
      activity: activityMessage || 'Perbarui tugas Delegasi 4M + 1E',
      newValue: `${stampedWorkspace.tasks.length} tugas delegasi`
    });
  };

  const handleSaveStaffDailyFocusNote = async (note: StaffDailyFocusNote) => {
    if (isReadOnlyRole(userRole) || !activeStaff) {
      showToast('Hanya staff aktif yang dapat mengisi catatan fokus kerja harian.', 'error');
      return;
    }

    const actor = getActorLabel();
    const nowIso = new Date().toISOString();
    const existingNotes = staffDailyFocusWorkspace.notes || [];
    const existingMatch = existingNotes.find((n) => n.id === note.id);

    const stampedNote: StaffDailyFocusNote = {
      ...note,
      id:
        note.id ||
        `${activeStaff.id || activeStaff.name}_${note.date}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 6)}`,
      // Keep original creator metadata when editing an existing note
      staffId: existingMatch ? existingMatch.staffId : activeStaff.id,
      staffName: existingMatch ? existingMatch.staffName : activeStaff.name,
      staffRole: existingMatch ? existingMatch.staffRole : activeStaff.role,
      createdAt: existingMatch?.createdAt || note.createdAt || nowIso,
      updatedAt: nowIso
    };

    const nextNotes = existingMatch
      ? existingNotes.map((n) => (n.id === stampedNote.id ? stampedNote : n))
      : [stampedNote, ...existingNotes];

    const nextWorkspace: StaffDailyFocusWorkspace = {
      notes: nextNotes,
      updatedBy: actor,
      updatedAt: nowIso
    };

    setStaffDailyFocusWorkspace(nextWorkspace);
    await saveStaffDailyFocusToFirestore(nextWorkspace, actor);

    const collabText =
      stampedNote.collaborators && stampedNote.collaborators.length > 0
        ? ` | Tim: ${stampedNote.collaborators.map((c) => c.staffName).join(', ')}`
        : '';

    appendAuditLog({
      module: 'Monitoring',
      actionType: existingMatch ? 'update' : 'create',
      target: 'Fokus Kerja Harian Staff',
      activity: `${existingMatch ? 'Ubah' : 'Tambah'} fokus harian (${stampedNote.date})`,
      newValue: `${stampedNote.focusTitle}${stampedNote.relatedSpk ? ` [${stampedNote.relatedSpk}]` : ''}${collabText}`
    });
    showToast(
      `Catatan fokus kerja (${stampedNote.date}) berhasil ${existingMatch ? 'diperbarui' : 'ditambahkan'}.`,
      'success'
    );
  };

  const handleDeleteStaffDailyFocusNote = async (noteId: string) => {
    if (isReadOnlyRole(userRole) || !activeStaff) {
      showToast('Hanya staff aktif yang dapat menghapus catatan fokus kerja.', 'error');
      return;
    }
    const existingNotes = staffDailyFocusWorkspace.notes || [];
    const target = existingNotes.find((n) => n.id === noteId);
    if (!target) return;

    const isOwner =
      (activeStaff.id && target.staffId === activeStaff.id) ||
      target.staffName.trim().toLowerCase() === activeStaff.name.trim().toLowerCase();
    const isBoss = userRole === 'Manager' || userRole === 'Supervisor';
    if (!isOwner && !isBoss) {
      showToast('Anda hanya dapat menghapus catatan milik sendiri.', 'error');
      return;
    }

    const actor = getActorLabel();
    const nowIso = new Date().toISOString();
    const nextWorkspace: StaffDailyFocusWorkspace = {
      notes: existingNotes.filter((n) => n.id !== noteId),
      updatedBy: actor,
      updatedAt: nowIso
    };

    setStaffDailyFocusWorkspace(nextWorkspace);
    await saveStaffDailyFocusToFirestore(nextWorkspace, actor);

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'delete',
      target: `Fokus Harian (${target.staffName} · ${target.date})`,
      activity: 'Hapus catatan fokus kerja harian',
      oldValue: target.focusTitle,
      newValue: '(Dihapus)'
    });
    showToast(`Catatan fokus kerja (${target.date}) dihapus.`, 'success');
  };

  const handleSaveStaffDailyFocusFeedback = async (
    noteId: string,
    patch: { supervisorReply?: string; blockerResolved?: boolean }
  ) => {
    if (userRole !== 'Manager' && userRole !== 'Supervisor') {
      showToast('Hanya Supervisor atau Manager yang dapat memberi feedback catatan fokus.', 'error');
      return;
    }
    const existingNotes = staffDailyFocusWorkspace.notes || [];
    const target = existingNotes.find((n) => n.id === noteId);
    if (!target) return;

    const actor = getActorLabel();
    const nowIso = new Date().toISOString();
    const updatedNote: StaffDailyFocusNote = {
      ...target,
      ...(patch.supervisorReply !== undefined
        ? {
            supervisorReply: patch.supervisorReply.trim(),
            supervisorReplyBy: actor,
            supervisorReplyAt: nowIso
          }
        : {}),
      ...(patch.blockerResolved !== undefined
        ? {
            blockerResolved: Boolean(patch.blockerResolved),
            blockerResolvedBy: patch.blockerResolved ? actor : '',
            blockerResolvedAt: patch.blockerResolved ? nowIso : ''
          }
        : {}),
      updatedAt: nowIso
    };

    const nextWorkspace: StaffDailyFocusWorkspace = {
      notes: existingNotes.map((n) => (n.id === noteId ? updatedNote : n)),
      updatedBy: actor,
      updatedAt: nowIso
    };

    setStaffDailyFocusWorkspace(nextWorkspace);
    await saveStaffDailyFocusToFirestore(nextWorkspace, actor);

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: `Fokus Harian (${target.staffName} · ${target.date})`,
      activity:
        patch.supervisorReply !== undefined
          ? 'Tanggapan atasan pada catatan fokus harian'
          : patch.blockerResolved
          ? 'Tandai kendala fokus harian selesai'
          : 'Buka kembali kendala fokus harian',
      newValue:
        patch.supervisorReply !== undefined
          ? patch.supervisorReply || '(Feedback dihapus)'
          : patch.blockerResolved
          ? 'Kendala Selesai'
          : 'Ada Kendala'
    });
    showToast(
      patch.supervisorReply !== undefined
        ? `Feedback untuk ${target.staffName} (${target.date}) tersimpan.`
        : patch.blockerResolved
        ? `Kendala ${target.staffName} ditandai selesai.`
        : `Kendala ${target.staffName} dibuka kembali.`,
      'success'
    );
  };

  const handleSaveMeetingBriefWorkspace = (next: MeetingBriefWorkspace, activityMessage?: string) => {
    if (userRole !== 'Manager') {
      showToast('Akses ditolak: Ringkasan Meeting khusus Manager.', 'error');
      return;
    }
    const actor = getActorLabel();
    const nowIso = new Date().toISOString();
    const stamped: MeetingBriefWorkspace = {
      records: Array.isArray(next.records) ? next.records : [],
      updatedBy: actor,
      updatedAt: nowIso
    };
    setMeetingBriefWorkspace(stamped);
    saveMeetingBriefWorkspaceToFirestore(stamped, actor).catch((err) =>
      console.warn('Firestore Meeting Brief save error:', err)
    );
    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: 'Ringkasan Meeting (Manager)',
      activity: activityMessage || 'Perbarui arsip Ringkasan Meeting',
      newValue: `${stamped.records.length} arsip meeting`
    });
  };

  const handleSaveKpiComplianceWorkspace = (next: KpiComplianceWorkspace, activityMessage?: string) => {
    if (isReadOnlyRole(userRole)) {
      showToast('Akses ditolak: akun Viewer hanya dapat melihat data.', 'error');
      return;
    }
    const actor = getActorLabel();
    const nowIso = new Date().toISOString();
    const stamped: KpiComplianceWorkspace = {
      ...next,
      updatedBy: actor,
      updatedAt: nowIso
    };
    setKpiComplianceWorkspace(stamped);
    saveKpiComplianceToFirestore(stamped, actor).catch((err) =>
      console.warn('Firestore KPI Compliance save error:', err)
    );
    appendAuditLog({
      module: 'KPI',
      actionType: 'update',
      target: 'KPI Compliance (5R/HSE/Training/SOP)',
      activity: activityMessage || 'Perbarui data kepatuhan KPI 6–9',
      newValue: `${stamped.audit5r.length} 5R, ${stamped.hseBriefings.length} briefing, ${stamped.trainings.length} training, ${stamped.sopAudits.length} SOP`
    });
    showToast(activityMessage || 'Data KPI Kepatuhan tersimpan & otomatis tersinkronisasi ke Matriks Resmi.', 'success');
  };

  const handleMigrateSpks = async (
    pairs: Array<{ oldSpk: string; newSpk: string }>
  ): Promise<SpkMigrationExecutionResult> => {
    if (userRole !== 'Manager') {
      throw new Error('Akses ditolak: Migrasi format SPK hanya dapat dilakukan oleh Manager.');
    }
    const renameMap = buildSpkRenameMap(pairs);
    if (renameMap.size === 0) {
      throw new Error('Tidak ada perubahan nomor SPK yang perlu dimigrasi.');
    }

    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const nowIso = new Date().toISOString();

    const currentProjects = projectsRef.current;
    const renamesForFirestore: Array<{ oldSpk: string; project: EngineeringProject }> = [];
    const nextProjects = currentProjects.map((proj) => {
      const oldSpk = String(proj.SPK || '').trim();
      const targetSpk = renameMap.get(oldSpk.toLowerCase());
      if (!targetSpk || targetSpk === oldSpk) return proj;
      const legacySpks = buildMergedLegacySpks(proj.legacySpks, oldSpk, targetSpk);
      const updatedProj: EngineeringProject = {
        ...proj,
        SPK: targetSpk,
        ...(legacySpks.length > 0 ? { legacySpks } : {}),
        lastModifiedBy: actor,
        lastModifiedAt: nowStr
      };
      renamesForFirestore.push({ oldSpk, project: updatedProj });
      return updatedProj;
    });

    if (renamesForFirestore.length === 0) {
      throw new Error('Tidak ada proyek aktif yang cocok dengan daftar migrasi.');
    }

    // Prepare cross-module reference updates
    const spResult = remapStandartPartList(standartPartList, renameMap);
    const appResult = remapApprovalRequests(approvalRequests, renameMap);
    const a4mResult = remapAnalysis4M1EWorkspace(analysis4m1eWorkspace, renameMap);
    const delResult = remapDelegation4M1EWorkspace(delegation4m1eWorkspace, renameMap);
    const fmeaResult = remapFmeaWorkspace(fmeaWorkspace, renameMap);
    const execResult = remapExecutiveWorkspace(executiveWorkspace, renameMap);
    const dfmaResult = remapDfmaWorkspace(dfmaWorkspace, renameMap);
    const focusResult = remapStaffDailyFocusWorkspace(staffDailyFocusWorkspace, renameMap);
    const briefResult = remapMeetingBriefWorkspace(meetingBriefWorkspace, renameMap);
    const chatResult = remapTeamChatMessages(chatMessages, renameMap);
    const auditResult = remapAuditLogs(auditLogs, renameMap);

    // Mark newly created migrated chat message IDs as seen BEFORE writing so no false unread alerts trigger
    chatResult.changedPairs.forEach(({ message }) => {
      seenChatIdsRef.current.add(message.id);
    });

    // Commit copy-before-delete project docs + changed Standart Part + Approval + Team Chat + Audit Logs FIRST
    const fsRes = await migrateProjectSpksInFirestore({
      renames: renamesForFirestore,
      changedStandartParts: spResult.changedItems,
      changedApprovals: appResult.changedItems,
      changedChatMessages: chatResult.changedPairs,
      changedAuditLogs: auditResult.changedItems
    });

    // Update local React state & changed workspace docs
    setProjects(nextProjects);
    projectsRef.current = nextProjects;

    if (spResult.changedItems.length > 0) {
      setStandartPartList(spResult.next);
    }
    if (appResult.changedItems.length > 0) {
      setApprovalRequests(appResult.next);
    }
    if (chatResult.changedPairs.length > 0) {
      setChatMessages(chatResult.next);
    }
    if (auditResult.changedItems.length > 0) {
      setAuditLogs(auditResult.next);
    }

    const wsSaves: Promise<void>[] = [];
    if (a4mResult.changedCount > 0) {
      const next = { ...a4mResult.next, updatedBy: actor, updatedAt: nowIso };
      setAnalysis4m1eWorkspace(next);
      wsSaves.push(saveAnalysis4M1EToFirestore(next, actor));
    }
    if (delResult.changedCount > 0) {
      const next = { ...delResult.next, updatedBy: actor, updatedAt: nowIso };
      setDelegation4m1eWorkspace(next);
      wsSaves.push(saveDelegation4M1EToFirestore(next, actor));
    }
    if (fmeaResult.changedCount > 0) {
      const next = { ...fmeaResult.next, updatedBy: actor, updatedAt: nowIso };
      setFmeaWorkspace(next);
      wsSaves.push(saveFmeaToFirestore(next, actor));
    }
    if (execResult.changedCount > 0) {
      const next = { ...execResult.next, updatedBy: actor, updatedAt: nowIso };
      setExecutiveWorkspace(next);
      wsSaves.push(saveExecutiveWorkspaceToFirestore(next, actor));
    }
    if (dfmaResult.changedCount > 0) {
      const next = { ...dfmaResult.next, updatedBy: actor, updatedAt: nowIso };
      setDfmaWorkspace(next);
      wsSaves.push(saveDfmaWorkspaceToFirestore(next, actor));
    }
    if (focusResult.changedCount > 0) {
      const next = { ...focusResult.next, updatedBy: actor, updatedAt: nowIso };
      setStaffDailyFocusWorkspace(next);
      wsSaves.push(saveStaffDailyFocusToFirestore(next, actor));
    }
    if (briefResult.changedCount > 0) {
      const next = { ...briefResult.next, updatedBy: actor, updatedAt: nowIso };
      setMeetingBriefWorkspace(next);
      wsSaves.push(saveMeetingBriefWorkspaceToFirestore(next, actor));
    }

    if (wsSaves.length > 0) {
      await Promise.allSettled(wsSaves);
    }

    const updatedRefsTotal =
      fsRes.updatedStandartParts +
      fsRes.updatedApprovals +
      fsRes.updatedChatMessages +
      fsRes.updatedAuditLogs +
      a4mResult.changedCount +
      delResult.changedCount +
      fmeaResult.changedCount +
      execResult.changedCount +
      dfmaResult.changedCount +
      focusResult.changedCount +
      briefResult.changedCount;

    const samplePairs = renamesForFirestore
      .slice(0, 5)
      .map((r) => `${r.oldSpk}→${r.project.SPK}`)
      .join(', ');

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: `Migrasi Format SPK (${fsRes.copiedCount} SPK)`,
      activity: `Migrasi massal SPK + alias QR, Team Chat (${fsRes.updatedChatMessages}), Audit Log (${fsRes.updatedAuditLogs}), & referensi modul (${updatedRefsTotal})`,
      oldValue: renamesForFirestore.slice(0, 5).map((r) => r.oldSpk).join(', '),
      newValue: `${samplePairs}${renamesForFirestore.length > 5 ? ` (+${renamesForFirestore.length - 5} lainnya)` : ''}`
    });

    showToast(
      `Migrasi selesai: ${fsRes.copiedCount} SPK + alias QR, ${fsRes.updatedChatMessages} chat, ${fsRes.updatedAuditLogs} log & referensi modul diperbarui.`,
      'success'
    );

    return {
      migratedCount: fsRes.copiedCount,
      updatedRefsTotal,
      standartPartCount: fsRes.updatedStandartParts,
      approvalsCount: fsRes.updatedApprovals,
      chatMessagesCount: fsRes.updatedChatMessages,
      auditLogsCount: fsRes.updatedAuditLogs
    };
  };

  const handleChecklistToggle = (spk: string, key: ChecklistKey, isChecked: boolean) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah status checklist.`, 'error');
      return;
    }
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (targetProject && !getProjectRequiredChecklists(targetProject, activeChecklistKeys).includes(key)) {
      showToast(`Item "${key}" ditandai N/A (tidak diwajibkan oleh Manager untuk ${spk}).`, 'error');
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const val = isChecked ? today : '';
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const oldVal = targetProject ? targetProject[key] || '' : '';

    hasUserMutatedProjectsRef.current = true;
    const prevToggleEntry = inFlightFieldUpdatesRef.current.get(spk);
    inFlightFieldUpdatesRef.current.set(spk, {
      fields: { ...(prevToggleEntry?.fields || {}), [key]: val },
      updatedAt: Date.now()
    });
    setProjects((prev) =>
      prev.map((p) => {
        if (p.SPK === spk) {
          return {
            ...p,
            [key]: val,
            lastModifiedBy: actor,
            lastModifiedAt: nowStr
          };
        }
        return p;
      })
    );
    updateChecklistInFirestore(spk, key, val, actor).catch((err) => {
      console.warn('Firestore checklist error:', err);
      showToast(`Gagal menyimpan checklist "${key}" (${spk}): ${err?.message || 'Coba lagi'}`, 'error');
    });
    appendAuditLog({
      module: 'Monitoring',
      actionType: 'checklist',
      target: spk,
      activity: `Ubah checklist "${key}" pada ${spk}`,
      oldValue: oldVal || 'Belum dicentang',
      newValue: val || 'Dibatalkan',
      month: targetProject?.Bulan
    });
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast(`Mode Offline: Checklist "${key}" (${spk}) masuk antrean IndexedDB & akan otomatis dikirim saat online.`, 'info');
    } else {
      showToast(`Checklist "${key}" pada ${spk} tersimpan ke Firebase.`);
    }
  };

  const handleChecklistDateChange = (spk: string, key: ChecklistKey, date: string) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah tanggal checklist.`, 'error');
      return;
    }
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (targetProject && !getProjectRequiredChecklists(targetProject, activeChecklistKeys).includes(key)) {
      showToast(`Item "${key}" ditandai N/A (tidak diwajibkan oleh Manager untuk ${spk}).`, 'error');
      return;
    }
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const oldVal = targetProject ? targetProject[key] || '' : '';

    hasUserMutatedProjectsRef.current = true;
    const prevDateEntry = inFlightFieldUpdatesRef.current.get(spk);
    inFlightFieldUpdatesRef.current.set(spk, {
      fields: { ...(prevDateEntry?.fields || {}), [key]: date },
      updatedAt: Date.now()
    });
    setProjects((prev) =>
      prev.map((p) => {
        if (p.SPK === spk) {
          return {
            ...p,
            [key]: date,
            lastModifiedBy: actor,
            lastModifiedAt: nowStr
          };
        }
        return p;
      })
    );
    updateChecklistInFirestore(spk, key, date, actor).catch((err) => {
      console.warn('Firestore date error:', err);
      showToast(`Gagal menyimpan tanggal "${key}" (${spk}): ${err?.message || 'Coba lagi'}`, 'error');
    });
    appendAuditLog({
      module: 'Monitoring',
      actionType: 'checklist',
      target: spk,
      activity: `Ubah tanggal checklist "${key}" pada ${spk}`,
      oldValue: oldVal || 'Kosong',
      newValue: date || 'Dikosongkan',
      month: targetProject?.Bulan
    });
  };

  const handleCustomFieldChange = (spk: string, key: string, label: string, value: string | number) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah data kolom tabel.`, 'error');
      return;
    }
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const oldVal = targetProject ? String((targetProject as Record<string, any>)[key] ?? '') : '';

    hasUserMutatedProjectsRef.current = true;
    const prevCustomEntry = inFlightFieldUpdatesRef.current.get(spk);
    inFlightFieldUpdatesRef.current.set(spk, {
      fields: { ...(prevCustomEntry?.fields || {}), [key]: value },
      updatedAt: Date.now()
    });
    setProjects((prev) =>
      prev.map((p) => {
        if (p.SPK === spk) {
          return {
            ...p,
            [key]: value,
            lastModifiedBy: actor,
            lastModifiedAt: nowStr
          };
        }
        return p;
      })
    );

    updateChecklistInFirestore(spk, key, value, actor).catch((err) => {
      console.warn('Firestore custom field update error:', err);
      showToast(`Gagal menyimpan kolom "${label}" (${spk}): ${err?.message || 'Coba lagi'}`, 'error');
    });
    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: spk,
      activity: `Ubah kolom "${label}" pada ${spk}`,
      oldValue: oldVal || 'Kosong',
      newValue: String(value ?? '') || 'Dikosongkan',
      month: targetProject?.Bulan
    });
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast(`Mode Offline: Kolom "${label}" (${spk}) masuk antrean sinkronisasi.`, 'info');
    } else {
      showToast(`Kolom "${label}" pada ${spk} tersimpan.`);
    }
  };

  const handleSaveMonitoringColumns = (
    nextColumns: MonitoringColumnConfig[],
    options?: { applyNewChecklistKeysToExisting?: string[] }
  ) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat menambah, menghapus, atau mengubah struktur kolom tabel!', 'error');
      return;
    }

    const prevColumns = monitoringColumnsRef.current;
    const cleanColumns = normalizeMonitoringColumns(nextColumns);
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();

    const prevIds = new Set(prevColumns.map((c) => c.id));
    const nextIds = new Set(cleanColumns.map((c) => c.id));
    const addedLabels = cleanColumns.filter((c) => !prevIds.has(c.id)).map((c) => c.label);
    const removedLabels = prevColumns.filter((c) => !nextIds.has(c.id)).map((c) => c.label);
    const hiddenCount = cleanColumns.filter((c) => !c.visible).length;

    setMonitoringColumns(cleanColumns);
    saveMonitoringColumnsLocally(cleanColumns);
    saveColumnConfigToFirestore(cleanColumns, actor).catch((err) =>
      console.warn('Firestore column config save error:', err)
    );

    // If Manager added new checklist column(s) and opted to apply them to existing SPKs
    const nextActiveChecklistKeys = getActiveChecklistKeys(cleanColumns);
    const newChecklistKeysToApply = (options?.applyNewChecklistKeysToExisting || []).filter((k) =>
      nextActiveChecklistKeys.includes(k)
    );

    if (newChecklistKeysToApply.length > 0) {
      const updatedProjects: EngineeringProject[] = [];
      const nextProjectsList = projectsRef.current.map((p) => {
        if (!Array.isArray(p.requiredChecklists)) {
          return p;
        }
        const mergedSet = new Set([...p.requiredChecklists, ...newChecklistKeysToApply]);
        const orderedMerged = nextActiveChecklistKeys.filter((k) => mergedSet.has(k));
        if (orderedMerged.length === p.requiredChecklists.length) {
          return p;
        }
        const updatedProj: EngineeringProject = {
          ...p,
          requiredChecklists: orderedMerged,
          lastModifiedBy: actor,
          lastModifiedAt: nowStr
        };
        updatedProjects.push(updatedProj);
        return updatedProj;
      });

      if (updatedProjects.length > 0) {
        setProjects(nextProjectsList);
        updatedProjects.forEach((proj) => {
          saveProjectToFirestore(proj).catch((err) =>
            console.warn('Firestore project checklist backfill error:', err)
          );
        });
      }
    }

    const changeParts: string[] = [];
    if (addedLabels.length > 0) changeParts.push(`Tambah: ${addedLabels.join(', ')}`);
    if (removedLabels.length > 0) changeParts.push(`Hapus: ${removedLabels.join(', ')}`);
    changeParts.push(`${cleanColumns.length - hiddenCount}/${cleanColumns.length} kolom tampil`);

    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: 'Kolom Tabel Monitoring',
      activity: `Perbarui struktur kolom Monitoring Drawing (${changeParts.join(' • ')})`,
      oldValue: `${prevColumns.filter((c) => c.visible).length}/${prevColumns.length} kolom aktif`,
      newValue: changeParts.join(' | ')
    });

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('Konfigurasi kolom disimpan ke cache lokal & antrean sinkronisasi offline.', 'info');
    } else {
      showToast('Konfigurasi kolom tabel Monitoring berhasil disimpan & disinkronkan!');
    }
  };

  const handleUploadSuccess = (
    spk: string,
    fileUrl: string,
    fileName: string,
    driveMeta?: ProjectDriveFile
  ) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengunggah file.`, 'error');
      return;
    }
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);

    const existingDriveFiles = Array.isArray(targetProject?.driveFiles)
      ? targetProject.driveFiles
      : [];
    const stampedMeta: ProjectDriveFile | undefined = driveMeta
      ? { ...driveMeta, uploadedBy: driveMeta.uploadedBy || actor }
      : undefined;
    const nextDriveFiles = stampedMeta
      ? [
          stampedMeta,
          ...existingDriveFiles.filter((f) => f.driveFileId !== stampedMeta.driveFileId)
        ]
      : existingDriveFiles;

    let updatedProjectForDb: EngineeringProject | null = null;
    setProjects((prev) =>
      prev.map((p) => {
        if (p.SPK === spk) {
          const updated: EngineeringProject = {
            ...p,
            'File CAD Drive': fileUrl,
            ...(stampedMeta
              ? {
                  driveFileId: stampedMeta.driveFileId,
                  driveFileName: stampedMeta.fileName,
                  driveFiles: nextDriveFiles
                }
              : {}),
            lastModifiedBy: actor,
            lastModifiedAt: nowStr
          };
          updatedProjectForDb = updated;
          return updated;
        }
        return p;
      })
    );
    if (updatedProjectForDb) {
      saveProjectToFirestore(updatedProjectForDb).catch((err) =>
        console.warn('Firestore Drive sync error:', err)
      );
    } else {
      updateChecklistInFirestore(spk, 'File CAD Drive', fileUrl, actor).catch((err) =>
        console.warn('Firestore CAD error:', err)
      );
    }
    appendAuditLog({
      module: 'Monitoring',
      actionType: 'upload',
      target: spk,
      activity: `Upload file "${fileName}" pada ${spk}${stampedMeta ? ' (Google Drive)' : ''}`,
      oldValue: targetProject?.['File CAD Drive'] ? 'File sebelumnya' : 'Belum ada file',
      newValue: fileName,
      month: targetProject?.Bulan
    });
    showToast(
      stampedMeta
        ? `File "${fileName}" tersinkron ke Google Drive & semua perangkat untuk ${spk}!`
        : `Link Drive "${fileName}" tersimpan untuk ${spk}!`
    );
  };

  const handleDeleteProjectDriveFile = (spk: string, driveFileId: string, fileName: string) => {
    if (isReadOnlyRole(userRole)) return;
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const targetProject = projectsRef.current.find((p) => p.SPK === spk);
    if (!targetProject) return;

    const remaining = (targetProject.driveFiles || []).filter(
      (f) => f.driveFileId !== driveFileId
    );
    const nextMain = remaining[0];
    const updatedProject: EngineeringProject = {
      ...targetProject,
      'File CAD Drive': nextMain ? nextMain.webViewLink : '',
      driveFileId: nextMain ? nextMain.driveFileId : '',
      driveFileName: nextMain ? nextMain.fileName : '',
      driveFiles: remaining,
      lastModifiedBy: actor,
      lastModifiedAt: nowStr
    };

    setProjects((prev) => prev.map((p) => (p.SPK === spk ? updatedProject : p)));
    saveProjectToFirestore(updatedProject).catch((err) =>
      console.warn('Firestore delete Drive ref error:', err)
    );
    appendAuditLog({
      module: 'Monitoring',
      actionType: 'delete',
      target: spk,
      activity: `Hapus file Google Drive "${fileName}" pada ${spk}`,
      oldValue: fileName,
      newValue: nextMain ? `Diganti ke: ${nextMain.fileName}` : 'Kosong',
      month: targetProject.Bulan
    });
    showToast(`File "${fileName}" dihapus dari ${spk} & Google Drive.`, 'info');
  };

  const handleUpdateActual = (
    year: string,
    kpiId: number,
    month: string,
    val: number | null,
    keterangan: string
  ) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah nilai capaian KPI.`, 'error');
      return;
    }
    if (userRole === 'Supervisor') {
      showToast('Perubahan KPI oleh Supervisor harus melalui Persetujuan Manager.', 'error');
      return;
    }
    const prevKpiItem = (allYearsData[year] || []).find((item) => item.id === kpiId);
    const oldVal = prevKpiItem?.months?.[month];

    setAllYearsData((prev) => {
      const yearList = prev[year] || getBaseKPITemplate();
      const updatedList = yearList.map((item) => {
        if (item.id === kpiId) {
          const updatedMonths = {
            ...item.months,
            [month]: val
          };
          saveKPIMonthToFirestore(year, kpiId, updatedMonths).catch((err) =>
            console.warn('Firestore KPI save error:', err)
          );
          return {
            ...item,
            months: updatedMonths,
            keterangan: keterangan || item.keterangan
          };
        }
        return item;
      });
      return {
        ...prev,
        [year]: updatedList
      };
    });

    appendAuditLog({
      module: 'KPI',
      actionType: 'update',
      target: `KPI #${kpiId}`,
      activity: `Perbarui nilai KPI ID #${kpiId} (${month} ${year})`,
      year,
      month,
      oldValue: oldVal !== null && oldVal !== undefined ? String(oldVal) : 'Kosong',
      newValue: val !== null ? `${val}` : 'Dihapus'
    });

    showToast(`Nilai KPI ${month} ${year} berhasil disimpan ke Firebase Firestore!`);
  };

  const handleUpdateReviewCost = (
    updater: ReviewCostItem[] | ((prev: ReviewCostItem[]) => ReviewCostItem[])
  ) => {
    if (isReadOnlyRole(userRole) || userRole === 'Supervisor') {
      showToast(
        userRole === 'Supervisor'
          ? 'Perubahan Review Cost oleh Supervisor harus melalui Persetujuan Manager.'
          : `Akses Dibatasi: Role ${userRole} tidak dapat mengubah data Review Cost.`,
        'error'
      );
      return;
    }
    const prevSnapshot = reviewCostList;
    const resolved = typeof updater === 'function' ? updater(prevSnapshot) : updater;
    setReviewCostList(resolved);

    try {
      localStorage.setItem('eng_review_cost', JSON.stringify(resolved));
      localStorage.setItem('eng_review_cost_seeded', 'true');
    } catch (e) {
      console.error(e);
    }

    resolved.forEach((item) => {
      saveReviewCostToFirestore(item).catch((err) =>
        console.warn('Firestore Review Cost save error:', err)
      );
    });

    prevSnapshot.forEach((oldItem) => {
      const stillExists = resolved.some(
        (newItem) =>
          newItem.month === oldItem.month &&
          newItem.customer === oldItem.customer &&
          newItem.projectName === oldItem.projectName
      );
      if (!stillExists) {
        deleteReviewCostFromFirestore(oldItem).catch((err) =>
          console.warn('Firestore Review Cost delete error:', err)
        );
      }
    });

    appendAuditLog({
      module: 'KPI',
      actionType: 'update',
      target: 'Review Cost Efficiency',
      activity: 'Perbarui data Anggaran & Pengeluaran Design',
      oldValue: `${prevSnapshot.length} record proyek`,
      newValue: `${resolved.length} record proyek`
    });

    showToast('Data Anggaran & Pengeluaran Design berhasil disimpan ke Cloud & Local Storage!', 'success');
  };

  const handleUpdateReviewError = (
    updater: ReviewErrorItem[] | ((prev: ReviewErrorItem[]) => ReviewErrorItem[])
  ) => {
    if (isReadOnlyRole(userRole) || userRole === 'Supervisor') {
      showToast(
        userRole === 'Supervisor'
          ? 'Perubahan Review Error oleh Supervisor harus melalui Persetujuan Manager.'
          : `Akses Dibatasi: Role ${userRole} tidak dapat mengubah data Review Error.`,
        'error'
      );
      return;
    }
    const prevSnapshot = reviewErrorList;
    const resolved = typeof updater === 'function' ? updater(prevSnapshot) : updater;
    setReviewErrorList(resolved);

    try {
      localStorage.setItem('eng_review_error', JSON.stringify(resolved));
      localStorage.setItem('eng_review_error_seeded', 'true');
    } catch (e) {
      console.error(e);
    }

    resolved.forEach((item) => {
      saveReviewErrorToFirestore(item).catch((err) =>
        console.warn('Firestore Review Error save error:', err)
      );
    });

    prevSnapshot.forEach((oldItem) => {
      const stillExists = resolved.some(
        (newItem) =>
          newItem.month === oldItem.month &&
          newItem.customer === oldItem.customer &&
          newItem.projectName === oldItem.projectName
      );
      if (!stillExists) {
        deleteReviewErrorFromFirestore(oldItem).catch((err) =>
          console.warn('Firestore Review Error delete error:', err)
        );
      }
    });

    appendAuditLog({
      module: 'KPI',
      actionType: 'update',
      target: 'Design Error Rate',
      activity: 'Perbarui data Review Error Design',
      oldValue: `${prevSnapshot.length} record proyek`,
      newValue: `${resolved.length} record proyek`
    });

    showToast('Data Design Error Rate berhasil disimpan ke Cloud & Local Storage!', 'success');
  };

  const handleUpdateStandartPartList = (
    updater: SerahTerimaStandartPartItem[] | ((prev: SerahTerimaStandartPartItem[]) => SerahTerimaStandartPartItem[])
  ) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah Serah Terima Standart Part.`, 'error');
      return;
    }
    const prev = standartPartListRef.current;
    const resolved = typeof updater === 'function' ? updater(prev) : updater;
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();

    const prevMap = new Map<string, SerahTerimaStandartPartItem>();
    prev.forEach((p) => prevMap.set(p.id, p));

    const resolvedIds = new Set(resolved.map((i) => i.id));
    const stampedResolved = resolved.map((item) => {
      const oldItem = prevMap.get(item.id);
      if (!oldItem) {
        const stampedNew: SerahTerimaStandartPartItem = {
          ...item,
          lastModifiedBy: actor,
          lastModifiedAt: nowStr
        };
        saveStandartPartToFirestore(stampedNew).catch((err) =>
          console.warn('Firestore Standart Part create error:', err)
        );
        appendAuditLog({
          module: 'Standart Part',
          actionType: 'create',
          target: stampedNew.projectName || stampedNew.id,
          activity: `Tambah data Serah Terima Standart Part "${stampedNew.projectName}"`,
          newValue: `${stampedNew.customer || '-'} • ${stampedNew.partNames?.length || 0} part`,
          month: stampedNew.month
        });
        return stampedNew;
      }

      const oldAttIds = (oldItem.partAttachments || []).map((a) => a.id).join(',');
      const newAttIds = (item.partAttachments || []).map((a) => a.id).join(',');
      const hasChanged =
        oldItem.projectName !== item.projectName ||
        oldItem.customer !== item.customer ||
        oldItem.month !== item.month ||
        oldItem.distributionDate !== item.distributionDate ||
        oldItem.distributionTime !== item.distributionTime ||
        oldItem.division !== item.division ||
        oldItem.signature !== item.signature ||
        (oldItem.notes || '') !== (item.notes || '') ||
        JSON.stringify(oldItem.prepareStaff || []) !== JSON.stringify(item.prepareStaff || []) ||
        JSON.stringify(oldItem.partNames || []) !== JSON.stringify(item.partNames || []) ||
        oldAttIds !== newAttIds;

      if (hasChanged) {
        const stampedUpdated: SerahTerimaStandartPartItem = {
          ...item,
          lastModifiedBy: actor,
          lastModifiedAt: nowStr
        };
        saveStandartPartToFirestore(stampedUpdated).catch((err) =>
          console.warn('Firestore Standart Part update error:', err)
        );

        const oldDiffs: string[] = [];
        const newDiffs: string[] = [];
        if (JSON.stringify(oldItem.partNames || []) !== JSON.stringify(item.partNames || [])) {
          oldDiffs.push(`Parts(${oldItem.partNames?.length || 0}): ${(oldItem.partNames || []).join('; ') || '-'}`);
          newDiffs.push(`Parts(${item.partNames?.length || 0}): ${(item.partNames || []).join('; ') || '-'}`);
        }
        if (oldAttIds !== newAttIds) {
          oldDiffs.push(`Lampiran: ${oldItem.partAttachments?.length || 0} file`);
          newDiffs.push(`Lampiran: ${item.partAttachments?.length || 0} file`);
        }
        if (JSON.stringify(oldItem.prepareStaff || []) !== JSON.stringify(item.prepareStaff || [])) {
          oldDiffs.push(`Prepare: ${(oldItem.prepareStaff || []).join(', ') || '-'}`);
          newDiffs.push(`Prepare: ${(item.prepareStaff || []).join(', ') || '-'}`);
        }
        if (oldItem.distributionDate !== item.distributionDate) {
          oldDiffs.push(`Tgl: ${oldItem.distributionDate || '-'}`);
          newDiffs.push(`Tgl: ${item.distributionDate || '-'}`);
        }
        if (oldItem.distributionTime !== item.distributionTime) {
          oldDiffs.push(`Jam: ${oldItem.distributionTime || '-'}`);
          newDiffs.push(`Jam: ${item.distributionTime || '-'}`);
        }
        if (oldItem.division !== item.division) {
          oldDiffs.push(`Divisi: ${oldItem.division || '-'}`);
          newDiffs.push(`Divisi: ${item.division || '-'}`);
        }
        if (oldItem.signature !== item.signature) {
          oldDiffs.push(`Penerima: ${oldItem.signature || '-'}`);
          newDiffs.push(`Penerima: ${item.signature || '-'}`);
        }
        if (oldItem.projectName !== item.projectName || oldItem.customer !== item.customer) {
          oldDiffs.push(`${oldItem.projectName} (${oldItem.customer})`);
          newDiffs.push(`${item.projectName} (${item.customer})`);
        }

        appendAuditLog({
          module: 'Standart Part',
          actionType: oldAttIds !== newAttIds && oldDiffs.length === 1 ? 'upload' : 'update',
          target: stampedUpdated.projectName || stampedUpdated.id,
          activity: `Update Standart Part "${stampedUpdated.projectName}"`,
          oldValue: oldDiffs.join(' | ') || undefined,
          newValue: newDiffs.join(' | ') || 'Diperbarui',
          month: stampedUpdated.month
        });
        return stampedUpdated;
      }

      return item;
    });

    // Delete items removed from list
    prev.forEach((oldItem) => {
      if (!resolvedIds.has(oldItem.id)) {
        deleteStandartPartFromFirestore(oldItem.id).catch((err) =>
          console.warn('Firestore Standart Part delete error:', err)
        );
        appendAuditLog({
          module: 'Standart Part',
          actionType: 'delete',
          target: oldItem.projectName || oldItem.id,
          activity: `Hapus form Standart Part "${oldItem.projectName}"`,
          oldValue: `${oldItem.projectName} (${oldItem.customer})`,
          newValue: 'Dihapus',
          month: oldItem.month
        });
      }
    });

    standartPartListRef.current = stampedResolved;
    setStandartPartList(stampedResolved);
  };

  const handleUpdateFeedback = (
    updater: DesignFeedbackItem[] | ((prev: DesignFeedbackItem[]) => DesignFeedbackItem[])
  ) => {
    if (isReadOnlyRole(userRole) || userRole === 'Supervisor') {
      showToast(
        userRole === 'Supervisor'
          ? 'Perubahan Design Quality oleh Supervisor harus melalui Persetujuan Manager.'
          : `Akses Dibatasi: Role ${userRole} tidak dapat mengubah data feedback.`,
        'error'
      );
      return;
    }
    const prevSnapshot = feedbackList;
    const resolved = typeof updater === 'function' ? updater(prevSnapshot) : updater;
    setFeedbackList(resolved);

    try {
      localStorage.setItem('eng_design_feedback', JSON.stringify(resolved));
      localStorage.setItem('eng_design_feedback_seeded', 'true');
    } catch (e) {
      console.error(e);
    }

    resolved.forEach((item) => {
      saveDesignFeedbackToFirestore(item).catch((err) =>
        console.warn('Firestore Design Feedback save error:', err)
      );
    });

    // Hapus record di Firestore jika item dihapus dari daftar
    prevSnapshot.forEach((oldItem) => {
      const stillExists = resolved.some(
        (newItem) =>
          newItem.month === oldItem.month &&
          newItem.customer === oldItem.customer &&
          newItem.projectName === oldItem.projectName
      );
      if (!stillExists) {
        deleteDesignFeedbackFromFirestore(oldItem).catch((err) =>
          console.warn('Firestore Design Feedback delete error:', err)
        );
      }
    });

    appendAuditLog({
      module: 'KPI',
      actionType: 'update',
      target: 'Design Quality Feedback',
      activity: 'Perbarui data Feedback Design Quality',
      oldValue: `${prevSnapshot.length} record feedback`,
      newValue: `${resolved.length} record feedback`
    });

    showToast('Feedback Design Quality berhasil disimpan ke Cloud & Local Storage!', 'success');
  };

  const handleSyncCloud = () => {
    showToast('Menghubungkan ke Google Firebase Firestore... Data tersinkronisasi!', 'success');
  };

  const handleUpdateProject = (updated: EngineeringProject) => {
    if (isReadOnlyRole(userRole)) {
      showToast(`Akses Dibatasi: Role ${userRole} tidak dapat mengubah data proyek.`, 'error');
      return;
    }
    if (userRole === 'Supervisor') {
      showToast('Perubahan KPI proyek oleh Supervisor harus melalui Persetujuan Manager.', 'error');
      return;
    }
    const actor = getActorLabel();
    const nowStr = formatNowTimestamp();
    const stampedUpdated: EngineeringProject = {
      ...updated,
      lastModifiedBy: actor,
      lastModifiedAt: nowStr
    };
    setProjects((prev) => prev.map((p) => (p.SPK === updated.SPK ? stampedUpdated : p)));
    saveProjectToFirestore(stampedUpdated).catch((err) => console.warn('Firestore update error:', err));
    appendAuditLog({
      module: 'Monitoring',
      actionType: 'update',
      target: updated.SPK,
      activity: `Update data KPI proyek ${updated.SPK} (${updated['Nama Project']})`,
      newValue: `${updated.Status} • Aktual: ${updated['Aktual Engineering'] || '-'}`,
      month: updated.Bulan
    });
    showToast(`Data proyek ${updated.SPK} berhasil diperbarui di Firebase.`);
  };

  // Submit Supervisor Input Request (Menunggu Persetujuan Manager)
  const handleSubmitApprovalRequest = (
    input: Omit<KPIApprovalRequest, 'id' | 'requestedBy' | 'requestedAt' | 'status'>
  ) => {
    const nowStr = formatNowTimestamp();
    const actor = getActorLabel();
    const newReq: KPIApprovalRequest = {
      ...input,
      id: `apr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      requestedBy: actor,
      requestedAt: nowStr,
      status: 'pending'
    };

    const nextList = [newReq, ...approvalRequests];
    setApprovalRequests(nextList);
    try {
      localStorage.setItem('eng_kpi_approvals', JSON.stringify(nextList));
      localStorage.setItem('eng_kpi_approvals_synced', 'true');
    } catch (e) {
      console.error(e);
    }
    saveApprovalToFirestore(newReq).catch((err) =>
      console.warn('Firestore approval submit error:', err)
    );

    appendAuditLog({
      module: input.category === 'checklist_scope' ? 'Monitoring' : 'KPI',
      actionType: 'approval',
      target: input.targetLabel,
      activity: `[Pengajuan] ${input.categoryLabel}: ${input.targetLabel}`,
      year: input.payload.year || activeYear,
      month: input.payload.month || '-',
      oldValue: input.summaryOld,
      newValue: `${input.summaryNew} (Pending)`
    });

    showToast('Pengajuan berhasil dikirim! Menunggu persetujuan Manager.', 'info');
  };

  // Manager Approves Supervisor Request -> applies live change + saves to Firestore
  const handleApproveRequest = (requestId: string) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat menyetujui pengajuan perubahan!', 'error');
      return;
    }
    const req = approvalRequests.find((r) => r.id === requestId);
    if (!req || req.status !== 'pending') return;

    const nowStr = formatNowTimestamp();
    const actor = getActorLabel();
    const { category, payload } = req;

    if (category === 'checklist_scope' && payload.projectSpk && Array.isArray(payload.requiredChecklists)) {
      const targetProj = projectsRef.current.find((p) => p.SPK === payload.projectSpk);
      if (targetProj) {
        const cleanKeys = getProjectRequiredChecklists(
          { requiredChecklists: payload.requiredChecklists },
          activeChecklistKeysRef.current
        );
        const updatedProj: EngineeringProject = {
          ...targetProj,
          requiredChecklists: cleanKeys,
          lastModifiedBy: `${req.requestedBy} (ACC: ${actor})`,
          lastModifiedAt: nowStr
        };
        setProjects((prev) => prev.map((p) => (p.SPK === targetProj.SPK ? updatedProj : p)));
        saveProjectToFirestore(updatedProj).catch((err) =>
          console.warn('Firestore approved checklist scope save error:', err)
        );
      }
    } else if (category === 'kpi_actual' && payload.year && payload.kpiId !== undefined && payload.month) {
      handleUpdateActual(
        payload.year,
        payload.kpiId,
        payload.month,
        payload.actualValue ?? null,
        payload.keterangan || ''
      );
    } else if (category === 'design_quality_feedback' && payload.feedbackItem) {
      const fb = payload.feedbackItem;
      const updated = [...feedbackList];
      const idx = updated.findIndex(
        (f) => f.customer === fb.customer && f.projectName === fb.projectName && f.month === fb.month
      );
      if (idx !== -1) {
        updated[idx] = fb;
      } else {
        updated.push(fb);
      }
      handleUpdateFeedback(updated);
    } else if ((category === 'on_time_design' || category === 'distribusi_drawing') && payload.projectSpk && payload.projectPatch) {
      const targetProj = projects.find((p) => p.SPK === payload.projectSpk);
      if (targetProj) {
        handleUpdateProject({ ...targetProj, ...payload.projectPatch });
      }
    } else if (category === 'cost_efficiency' && payload.costTarget) {
      const { month, customer, projectName } = payload.costTarget;
      const updated = [...reviewCostList];
      const idx = updated.findIndex(
        (c) => c.month === month && c.customer === customer && c.projectName === projectName
      );
      if (idx !== -1) {
        const current = updated[idx];
        const nextAnggaran = payload.updatedAnggaran !== undefined ? payload.updatedAnggaran : current.anggaran;
        const alreadyHasExp = payload.addedExpense
          ? current.pengeluaran.some((x) => x.id === payload.addedExpense!.id)
          : true;
        const nextPengeluaran =
          payload.addedExpense && !alreadyHasExp
            ? [...current.pengeluaran, payload.addedExpense]
            : current.pengeluaran;
        updated[idx] = {
          ...current,
          anggaran: nextAnggaran,
          pengeluaran: nextPengeluaran
        };
      } else {
        updated.push({
          month,
          customer,
          projectName,
          anggaran: payload.updatedAnggaran ?? 0,
          pengeluaran: payload.addedExpense ? [payload.addedExpense] : []
        });
      }
      handleUpdateReviewCost(updated);
    } else if (category === 'design_error_rate' && payload.errorTarget && payload.addedError) {
      const { month, customer, projectName } = payload.errorTarget;
      const updated = [...reviewErrorList];
      const idx = updated.findIndex(
        (e) => e.month === month && e.customer === customer && e.projectName === projectName
      );
      if (idx !== -1) {
        const current = updated[idx];
        const alreadyHas = current.errors.some((x) => x.id === payload.addedError!.id);
        updated[idx] = {
          ...current,
          errors: alreadyHas ? current.errors : [...current.errors, payload.addedError]
        };
      } else {
        updated.push({
          month,
          customer,
          projectName,
          errors: [payload.addedError]
        });
      }
      handleUpdateReviewError(updated);
    }

    const updatedReq: KPIApprovalRequest = {
      ...req,
      status: 'approved',
      reviewedBy: actor,
      reviewedAt: nowStr,
      reviewNote: `Disetujui & diterapkan oleh ${actor}`
    };
    const nextApprovals = approvalRequests.map((r) => (r.id === requestId ? updatedReq : r));
    setApprovalRequests(nextApprovals);
    saveApprovalToFirestore(updatedReq).catch((err) =>
      console.warn('Firestore approval update error:', err)
    );

    appendAuditLog({
      module: category === 'checklist_scope' ? 'Monitoring' : 'KPI',
      actionType: 'approval',
      target: req.targetLabel,
      activity: `[Disetujui] ${req.categoryLabel}: ${req.targetLabel}`,
      year: payload.year || activeYear,
      month: payload.month || '-',
      oldValue: req.summaryOld,
      newValue: req.summaryNew
    });

    showToast(`Pengajuan "${req.targetLabel}" telah disetujui & diterapkan!`, 'success');
  };

  // Manager Rejects Supervisor Request
  const handleRejectRequest = (requestId: string, note?: string) => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat menolak pengajuan perubahan!', 'error');
      return;
    }
    const req = approvalRequests.find((r) => r.id === requestId);
    if (!req || req.status !== 'pending') return;

    const nowStr = formatNowTimestamp();
    const actor = getActorLabel();
    const updatedReq: KPIApprovalRequest = {
      ...req,
      status: 'rejected',
      reviewedBy: actor,
      reviewedAt: nowStr,
      reviewNote: note?.trim() || `Ditolak oleh ${actor}`
    };
    const nextApprovals = approvalRequests.map((r) => (r.id === requestId ? updatedReq : r));
    setApprovalRequests(nextApprovals);
    saveApprovalToFirestore(updatedReq).catch((err) =>
      console.warn('Firestore rejection update error:', err)
    );

    appendAuditLog({
      module: req.category === 'checklist_scope' ? 'Monitoring' : 'KPI',
      actionType: 'approval',
      target: req.targetLabel,
      activity: `[Ditolak] ${req.categoryLabel}: ${req.targetLabel}`,
      year: req.payload.year || activeYear,
      month: req.payload.month || '-',
      oldValue: req.summaryNew,
      newValue: `Ditolak (${updatedReq.reviewNote})`
    });

    showToast(`Pengajuan "${req.targetLabel}" ditolak.`, 'info');
  };

  // Manager Clears Reviewed Approval History
  const handleClearReviewedApprovals = () => {
    if (userRole !== 'Manager') {
      showToast('Hanya Manager yang dapat menghapus riwayat persetujuan!', 'error');
      return;
    }
    const toRemove = approvalRequests.filter((r) => r.status !== 'pending');
    const remaining = approvalRequests.filter((r) => r.status === 'pending');
    setApprovalRequests(remaining);
    toRemove.forEach((r) => {
      deleteApprovalFromFirestore(r.id).catch((err) =>
        console.warn('Firestore approval delete error:', err)
      );
    });
    showToast('Riwayat pengajuan yang telah diproses berhasil dibersihkan.', 'info');
  };

  return (
    <I18nProvider userRole={userRole}>
    <div className="min-h-screen app-colorful-canvas text-slate-800 font-sans antialiased flex flex-col selection:bg-indigo-600 selection:text-white">
      {/* Auth Gate Modal */}
      <AuthGateModal
        isOpen={showAuthGate}
        onAuthenticated={() => {
          setIsAuthenticated(true);
          setShowAuthGate(false);
          showToast('Otentikasi berhasil! Selamat datang di sistem Engineering.');
        }}
      />

      {/* Header */}
      <Header
        currentView={currentView}
        onViewChange={setCurrentView}
        userRole={userRole}
        activeStaff={activeStaff}
        staffAccounts={staffAccounts}
        onStaffLogin={handleStaffLogin}
        onLogoutToViewer={() => handleLogoutToViewer('Viewer')}
        onSwitchGuestMode={handleSwitchGuestMode}
        rolePermissions={effectiveRolePermissions}
        logoUrl={logoUrl}
        onLogoChange={setLogoUrl}
        onOpenFirebaseModal={() => setIsFirebaseModalOpen(true)}
        onOpenVercelModal={() => setIsVercelModalOpen(true)}
        onOpenThemeModal={() => setIsThemeModalOpen(true)}
        onOpenStaffPinModal={(tab) => setStaffPinModalState({ isOpen: true, tab })}
        onOpenChat={() => {
          if (effectiveRolePermissions.teamChat) {
            setIsChatOpen(true);
          }
        }}
        unreadChatCount={totalUnreadChatCount}
        onlineSessions={activeOnlineSessions}
        externalRolePickerOpen={mobileRolePickerOpen}
        onCloseExternalRolePicker={() => setMobileRolePickerOpen(false)}
        onOpenDriveModal={() => setIsDriveSyncModalOpen(true)}
        isDriveConnected={driveAuth.isConnected}
      />

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[99%] w-full mx-auto p-2.5 sm:p-5 pb-24 md:pb-5">
        {currentView === 'monitoring' && (
          <MonitoringView
            projects={projects}
            isProjectsSyncing={isProjectsSyncing}
            userRole={userRole}
            rolePermissions={effectiveRolePermissions}
            activeMonitoringTab={monitoringSubTab}
            onChangeMonitoringTab={setMonitoringSubTab}
            onAddClick={() => {
              setEditingProject(null);
              setIsDataModalOpen(true);
            }}
            onEditClick={(p) => {
              setEditingProject(p);
              setIsDataModalOpen(true);
            }}
            onDeleteClick={handleDeleteProject}
            onUploadClick={(spk) => {
              setUploadSpk(spk);
              setIsUploadModalOpen(true);
            }}
            onOpenCadViewer={(spk, projectName, customer) => {
              setCadModalData({ spk, projectName, customer });
              setIsCadModalOpen(true);
            }}
            onChecklistToggle={handleChecklistToggle}
            onChecklistDateChange={handleChecklistDateChange}
            onSyncCloud={handleSyncCloud}
            standartPartList={standartPartList}
            onUpdateStandartPartList={handleUpdateStandartPartList}
            showToast={showToast}
            onOpenCustomerBarcode={(custName) => {
              setBarcodeLookupQuery(custName);
              setCurrentView('barcodes');
            }}
            onEditingActivityChange={setChildEditingTarget}
            onUpdateRequiredChecklists={handleUpdateRequiredChecklists}
            onUpdateChecklistSchedule={handleUpdateChecklistSchedule}
            onBulkToggleScheduleEnabled={handleBulkToggleScheduleEnabled}
            onUpdatePendingNotes={handleUpdatePendingNotes}
            onUpdateDelayCause={handleUpdateDelayCause}
            delaySummaries={delaySummaries}
            onSaveDelaySummary={handleSaveDelaySummary}
            approvalRequests={approvalRequests}
            onApproveRequest={handleApproveRequest}
            onRejectRequest={handleRejectRequest}
            columns={monitoringColumns}
            onSaveColumns={handleSaveMonitoringColumns}
            onCustomFieldChange={handleCustomFieldChange}
            reviewErrorList={reviewErrorList}
            reviewCostList={reviewCostList}
            feedbackList={feedbackList}
            kpiItems={allYearsData[activeYear] || []}
            analysis4m1eWorkspace={analysis4m1eWorkspace}
            onSaveAnalysis4M1E={handleSaveAnalysis4M1E}
            fmeaWorkspace={fmeaWorkspace}
            onSaveFmeaWorkspace={handleSaveFmeaWorkspace}
            executiveWorkspace={executiveWorkspace}
            onSaveExecutiveWorkspace={handleSaveExecutiveWorkspace}
            dfmaWorkspace={dfmaWorkspace}
            onSaveDfmaWorkspace={handleSaveDfmaWorkspace}
            delegation4m1eWorkspace={delegation4m1eWorkspace}
            onSaveDelegation4M1E={handleSaveDelegation4M1E}
            staffDailyFocusWorkspace={staffDailyFocusWorkspace}
            onSaveStaffDailyFocusNote={handleSaveStaffDailyFocusNote}
            onSaveStaffDailyFocusFeedback={handleSaveStaffDailyFocusFeedback}
            onDeleteStaffDailyFocusNote={handleDeleteStaffDailyFocusNote}
            meetingBriefWorkspace={meetingBriefWorkspace}
            onSaveMeetingBriefWorkspace={handleSaveMeetingBriefWorkspace}
            auditLogs={auditLogs}
            chatMessages={chatMessages}
            onlineSessions={activeOnlineSessions}
            staffAccounts={staffAccounts}
            activeStaff={activeStaff}
            actorLabel={getActorLabel()}
            lastSavedProjectSignal={lastSavedProjectSignal}
            onMigrateSpks={handleMigrateSpks}
            onUpdateProject={handleUpdateProject}
          />
        )}

        {currentView === 'barcodes' && (
          <CustomerBarcodeView
            projects={projects}
            standartPartList={standartPartList}
            feedbackList={feedbackList}
            reviewCostList={reviewCostList}
            reviewErrorList={reviewErrorList}
            userRole={userRole}
            rolePermissions={effectiveRolePermissions}
            initialLookupQuery={barcodeLookupQuery}
            onClearInitialLookup={() => setBarcodeLookupQuery(null)}
            initialSpkLookup={spkLookupQuery}
            onClearInitialSpkLookup={() => setSpkLookupQuery(null)}
            onChecklistToggle={handleChecklistToggle}
            onChecklistDateChange={handleChecklistDateChange}
            onEditProject={(p) => {
              setEditingProject(p);
              setIsDataModalOpen(true);
            }}
            onOpenCadViewer={(spk, projectName, customer) => {
              setCadModalData({ spk, projectName, customer });
              setIsCadModalOpen(true);
            }}
            showToast={showToast}
            columns={monitoringColumns}
          />
        )}

        {currentView === 'kpi' && (
          <KPIView
            kpiList={allYearsData[activeYear] || getBaseKPITemplate()}
            allYearsData={allYearsData}
            activeYear={activeYear}
            onYearChange={setActiveYear}
            onUpdateActual={handleUpdateActual}
            onBackToMonitoring={() => setCurrentView('monitoring')}
            userRole={userRole}
            rolePermissions={effectiveRolePermissions}
            projects={projects}
            onUpdateProject={handleUpdateProject}
            reviewCostList={reviewCostList}
            onUpdateReviewCost={handleUpdateReviewCost}
            reviewErrorList={reviewErrorList}
            onUpdateReviewError={handleUpdateReviewError}
            feedbackList={feedbackList}
            onUpdateFeedback={handleUpdateFeedback}
            auditLogs={auditLogs}
            approvalRequests={approvalRequests}
            onSubmitApprovalRequest={handleSubmitApprovalRequest}
            onApproveRequest={handleApproveRequest}
            onRejectRequest={handleRejectRequest}
            onClearReviewedApprovals={handleClearReviewedApprovals}
            onEditingActivityChange={setChildEditingTarget}
            kpiComplianceWorkspace={kpiComplianceWorkspace}
            onSaveKpiComplianceWorkspace={handleSaveKpiComplianceWorkspace}
            staffAccounts={staffAccounts}
            actorLabel={getActorLabel()}
          />
        )}

        {currentView === 'appsScript' && userRole === 'Manager' && <AppsScriptCodeView />}
      </main>

      {/* Google Firebase Console Configuration & Status Modal */}
      <FirebaseConfigModal
        isOpen={isFirebaseModalOpen}
        onClose={() => setIsFirebaseModalOpen(false)}
        projectsCount={projects.length}
        projects={projects}
        allYearsData={allYearsData}
        monitoringColumns={monitoringColumns}
        showToast={showToast}
        onRestoreComplete={(res) => {
          if (res.projects.length > 0) {
            setProjects((prev) => {
              const map = new Map<string, EngineeringProject>();
              prev.forEach((p) => map.set(p.SPK, p));
              res.projects.forEach((p) => map.set(p.SPK, p));
              return Array.from(map.values()).sort((a, b) => (Number(a.No) || 0) - (Number(b.No) || 0));
            });
          }
          if (res.kpiRecords.length > 0) {
            setAllYearsData((prev) => {
              const next = { ...prev };
              res.kpiRecords.forEach((rec) => {
                const yearList = next[rec.year] || getBaseKPITemplate();
                next[rec.year] = yearList.map((item) =>
                  item.id === rec.kpiId
                    ? { ...item, months: { ...item.months, ...rec.months } }
                    : item
                );
              });
              return next;
            });
          }
          if (res.monitoringColumns && res.monitoringColumns.length > 0) {
            setMonitoringColumns(res.monitoringColumns);
            saveMonitoringColumnsLocally(res.monitoringColumns);
          }
          appendAuditLog({
            module: 'Monitoring',
            actionType: 'update',
            target: 'Cloud Backup & Restore',
            activity: `Restore Cloud Backup JSON ke Firestore`,
            newValue: `${res.restoredProjects} proyek SPK, ${res.restoredKpiRecords} KPI, & ${res.restoredExtraDocs || 0} dokumen modul di-upsert`
          });
        }}
        onRefreshSync={() => showToast('Sinkronisasi Google Firebase Firestore aktif & termutakhir!', 'success')}
      />

      {/* Vercel Deployment & Online Guide Modal */}
      <VercelModal
        isOpen={isVercelModalOpen}
        onClose={() => setIsVercelModalOpen(false)}
      />

      {/* Custom Primary Theme Color Settings Modal */}
      <ThemeSettingsModal
        isOpen={isThemeModalOpen}
        onClose={() => {
          setIsThemeModalOpen(false);
          showToast('Tema warna utama aplikasi berhasil disimpan!', 'success');
        }}
        theme={themeConfig}
        onChangeTheme={setThemeConfig}
        onResetTheme={() => {
          setThemeConfig(DEFAULT_THEME_CONFIG);
          showToast('Tema warna dikembalikan ke pengaturan default.', 'info');
        }}
      />

      {/* Project Data Modal (Add / Edit) */}
      <DataModal
        isOpen={isDataModalOpen}
        onClose={() => {
          setIsDataModalOpen(false);
          setEditingProject(null);
        }}
        onSave={handleSaveProject}
        initialData={editingProject}
        existingProjects={projects}
        onSwitchToEdit={(proj) => setEditingProject(proj)}
        userRole={userRole}
        rolePermissions={effectiveRolePermissions}
        columns={monitoringColumns}
      />

      {/* Google Drive File Upload Modal */}
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => {
          setIsUploadModalOpen(false);
          setUploadSpk(null);
        }}
        spk={uploadSpk}
        existingFiles={
          uploadSpk
            ? projects.find((p) => p.SPK === uploadSpk)?.driveFiles || []
            : []
        }
        driveAuth={driveAuth}
        onUploadSuccess={handleUploadSuccess}
        onDeleteProjectFile={
          isReadOnlyRole(userRole) ? undefined : handleDeleteProjectDriveFile
        }
      />

      {/* Global Google Drive File Sync Hub */}
      <GoogleDriveSyncModal
        isOpen={isDriveSyncModalOpen}
        onClose={() => setIsDriveSyncModalOpen(false)}
        authState={driveAuth}
        projects={projects}
        canUpload={!isReadOnlyRole(userRole)}
        onAttachFileToProject={(spk, fileMeta) =>
          handleUploadSuccess(spk, fileMeta.webViewLink, fileMeta.fileName, fileMeta)
        }
        onNotify={(msg, type) => showToast(msg, type)}
      />

      {/* 3D CAD .STEP Viewer Modal */}
      <CadViewerModal
        isOpen={isCadModalOpen}
        onClose={() => setIsCadModalOpen(false)}
        spk={cadModalData.spk}
        projectName={cadModalData.projectName}
        customerName={cadModalData.customer}
      />

      {/* Blinking Incoming Chat Floating Alert Banner */}
      {effectiveRolePermissions.teamChat && !isChatOpen && totalUnreadChatCount > 0 && latestUnreadChat && !isChatBannerDismissed && (
        <div
          className={`fixed left-3 right-3 sm:left-auto sm:right-5 md:bottom-5 z-[160] sm:w-[340px] animate-in fade-in slide-in-from-bottom-3 duration-200 ${
            isOfflineBannerVisible
              ? 'bottom-[calc(8.5rem+env(safe-area-inset-bottom,0px))]'
              : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]'
          }`}
        >
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setActiveChatRoomId(latestUnreadChat.roomId || 'global');
              setIsChatOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setActiveChatRoomId(latestUnreadChat.roomId || 'global');
                setIsChatOpen(true);
              }
            }}
            className="w-full cursor-pointer rounded-2xl bg-slate-950/95 text-white border-2 animate-chat-card-blink p-3 flex items-start gap-3 backdrop-blur-md transition hover:scale-[1.01]"
          >
            <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shrink-0 shadow-lg">
              <MessageCircle className="w-5 h-5 text-white" />
              <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-95" />
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-yellow-300 border-2 border-slate-950" />
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping" />
                  <LocalizedText text={`Chat Masuk (${totalUnreadChatCount})`} />
                </span>
                <span className="text-[10px] font-bold text-cyan-300 shrink-0">
                  <LocalizedText text={latestUnreadChat.roomId === 'global' ? 'Grup Online' : 'Pesan Pribadi'} />
                </span>
              </div>
              <p className="text-xs font-extrabold text-white truncate mt-0.5">
                {latestUnreadChat.senderName}{' '}
                <span className="text-[10px] font-semibold text-slate-400">
                  ({latestUnreadChat.senderRole})
                </span>
              </p>
              <p className="text-[11px] text-slate-200 line-clamp-2 mt-0.5 leading-snug">
                {latestUnreadChat.text}
              </p>
              <p className="text-[10px] font-bold text-emerald-300 mt-1">
                <LocalizedText text="Klik di sini untuk buka & balas →" />
              </p>
            </div>

            <button
              type="button"
              aria-label="Tutup notifikasi chat"
              onClick={(e) => {
                e.stopPropagation();
                setIsChatBannerDismissed(true);
              }}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification Container */}
      {toast && (
        <div
          className={`fixed top-[calc(4.25rem+env(safe-area-inset-top,0px))] left-3 right-3 md:top-auto md:left-auto md:right-5 z-[250] flex flex-col gap-2 pointer-events-none animate-in fade-in slide-in-from-top-2 md:slide-in-from-bottom-3 duration-200 ${
            !isChatOpen && totalUnreadChatCount > 0 && latestUnreadChat && !isChatBannerDismissed
              ? 'md:bottom-36'
              : 'md:bottom-5'
          }`}
        >
          <div
            className={`px-4 py-3 rounded-xl shadow-2xl text-white text-xs font-semibold flex items-center space-x-2.5 border pointer-events-auto ${
              toast.type === 'error'
                ? 'bg-rose-900/95 border-rose-700'
                : toast.type === 'info'
                ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                : 'bg-slate-950/95 border-emerald-500/40 text-white shadow-emerald-500/10'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
            ) : toast.type === 'info' ? (
              <Info className="w-4 h-4 text-blue-400 flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            )}
            <span><LocalizedText text={toast.message} /></span>
          </div>
        </div>
      )}
      {/* Staff Accounts, PIN Management (Manager) & Global Audit Log Modal */}
      <StaffPINAndAuditModal
        isOpen={staffPinModalState.isOpen}
        initialTab={staffPinModalState.tab}
        onClose={() => setStaffPinModalState((prev) => ({ ...prev, isOpen: false }))}
        userRole={userRole}
        activeStaff={activeStaff}
        staffAccounts={staffAccounts}
        auditLogs={auditLogs}
        onlineSessions={activeOnlineSessions}
        currentSessionId={sessionId}
        onAddStaff={handleAddStaffAccount}
        onResetStaffPin={handleResetStaffPin}
        onUpdateStaffRole={handleUpdateStaffRole}
        onToggleStaffActive={handleToggleStaffActive}
        onDeleteStaff={handleDeleteStaffAccount}
        roleAccessConfig={roleAccessConfig}
        onSaveRoleAccessConfig={handleSaveRoleAccessConfig}
        showToast={showToast}
      />

      {/* Real-Time Online Team Chat Drawer */}
      {effectiveRolePermissions.teamChat && (
        <TeamChatPanel
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          messages={visibleChatMessages}
          onlineSessions={activeOnlineSessions}
          currentSessionId={sessionId}
          currentIdentityKey={currentIdentityKey}
          currentDisplayName={currentChatDisplayName}
          currentRole={userRole}
          viewerNickname={viewerNickname}
          onChangeViewerNickname={handleChangeViewerNickname}
          projects={projects}
          activeRoomId={activeChatRoomId}
          onSelectRoom={setActiveChatRoomId}
          onSendMessage={handleSendChatMessage}
          onDeleteMessage={handleDeleteChatMessage}
          onJumpToSpk={(spk) => {
            if (effectiveRolePermissions.barcodes) {
              setSpkLookupQuery(spk);
              setCurrentView('barcodes');
              setIsChatOpen(false);
              return;
            }
            if (effectiveRolePermissions.monitoringSpk) {
              const matched = projectsRef.current.find((p) => p.SPK === spk);
              setCurrentView('monitoring');
              setMonitoringSubTab('drawingProjects');
              setIsChatOpen(false);
              if (matched) {
                setEditingProject(matched);
                setIsDataModalOpen(true);
              }
              return;
            }
            showToast('Akses ke halaman SPK sedang dibatasi untuk role Anda.', 'info');
          }}
          unreadByRoom={unreadByRoom}
        />
      )}

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        currentView={currentView}
        monitoringSubTab={monitoringSubTab}
        userRole={userRole}
        rolePermissions={effectiveRolePermissions}
        activeStaffName={activeStaff?.name}
        pendingApprovalCount={approvalRequests.filter((r) => r.status === 'pending').length}
        onSelectMonitoring={() => {
          setCurrentView('monitoring');
          setMonitoringSubTab('drawingProjects');
        }}
        onSelectStandartPart={() => {
          setCurrentView('monitoring');
          setMonitoringSubTab('standartPartHandover');
        }}
        onSelectBarcodes={() => setCurrentView('barcodes')}
        onSelectKPI={() => setCurrentView('kpi')}
        onSelectAppsScript={() => setCurrentView('appsScript')}
        onOpenRolePicker={() => setMobileRolePickerOpen(true)}
      />
      {/* Offline Mode Connectivity Indicator */}
      <OfflineIndicator onVisibilityChange={setIsOfflineBannerVisible} />
    </div>
    </I18nProvider>
  );
}
