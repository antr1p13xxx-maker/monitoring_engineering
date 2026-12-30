import React, { useState, useMemo, useEffect, useRef, useDeferredValue } from 'react';
import { EngineeringProject, ChecklistKey, ChecklistScheduleMap, MonitoringSubTab, MonitoringColumnConfig, ProjectPendingNote, UserRole, SerahTerimaStandartPartItem, KPIApprovalRequest, DelayFishboneCategory, DelayExecutiveSummary, DelaySpkRca, RoleViewPermissions, ReviewErrorItem, KPIItem, Analysis4M1EWorkspace, ReviewCostItem, DesignFeedbackItem, FmeaWorkspace, ExecutiveAnalyticsWorkspace, DfmaWorkspace, DfmaAssessment, Delegation4M1EWorkspace, StaffAccount, AuditLog, ActiveSessionPresence, StaffDailyFocusNote, StaffDailyFocusWorkspace, CrossModuleDelegationInput, MeetingBriefWorkspace, TeamChatMessage } from '../types/engineering';
import { ALL_PERMISSIONS_ENABLED, isReadOnlyRole } from '../utils/roleAccess';
import { CHECKLIST_KEYS, CHECKLIST_PRESETS, FULL_MONTH_NAMES, getProjectChecklistProgress, getProjectRequiredChecklists, MONTH_NAMES, getCurrentIndonesianMonthName, getCurrentYearString, normalizeIndonesianMonthName } from '../data/initialData';
import {
  DEFAULT_MONITORING_COLUMNS,
  computeStickyColumnOffsets,
  getActiveChecklistColumns,
  getActiveChecklistKeys,
  getCustomFormColumns
} from '../utils/monitoringColumns';
import {
  createPendingNote,
  formatPendingNoteTimestamp,
  formatPendingNotesForExport,
  getOpenPendingNotes,
  getPendingNoteCategories,
  getProjectPendingNotes,
  normalizePendingNotes
} from '../utils/pendingNotes';
import { classifyDelayedProject } from '../utils/delayAnalysis';
import { isDelegationAssignedToUser, normalizeDelegationTask } from '../utils/analysis4m1e';
import { StandartPartHandoverView } from './StandartPartHandoverView';
import { DelayAnalysisView } from './DelayAnalysisView';
import { Analysis4M1EView } from './Analysis4M1EView';
import { ExecutiveAnalyticsView } from './ExecutiveAnalyticsView';
import { DfmaView } from './DfmaView';
import { Delegation4M1EView } from './Delegation4M1EView';
import { StaffActivityMonitorView } from './StaffActivityMonitorView';
import { MeetingBriefView } from './MeetingBriefView';
import { ManagerCommandCenterView } from './ManagerCommandCenterView';
import { buildManagerInboxItems } from '../utils/managerCommandCenter';
import { DailyFocusBanner } from './DailyFocusModalAndBar';
import { SpkScheduleModal } from './SpkScheduleModal';
import { SpkScheduleBoardView } from './SpkScheduleBoardView';
import { getProjectScheduleBadgeInfo, isProjectScheduleEnabled } from '../utils/spkSchedule';
import { 
  FolderOpen, 
  RotateCw, 
  CheckCircle2, 
  AlertTriangle, 
  Clock3, 
  Plus, 
  Box, 
  FileDown, 
  FileSpreadsheet, 
  Search, 
  ArrowUpDown, 
  ArrowUp, 
  ArrowDown, 
  CloudUpload, 
  ExternalLink, 
  PenSquare, 
  Trash2, 
  Filter,
  BarChart2,
  Calendar,
  CalendarRange,
  ShieldAlert,
  ClipboardCheck,
  FileText,
  Layers,
  LayoutGrid,
  Table2,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  QrCode,
  X,
  Bell,
  BellRing,
  BellOff,
  SlidersHorizontal,
  Check,
  ListChecks,
  ShieldCheck,
  XCircle,
  Columns3,
  History,
  ClipboardList,
  GitBranch,
  Eye,
  EyeOff,
  Pin,
  PinOff,
  Lock,
  Wrench,
  UserCheck,
  Activity,
  Maximize2,
  Minimize2,
  PanelRightOpen,
  PanelRightClose,
  Sparkles,
  GripHorizontal
} from 'lucide-react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, PointElement, LineElement, BarController, LineController } from 'chart.js';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { chartValueLabelsPlugin } from '../utils/chartPlugin';
import { calculateProjectMilestoneOverdue, MilestoneOverdueResult } from '../utils/milestoneOverdue';
import { AIInsightsSection } from './AIInsightsSection';
import { ThreeDChart } from './ThreeDChart';
import { HighlightedText } from './HighlightedText';
import { ColumnManagerModal } from './ColumnManagerModal';
import { SpkMigrationExecutionResult, SpkMigrationModal } from './SpkMigrationModal';
import { isCanonicalSpk } from '../utils/spkFormat';
import { useI18n } from '../utils/i18n';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, BarController, LineController, Title, Tooltip, Legend);

interface DeadlineAlertInfo {
  kind: 'overdue' | 'soon';
  diffDays: number;
  label: string;
  title: string;
  overdueDays: number;
  severity: MilestoneOverdueResult['severity'];
}

const getTargetDesignDeadlineInfo = (targetDateStr?: string, status?: string): DeadlineAlertInfo | null => {
  const result = calculateProjectMilestoneOverdue(targetDateStr, status);
  if (result.isOverdue) {
    return {
      kind: 'overdue',
      diffDays: result.diffDays,
      label: result.badgeLabel,
      title: result.warningMessage,
      overdueDays: result.daysOverdue,
      severity: result.severity
    };
  }
  if (result.isDueSoon) {
    return {
      kind: 'soon',
      diffDays: result.diffDays,
      label: result.badgeLabel,
      title: result.warningMessage,
      overdueDays: 0,
      severity: result.severity
    };
  }
  return null;
};

const USER_HIDDEN_CORE_COLS_KEY = 'eng_user_hidden_core_cols_v1';
const USER_FREEZE_MODE_KEY = 'eng_user_freeze_mode_v1';
const USER_ALERT_SIDEBAR_OPEN_KEY = 'eng_monitoring_alert_sidebar_open_v1';
const USER_ALERT_CATEGORIES_KEY = 'eng_monitoring_alert_categories_v2';

type AlertCategoryKey = 'overdue' | 'carryOver' | 'pending' | 'checklist' | 'dueSoon';

type AlertCategoryVisibility = Record<AlertCategoryKey, boolean>;

const DEFAULT_ALERT_VISIBILITY: AlertCategoryVisibility = {
  overdue: false,
  carryOver: false,
  pending: false,
  checklist: false,
  dueSoon: false
};

const ALL_ALERT_VISIBILITY_ON: AlertCategoryVisibility = {
  overdue: true,
  carryOver: true,
  pending: true,
  checklist: true,
  dueSoon: true
};

const readInitialAlertVisibility = (): AlertCategoryVisibility => {
  try {
    const raw = localStorage.getItem(USER_ALERT_CATEGORIES_KEY);
    if (!raw) return DEFAULT_ALERT_VISIBILITY;
    const parsed = JSON.parse(raw);
    return {
      overdue: parsed?.overdue === true,
      carryOver: parsed?.carryOver === true,
      pending: parsed?.pending === true,
      checklist: parsed?.checklist === true,
      dueSoon: parsed?.dueSoon === true
    };
  } catch {
    return DEFAULT_ALERT_VISIBILITY;
  }
};
const TABLE_WINDOW_STEP = 60;

type TableFreezeMode = 'full' | 'compact' | 'none';

const TOGGLEABLE_CORE_COLUMNS: ReadonlyArray<{
  key: string;
  label: string;
  shortLabel: string;
}> = [
  { key: 'Bulan', label: 'Bulan', shortLabel: 'Bulan' },
  { key: 'SPK', label: 'SPK', shortLabel: 'SPK' },
  { key: 'Nomor PO', label: 'Nomor PO', shortLabel: 'No PO' },
  { key: 'Customer', label: 'Customer', shortLabel: 'Customer' },
  { key: 'Status', label: 'Status', shortLabel: 'Status' },
  { key: 'Delivery Time', label: 'Delivery Time', shortLabel: 'Delivery' },
  { key: 'Nama Project', label: 'Nama Project', shortLabel: 'Nama Project' },
  { key: 'PIC', label: 'PIC', shortLabel: 'PIC' }
];

interface MonitoringViewProps {
  projects: EngineeringProject[];
  userRole: UserRole;
  onAddClick: () => void;
  onEditClick: (project: EngineeringProject) => void;
  onDeleteClick: (spk: string) => void;
  onUploadClick: (spk: string) => void;
  onOpenCadViewer: (spk: string, projectName: string, customer: string) => void;
  onChecklistToggle: (spk: string, key: ChecklistKey, isChecked: boolean) => void;
  onChecklistDateChange: (spk: string, key: ChecklistKey, date: string) => void;
  onSyncCloud: () => void;
  standartPartList: SerahTerimaStandartPartItem[];
  onUpdateStandartPartList: (items: SerahTerimaStandartPartItem[] | ((prev: SerahTerimaStandartPartItem[]) => SerahTerimaStandartPartItem[])) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  activeMonitoringTab?: MonitoringSubTab;
  onChangeMonitoringTab?: (tab: MonitoringSubTab) => void;
  onOpenCustomerBarcode?: (customerName: string) => void;
  onEditingActivityChange?: (target: string | null) => void;
  onUpdateRequiredChecklists?: (spk: string, requiredKeys: ChecklistKey[]) => void;
  onUpdateChecklistSchedule?: (
    spk: string,
    schedule: ChecklistScheduleMap,
    scheduleEnabled?: boolean
  ) => Promise<void> | void;
  onBulkToggleScheduleEnabled?: (
    changes: Array<{ spk: string; scheduleEnabled: boolean }>
  ) => Promise<void> | void;
  onUpdatePendingNotes?: (spk: string, pendingNotes: ProjectPendingNote[]) => void;
  onUpdateDelayCause?: (spk: string, delayCategory: DelayFishboneCategory | '', keterangan?: string, delayRca?: DelaySpkRca) => void;
  delaySummaries?: Record<string, DelayExecutiveSummary>;
  onSaveDelaySummary?: (scopeKey: string, summary: DelayExecutiveSummary) => void;
  approvalRequests?: KPIApprovalRequest[];
  onApproveRequest?: (requestId: string) => void;
  onRejectRequest?: (requestId: string, note?: string) => void;
  columns?: MonitoringColumnConfig[];
  onSaveColumns?: (
    nextColumns: MonitoringColumnConfig[],
    options?: { applyNewChecklistKeysToExisting?: string[] }
  ) => void;
  onCustomFieldChange?: (spk: string, key: string, label: string, value: string | number) => void;
  rolePermissions?: RoleViewPermissions;
  reviewErrorList?: ReviewErrorItem[];
  reviewCostList?: ReviewCostItem[];
  feedbackList?: DesignFeedbackItem[];
  kpiItems?: KPIItem[];
  analysis4m1eWorkspace?: Analysis4M1EWorkspace;
  onSaveAnalysis4M1E?: (next: Analysis4M1EWorkspace, activityMessage?: string) => void;
  fmeaWorkspace?: FmeaWorkspace;
  onSaveFmeaWorkspace?: (next: FmeaWorkspace, activityMessage?: string) => void;
  executiveWorkspace?: ExecutiveAnalyticsWorkspace;
  onSaveExecutiveWorkspace?: (next: ExecutiveAnalyticsWorkspace, activityMessage?: string) => void;
  dfmaWorkspace?: DfmaWorkspace;
  onSaveDfmaWorkspace?: (next: DfmaWorkspace, activityMessage?: string) => void;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  onSaveDelegation4M1E?: (next: Delegation4M1EWorkspace, activityMessage?: string) => void;
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
  onSaveStaffDailyFocusNote?: (note: StaffDailyFocusNote) => Promise<void> | void;
  onDeleteStaffDailyFocusNote?: (noteId: string) => Promise<void> | void;
  onSaveStaffDailyFocusFeedback?: (
    noteId: string,
    patch: { supervisorReply?: string; blockerResolved?: boolean }
  ) => Promise<void> | void;
  meetingBriefWorkspace?: MeetingBriefWorkspace;
  onSaveMeetingBriefWorkspace?: (next: MeetingBriefWorkspace, activityMessage?: string) => void;
  auditLogs?: AuditLog[];
  chatMessages?: TeamChatMessage[];
  onlineSessions?: ActiveSessionPresence[];
  staffAccounts?: StaffAccount[];
  activeStaff?: StaffAccount | null;
  actorLabel?: string;
  isProjectsSyncing?: boolean;
  lastSavedProjectSignal?: {
    spk: string;
    month: string;
    year: string;
    status: string;
    nonce: number;
  } | null;
  onMigrateSpks?: (
    pairs: Array<{ oldSpk: string; newSpk: string }>
  ) => Promise<SpkMigrationExecutionResult>;
  onUpdateProject?: (updated: EngineeringProject) => void;
}

export const MonitoringView: React.FC<MonitoringViewProps> = ({
  projects,
  isProjectsSyncing = false,
  userRole,
  onAddClick,
  onEditClick,
  onDeleteClick,
  onUploadClick,
  onOpenCadViewer,
  onChecklistToggle,
  onChecklistDateChange,
  onSyncCloud,
  standartPartList,
  onUpdateStandartPartList,
  showToast,
  activeMonitoringTab: controlledSubTab,
  onChangeMonitoringTab,
  onOpenCustomerBarcode,
  onEditingActivityChange,
  onUpdateRequiredChecklists,
  onUpdateChecklistSchedule,
  onBulkToggleScheduleEnabled,
  onUpdatePendingNotes,
  onUpdateDelayCause,
  delaySummaries,
  onSaveDelaySummary,
  approvalRequests = [],
  onApproveRequest,
  onRejectRequest,
  columns,
  onSaveColumns,
  onCustomFieldChange,
  rolePermissions = ALL_PERMISSIONS_ENABLED,
  reviewErrorList = [],
  reviewCostList = [],
  feedbackList = [],
  kpiItems = [],
  analysis4m1eWorkspace,
  onSaveAnalysis4M1E,
  fmeaWorkspace,
  onSaveFmeaWorkspace,
  executiveWorkspace,
  onSaveExecutiveWorkspace,
  dfmaWorkspace,
  onSaveDfmaWorkspace,
  delegation4m1eWorkspace,
  onSaveDelegation4M1E,
  staffDailyFocusWorkspace,
  onSaveStaffDailyFocusNote,
  onDeleteStaffDailyFocusNote,
  onSaveStaffDailyFocusFeedback,
  meetingBriefWorkspace,
  onSaveMeetingBriefWorkspace,
  auditLogs = [],
  chatMessages = [],
  onlineSessions = [],
  staffAccounts = [],
  activeStaff = null,
  actorLabel,
  lastSavedProjectSignal = null,
  onMigrateSpks,
  onUpdateProject
}) => {
  const { lang, tx, tr, formatMonth, formatStatus } = useI18n();
  // Per-user column visibility & sticky freeze preference (available to ALL roles)
  const [userHiddenCoreCols, setUserHiddenCoreCols] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(USER_HIDDEN_CORE_COLS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((x): x is string => typeof x === 'string');
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [freezeMode, setFreezeMode] = useState<TableFreezeMode>(() => {
    try {
      const saved = localStorage.getItem(USER_FREEZE_MODE_KEY);
      if (saved === 'full' || saved === 'compact' || saved === 'none') return saved;
    } catch {
      // ignore
    }
    return 'full';
  });
  const [isUserColumnMenuOpen, setIsUserColumnMenuOpen] = useState(false);
  const userColumnMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(USER_HIDDEN_CORE_COLS_KEY, JSON.stringify(userHiddenCoreCols));
    } catch {
      // ignore
    }
  }, [userHiddenCoreCols]);

  useEffect(() => {
    try {
      localStorage.setItem(USER_FREEZE_MODE_KEY, freezeMode);
    } catch {
      // ignore
    }
  }, [freezeMode]);

  useEffect(() => {
    if (!isUserColumnMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (userColumnMenuRef.current && !userColumnMenuRef.current.contains(e.target as Node)) {
        setIsUserColumnMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isUserColumnMenuOpen]);

  // Dynamic Table Column Configuration
  const effectiveColumns = useMemo(
    () => (columns && columns.length > 0 ? columns : DEFAULT_MONITORING_COLUMNS),
    [columns]
  );
  const globalVisibleColumns = useMemo(
    () =>
      effectiveColumns.filter(
        (c) => c.visible && (rolePermissions.cadDriveLink || c.key !== '__cad__')
      ),
    [effectiveColumns, rolePermissions.cadDriveLink]
  );
  const userHiddenCoreColSet = useMemo(
    () => new Set(userHiddenCoreCols),
    [userHiddenCoreCols]
  );
  const availableToggleCoreCols = useMemo(
    () =>
      TOGGLEABLE_CORE_COLUMNS.filter((tc) =>
        globalVisibleColumns.some((gc) => gc.key === tc.key)
      ),
    [globalVisibleColumns]
  );
  const visibleColumns = useMemo(
    () => globalVisibleColumns.filter((c) => !userHiddenCoreColSet.has(c.key)),
    [globalVisibleColumns, userHiddenCoreColSet]
  );
  const activeChecklistColumns = useMemo(
    () => getActiveChecklistColumns(effectiveColumns),
    [effectiveColumns]
  );
  const activeChecklistKeys = useMemo(
    () => getActiveChecklistKeys(effectiveColumns),
    [effectiveColumns]
  );
  const customFormColumns = useMemo(
    () => getCustomFormColumns(effectiveColumns),
    [effectiveColumns]
  );
  const stickyInputColumns = useMemo(() => {
    if (freezeMode === 'none') {
      return visibleColumns.map((c) => ({ ...c, frozenWidthPx: undefined }));
    }
    if (freezeMode === 'compact') {
      const compactFreezeKeys = new Set(['__no__', 'SPK', 'Nama Project']);
      return visibleColumns.map((c) =>
        compactFreezeKeys.has(c.key) ? c : { ...c, frozenWidthPx: undefined }
      );
    }
    return visibleColumns;
  }, [visibleColumns, freezeMode]);
  const stickyOffsets = useMemo(
    () => computeStickyColumnOffsets(stickyInputColumns),
    [stickyInputColumns]
  );

  const toggleUserCoreColumn = (colKey: string) => {
    setUserHiddenCoreCols((prev) =>
      prev.includes(colKey) ? prev.filter((k) => k !== colKey) : [...prev, colKey]
    );
  };

  const applyUserColumnPreset = (preset: 'all' | 'compact' | 'checklist_focus') => {
    if (preset === 'all') {
      setUserHiddenCoreCols([]);
      return;
    }
    if (preset === 'compact') {
      setUserHiddenCoreCols(['Bulan', 'Nomor PO', 'Delivery Time', 'PIC']);
      return;
    }
    setUserHiddenCoreCols([
      'Bulan',
      'Nomor PO',
      'Customer',
      'Status',
      'Delivery Time',
      'PIC'
    ]);
  };

  const [isColumnManagerOpen, setIsColumnManagerOpen] = useState(false);
  const [isSpkMigrationOpen, setIsSpkMigrationOpen] = useState(false);
  const legacySpkCount = useMemo(
    () =>
      projects.filter((p) => {
        const s = String(p.SPK || '').trim();
        return s.length > 0 && !isCanonicalSpk(s);
      }).length,
    [projects]
  );
  const [editingCustomCell, setEditingCustomCell] = useState<{
    spk: string;
    key: string;
    label: string;
    value: string;
  } | null>(null);

  // Sub-tab state: Monitoring Drawing SPK vs Schedule SPK vs Serah Terima Standart Part vs Analisa Keterlambatan vs DFMA & Guide Desain vs Delegasi 4M+1E vs Monitor Staff vs Analisa 4M + 1E vs Analisa Eksekutif vs Ringkasan Meeting
  const [internalMonitoringTab, setInternalMonitoringTab] = useState<MonitoringSubTab>('drawingProjects');
  const activeMonitoringTab = controlledSubTab ?? internalMonitoringTab;
  const setActiveMonitoringTab = (tab: MonitoringSubTab) => {
    setInternalMonitoringTab(tab);
    if (onChangeMonitoringTab) onChangeMonitoringTab(tab);
  };
  const [scheduleModalSpk, setScheduleModalSpk] = useState<string | null>(null);
  const scheduleModalProject = useMemo(
    () => (scheduleModalSpk ? projects.find((p) => p.SPK === scheduleModalSpk) || null : null),
    [scheduleModalSpk, projects]
  );
  const [actionSidebarSpk, setActionSidebarSpk] = useState<string | null>(null);
  const [actionPanelMode, setActionPanelMode] = useState<'sidebar' | 'inline'>(() => {
    try {
      const saved = localStorage.getItem('eng_action_panel_mode_v1');
      return saved === 'inline' ? 'inline' : 'sidebar';
    } catch {
      return 'sidebar';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('eng_action_panel_mode_v1', actionPanelMode);
    } catch {
      // ignore storage errors
    }
  }, [actionPanelMode]);
  const actionSidebarProject = useMemo(
    () => (actionSidebarSpk ? projects.find((p) => p.SPK === actionSidebarSpk) || null : null),
    [actionSidebarSpk, projects]
  );
  const scheduledSpkCount = useMemo(
    () => projects.filter((p) => isProjectScheduleEnabled(p)).length,
    [projects]
  );

  const totalDelayedProjectsCount = useMemo(
    () => projects.filter((p) => Boolean(classifyDelayedProject(p))).length,
    [projects]
  );

  const isReadOnly = isReadOnlyRole(userRole);
  const canStaffMonitorTab =
    userRole === 'Manager' || (userRole === 'Supervisor' && Boolean(rolePermissions.staffActivityMonitor));
  const [hideDfmaInView, setHideDfmaInView] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eng_dfma_hidden_by_manager_v1') === 'true';
    } catch {
      return false;
    }
  });
  const handleToggleDfmaHideByManager = () => {
    if (userRole !== 'Manager') return;
    setHideDfmaInView((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('eng_dfma_hidden_by_manager_v1', next ? 'true' : 'false');
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };
  const canDfmaGuideTab =
    !isReadOnly &&
    (userRole === 'Manager' || Boolean(rolePermissions.dfmaGuide)) &&
    !(userRole === 'Manager' && hideDfmaInView);

  const visibleDelegationCount = useMemo(() => {
    const tasks = delegation4m1eWorkspace?.tasks || [];
    if (userRole === 'Manager' || userRole === 'Supervisor') {
      return tasks.filter((t) => t.status !== 'closed').length;
    }
    return tasks.filter((t) => t.status !== 'closed' && isDelegationAssignedToUser(t, activeStaff)).length;
  }, [delegation4m1eWorkspace, userRole, activeStaff]);

  const dfmaBySpk = useMemo(() => {
    const map = new Map<string, DfmaAssessment>();
    (dfmaWorkspace?.assessments || []).forEach((a) => {
      const key = String(a.relatedSpk || '').trim().toLowerCase();
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, a);
      }
    });
    return map;
  }, [dfmaWorkspace]);

  const openDelegationsBySpk = useMemo(() => {
    const map = new Map<string, number>();
    (delegation4m1eWorkspace?.tasks || []).forEach((t) => {
      if (t.status === 'closed') return;
      const key = String(t.relatedSpk || '').trim().toLowerCase();
      if (!key) return;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [delegation4m1eWorkspace]);

  const handleJumpToSpk = (spk: string) => {
    setSearchQuery(spk);
    setActiveMonitoringTab('drawingProjects');
  };

  const createDelegationFromSource = (input: CrossModuleDelegationInput) => {
    if (!delegation4m1eWorkspace || !onSaveDelegation4M1E) {
      setActiveMonitoringTab('delegation4m1e');
      return;
    }
    const existing = delegation4m1eWorkspace.tasks || [];
    const picHintLower = String(input.picHint || '').toLowerCase();
    const activeStaffMatch =
      (picHintLower
        ? staffAccounts.find((s) => s.isActive && picHintLower.includes(s.name.toLowerCase()))
        : undefined) ||
      staffAccounts.find((s) => s.isActive && s.role === 'Supervisor') ||
      staffAccounts.find((s) => s.isActive && s.role !== 'Manager');

    const nextNum = existing.length + 1;
    const newTask = normalizeDelegationTask(
      {
        id: `del4m_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        code: `DEL-4M-${String(nextNum).padStart(3, '0')}`,
        sourceCaseId: input.sourceCaseId,
        sourceCaseCode: input.sourceCaseCode,
        title: input.title,
        factor: input.factor,
        domain: input.domain,
        priority: input.priority,
        relatedSpk: input.relatedSpk || '',
        instruction: input.instruction || 'Tindak lanjuti item ini sesuai standar Engineering.',
        assigneeStaffId: activeStaffMatch?.id || '',
        assigneeName: activeStaffMatch?.name || input.picHint || 'Supervisor',
        assigneeRole: activeStaffMatch?.role || 'Supervisor',
        assignedBy: actorLabel || 'Manager',
        assignedAt: new Date().toISOString().slice(0, 10),
        dueDate: input.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        status: 'open',
        progressPct: 0
      },
      nextNum - 1
    );

    onSaveDelegation4M1E(
      {
        ...delegation4m1eWorkspace,
        tasks: [newTask, ...existing]
      },
      `Delegasikan ${input.sourceCaseCode || input.factor} → ${newTask.assigneeName}`
    );
    setActiveMonitoringTab('delegation4m1e');
    showToast(
      tr(
        `Delegasi ${newTask.code} dibuat untuk ${newTask.assigneeName}.`,
        `Delegation ${newTask.code} created for ${newTask.assigneeName}.`,
        `${newTask.assigneeName} 宛に委任タスク ${newTask.code} を作成しました。`
      ),
      'success'
    );
  };

  useEffect(() => {
    const canDelayTab = rolePermissions.delayAnalysis && !isReadOnly;
    const canManagerOnlyTab = userRole === 'Manager';
    const canDelegationTab = !isReadOnly;
    const isTabAllowed =
      (activeMonitoringTab === 'drawingProjects' && rolePermissions.monitoringSpk) ||
      (activeMonitoringTab === 'spkSchedule' && rolePermissions.monitoringSpk) ||
      (activeMonitoringTab === 'standartPartHandover' && rolePermissions.standartPart) ||
      (activeMonitoringTab === 'delayAnalysis' && canDelayTab) ||
      (activeMonitoringTab === 'dfmaGuide' && canDfmaGuideTab) ||
      (activeMonitoringTab === 'delegation4m1e' && canDelegationTab) ||
      (activeMonitoringTab === 'staffMonitor' && canStaffMonitorTab) ||
      (activeMonitoringTab === 'analysis4m1e' && canManagerOnlyTab) ||
      (activeMonitoringTab === 'executiveAnalytics' && canManagerOnlyTab) ||
      (activeMonitoringTab === 'meetingBrief' && canManagerOnlyTab) ||
      (activeMonitoringTab === 'managerCommand' && canManagerOnlyTab);

    if (!isTabAllowed) {
      const fallback: MonitoringSubTab =
        rolePermissions.monitoringSpk
          ? 'drawingProjects'
          : rolePermissions.standartPart
          ? 'standartPartHandover'
          : canDelayTab
          ? 'delayAnalysis'
          : canManagerOnlyTab
          ? 'analysis4m1e'
          : 'drawingProjects';
      if (fallback !== activeMonitoringTab) {
        setInternalMonitoringTab(fallback);
        if (onChangeMonitoringTab) onChangeMonitoringTab(fallback);
      }
    }
  }, [
    userRole,
    isReadOnly,
    canDfmaGuideTab,
    canStaffMonitorTab,
    activeMonitoringTab,
    onChangeMonitoringTab,
    rolePermissions.monitoringSpk,
    rolePermissions.standartPart,
    rolePermissions.delayAnalysis
  ]);

  // Mobile display & filter states
  const [mobileDisplayMode, setMobileDisplayMode] = useState<'cards' | 'table'>('cards');
  const [expandedChecklistSpk, setExpandedChecklistSpk] = useState<string | null>(null);
  const [showMobileFilters, setShowMobileFilters] = useState<boolean>(false);

  const canConfigureChecklist = userRole === 'Manager' || userRole === 'Supervisor';
  const [rejectingApprovalId, setRejectingApprovalId] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');

  const pendingChecklistApprovals = useMemo(
    () => approvalRequests.filter((r) => r.status === 'pending' && r.category === 'checklist_scope'),
    [approvalRequests]
  );

  const pendingSpkApprovalMap = useMemo(() => {
    const map = new Map<string, KPIApprovalRequest>();
    pendingChecklistApprovals.forEach((req) => {
      if (req.payload.projectSpk && !map.has(req.payload.projectSpk)) {
        map.set(req.payload.projectSpk, req);
      }
    });
    return map;
  }, [pendingChecklistApprovals]);

  // Quick Manager / Supervisor Required Checklist Scope Modal
  const [checklistScopeProject, setChecklistScopeProject] = useState<EngineeringProject | null>(null);
  const [scopeDraftKeys, setScopeDraftKeys] = useState<ChecklistKey[]>([...CHECKLIST_KEYS]);

  const openChecklistScopeModal = (project: EngineeringProject) => {
    if (!canConfigureChecklist) return;
    setChecklistScopeProject(project);
    const pendingReq = pendingSpkApprovalMap.get(project.SPK);
    if (userRole === 'Supervisor' && pendingReq && Array.isArray(pendingReq.payload.requiredChecklists)) {
      setScopeDraftKeys(getProjectRequiredChecklists({ requiredChecklists: pendingReq.payload.requiredChecklists }, activeChecklistKeys));
    } else {
      setScopeDraftKeys(getProjectRequiredChecklists(project, activeChecklistKeys));
    }
  };

  // Quick Pending Notes Modal state
  const [pendingNotesModalSpk, setPendingNotesModalSpk] = useState<string | null>(null);
  const [quickNoteCategory, setQuickNoteCategory] = useState<string>('list material');
  const [quickNoteText, setQuickNoteText] = useState<string>('');

  const noteCategories = useMemo(
    () => getPendingNoteCategories(activeChecklistKeys),
    [activeChecklistKeys]
  );

  const pendingNotesModalProject = useMemo(
    () => (pendingNotesModalSpk ? projects.find((p) => p.SPK === pendingNotesModalSpk) || null : null),
    [projects, pendingNotesModalSpk]
  );

  const openPendingNotesModal = (project: EngineeringProject) => {
    setQuickNoteCategory('list material');
    setQuickNoteText('');
    setPendingNotesModalSpk(project.SPK);
  };

  useEffect(() => {
    if (activeMonitoringTab !== 'drawingProjects' || !onEditingActivityChange) return;
    if (checklistScopeProject) {
      onEditingActivityChange(`Atur Checklist Wajib: ${checklistScopeProject.SPK}`);
    } else if (pendingNotesModalProject) {
      onEditingActivityChange(`Catatan Pending: ${pendingNotesModalProject.SPK}`);
    } else if (isColumnManagerOpen) {
      onEditingActivityChange('Kelola Kolom Tabel Monitoring');
    } else {
      onEditingActivityChange(null);
    }
  }, [checklistScopeProject, pendingNotesModalProject, isColumnManagerOpen, activeMonitoringTab, onEditingActivityChange]);

  // Filters state (always defaults to the current up-to-date month and year on initial load)
  const [filterMonth, setFilterMonth] = useState<string>(() => getCurrentIndonesianMonthName());
  const [filterYear, setFilterYear] = useState<string>(() => getCurrentYearString());
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [alertEnabled, setAlertEnabled] = useState<AlertCategoryVisibility>(() => readInitialAlertVisibility());
  const [filterDueSoonOnly, setFilterDueSoonOnly] = useState<boolean>(false);
  const [filterOverdueOnly, setFilterOverdueOnly] = useState<boolean>(false);
  const [includeCarryOver, setIncludeCarryOver] = useState<boolean>(() => readInitialAlertVisibility().carryOver);
  const [filterCarryOverOnly, setFilterCarryOverOnly] = useState<boolean>(false);
  const [includePendingNotes, setIncludePendingNotes] = useState<boolean>(() => readInitialAlertVisibility().pending);
  const [showPendingNotesPanel, setShowPendingNotesPanel] = useState<boolean>(true);
  const [filterPendingNotesOnly, setFilterPendingNotesOnly] = useState<boolean>(false);
  const [includeIncompleteChecklist, setIncludeIncompleteChecklist] = useState<boolean>(false);
  const [showIncompleteChecklistPanel, setShowIncompleteChecklistPanel] = useState<boolean>(false);
  const [filterIncompleteChecklistOnly, setFilterIncompleteChecklistOnly] = useState<boolean>(false);
  const [visibleRowCount, setVisibleRowCount] = useState<number>(TABLE_WINDOW_STEP);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [isAlertSidebarOpen, setIsAlertSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(USER_ALERT_SIDEBAR_OPEN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isTableFullscreen, setIsTableFullscreen] = useState<boolean>(false);
  const [isFsHeaderCollapsed, setIsFsHeaderCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eng_table_fs_header_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [isFsHeaderAnimating, setIsFsHeaderAnimating] = useState<boolean>(false);
  const fsHeaderDragStartYRef = useRef<number | null>(null);
  const fsHeaderDraggedRef = useRef<boolean>(false);
  const fsHeaderAnimTimerRef = useRef<number | null>(null);

  const setFsHeaderCollapsed = (next: boolean) => {
    setIsFsHeaderAnimating(true);
    setIsFsHeaderCollapsed(next);
    try {
      localStorage.setItem('eng_table_fs_header_collapsed', next ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
    if (fsHeaderAnimTimerRef.current) {
      window.clearTimeout(fsHeaderAnimTimerRef.current);
    }
    fsHeaderAnimTimerRef.current = window.setTimeout(() => {
      setIsFsHeaderAnimating(false);
    }, 320);
  };

  useEffect(() => {
    return () => {
      if (fsHeaderAnimTimerRef.current) {
        window.clearTimeout(fsHeaderAnimTimerRef.current);
      }
    };
  }, []);

  const handleFsSlidePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    fsHeaderDragStartYRef.current = e.clientY;
    fsHeaderDraggedRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  };

  const handleFsSlidePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (fsHeaderDragStartYRef.current === null) return;
    const deltaY = e.clientY - fsHeaderDragStartYRef.current;
    if (Math.abs(deltaY) >= 8) {
      fsHeaderDraggedRef.current = true;
    }
    if (!isFsHeaderCollapsed && deltaY <= -20) {
      fsHeaderDragStartYRef.current = null;
      setFsHeaderCollapsed(true);
    } else if (isFsHeaderCollapsed && deltaY >= 20) {
      fsHeaderDragStartYRef.current = null;
      setFsHeaderCollapsed(false);
    }
  };

  const handleFsSlidePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    fsHeaderDragStartYRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released
    }
  };

  const handleFsSlideClick = () => {
    if (fsHeaderDraggedRef.current) {
      fsHeaderDraggedRef.current = false;
      return;
    }
    setFsHeaderCollapsed(!isFsHeaderCollapsed);
  };

  const [sortSpkAsc, setSortSpkAsc] = useState<boolean>(true);
  const [deadlineNotifEnabled, setDeadlineNotifEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eng_deadline_notif_enabled') === 'true';
    } catch {
      return false;
    }
  });
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(USER_ALERT_SIDEBAR_OPEN_KEY, isAlertSidebarOpen ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [isAlertSidebarOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(USER_ALERT_CATEGORIES_KEY, JSON.stringify(alertEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [alertEnabled]);

  const toggleAlertCategoryEnabled = (key: AlertCategoryKey) => {
    setAlertEnabled((prev) => {
      const nextVal = !prev[key];
      if (!nextVal) {
        if (key === 'overdue') setFilterOverdueOnly(false);
        if (key === 'carryOver') {
          setFilterCarryOverOnly(false);
          setIncludeCarryOver(false);
        }
        if (key === 'pending') {
          setFilterPendingNotesOnly(false);
          setIncludePendingNotes(false);
        }
        if (key === 'checklist') {
          setFilterIncompleteChecklistOnly(false);
          setIncludeIncompleteChecklist(false);
        }
        if (key === 'dueSoon') setFilterDueSoonOnly(false);
        setCurrentPage(1);
      } else {
        if (key === 'carryOver') setIncludeCarryOver(true);
        if (key === 'pending') setIncludePendingNotes(true);
      }
      return { ...prev, [key]: nextVal };
    });
  };

  const disableAllAlertCategories = () => {
    setAlertEnabled({
      overdue: false,
      carryOver: false,
      pending: false,
      checklist: false,
      dueSoon: false
    });
    setFilterOverdueOnly(false);
    setFilterCarryOverOnly(false);
    setFilterPendingNotesOnly(false);
    setFilterIncompleteChecklistOnly(false);
    setFilterDueSoonOnly(false);
    setIncludeCarryOver(false);
    setIncludePendingNotes(false);
    setIncludeIncompleteChecklist(false);
    setCurrentPage(1);
  };

  const enableAllAlertCategories = () => {
    setAlertEnabled(ALL_ALERT_VISIBILITY_ON);
    setIncludeCarryOver(true);
    setIncludePendingNotes(true);
  };

  const enabledAlertCategoryCount = Object.values(alertEnabled).filter(Boolean).length;

  const activateAlertFilterOnly = (key: AlertCategoryKey) => {
    const isCurrentlyActive =
      (key === 'overdue' && filterOverdueOnly) ||
      (key === 'carryOver' && filterCarryOverOnly) ||
      (key === 'pending' && filterPendingNotesOnly) ||
      (key === 'checklist' && filterIncompleteChecklistOnly) ||
      (key === 'dueSoon' && filterDueSoonOnly);

    const nextActive = !isCurrentlyActive;
    setFilterOverdueOnly(nextActive && key === 'overdue');
    setFilterCarryOverOnly(nextActive && key === 'carryOver');
    setFilterPendingNotesOnly(nextActive && key === 'pending');
    setFilterIncompleteChecklistOnly(nextActive && key === 'checklist');
    setFilterDueSoonOnly(nextActive && key === 'dueSoon');
    if (nextActive && (key === 'overdue' || key === 'dueSoon')) {
      setFilterMonth('ALL');
    }
    setCurrentPage(1);
  };

  useEffect(() => {
    if (activeMonitoringTab !== 'drawingProjects') {
      setIsTableFullscreen(false);
    }
  }, [activeMonitoringTab]);

  useEffect(() => {
    if (!isTableFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isTableFullscreen]);

  useEffect(() => {
    if (!isAlertSidebarOpen && !isTableFullscreen && !actionSidebarSpk) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (checklistScopeProject || pendingNotesModalProject || isColumnManagerOpen) return;
      if (actionSidebarSpk) {
        setActionSidebarSpk(null);
      } else if (isAlertSidebarOpen) {
        setIsAlertSidebarOpen(false);
      } else if (isTableFullscreen) {
        setIsTableFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    actionSidebarSpk,
    isAlertSidebarOpen,
    isTableFullscreen,
    checklistScopeProject,
    pendingNotesModalProject,
    isColumnManagerOpen
  ]);

  // Pagination state
  const [currentPage, setCurrentPage] = useState<number>(1);
  const rowsPerPage = 10;

  // Chart Canvas Refs
  const chart1Ref = useRef<HTMLCanvasElement>(null);
  const chart2Ref = useRef<HTMLCanvasElement>(null);
  const chart3Ref = useRef<HTMLCanvasElement>(null);
  const chartInstancesRef = useRef<{ [key: string]: ChartJS | null }>({ c1: null, c2: null, c3: null });

  // 2D and 3D Chart View Modes
  const [globalChartDim, setGlobalChartDim] = useState<'2D' | '3D'>('2D');
  const [chart1Dim, setChart1Dim] = useState<'2D' | '3D'>('2D');
  const [chart2Dim, setChart2Dim] = useState<'2D' | '3D'>('2D');
  const [chart3Dim, setChart3Dim] = useState<'2D' | '3D'>('2D');

  // Helper for Quarter / Month expansion
  const getMonthsForFilter = (val: string): string[] | null => {
    if (!val || val === 'ALL') return null;
    if (val === 'Q1') return ['Januari', 'Februari', 'Maret'];
    if (val === 'Q2') return ['April', 'Mei', 'Juni'];
    if (val === 'Q3') return ['Juli', 'Agustus', 'September'];
    if (val === 'Q4') return ['Oktober', 'November', 'Desember'];
    return [val];
  };

  // Helper to resolve project year & month index for cross-month carry-over & Excel/Indonesian date formats
  const parseDateYearMonth = (raw?: string | null): { year: number; monthIdx: number } | null => {
    const s = String(raw ?? '').trim();
    if (!s) return null;
    const iso = /^(\d{4})[-/.](\d{1,2})/.exec(s);
    if (iso) {
      const y = Number(iso[1]);
      const m = Number(iso[2]) - 1;
      if (y >= 2000 && y <= 2100) {
        return { year: y, monthIdx: m >= 0 && m <= 11 ? m : -1 };
      }
    }
    const dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s);
    if (dmy) {
      const m = Number(dmy[2]) - 1;
      const y = Number(dmy[3]);
      if (y >= 2000 && y <= 2100) {
        return { year: y, monthIdx: m >= 0 && m <= 11 ? m : -1 };
      }
    }
    const yOnly = /^(\d{4})/.exec(s);
    if (yOnly) {
      const y = Number(yOnly[1]);
      if (y >= 2000 && y <= 2100) return { year: y, monthIdx: -1 };
    }
    return null;
  };

  const availableProjectYears = useMemo(() => {
    const yearSet = new Set<string>(['2023', '2024', '2025', '2026', '2027', '2028', '2029', '2030', getCurrentYearString()]);
    projects.forEach((p) => {
      const dateCandidates = [
        p['Delivery Time'],
        p['Target Design'],
        p['Permintaan Drawing/Design'],
        p['Tanggal Penyelesaian']
      ];
      dateCandidates.forEach((ds) => {
        const parsed = parseDateYearMonth(ds);
        if (parsed) yearSet.add(String(parsed.year));
      });
      const spkMatch = /(20\d{2})/.exec(String(p.SPK || ''));
      if (spkMatch) yearSet.add(spkMatch[1]);
    });
    return Array.from(yearSet).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const getNormalizedProjectMonth = (project: EngineeringProject): string => {
    const normalized = normalizeIndonesianMonthName(project.Bulan);
    if (normalized && FULL_MONTH_NAMES.includes(normalized)) return normalized;
    const dateCandidates = [
      project['Permintaan Drawing/Design'],
      project['Target Design'],
      project['Tanggal Penyelesaian'],
      project['Delivery Time']
    ];
    for (const ds of dateCandidates) {
      const parsed = parseDateYearMonth(ds);
      if (parsed && parsed.monthIdx >= 0) {
        return FULL_MONTH_NAMES[parsed.monthIdx];
      }
    }
    const spkMonthMatch = /^SPK-(?:20\d{2}-)?(\d{2})-/i.exec(String(project.SPK || '').trim());
    if (spkMonthMatch) {
      const mIdx = Number(spkMonthMatch[1]) - 1;
      if (mIdx >= 0 && mIdx <= 11) return FULL_MONTH_NAMES[mIdx];
    }
    return normalized;
  };

  const getProjectPeriodInfo = (project: EngineeringProject): { year: number; monthIdx: number } => {
    const currentYearNum = Number(getCurrentYearString());
    const resolvedMonthName = getNormalizedProjectMonth(project);
    const monthIdx = FULL_MONTH_NAMES.findIndex(
      (m) => m.toLowerCase() === resolvedMonthName.toLowerCase()
    );

    // Prioritize project creation/design dates over Delivery Time so Nov/Dec SPKs
    // with Delivery Time falling in the next year stay in their actual project year.
    const primaryDates = [
      project['Permintaan Drawing/Design'],
      project['Target Design'],
      project['Tanggal Penyelesaian']
    ];
    let resolvedYear: number | null = null;
    for (const ds of primaryDates) {
      const parsed = parseDateYearMonth(ds);
      if (parsed) {
        resolvedYear = parsed.year;
        break;
      }
    }
    if (resolvedYear === null) {
      const spkMatch = /(20\d{2})/.exec(String(project.SPK || ''));
      if (spkMatch) resolvedYear = Number(spkMatch[1]);
    }
    if (resolvedYear === null) {
      const deliveryParsed = parseDateYearMonth(project['Delivery Time']);
      if (deliveryParsed) {
        // e.g. Bulan = November (10) with Delivery Time = 2027-01 (0) -> actual project year is 2026
        if (monthIdx >= 0 && deliveryParsed.monthIdx >= 0 && deliveryParsed.monthIdx < monthIdx) {
          resolvedYear = deliveryParsed.year - 1;
        } else {
          resolvedYear = deliveryParsed.year;
        }
      }
    }
    return {
      year: resolvedYear ?? currentYearNum,
      monthIdx
    };
  };

  const isCarryOverBeforePeriod = (
    project: EngineeringProject,
    targetYear: number,
    targetMonthIdx: number
  ): boolean => {
    if (project.Status !== 'In Progress' && project.Status !== 'Revisi') return false;
    const { year: pYear, monthIdx: pMonthIdx } = getProjectPeriodInfo(project);
    if (pYear < targetYear) return true;
    if (pYear === targetYear && pMonthIdx >= 0 && pMonthIdx < targetMonthIdx) return true;
    return false;
  };

  const currentRealMonthName = getCurrentIndonesianMonthName();
  const currentRealMonthIdx = FULL_MONTH_NAMES.indexOf(currentRealMonthName);
  const currentRealYearNum = Number(getCurrentYearString());

  // Unfinished projects from months prior to the current real-world month (Status: In Progress / Revisi)
  const carryOverPendingProjects = useMemo(() => {
    return projects
      .filter((p) => isCarryOverBeforePeriod(p, currentRealYearNum, currentRealMonthIdx))
      .sort((a, b) => {
        const pa = getProjectPeriodInfo(a);
        const pb = getProjectPeriodInfo(b);
        if (pa.year !== pb.year) return pa.year - pb.year;
        if (pa.monthIdx !== pb.monthIdx) return pa.monthIdx - pb.monthIdx;
        return a.SPK.localeCompare(b.SPK, undefined, { numeric: true });
      });
  }, [projects, currentRealYearNum, currentRealMonthIdx]);

  const carryOverPendingSpkSet = useMemo(
    () => new Set(carryOverPendingProjects.map((p) => p.SPK)),
    [carryOverPendingProjects]
  );

  // Determine whether the active filter targets a specific single month (e.g. 'Desember')
  const activeSingleMonthIdx = useMemo(() => {
    return FULL_MONTH_NAMES.indexOf(filterMonth);
  }, [filterMonth]);

  const isCarryOverInActiveView = (project: EngineeringProject): boolean => {
    if (activeSingleMonthIdx >= 0) {
      const targetYear = filterYear ? Number(filterYear) : currentRealYearNum;
      return isCarryOverBeforePeriod(project, targetYear, activeSingleMonthIdx);
    }
    return carryOverPendingSpkSet.has(project.SPK);
  };

  const isPendingNotesCarryOverBeforePeriod = (
    project: EngineeringProject,
    targetYear: number,
    targetMonthIdx: number
  ): boolean => {
    if (getOpenPendingNotes(project).length === 0) return false;
    const { year: pYear, monthIdx: pMonthIdx } = getProjectPeriodInfo(project);
    if (pYear < targetYear) return true;
    if (pYear === targetYear && pMonthIdx >= 0 && pMonthIdx < targetMonthIdx) return true;
    return false;
  };

  const isPendingNoteCarryOverInActiveView = (project: EngineeringProject): boolean => {
    if (!rolePermissions.pendingNotes || getOpenPendingNotes(project).length === 0) return false;
    if (activeSingleMonthIdx >= 0) {
      const targetYear = filterYear ? Number(filterYear) : currentRealYearNum;
      return isPendingNotesCarryOverBeforePeriod(project, targetYear, activeSingleMonthIdx);
    }
    return isPendingNotesCarryOverBeforePeriod(project, currentRealYearNum, currentRealMonthIdx);
  };

  const projectsWithOpenPendingNotes = useMemo(() => {
    return projects
      .filter((p) => getOpenPendingNotes(p).length > 0)
      .sort((a, b) => {
        const diff = getOpenPendingNotes(b).length - getOpenPendingNotes(a).length;
        if (diff !== 0) return diff;
        return a.SPK.localeCompare(b.SPK, undefined, { numeric: true });
      });
  }, [projects]);

  const crossMonthPendingNotesProjects = useMemo(() => {
    return projectsWithOpenPendingNotes.filter((p) =>
      isPendingNotesCarryOverBeforePeriod(p, currentRealYearNum, currentRealMonthIdx)
    );
  }, [projectsWithOpenPendingNotes, currentRealYearNum, currentRealMonthIdx]);

  const totalOpenPendingNotesCount = useMemo(
    () => projectsWithOpenPendingNotes.reduce((sum, p) => sum + getOpenPendingNotes(p).length, 0),
    [projectsWithOpenPendingNotes]
  );

  const pendingNotesSpkSet = useMemo(
    () => new Set(projectsWithOpenPendingNotes.map((p) => p.SPK)),
    [projectsWithOpenPendingNotes]
  );

  const isIncompleteChecklistProject = (project: EngineeringProject): boolean => {
    if (project.Status === 'Batal') return false;
    const prog = getProjectChecklistProgress(project, activeChecklistKeys);
    return prog.totalRequired > 0 && prog.completedCount < prog.totalRequired;
  };

  const matchesProjectYear = (project: EngineeringProject, yearStr: string): boolean => {
    if (!yearStr) return true;
    const dateStr =
      project['Permintaan Drawing/Design'] ||
      project['Target Design'] ||
      project['Delivery Time'] ||
      '';
    const periodInfo = getProjectPeriodInfo(project);
    return (
      periodInfo.year === Number(yearStr) ||
      (Boolean(dateStr) && dateStr.startsWith(yearStr)) ||
      Boolean(project.SPK && project.SPK.includes(yearStr))
    );
  };

  const isIncompleteChecklistCarryOverBeforePeriod = (
    project: EngineeringProject,
    targetYear: number,
    targetMonthIdx: number
  ): boolean => {
    if (!isIncompleteChecklistProject(project)) return false;
    const { year: pYear, monthIdx: pMonthIdx } = getProjectPeriodInfo(project);
    if (pYear < targetYear) return true;
    if (pYear === targetYear && pMonthIdx >= 0 && pMonthIdx < targetMonthIdx) return true;
    return false;
  };

  const isIncompleteChecklistCarryOverInActiveView = (project: EngineeringProject): boolean => {
    if (!isIncompleteChecklistProject(project)) return false;
    if (filterYear && !matchesProjectYear(project, filterYear)) return false;
    if (filterIncompleteChecklistOnly) return true;
    if (activeSingleMonthIdx >= 0) {
      const targetYear = filterYear ? Number(filterYear) : currentRealYearNum;
      return isIncompleteChecklistCarryOverBeforePeriod(project, targetYear, activeSingleMonthIdx);
    }
    return true;
  };

  // All incomplete non-Batal checklist projects within the active filterYear (single source of truth)
  const incompleteChecklistAllProjects = useMemo(() => {
    return projects
      .filter((p) => isIncompleteChecklistProject(p) && matchesProjectYear(p, filterYear))
      .sort((a, b) => {
        const pa = getProjectPeriodInfo(a);
        const pb = getProjectPeriodInfo(b);
        if (pa.year !== pb.year) return pa.year - pb.year;
        if (pa.monthIdx !== pb.monthIdx) return pa.monthIdx - pb.monthIdx;
        return a.SPK.localeCompare(b.SPK, undefined, { numeric: true });
      });
  }, [projects, activeChecklistKeys, filterYear]);

  const incompleteChecklistMonthOptions = useMemo(() => {
    const counts = new Map<string, { month: string; count: number; monthIdx: number }>();
    incompleteChecklistAllProjects.forEach((p) => {
      const monthName = getNormalizedProjectMonth(p);
      if (!monthName) return;
      const monthIdx = FULL_MONTH_NAMES.findIndex((m) => m.toLowerCase() === monthName.toLowerCase());
      const existing = counts.get(monthName.toLowerCase());
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(monthName.toLowerCase(), {
          month: monthIdx >= 0 ? FULL_MONTH_NAMES[monthIdx] : monthName,
          count: 1,
          monthIdx: monthIdx >= 0 ? monthIdx : 99
        });
      }
    });
    return Array.from(counts.values()).sort((a, b) => a.monthIdx - b.monthIdx);
  }, [incompleteChecklistAllProjects]);

  // Unified with the main top filterMonth & filterYear controls (no separate hidden localStorage lock)
  const incompleteChecklistCarryOverProjects = useMemo(() => {
    const allowedMonths = getMonthsForFilter(filterMonth);
    if (!allowedMonths) return incompleteChecklistAllProjects;
    return incompleteChecklistAllProjects.filter((p) =>
      allowedMonths.includes(getNormalizedProjectMonth(p))
    );
  }, [incompleteChecklistAllProjects, filterMonth]);

  const incompleteChecklistCarryOverSpkSet = useMemo(
    () => new Set(incompleteChecklistCarryOverProjects.map((p) => p.SPK)),
    [incompleteChecklistCarryOverProjects]
  );

  // Filtered dataset for statistics & table (uses deferredSearchQuery so typing stays instant)
  const filteredProjects = useMemo(() => {
    const allowedMonths = getMonthsForFilter(filterMonth);
    const activeTargetYear = filterYear ? Number(filterYear) : currentRealYearNum;

    return projects.filter((item) => {
      const isCarryOverForMonth =
        activeSingleMonthIdx >= 0 && isCarryOverBeforePeriod(item, activeTargetYear, activeSingleMonthIdx);
      const isPendingNoteCarryOverForMonth =
        rolePermissions.pendingNotes &&
        activeSingleMonthIdx >= 0 &&
        isPendingNotesCarryOverBeforePeriod(item, activeTargetYear, activeSingleMonthIdx);
      const isIncompleteChecklistCarryOverForMonth =
        activeSingleMonthIdx >= 0 &&
        matchesProjectYear(item, filterYear) &&
        isIncompleteChecklistCarryOverBeforePeriod(item, activeTargetYear, activeSingleMonthIdx);

      // Dedicated Carry-Over, Pending Notes, or Incomplete Checklist filter modes
      if (filterPendingNotesOnly) {
        if (!pendingNotesSpkSet.has(item.SPK)) {
          return false;
        }
      } else if (filterCarryOverOnly) {
        if (!carryOverPendingSpkSet.has(item.SPK)) {
          return false;
        }
      } else if (filterIncompleteChecklistOnly) {
        if (!incompleteChecklistCarryOverSpkSet.has(item.SPK)) {
          return false;
        }
      } else {
        // Month (plus automatic carry-over, open pending notes, & optional prior-month incomplete checklist when viewing a single month)
        if (allowedMonths) {
          const matchesMonth = allowedMonths.includes(getNormalizedProjectMonth(item));
          const allowAsCarryOver = includeCarryOver && isCarryOverForMonth;
          const allowAsPendingNoteCarryOver = includePendingNotes && isPendingNoteCarryOverForMonth;
          const allowAsIncompleteChecklist =
            includeIncompleteChecklist && isIncompleteChecklistCarryOverForMonth;
          if (!matchesMonth && !allowAsCarryOver && !allowAsPendingNoteCarryOver && !allowAsIncompleteChecklist) {
            return false;
          }
        }
        // Year (allow cross-year carry-overs / open pending notes when viewing current year)
        if (filterYear) {
          const matchYear = matchesProjectYear(item, filterYear);
          const allowCrossYearCarryOver = includeCarryOver && isCarryOverForMonth;
          const allowCrossYearPendingNote = includePendingNotes && isPendingNoteCarryOverForMonth;
          if (!matchYear && !allowCrossYearCarryOver && !allowCrossYearPendingNote) {
            return false;
          }
        }
      }

      // Status
      if (filterStatus && item.Status !== filterStatus) {
        return false;
      }
      // Unified search: SPK, Customer, Nama Project, Nomor PO, PIC, Keterangan, Pending Notes + custom text fields
      const q = deferredSearchQuery.trim().toLowerCase();
      if (q) {
        const customSearchValues = customFormColumns
          .filter((col) => col.inputType === 'text' || col.inputType === 'number')
          .map((col) => item[col.key]);
        const pendingNoteSearchValues = getProjectPendingNotes(item).map(
          (n) => `${n.category} ${n.note}`
        );
        const searchable = [
          item.SPK,
          ...(item.legacySpks || []),
          item.Customer,
          item['Nama Project'],
          item['Nomor PO'],
          item.PIC,
          item.keterangan,
          ...pendingNoteSearchValues,
          ...customSearchValues
        ]
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== '')
          .join(' ')
          .toLowerCase();
        const tokens = q.split(/\s+/).filter(Boolean);
        if (!tokens.every((token) => searchable.includes(token))) {
          return false;
        }
      }
      // Filter khusus deadline <= 3 hari
      if (filterDueSoonOnly) {
        const deadlineInfo = getTargetDesignDeadlineInfo(item['Target Design'], item.Status);
        if (deadlineInfo?.kind !== 'soon') {
          return false;
        }
      }
      // Filter khusus milestone overdue
      if (filterOverdueOnly) {
        const milestoneStatus = calculateProjectMilestoneOverdue(item['Target Design'], item.Status);
        if (!milestoneStatus.isOverdue) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => {
      const cmp = a.SPK.localeCompare(b.SPK, undefined, { numeric: true });
      return sortSpkAsc ? cmp : -cmp;
    });
  }, [
    projects,
    filterMonth,
    filterYear,
    filterStatus,
    deferredSearchQuery,
    filterDueSoonOnly,
    filterOverdueOnly,
    includeCarryOver,
    filterCarryOverOnly,
    includePendingNotes,
    filterPendingNotesOnly,
    includeIncompleteChecklist,
    filterIncompleteChecklistOnly,
    rolePermissions.pendingNotes,
    carryOverPendingSpkSet,
    pendingNotesSpkSet,
    incompleteChecklistCarryOverSpkSet,
    activeChecklistKeys,
    activeSingleMonthIdx,
    currentRealYearNum,
    sortSpkAsc,
    customFormColumns
  ]);

  // Smart year-end hand-off summary when a newly opened year/period has no projects yet
  const yearEndHandoffInfo = useMemo(() => {
    if (
      filteredProjects.length > 0 ||
      !filterYear ||
      searchQuery.trim() !== '' ||
      filterStatus !== '' ||
      filterDueSoonOnly ||
      filterOverdueOnly
    ) {
      return null;
    }
    const targetYearNum = Number(filterYear);
    if (!Number.isFinite(targetYearNum)) return null;
    const prevYearCandidates = new Map<
      number,
      { total: number; unfinished: number; incompleteChecklist: number }
    >();
    projects.forEach((p) => {
      const y = getProjectPeriodInfo(p).year;
      if (y >= targetYearNum) return;
      const cur = prevYearCandidates.get(y) || {
        total: 0,
        unfinished: 0,
        incompleteChecklist: 0
      };
      cur.total += 1;
      if (carryOverPendingSpkSet.has(p.SPK)) {
        cur.unfinished += 1;
      }
      if (isIncompleteChecklistProject(p)) {
        cur.incompleteChecklist += 1;
      }
      prevYearCandidates.set(y, cur);
    });
    if (prevYearCandidates.size === 0) return null;
    const latestPrevYear = Math.max(...Array.from(prevYearCandidates.keys()));
    const summary = prevYearCandidates.get(latestPrevYear)!;
    return {
      prevYear: String(latestPrevYear),
      ...summary
    };
  }, [
    filteredProjects.length,
    filterYear,
    searchQuery,
    filterStatus,
    filterDueSoonOnly,
    filterOverdueOnly,
    projects,
    carryOverPendingSpkSet,
    activeChecklistKeys
  ]);

  // Projects whose Target Design milestone is overdue compared to current date (excluding Selesai)
  const overdueProjects = useMemo(() => {
    return projects
      .map((project) => ({
        project,
        milestone: calculateProjectMilestoneOverdue(project['Target Design'], project.Status)
      }))
      .filter((entry) => entry.milestone.isOverdue)
      .sort((a, b) => b.milestone.daysOverdue - a.milestone.daysOverdue);
  }, [projects]);

  // Projects with Target Design within 3 days (0..3 days from today) and not Selesai
  const dueSoonProjects = useMemo(() => {
    return projects
      .map((project) => ({
        project,
        deadline: getTargetDesignDeadlineInfo(project['Target Design'], project.Status)
      }))
      .filter(
        (entry): entry is { project: EngineeringProject; deadline: DeadlineAlertInfo & { kind: 'soon' } } =>
          entry.deadline?.kind === 'soon'
      )
      .sort((a, b) => a.deadline.diffDays - b.deadline.diffDays);
  }, [projects]);

  const hasCompactAlertStripContent =
    (alertEnabled.overdue && overdueProjects.length > 0) ||
    (alertEnabled.carryOver && carryOverPendingProjects.length > 0) ||
    (alertEnabled.pending && rolePermissions.pendingNotes && projectsWithOpenPendingNotes.length > 0) ||
    (alertEnabled.checklist && incompleteChecklistAllProjects.length > 0) ||
    (alertEnabled.dueSoon && dueSoonProjects.length > 0) ||
    enabledAlertCategoryCount < 5 ||
    Boolean(notifFeedback);

  const renderCompactAlertStrip = (withExitFullscreen = false) => {
    if (!hasCompactAlertStripContent && !withExitFullscreen) return null;
    return (
      <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {alertEnabled.overdue && overdueProjects.length > 0 && (
            <button
              type="button"
              onClick={() => activateAlertFilterOnly('overdue')}
              title={
                filterOverdueOnly
                  ? tr('Klik untuk menonaktifkan filter Overdue', 'Click to deactivate Overdue filter', '超過フィルターを解除')
                  : tr('Klik untuk mengaktifkan filter Overdue', 'Click to activate Overdue filter', '超過フィルターを有効化')
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                filterOverdueOnly
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
              }`}
            >
              {filterOverdueOnly ? <Check className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
              <span>{tr('Overdue', 'Overdue', '超過')}</span>
              <span className={`px-1.5 py-0.2 rounded-md font-mono tabular-nums ${filterOverdueOnly ? 'bg-white/25 text-white' : 'bg-white text-rose-700'}`}>
                {overdueProjects.length}
              </span>
            </button>
          )}

          {alertEnabled.carryOver && carryOverPendingProjects.length > 0 && (
            <button
              type="button"
              onClick={() => activateAlertFilterOnly('carryOver')}
              title={
                filterCarryOverOnly
                  ? tr('Klik untuk menonaktifkan filter Carry-Over', 'Click to deactivate Carry-Over filter', '繰越フィルターを解除')
                  : tr('Klik untuk mengaktifkan filter Carry-Over', 'Click to activate Carry-Over filter', '繰越フィルターを有効化')
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                filterCarryOverOnly
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              {filterCarryOverOnly ? <Check className="w-3.5 h-3.5 shrink-0" /> : <History className="w-3.5 h-3.5 shrink-0" />}
              <span>{tr('Carry-Over', 'Carry-Over', '繰越')}</span>
              <span className={`px-1.5 py-0.2 rounded-md font-mono tabular-nums ${filterCarryOverOnly ? 'bg-white/25 text-white' : 'bg-white text-indigo-700'}`}>
                {carryOverPendingProjects.length}
              </span>
            </button>
          )}

          {alertEnabled.pending && rolePermissions.pendingNotes && projectsWithOpenPendingNotes.length > 0 && (
            <button
              type="button"
              onClick={() => activateAlertFilterOnly('pending')}
              title={
                filterPendingNotesOnly
                  ? tr('Klik untuk menonaktifkan filter Pending', 'Click to deactivate Pending filter', '保留フィルターを解除')
                  : tr('Klik untuk mengaktifkan filter Pending', 'Click to activate Pending filter', '保留フィルターを有効化')
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                filterPendingNotesOnly
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
              }`}
            >
              {filterPendingNotesOnly ? <Check className="w-3.5 h-3.5 shrink-0" /> : <ClipboardList className="w-3.5 h-3.5 shrink-0" />}
              <span>{tr('Pending', 'Pending', '保留')}</span>
              <span className={`px-1.5 py-0.2 rounded-md font-mono tabular-nums ${filterPendingNotesOnly ? 'bg-white/25 text-white' : 'bg-white text-amber-800'}`}>
                {projectsWithOpenPendingNotes.length}
              </span>
            </button>
          )}

          {alertEnabled.checklist && incompleteChecklistAllProjects.length > 0 && (
            <button
              type="button"
              onClick={() => activateAlertFilterOnly('checklist')}
              title={
                filterIncompleteChecklistOnly
                  ? tr('Klik untuk menonaktifkan filter Checklist <100%', 'Click to deactivate Incomplete Checklist filter', '未完了チェックフィルターを解除')
                  : tr('Klik untuk mengaktifkan filter Checklist <100%', 'Click to activate Incomplete Checklist filter', '未完了チェックフィルターを有効化')
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                filterIncompleteChecklistOnly
                  ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs'
                  : 'bg-cyan-50 text-cyan-900 border-cyan-200 hover:bg-cyan-100'
              }`}
            >
              {filterIncompleteChecklistOnly ? <Check className="w-3.5 h-3.5 shrink-0" /> : <ListChecks className="w-3.5 h-3.5 shrink-0" />}
              <span>{tr('Checklist <100%', '<100% Checklist', '未完了チェック')}</span>
              <span className={`px-1.5 py-0.2 rounded-md font-mono tabular-nums ${filterIncompleteChecklistOnly ? 'bg-white/25 text-white' : 'bg-white text-cyan-800'}`}>
                {incompleteChecklistCarryOverProjects.length}
              </span>
              {filterYear && (
                <span className="text-[10px] font-semibold opacity-90">
                  · {filterYear}
                </span>
              )}
              {!includeIncompleteChecklist && !filterIncompleteChecklistOnly && (
                <span className="text-[10px] font-semibold text-cyan-700/90">
                  ({tr('Hide', 'Hidden', '非表示')})
                </span>
              )}
            </button>
          )}

          {alertEnabled.dueSoon && dueSoonProjects.length > 0 && (
            <button
              type="button"
              onClick={() => activateAlertFilterOnly('dueSoon')}
              title={
                filterDueSoonOnly
                  ? tr('Klik untuk menonaktifkan filter Proyek Mendekati (≤3 Hari)', 'Click to deactivate Due Soon (≤3 Days) filter', '期限間近(3日以内)フィルターを解除')
                  : tr('Klik untuk mengaktifkan filter Proyek Mendekati (≤3 Hari)', 'Click to activate Due Soon (≤3 Days) filter', '期限間近(3日以内)フィルターを有効化')
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                filterDueSoonOnly
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-amber-50/80 text-amber-900 border-amber-200 hover:bg-amber-100'
              }`}
            >
              {filterDueSoonOnly ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Clock3 className="w-3.5 h-3.5 shrink-0" />}
              <span>{tr('Proyek Mendekati ≤3 Hari', 'Due Soon ≤3d', '期限間近3日')}</span>
              <span className={`px-1.5 py-0.2 rounded-md font-mono tabular-nums ${filterDueSoonOnly ? 'bg-white/25 text-white' : 'bg-white text-amber-800'}`}>
                {dueSoonProjects.length}
              </span>
            </button>
          )}

          {enabledAlertCategoryCount === 0 && (
            <span className="text-[11px] font-semibold text-slate-400 italic">
              {tr('Semua peringatan dinonaktifkan', 'All alerts turned off', 'すべての警告がオフです')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto ml-0 sm:ml-auto">
          {(filterOverdueOnly ||
            filterCarryOverOnly ||
            filterPendingNotesOnly ||
            filterIncompleteChecklistOnly ||
            filterDueSoonOnly) && (
            <button
              type="button"
              onClick={() => {
                setFilterOverdueOnly(false);
                setFilterCarryOverOnly(false);
                setFilterPendingNotesOnly(false);
                setFilterIncompleteChecklistOnly(false);
                setFilterDueSoonOnly(false);
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition"
            >
              <X className="w-3 h-3" />
              <span>{tr('Reset Filter Peringatan', 'Reset Alert Filters', '警告フィルター解除')}</span>
            </button>
          )}

          {notifFeedback && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{notifFeedback}</span>
              <button
                type="button"
                onClick={() => setNotifFeedback(null)}
                className="text-slate-400 hover:text-slate-700"
                aria-label={tr('Tutup pesan notifikasi', 'Close notification message', '通知メッセージを閉じる')}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => (enabledAlertCategoryCount > 0 ? disableAllAlertCategories() : enableAllAlertCategories())}
            title={
              enabledAlertCategoryCount > 0
                ? tr(
                    'Nonaktifkan sekaligus Overdue, Carry-Over, Pending, Checklist <100%, dan Proyek Mendekati (≤3 Hari)',
                    'Turn off Overdue, Carry-Over, Pending, <100% Checklist, and Due Soon (≤3d) at once',
                    '超過・繰越・保留・未完了チェック・期限間近をすべてオフにする'
                  )
                : tr(
                    'Aktifkan kembali semua kategori peringatan',
                    'Re-enable all alert categories',
                    'すべての警告カテゴリを再度有効にする'
                  )
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition shrink-0 ${
              enabledAlertCategoryCount > 0
                ? 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
            }`}
          >
            {enabledAlertCategoryCount > 0 ? (
              <>
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>{tr('Nonaktifkan Semua', 'Turn Off All', 'すべてオフ')}</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>{tr('Aktifkan Semua', 'Turn On All', 'すべてオン')}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsAlertSidebarOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition shrink-0"
          >
            {isAlertSidebarOpen ? (
              <PanelRightClose className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            )}
            <span>
              {isAlertSidebarOpen
                ? tr('Tutup Peringatan', 'Hide Alerts', '警告を閉じる')
                : tr('Panel Peringatan', 'Alerts Panel', '警告パネル')}
            </span>
            {enabledAlertCategoryCount < 5 && (
              <span className="px-1.5 py-0.2 rounded-md bg-white/15 text-amber-200 text-[10px] font-mono tabular-nums">
                {enabledAlertCategoryCount}/5
              </span>
            )}
          </button>

          {withExitFullscreen && !isReadOnly && (
            <button
              type="button"
              onClick={onAddClick}
              title={tr('Tambah data SPK baru', 'Add new SPK data', '新しいSPKデータを追加')}
              className="theme-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold shadow-xs transition shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{tx('Tambah Data')}</span>
            </button>
          )}

          {withExitFullscreen && (
            <button
              type="button"
              onClick={() => setIsTableFullscreen(false)}
              title={tr('Keluar dari mode layar penuh (Esc)', 'Exit fullscreen mode (Esc)', '全画面モードを終了 (Esc)')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition shrink-0"
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              <span>{tr('Keluar (Esc)', 'Exit (Esc)', '終了 (Esc)')}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const sendLocalDeadlineNotification = (
    items: Array<{ project: EngineeringProject; deadline: DeadlineAlertInfo & { kind: 'soon' } }>,
    force = false
  ) => {
    if (items.length === 0) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const sig = `${todayKey}|${items.map((i) => `${i.project.SPK}:${i.deadline.diffDays}`).join(',')}`;

    try {
      if (!force && localStorage.getItem('eng_deadline_notif_last_sig') === sig) {
        return;
      }
      const preview = items
        .slice(0, 3)
        .map((i) => `${i.project.SPK} (${i.deadline.label})`)
        .join(', ');
      const extra = items.length > 3 ? ` +${items.length - 3} ${tr('proyek lain', 'more projects', '件の他案件')}` : '';
      new Notification(`${tr('Pengingat Target Design', 'Target Design Reminder', '設計期限リマインダー')} (${items.length} ${tr('Proyek', 'Projects', '案件')})`, {
        body: `${tr('Mendekati batas Target Design (≤3 hari)', 'Approaching Target Design deadline (≤3 days)', '設計目標期限間近（3日以内）')}: ${preview}${extra}`,
        tag: 'engineering-target-design-reminder'
      });
      localStorage.setItem('eng_deadline_notif_last_sig', sig);
    } catch {
      // Ignore Notification construction errors in restricted contexts
    }
  };

  useEffect(() => {
    if (!deadlineNotifEnabled || dueSoonProjects.length === 0) return;
    sendLocalDeadlineNotification(dueSoonProjects, false);
  }, [deadlineNotifEnabled, dueSoonProjects]);

  const handleToggleDeadlineNotif = async () => {
    setNotifFeedback(null);
    if (deadlineNotifEnabled) {
      setDeadlineNotifEnabled(false);
      try {
        localStorage.setItem('eng_deadline_notif_enabled', 'false');
      } catch {
        // Ignore storage error
      }
      setNotifFeedback(tr(
        'Notifikasi browser dimatikan. Badge pengingat tetap tampil di daftar proyek.',
        'Browser notifications turned off. Reminder badges remain visible in the project list.',
        'ブラウザ通知をオフにしました。案件一覧のリマインダーバッジは引き続き表示されます。'
      ));
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifFeedback(tr(
        'Browser tidak mendukung Notification API. Gunakan badge pengingat di daftar proyek.',
        'Browser does not support Notification API. Use reminder badges in the project list.',
        'このブラウザは通知APIに非対応です。一覧のリマインダーバッジをご利用ください。'
      ));
      return;
    }

    try {
      if (Notification.permission === 'granted') {
        setDeadlineNotifEnabled(true);
        localStorage.setItem('eng_deadline_notif_enabled', 'true');
        if (dueSoonProjects.length > 0) {
          sendLocalDeadlineNotification(dueSoonProjects, true);
          setNotifFeedback(tr(
            `Notifikasi lokal aktif (${dueSoonProjects.length} proyek Target Design ≤3 hari).`,
            `Local notifications active (${dueSoonProjects.length} projects Target Design ≤3 days).`,
            `ローカル通知が有効です（設計目標3日以内：${dueSoonProjects.length}件）。`
          ));
        } else {
          setNotifFeedback(tr(
            'Notifikasi lokal aktif. Anda akan diingatkan saat ada Target Design ≤3 hari.',
            'Local notifications active. You will be alerted when Target Design is ≤3 days away.',
            'ローカル通知が有効です。設計目標3日以内の案件がある際に通知されます。'
          ));
        }
        return;
      }

      if (Notification.permission === 'denied') {
        setNotifFeedback(tr(
          'Izin notifikasi diblokir oleh browser. Aktifkan izin situs atau pantau badge H-3 di tabel/kartu.',
          'Notification permission is blocked by browser. Enable site permission or monitor H-3 badges.',
          'ブラウザで通知許可がブロックされています。サイト許可を有効にするかH-3バッジをご確認ください。'
        ));
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setDeadlineNotifEnabled(true);
        localStorage.setItem('eng_deadline_notif_enabled', 'true');
        if (dueSoonProjects.length > 0) {
          sendLocalDeadlineNotification(dueSoonProjects, true);
          setNotifFeedback(tr(
            `Notifikasi lokal aktif (${dueSoonProjects.length} proyek Target Design ≤3 hari).`,
            `Local notifications active (${dueSoonProjects.length} projects Target Design ≤3 days).`,
            `ローカル通知が有効です（設計目標3日以内：${dueSoonProjects.length}件）。`
          ));
        } else {
          setNotifFeedback(tr(
            'Notifikasi lokal aktif untuk Target Design ≤3 hari.',
            'Local notifications active for Target Design ≤3 days.',
            '設計目標3日以内のローカル通知を有効にしました。'
          ));
        }
      } else {
        setNotifFeedback(tr(
          'Izin notifikasi browser tidak diaktifkan. Badge H-3 tetap tampil di daftar proyek.',
          'Browser notification permission was not enabled. H-3 badges remain visible in the list.',
          'ブラウザ通知が許可されませんでした。案件一覧のH-3バッジは引き続き表示されます。'
        ));
      }
    } catch {
      setNotifFeedback(tr(
        'Notifikasi browser dibatasi pada tampilan iframe ini; gunakan badge H-3 di daftar proyek.',
        'Browser notifications are restricted in this iframe view; use H-3 badges in the project list.',
        'この表示環境ではブラウザ通知が制限されています。案件一覧のH-3バッジをご利用ください。'
      ));
    }
  };

  // Summary Metrics
  const stats = useMemo(() => {
    const total = filteredProjects.length;
    const onProgress = filteredProjects.filter((d) => d.Status === 'In Progress').length;
    const done = filteredProjects.filter((d) => d.Status === 'Selesai').length;
    const revisi = filteredProjects.filter((d) => d.Status === 'Revisi').length;
    const batal = filteredProjects.filter((d) => d.Status === 'Batal').length;
    const overdue = filteredProjects.filter((d) => getTargetDesignDeadlineInfo(d['Target Design'], d.Status)?.kind === 'overdue').length;

    return { total, onProgress, done, overdue, revisi, batal };
  }, [filteredProjects]);

  // Executive summary data for Manager AI Insights
  const monitoringSummary = useMemo(() => {
    const totalQty = filteredProjects.reduce((sum, p) => sum + Number(p['Qty Drawing'] || 0), 0);
    const topCustomers = Object.entries(
      filteredProjects.reduce((acc, p) => {
        const c = p.Customer || 'Unknown';
        acc[c] = (acc[c] || 0) + Number(p['Qty Drawing'] || 0);
        return acc;
      }, {} as Record<string, number>)
    ).sort((a, b) => b[1] - a[1]).slice(0, 5);

    return {
      period: `${filterMonth === 'ALL' ? 'Semua Bulan (Januari - Desember)' : filterMonth} ${filterYear ? `Tahun ${filterYear}` : ''}`,
      totalProjects: stats.total,
      onProgress: stats.onProgress,
      doneProjects: stats.done,
      overdueProjects: stats.overdue,
      revisiProjects: stats.revisi,
      cancelledProjects: stats.batal,
      totalQtyDrawing: totalQty,
      topCustomersByDrawing: topCustomers.map(([cust, qty]) => `${cust}: ${qty} lembar dwg`),
      recentProjects: filteredProjects.slice(0, 6).map((p) => ({
        spk: p.SPK,
        customer: p.Customer,
        project: p['Nama Project'],
        status: p.Status,
        targetDesign: p['Target Design'],
        qty: p['Qty Drawing']
      }))
    };
  }, [filteredProjects, stats, filterMonth, filterYear]);

  // Single scrollable page with lightweight progressive row windowing (keeps large tables smooth)
  useEffect(() => {
    setVisibleRowCount(TABLE_WINDOW_STEP);
  }, [
    filterMonth,
    filterYear,
    filterStatus,
    deferredSearchQuery,
    filterDueSoonOnly,
    filterOverdueOnly,
    filterCarryOverOnly,
    filterPendingNotesOnly,
    filterIncompleteChecklistOnly,
    includeIncompleteChecklist,
    sortSpkAsc,
    isTableFullscreen
  ]);

  const totalPages = 1;
  // Auto-reveal newly added or updated project if active filters or row windowing would hide it
  const handledSavedNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!lastSavedProjectSignal || lastSavedProjectSignal.nonce === handledSavedNonceRef.current) {
      return;
    }
    handledSavedNonceRef.current = lastSavedProjectSignal.nonce;
    const savedMonth = normalizeIndonesianMonthName(lastSavedProjectSignal.month);
    const savedYear = String(lastSavedProjectSignal.year || '').trim();
    const savedSpk = String(lastSavedProjectSignal.spk || '').trim();

    if (activeMonitoringTab !== 'drawingProjects') {
      setActiveMonitoringTab('drawingProjects');
    }
    const allowedMonths = getMonthsForFilter(filterMonth);
    if (allowedMonths && savedMonth && !allowedMonths.includes(savedMonth)) {
      setFilterMonth(savedMonth);
    }
    if (filterYear && savedYear && filterYear !== savedYear) {
      setFilterYear(savedYear);
    }
    if (filterStatus && lastSavedProjectSignal.status && filterStatus !== lastSavedProjectSignal.status) {
      setFilterStatus('');
    }
    if (
      searchQuery.trim() !== '' &&
      !savedSpk.toLowerCase().includes(searchQuery.trim().toLowerCase())
    ) {
      setSearchQuery('');
    }
    if (filterDueSoonOnly) setFilterDueSoonOnly(false);
    if (filterOverdueOnly) setFilterOverdueOnly(false);
    if (filterCarryOverOnly) setFilterCarryOverOnly(false);
    if (filterPendingNotesOnly) setFilterPendingNotesOnly(false);
    if (filterIncompleteChecklistOnly) setFilterIncompleteChecklistOnly(false);
  }, [lastSavedProjectSignal]);

  useEffect(() => {
    if (!lastSavedProjectSignal) return;
    const targetIdx = filteredProjects.findIndex(
      (p) => p.SPK === lastSavedProjectSignal.spk
    );
    if (targetIdx >= visibleRowCount) {
      setVisibleRowCount(targetIdx + TABLE_WINDOW_STEP);
    }
  }, [lastSavedProjectSignal, filteredProjects, visibleRowCount]);

  const paginatedData = useMemo(
    () => filteredProjects.slice(0, visibleRowCount),
    [filteredProjects, visibleRowCount]
  );
  const hasMoreRows = filteredProjects.length > paginatedData.length;

  const handleTableScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!hasMoreRows) return;
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 280) {
      setVisibleRowCount((prev) => Math.min(filteredProjects.length, prev + TABLE_WINDOW_STEP));
    }
  };

  // 3D Chart Data structures
  const chart1Data3D = useMemo(() => {
    const customerQtyMap: Record<string, number> = {};
    filteredProjects.forEach((d) => {
      const cust = d.Customer || 'Unknown';
      customerQtyMap[cust] = (customerQtyMap[cust] || 0) + Number(d['Qty Drawing'] || 0);
    });
    return {
      labels: Object.keys(customerQtyMap),
      series: [
        {
          name: tr('Total Qty Drawing', 'Total Drawing Qty', '総図面枚数'),
          color: '#2563eb',
          data: Object.values(customerQtyMap)
        }
      ]
    };
  }, [filteredProjects, lang]);

  const chart2Data3D = useMemo(() => {
    const customerSpkMap: Record<string, number> = {};
    filteredProjects.forEach((d) => {
      const cust = d.Customer || 'Unknown';
      customerSpkMap[cust] = (customerSpkMap[cust] || 0) + 1;
    });
    return {
      labels: Object.keys(customerSpkMap),
      series: [
        {
          name: tr('Jumlah SPK Project', 'SPK Project Count', 'SPK案件数'),
          color: '#059669',
          data: Object.values(customerSpkMap)
        }
      ]
    };
  }, [filteredProjects, lang]);

  const chart3Data3D = useMemo(() => {
    const allMonths = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const activeMonths = getMonthsForFilter(filterMonth) || allMonths;
    const monthAgg: Record<string, { customers: Set<string>; permintaan: number; qty: number }> = {};
    allMonths.forEach((m) => {
      monthAgg[m] = { customers: new Set(), permintaan: 0, qty: 0 };
    });

    filteredProjects.forEach((d) => {
      const m = String(d.Bulan || '').trim();
      if (monthAgg[m]) {
        if (d.Customer) monthAgg[m].customers.add(d.Customer);
        monthAgg[m].permintaan += 1;
        monthAgg[m].qty += Number(d['Qty Drawing'] || 0);
      }
    });

    return {
      labels: activeMonths.map((m) => formatMonth(m)),
      series: [
        {
          name: tr('Customer Aktif', 'Active Customers', 'アクティブ顧客'),
          color: '#3b82f6',
          data: activeMonths.map((m) => monthAgg[m].customers.size)
        },
        {
          name: tr('Permintaan SPK', 'SPK Requests', 'SPK依頼数'),
          color: '#10b981',
          data: activeMonths.map((m) => monthAgg[m].permintaan)
        },
        {
          name: tr('Total Qty Drawing', 'Total Drawing Qty', '総図面枚数'),
          color: '#8b5cf6',
          data: activeMonths.map((m) => monthAgg[m].qty)
        }
      ]
    };
  }, [filteredProjects, filterMonth, lang]);

  // Synchronize Charts
  useEffect(() => {
    // 1. Customer vs Qty Drawing
    const customerQtyMap: Record<string, number> = {};
    filteredProjects.forEach((d) => {
      const cust = d.Customer || 'Unknown';
      customerQtyMap[cust] = (customerQtyMap[cust] || 0) + Number(d['Qty Drawing'] || 0);
    });
    const c1Labels = Object.keys(customerQtyMap);
    const c1Values = Object.values(customerQtyMap);

    // 2. Customer vs SPK Count
    const customerSpkMap: Record<string, number> = {};
    filteredProjects.forEach((d) => {
      const cust = d.Customer || 'Unknown';
      customerSpkMap[cust] = (customerSpkMap[cust] || 0) + 1;
    });
    const c2Labels = Object.keys(customerSpkMap);
    const c2Values = Object.values(customerSpkMap);

    // 3. Monthly recap
    const allMonths = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const activeMonths = getMonthsForFilter(filterMonth) || allMonths;
    const monthAgg: Record<string, { customers: Set<string>; permintaan: number; qty: number }> = {};
    allMonths.forEach((m) => {
      monthAgg[m] = { customers: new Set(), permintaan: 0, qty: 0 };
    });

    filteredProjects.forEach((d) => {
      const m = String(d.Bulan || '').trim();
      if (monthAgg[m]) {
        if (d.Customer) monthAgg[m].customers.add(d.Customer);
        monthAgg[m].permintaan += 1;
        monthAgg[m].qty += Number(d['Qty Drawing'] || 0);
      }
    });

    const c3Labels = activeMonths.map((m) => formatMonth(m));
    const c3Cust = activeMonths.map((m) => monthAgg[m].customers.size);
    const c3Permintaan = activeMonths.map((m) => monthAgg[m].permintaan);
    const c3Qty = activeMonths.map((m) => monthAgg[m].qty);

    // Destroy old charts
    if (chartInstancesRef.current.c1) chartInstancesRef.current.c1.destroy();
    if (chartInstancesRef.current.c2) chartInstancesRef.current.c2.destroy();
    if (chartInstancesRef.current.c3) chartInstancesRef.current.c3.destroy();

    const paletteC1 = ['#2563eb', '#06b6d4', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6'];
    const paletteC2 = ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#14b8a6', '#6366f1'];
    const emptyPeriodLabel = tr('Tidak ada data pada periode ini', 'No data in this period', 'この期間のデータがありません');

    // Chart 1
    if (chart1Ref.current) {
      const c1Colors = (c1Labels.length ? c1Labels : ['None']).map((_, idx) => paletteC1[idx % paletteC1.length]);
      chartInstancesRef.current.c1 = new ChartJS(chart1Ref.current, {
        type: 'bar',
        data: {
          labels: c1Labels.length ? c1Labels : [emptyPeriodLabel],
          datasets: [{
            label: tr('Qty Drawing', 'Drawing Qty', '図面枚数'),
            data: c1Values.length ? c1Values : [0],
            backgroundColor: c1Colors,
            borderColor: c1Colors,
            borderWidth: 1,
            borderRadius: 8
          }]
        },
        plugins: [chartValueLabelsPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 24, right: 16, left: 8, bottom: 6 } },
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, grace: '15%', ticks: { precision: 0 } } }
        }
      });
    }

    // Chart 2
    if (chart2Ref.current) {
      const c2Colors = (c2Labels.length ? c2Labels : ['None']).map((_, idx) => paletteC2[idx % paletteC2.length]);
      chartInstancesRef.current.c2 = new ChartJS(chart2Ref.current, {
        type: 'bar',
        data: {
          labels: c2Labels.length ? c2Labels : [emptyPeriodLabel],
          datasets: [{
            label: tr('Jumlah SPK Marketing', 'Marketing SPK Count', '営業SPK件数'),
            data: c2Values.length ? c2Values : [0],
            backgroundColor: c2Colors,
            borderColor: c2Colors,
            borderWidth: 1,
            borderRadius: 8
          }]
        },
        plugins: [chartValueLabelsPlugin],
        options: {
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { top: 24, right: 16, left: 8, bottom: 6 } },
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, grace: '15%', ticks: { precision: 0 } } }
        }
      });
    }

    // Chart 3
    if (chart3Ref.current) {
      chartInstancesRef.current.c3 = new ChartJS(chart3Ref.current, {
        type: 'bar',
        data: {
          labels: c3Labels,
          datasets: [
            { label: tr('Customer Unik', 'Unique Customers', 'ユニーク顧客数'), data: c3Cust, backgroundColor: 'rgba(139, 92, 246, 0.9)', borderRadius: 5 },
            { label: tr('Permintaan Proyek', 'Project Requests', '案件依頼数'), data: c3Permintaan, backgroundColor: 'rgba(16, 185, 129, 0.9)', borderRadius: 5 },
            { label: tr('Total Qty Drawing', 'Total Drawing Qty', '総図面枚数'), data: c3Qty, backgroundColor: 'rgba(6, 182, 212, 0.9)', borderRadius: 5 }
          ]
        },
        plugins: [chartValueLabelsPlugin],
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { right: 35, top: 12, bottom: 6 } },
          scales: {
            x: { beginAtZero: true, grace: '15%', ticks: { precision: 0 } },
            y: { grid: { display: false } }
          }
        }
      });
    }

    return () => {
      if (chartInstancesRef.current.c1) chartInstancesRef.current.c1.destroy();
      if (chartInstancesRef.current.c2) chartInstancesRef.current.c2.destroy();
      if (chartInstancesRef.current.c3) chartInstancesRef.current.c3.destroy();
    };
  }, [filteredProjects, filterMonth, filterYear, rolePermissions.monitoringCharts, activeMonitoringTab, lang]);

  // Export to PDF
  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(`LAPORAN MONITORING DESIGN & DRAWING ENGINEERING - ${filterMonth} (${filterYear})`, 14, 12);

      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(`Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')} | Role: ${userRole}`, 14, 18);

      const pdfColumns = visibleColumns.filter(
        (c) => c.key !== '__cad__' && c.key !== '__action__' && c.inputType !== 'checklist_date'
      );

      const tableRows = filteredProjects.map((item, idx) => {
        const { completedCount, totalRequired, percent } = getProjectChecklistProgress(item, activeChecklistKeys);
        return pdfColumns.map((col) => {
          if (col.key === '__no__') return idx + 1;
          if (col.key === '__progress__') {
            return totalRequired > 0 ? `${completedCount}/${totalRequired} (${percent}%)` : 'N/A';
          }
          if (col.key === 'Tanggal Penyelesaian') {
            return item['Tanggal Penyelesaian'] || item['Aktual Engineering'] || '';
          }
          if (col.key === 'keterangan') {
            const pendingText = formatPendingNotesForExport(item);
            return [item.keterangan, pendingText].filter(Boolean).join(' | ') || '';
          }
          return item[col.key] ?? '';
        });
      });

      autoTable(doc, {
        startY: 22,
        head: [pdfColumns.map((c) => c.label)],
        body: tableRows,
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      doc.save(`Laporan_Monitoring_Engineering_${filterYear}_${filterMonth}.pdf`);
    } catch (err) {
      console.error(err);
    }
  };

  // Export to Excel (follows active Manager-configured visible columns)
  const handleExportExcel = () => {
    const excelColumns = visibleColumns.filter((c) => c.key !== '__action__');
    const exportRows = filteredProjects.map((item, idx) => {
      const row: Record<string, string | number> = {};
      const { completedCount, totalRequired, percent } = getProjectChecklistProgress(item, activeChecklistKeys);
      excelColumns.forEach((col) => {
        if (col.key === '__no__') {
          row[col.label] = item.No || idx + 1;
        } else if (col.key === '__cad__') {
          row[col.label] = item['File CAD Drive'] || '';
        } else if (col.key === '__progress__') {
          row[col.label] = totalRequired > 0 ? `${completedCount}/${totalRequired} (${percent}%)` : 'N/A';
        } else if (col.inputType === 'checklist_date') {
          const requiredKeys = getProjectRequiredChecklists(item, activeChecklistKeys);
          row[col.label] = requiredKeys.includes(col.key) ? (item[col.key] || '') : 'N/A';
        } else if (col.key === 'keterangan') {
          const pendingText = formatPendingNotesForExport(item);
          row[col.label] = [item.keterangan, pendingText].filter(Boolean).join(' | ');
        } else {
          row[col.label] = item[col.key] ?? '';
        }
      });
      return row;
    });
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Database_Engineering');
    XLSX.writeFile(wb, `Monitoring_Engineering_${filterYear}_${filterMonth}.xlsx`);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Catatan Fokus Kerja Harian Staff (Active Logged-in Staff) */}
      {activeStaff && !isReadOnly && staffDailyFocusWorkspace && onSaveStaffDailyFocusNote && (
        <DailyFocusBanner
          activeStaff={activeStaff}
          staffAccounts={staffAccounts}
          projects={projects}
          workspace={staffDailyFocusWorkspace}
          onSaveFocusNote={onSaveStaffDailyFocusNote}
          onDeleteFocusNote={onDeleteStaffDailyFocusNote}
          canExportData={rolePermissions.exportData}
          onJumpToSpk={handleJumpToSpk}
        />
      )}

      {/* Sub-Navigation Tabs: Monitoring Drawing vs Serah Terima Standart Part vs Analisa Keterlambatan */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 bg-white/95 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl shadow-sm border border-indigo-100">
        <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 sm:gap-2 pb-0.5 sm:pb-0 w-full sm:w-auto">
          {rolePermissions.monitoringSpk && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('drawingProjects')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'drawingProjects'
                  ? 'theme-tab-active'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-indigo-50/70'
              }`}
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span className="truncate">{tr('Monitoring SPK', 'SPK Monitoring', 'SPK監視')}</span>
              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'drawingProjects' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700 font-semibold'
              }`}>
                {projects.length}
              </span>
            </button>
          )}

          {rolePermissions.monitoringSpk && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('spkSchedule')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'spkSchedule'
                  ? 'bg-gradient-to-r from-indigo-600 to-sky-600 text-white shadow-md shadow-indigo-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-indigo-50/70'
              }`}
            >
              <CalendarRange className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'spkSchedule' ? 'text-white' : 'text-indigo-600'}`} />
              <span className="truncate">{tr('Schedule SPK', 'SPK Schedule', 'SPK工程表')}</span>
              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'spkSchedule' ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-700 font-semibold'
              }`}>
                {scheduledSpkCount}
              </span>
            </button>
          )}

          {rolePermissions.standartPart && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('standartPartHandover')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'standartPartHandover'
                  ? 'bg-gradient-to-r from-rose-500 via-pink-600 to-amber-500 text-white shadow-lg shadow-rose-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-rose-50/70'
              }`}
            >
              <Layers className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'standartPartHandover' ? 'text-white' : 'text-rose-600'}`} />
              <span className="truncate">{tr('Standart Part', 'Standard Parts', '標準部品引渡')}</span>
              <span className={`hidden sm:inline text-[10px] px-2 py-0.5 rounded-lg font-mono ${
                activeMonitoringTab === 'standartPartHandover' ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-700 font-semibold'
              }`}>
                KMIL/FM-ENG/01-004
              </span>
            </button>
          )}

          {rolePermissions.delayAnalysis && !isReadOnly && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('delayAnalysis')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'delayAnalysis'
                  ? 'bg-slate-900 text-white shadow-md shadow-slate-900/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-amber-50/70'
              }`}
            >
              <GitBranch className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'delayAnalysis' ? 'text-amber-300' : 'text-amber-600'}`} />
              <span className="truncate">{tx('Analisa Keterlambatan')}</span>
              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'delayAnalysis'
                  ? 'bg-white/20 text-white'
                  : totalDelayedProjectsCount > 0
                  ? 'bg-rose-50 text-rose-700 font-semibold'
                  : 'bg-slate-100 text-slate-600 font-semibold'
              }`}>
                {totalDelayedProjectsCount}
              </span>
            </button>
          )}

          {canDfmaGuideTab && (
            <div className="inline-flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setActiveMonitoringTab('dfmaGuide')}
                className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                  activeMonitoringTab === 'dfmaGuide'
                    ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-md shadow-teal-600/25'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-teal-50/80 border border-teal-100'
                }`}
              >
                <Wrench className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'dfmaGuide' ? 'text-white' : 'text-teal-600'}`} />
                <span className="truncate">
                  {tr('DFMA & Guide Desain', 'DFMA & Design Guide', 'DFMA・設計ガイド')}
                </span>
                <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                  activeMonitoringTab === 'dfmaGuide'
                    ? 'bg-white/20 text-white'
                    : 'bg-teal-50 text-teal-700 font-semibold'
                }`}>
                  {dfmaWorkspace?.assessments?.length || dfmaWorkspace?.guidelines?.length || 12}
                </span>
              </button>
              {userRole === 'Manager' && (
                <button
                  type="button"
                  onClick={handleToggleDfmaHideByManager}
                  title={tr('Sembunyikan tab & badge DFMA sementara di layar (klik lagi nanti untuk menampilkan)', 'Temporarily hide DFMA tab & badges on screen', 'DFMAタブ・バッジを一時的に非表示')}
                  className="min-h-[42px] px-2 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-[11px] font-bold inline-flex items-center gap-1 transition shrink-0"
                >
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden lg:inline">{tr('Hide', 'Hide', '非表示')}</span>
                </button>
              )}
            </div>
          )}

          {!canDfmaGuideTab && userRole === 'Manager' && hideDfmaInView && (
            <button
              type="button"
              onClick={handleToggleDfmaHideByManager}
              title={tr('Tampilkan kembali tab & badge DFMA & Guide Desain', 'Show DFMA & Design Guide tab & badges', 'DFMA・設計ガイドを再表示')}
              className="min-h-[42px] px-2.5 sm:px-3 py-2 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-teal-800 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition shrink-0"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tr('Tampilkan DFMA', 'Show DFMA', 'DFMAを表示')}</span>
            </button>
          )}

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('delegation4m1e')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'delegation4m1e'
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/25'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-indigo-50/80 border border-indigo-100'
              }`}
            >
              <UserCheck className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'delegation4m1e' ? 'text-white' : 'text-indigo-600'}`} />
              <span className="truncate">
                {tr('Delegasi 4M+1E', '4M+1E Delegation', '4M+1E委任')}
              </span>
              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'delegation4m1e'
                  ? 'bg-white/20 text-white'
                  : visibleDelegationCount > 0
                  ? 'bg-indigo-50 text-indigo-700 font-semibold'
                  : 'bg-slate-100 text-slate-600 font-semibold'
              }`}>
                {visibleDelegationCount}
              </span>
            </button>
          )}

          {canStaffMonitorTab && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('staffMonitor')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'staffMonitor'
                  ? 'bg-gradient-to-r from-indigo-700 via-blue-700 to-slate-900 text-white shadow-md shadow-indigo-700/25'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-indigo-50/80 border border-indigo-100'
              }`}
            >
              <Activity className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'staffMonitor' ? 'text-white' : 'text-indigo-600'}`} />
              <span className="truncate">
                {tr('Monitor Staff', 'Staff Monitor', 'スタッフ監視')}
              </span>
              <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'staffMonitor'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-50 text-indigo-700 font-semibold'
              }`}>
                <Lock className="w-2.5 h-2.5" />
                {staffAccounts.filter((s) => s.isActive).length}
              </span>
            </button>
          )}

          {userRole === 'Manager' && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('analysis4m1e')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'analysis4m1e'
                  ? 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md shadow-indigo-900/25 ring-1 ring-amber-400/40'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-indigo-50/80 border border-indigo-100/80'
              }`}
            >
              <ShieldAlert className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'analysis4m1e' ? 'text-amber-300' : 'text-indigo-600'}`} />
              <span className="truncate">{tx('Analisa 4M + 1E')}</span>
              <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'analysis4m1e'
                  ? 'bg-white/15 text-amber-200'
                  : 'bg-indigo-50 text-indigo-700 font-semibold'
              }`}>
                <Lock className="w-2.5 h-2.5" />
                {analysis4m1eWorkspace?.cases?.length ?? 0}
              </span>
            </button>
          )}

          {userRole === 'Manager' && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('executiveAnalytics')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'executiveAnalytics'
                  ? 'bg-slate-900 text-white shadow-md shadow-slate-900/25 ring-1 ring-emerald-400/40'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-emerald-50/80 border border-slate-200'
              }`}
            >
              <BarChart2 className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'executiveAnalytics' ? 'text-emerald-300' : 'text-emerald-700'}`} />
              <span className="truncate">{tx('Analisa Eksekutif')}</span>
              <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'executiveAnalytics'
                  ? 'bg-white/15 text-emerald-200'
                  : 'bg-slate-100 text-slate-700 font-semibold'
              }`}>
                <Lock className="w-2.5 h-2.5" />
                7
              </span>
            </button>
          )}
          {userRole === 'Manager' && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('meetingBrief')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'meetingBrief'
                  ? 'bg-gradient-to-r from-slate-900 to-indigo-900 text-white shadow-md shadow-indigo-900/25 ring-1 ring-amber-400/50'
                  : 'text-slate-700 hover:text-indigo-900 hover:bg-indigo-50/80 border border-slate-200'
              }`}
            >
              <FileText className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'meetingBrief' ? 'text-amber-300' : 'text-indigo-700'}`} />
              <span className="truncate">{tx('Ringkasan Meeting')}</span>
              <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'meetingBrief'
                  ? 'bg-white/15 text-amber-200'
                  : 'bg-indigo-50 text-indigo-700 font-semibold'
              }`}>
                <Lock className="w-2.5 h-2.5" />
                {meetingBriefWorkspace?.records?.length ?? 0}
              </span>
            </button>
          )}
          {userRole === 'Manager' && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('managerCommand')}
              className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 shrink-0 whitespace-nowrap ${
                activeMonitoringTab === 'managerCommand'
                  ? 'bg-gradient-to-r from-slate-900 to-rose-950 text-white shadow-md shadow-rose-900/25 ring-1 ring-amber-400/50'
                  : 'text-slate-700 hover:text-rose-900 hover:bg-rose-50/80 border border-slate-200'
              }`}
            >
              <ClipboardCheck className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'managerCommand' ? 'text-amber-300' : 'text-rose-700'}`} />
              <span className="truncate">{tx('Pusat Manager')}</span>
              <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'managerCommand'
                  ? 'bg-rose-500 text-white'
                  : 'bg-rose-50 text-rose-700 font-semibold'
              }`}>
                <Lock className="w-2.5 h-2.5" />
                {buildManagerInboxItems({
                  projects,
                  approvalRequests,
                  staffDailyFocusWorkspace,
                  delegation4m1eWorkspace,
                  fmeaWorkspace,
                  activeChecklistKeys,
                }).length}
              </span>
            </button>
          )}
        </div>

        <div className="hidden md:flex items-center space-x-2 text-xs px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-50 via-cyan-50 to-emerald-50 border border-indigo-100">
          <span className="font-bold bg-gradient-to-r from-indigo-700 via-blue-700 to-emerald-700 bg-clip-text text-transparent">
            {tr('Departemen Engineering Plant CDR & BTG', 'Engineering Dept. Plant CDR & BTG', 'CDR・BTG工場 技術部門')}
          </span>
        </div>
      </div>

      {/* Render Active View */}
      {activeMonitoringTab === 'spkSchedule' && rolePermissions.monitoringSpk ? (
        <SpkScheduleBoardView
          projects={projects}
          activeChecklistKeys={activeChecklistKeys}
          checklistLabelResolver={(key) => effectiveColumns.find((c) => c.key === key)?.label || key}
          initialMonth={filterMonth}
          initialYear={filterYear}
          canEdit={!isReadOnly && Boolean(onUpdateChecklistSchedule)}
          canConfigureChecklist={canConfigureChecklist && Boolean(onUpdateRequiredChecklists)}
          onOpenSpkSchedule={(p) => setScheduleModalSpk(p.SPK)}
          onOpenChecklistScope={canConfigureChecklist && onUpdateRequiredChecklists ? openChecklistScopeModal : undefined}
          onJumpToSpk={handleJumpToSpk}
          onBulkToggleScheduleEnabled={onBulkToggleScheduleEnabled}
        />
      ) : activeMonitoringTab === 'standartPartHandover' && rolePermissions.standartPart ? (
        <StandartPartHandoverView
          handoverList={standartPartList}
          onUpdateHandoverList={onUpdateStandartPartList}
          projects={projects}
          userRole={userRole}
          showToast={showToast}
          onEditingActivityChange={onEditingActivityChange}
          rolePermissions={rolePermissions}
        />
      ) : activeMonitoringTab === 'delayAnalysis' && rolePermissions.delayAnalysis && !isReadOnly ? (
        <DelayAnalysisView
          allProjects={projects}
          periodProjects={filteredProjects}
          activePeriodLabel={`${filterMonth === 'ALL' ? tx('Semua Bulan') : formatMonth(filterMonth)}${filterYear ? ` ${filterYear}` : ''}`}
          activeChecklistKeys={activeChecklistKeys}
          userRole={userRole}
          onEditProject={onEditClick}
          onUpdateDelayCause={onUpdateDelayCause}
          delaySummaries={delaySummaries}
          onSaveDelaySummary={onSaveDelaySummary}
          rolePermissions={rolePermissions}
          onDelegateAction={userRole === 'Manager' ? createDelegationFromSource : undefined}
        />
      ) : activeMonitoringTab === 'dfmaGuide' && canDfmaGuideTab && dfmaWorkspace && onSaveDfmaWorkspace ? (
        <DfmaView
          userRole={userRole}
          actorLabel={actorLabel || userRole}
          canExportData={rolePermissions.exportData}
          projects={projects}
          standartPartList={standartPartList}
          reviewCostList={reviewCostList}
          reviewErrorList={reviewErrorList}
          workspace={dfmaWorkspace}
          onSaveWorkspace={onSaveDfmaWorkspace}
          showToast={showToast}
          onJumpToSpk={handleJumpToSpk}
        />
      ) : activeMonitoringTab === 'delegation4m1e' && !isReadOnly && delegation4m1eWorkspace && onSaveDelegation4M1E ? (
        <Delegation4M1EView
          userRole={userRole}
          activeStaff={activeStaff}
          actorLabel={actorLabel || userRole}
          canExportData={rolePermissions.exportData}
          staffAccounts={staffAccounts}
          projects={projects}
          analysis4m1eCases={userRole === 'Manager' ? analysis4m1eWorkspace?.cases || [] : []}
          workspace={delegation4m1eWorkspace}
          onSaveWorkspace={onSaveDelegation4M1E}
          showToast={showToast}
          onJumpToSpk={handleJumpToSpk}
        />
      ) : activeMonitoringTab === 'staffMonitor' && canStaffMonitorTab ? (
        <StaffActivityMonitorView
          userRole={userRole}
          staffAccounts={staffAccounts}
          projects={projects}
          delegation4m1eWorkspace={delegation4m1eWorkspace || { tasks: [] }}
          standartPartItems={standartPartList}
          auditLogs={auditLogs}
          onlineSessions={onlineSessions}
          staffDailyFocusWorkspace={staffDailyFocusWorkspace || { notes: [] }}
          availableChecklistKeys={activeChecklistKeys}
          calibration={executiveWorkspace?.calibration}
          canExportData={rolePermissions.exportData}
          actorLabel={actorLabel}
          onSaveFocusFeedback={onSaveStaffDailyFocusFeedback}
          onDeleteFocusNote={onDeleteStaffDailyFocusNote}
          onDelegateFromFocusNote={
            onSaveDelegation4M1E && delegation4m1eWorkspace
              ? (note) =>
                  createDelegationFromSource({
                    title: `Kendala Fokus (${note.staffName}): ${note.blockerNote || note.focusTitle}`,
                    factor: 'Method',
                    domain: 'Proses Kerja',
                    priority: 'Tinggi',
                    relatedSpk: note.relatedSpk || undefined,
                    instruction: `Tindak lanjut kendala dari catatan fokus harian ${note.staffName} (${note.date}): ${note.blockerNote || note.focusTitle}${note.targetToday ? `\nTarget: ${note.targetToday}` : ''}`,
                    picHint: note.staffName,
                    sourceCaseId: note.id,
                    sourceCaseCode: `FOKUS-${note.date}`,
                  })
              : undefined
          }
          onJumpToSpk={handleJumpToSpk}
          onJumpToDelegation={() => {
            setActiveMonitoringTab('delegation4m1e');
          }}
        />
      ) : activeMonitoringTab === 'analysis4m1e' && userRole === 'Manager' && analysis4m1eWorkspace && onSaveAnalysis4M1E ? (
        <Analysis4M1EView
          userRole={userRole}
          actorLabel={actorLabel || 'Manager'}
          projects={projects}
          standartPartList={standartPartList}
          reviewErrorList={reviewErrorList}
          kpiItems={kpiItems}
          dfmaAssessments={dfmaWorkspace?.assessments || []}
          delegationTasks={delegation4m1eWorkspace?.tasks || []}
          workspace={analysis4m1eWorkspace}
          onSaveWorkspace={onSaveAnalysis4M1E}
          showToast={showToast}
          onDelegateFromCase={(item) =>
            createDelegationFromSource({
              sourceCaseId: item.id,
              sourceCaseCode: item.code,
              title: `Tindak Lanjut ${item.code}: ${item.title}`,
              factor: item.primaryFactor,
              domain: item.domain,
              priority: item.severity,
              relatedSpk: item.relatedSpk || '',
              instruction:
                [item.correctiveAction, item.preventiveAction].filter(Boolean).join(' | ') ||
                item.description ||
                'Lakukan perbaikan sesuai analisa 4M+1E.',
              picHint: item.pic,
              dueDate: item.dueDate || undefined
            })
          }
        />
      ) : activeMonitoringTab === 'executiveAnalytics' && userRole === 'Manager' && fmeaWorkspace && onSaveFmeaWorkspace && executiveWorkspace && onSaveExecutiveWorkspace ? (
        <ExecutiveAnalyticsView
          userRole={userRole}
          actorLabel={actorLabel || 'Manager'}
          projects={projects}
          staffAccounts={staffAccounts}
          delegationTasks={delegation4m1eWorkspace?.tasks || []}
          standartPartList={standartPartList}
          reviewCostList={reviewCostList}
          reviewErrorList={reviewErrorList}
          feedbackList={feedbackList}
          analysis4m1eCases={analysis4m1eWorkspace?.cases || []}
          activeChecklistKeys={activeChecklistKeys}
          fmeaWorkspace={fmeaWorkspace}
          onSaveFmeaWorkspace={onSaveFmeaWorkspace}
          executiveWorkspace={executiveWorkspace}
          onSaveExecutiveWorkspace={onSaveExecutiveWorkspace}
          showToast={showToast}
          onDelegateAction={createDelegationFromSource}
          onJumpToSpk={handleJumpToSpk}
        />
      ) : activeMonitoringTab === 'meetingBrief' && userRole === 'Manager' ? (
        <MeetingBriefView
          userRole={userRole}
          actorLabel={actorLabel || 'Manager'}
          workspace={meetingBriefWorkspace || { records: [] }}
          onSaveWorkspace={onSaveMeetingBriefWorkspace || (() => {})}
          projects={projects}
          activeChecklistKeys={activeChecklistKeys}
          standartPartList={standartPartList}
          kpiItems={kpiItems}
          reviewCostList={reviewCostList}
          reviewErrorList={reviewErrorList}
          feedbackList={feedbackList}
          delaySummaries={delaySummaries}
          dfmaWorkspace={dfmaWorkspace}
          analysis4m1eWorkspace={analysis4m1eWorkspace}
          delegation4m1eWorkspace={delegation4m1eWorkspace}
          fmeaWorkspace={fmeaWorkspace}
          executiveWorkspace={executiveWorkspace}
          staffAccounts={staffAccounts}
          staffDailyFocusWorkspace={staffDailyFocusWorkspace}
          showToast={showToast}
          onDelegateAction={createDelegationFromSource}
          onJumpToSpk={handleJumpToSpk}
        />
      ) : activeMonitoringTab === 'managerCommand' && userRole === 'Manager' ? (
        <ManagerCommandCenterView
          actorLabel={actorLabel || 'Manager'}
          projects={projects}
          activeChecklistKeys={activeChecklistKeys}
          staffAccounts={staffAccounts}
          approvalRequests={approvalRequests}
          staffDailyFocusWorkspace={staffDailyFocusWorkspace}
          delegation4m1eWorkspace={delegation4m1eWorkspace}
          fmeaWorkspace={fmeaWorkspace}
          meetingBriefWorkspace={meetingBriefWorkspace}
          reviewErrorList={reviewErrorList}
          kpiItems={kpiItems}
          feedbackList={feedbackList}
          onApproveRequest={onApproveRequest}
          onRejectRequest={onRejectRequest}
          onSaveFocusFeedback={onSaveStaffDailyFocusFeedback}
          onUpdateProject={onUpdateProject}
          onJumpToSpk={handleJumpToSpk}
          onNavigateTab={(tab) => setActiveMonitoringTab(tab)}
          showToast={showToast}
        />
      ) : (
        <>
          {/* 6 Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-4">
        <div className="bg-white/95 rounded-2xl shadow-sm border border-blue-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600" />
          <div className="p-3 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">{tx('Total Project')}</p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5 sm:mt-1 tabular-nums">{stats.total}</h3>
              <p className="text-[10px] sm:text-[11px] text-blue-600 font-semibold mt-0.5 sm:mt-1 truncate">{tx('Tahun')} {filterYear || tx('Semua')}</p>
            </div>
            <div className="p-2 sm:p-3 bg-gradient-to-br from-cyan-500 to-blue-600 text-white rounded-lg sm:rounded-xl shadow-md shadow-blue-500/20 shrink-0">
              <FolderOpen className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-amber-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500" />
          <div className="p-3 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">{tr('On Progress', 'In Progress', '進行中')}</p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-amber-600 mt-0.5 sm:mt-1 tabular-nums">{stats.onProgress}</h3>
              <p className="text-[10px] sm:text-[11px] text-amber-700 font-semibold mt-0.5 sm:mt-1 truncate">{tr('Aktif Desain', 'Active Design', '設計作業中')}</p>
            </div>
            <div className="p-2 sm:p-3 bg-gradient-to-br from-amber-400 to-orange-500 text-white rounded-lg sm:rounded-xl shadow-md shadow-amber-500/20 shrink-0">
              <RotateCw className="w-4 h-4 sm:w-5 sm:h-5 animate-spin-slow" />
            </div>
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-emerald-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500" />
          <div className="p-3 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">{tr('Selesai (Done)', 'Completed', '完了')}</p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-emerald-600 mt-0.5 sm:mt-1 tabular-nums">{stats.done}</h3>
              <p className="text-[10px] sm:text-[11px] text-emerald-700 font-semibold mt-0.5 sm:mt-1 truncate">{tr('Tuntas Rilis', 'Released', '出図完了')}</p>
            </div>
            <div className="p-2 sm:p-3 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-lg sm:rounded-xl shadow-md shadow-emerald-500/20 shrink-0">
              <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFilterOverdueOnly((prev) => {
              const next = !prev;
              if (next) {
                setFilterDueSoonOnly(false);
                setFilterCarryOverOnly(false);
                setFilterPendingNotesOnly(false);
                setFilterIncompleteChecklistOnly(false);
              }
              return next;
            });
            setCurrentPage(1);
          }}
          title={tr('Klik untuk memfilter proyek yang melewati Target Design (Overdue)', 'Click to filter overdue Target Design projects', '設計目標期限超過の案件を絞り込む')}
          className={`text-left bg-white/95 rounded-2xl shadow-sm border overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all ${
            filterOverdueOnly
              ? 'border-rose-500 ring-2 ring-rose-300'
              : 'border-rose-100'
          }`}
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600" />
          <div className="p-3 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">{tr('Overdue', 'Overdue', '期限超過')}</p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-rose-600 mt-0.5 sm:mt-1 tabular-nums">{stats.overdue}</h3>
              <p className="text-[10px] sm:text-[11px] text-rose-700 font-semibold mt-0.5 sm:mt-1 truncate">
                {filterOverdueOnly ? tr('Filter Aktif', 'Filter Active', 'フィルター中') : tr('Lewat Target', 'Past Target', '目標超過')}
              </p>
            </div>
            <div className={`p-2 sm:p-3 bg-gradient-to-br from-rose-500 to-pink-600 text-white rounded-lg sm:rounded-xl shadow-md shadow-rose-500/20 shrink-0 ${stats.overdue > 0 ? 'animate-pulse' : ''}`}>
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
        </button>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-violet-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-violet-500 via-purple-500 to-indigo-600" />
          <div className="p-3 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">{tr('Revisi / Menunggu', 'Revision / Waiting', '修正・待機中')}</p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-violet-600 mt-0.5 sm:mt-1 tabular-nums">{stats.revisi}</h3>
              <p className="text-[10px] sm:text-[11px] text-violet-700 font-semibold mt-0.5 sm:mt-1 truncate">{tr('Feedback Loop', 'Feedback Loop', '修正対応')}</p>
            </div>
            <div className="p-2 sm:p-3 bg-gradient-to-br from-violet-500 to-indigo-600 text-white rounded-lg sm:rounded-xl shadow-md shadow-violet-500/20 shrink-0">
              <Clock3 className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-slate-400" />
          <div className="p-3 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">{formatStatus('Batal')}</p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-700 mt-0.5 sm:mt-1 tabular-nums">{stats.batal}</h3>
              <p className="text-[10px] sm:text-[11px] text-slate-500 font-semibold mt-0.5 sm:mt-1 truncate">{tr('Dibatalkan', 'Cancelled', '中止済み')}</p>
            </div>
            <div className="p-2 sm:p-3 bg-slate-600 text-white rounded-lg sm:rounded-xl shadow-sm shrink-0">
              <XCircle className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* AI Insight & Rekomendasi Section */}
      {rolePermissions.aiInsights && !isReadOnly && (
        <AIInsightsSection
          userRole={userRole}
          contextType="monitoring"
          period={`${filterMonth === 'ALL' ? tr('Semua Bulan (Januari - Desember)', 'All Months (Jan - Dec)', '全月 (1月〜12月)') : formatMonth(filterMonth)} ${filterYear ? `${tx('Tahun')} ${filterYear}` : ''}`}
          dataSummary={monitoringSummary}
          hasPermission={rolePermissions.aiInsights}
        />
      )}

      {/* Analytics & Performance Charts Accordion/Section */}
      {rolePermissions.monitoringCharts && (
      <div className="bg-white/95 rounded-2xl shadow-sm border border-indigo-100 p-3.5 sm:p-5 space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 gap-3">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <div className="p-2 sm:p-2.5 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20 shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                {tr('Analitik & Performa Drawing Engineering', 'Engineering Drawing Analytics & Performance', '技術図面分析・パフォーマンス')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500">
                {tr('Visualisasi real-time permintaan gambar, beban kerja per customer & kuartal', 'Real-time visualization of drawing requests, workload per customer & quarter', '図面依頼・顧客別負荷・四半期実績のリアルタイム可視化')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* 2D / 3D Global Mode Switcher */}
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  setGlobalChartDim('2D');
                  setChart1Dim('2D');
                  setChart2Dim('2D');
                  setChart3Dim('2D');
                }}
                className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
                  globalChartDim === '2D'
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>{tr('2D Standar', '2D Standard', '2D標準')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGlobalChartDim('3D');
                  setChart1Dim('3D');
                  setChart2Dim('3D');
                  setChart3Dim('3D');
                }}
                className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 ${
                  globalChartDim === '3D'
                    ? 'theme-tab-active'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>3D WebGL</span>
              </button>
            </div>

            <div className="h-5 w-px bg-slate-200 mx-1 hidden sm:block" />

            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              <select
                value={filterMonth}
                onChange={(e) => {
                  setFilterMonth(e.target.value);
                  setFilterCarryOverOnly(false);
                  setFilterPendingNotesOnly(false);
                  setFilterIncompleteChecklistOnly(false);
                  setCurrentPage(1);
                }}
                className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-2.5 sm:px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700 w-full sm:w-auto"
              >
                <option value="ALL">{tx('Semua Bulan')}</option>
                <optgroup label={tr('Kuartal', 'Quarter', '四半期')}>
                  <option value="Q1">Q1 ({formatMonth('Jan')} - {formatMonth('Mar')})</option>
                  <option value="Q2">Q2 ({formatMonth('Apr')} - {formatMonth('Jun')})</option>
                  <option value="Q3">Q3 ({formatMonth('Jul')} - {formatMonth('Sep')})</option>
                  <option value="Q4">Q4 ({formatMonth('Okt')} - {formatMonth('Des')})</option>
                </optgroup>
                <optgroup label={tx('Bulan')}>
                  <option value="Januari">{formatMonth('Januari')}</option>
                  <option value="Februari">{formatMonth('Februari')}</option>
                  <option value="Maret">{formatMonth('Maret')}</option>
                  <option value="April">{formatMonth('April')}</option>
                  <option value="Mei">{formatMonth('Mei')}</option>
                  <option value="Juni">{formatMonth('Juni')}</option>
                  <option value="Juli">{formatMonth('Juli')}</option>
                  <option value="Agustus">{formatMonth('Agustus')}</option>
                  <option value="September">{formatMonth('September')}</option>
                  <option value="Oktober">{formatMonth('Oktober')}</option>
                  <option value="November">{formatMonth('November')}</option>
                  <option value="Desember">{formatMonth('Desember')}</option>
                </optgroup>
              </select>

              <select
                value={filterYear}
                onChange={(e) => {
                  setFilterYear(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-2.5 sm:px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-blue-600 w-full sm:w-auto"
              >
                <option value="">{tx('Semua Tahun')}</option>
                {availableProjectYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 3 Modern Charts Stacked Vertically */}
        <div className="flex flex-col space-y-4 sm:space-y-6">
          {/* Chart 1: Customer vs Qty Drawing */}
          <div className="bg-slate-50/80 p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-sm transition-all duration-200">
            <div className="flex flex-wrap justify-between items-center mb-3 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0"></span>
                  <span>{tr('1. Grafik Customer vs Qty Drawing', '1. Customer vs Drawing Qty Chart', '1. 顧客別 図面枚数グラフ')}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {tr('Total akumulasi lembar drawing per customer', 'Cumulative drawing sheets per customer', '顧客別の累計図面シート数')} • <span className="font-semibold text-blue-600">{filterMonth === 'ALL' ? tx('Semua Bulan') : formatMonth(filterMonth)} {filterYear ? `(${filterYear})` : ''}</span>
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="hidden sm:inline-block text-[10px] bg-blue-100 text-blue-700 font-semibold px-2.5 py-1 rounded-full border border-blue-200">
                  {filterMonth === 'ALL' ? tr('Semua Periode', 'All Periods', '全期間') : formatMonth(filterMonth)} {filterYear ? `(${filterYear})` : ''}
                </span>

                {/* Per-chart 2D / 3D pill toggle */}
                <div className="flex items-center space-x-0.5 bg-slate-200/80 p-0.5 rounded-lg border border-slate-300">
                  <button
                    type="button"
                    onClick={() => setChart1Dim('2D')}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition ${
                      chart1Dim === '2D' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setChart1Dim('3D')}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition flex items-center space-x-1 ${
                      chart1Dim === '3D' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Box className="w-2.5 h-2.5" />
                    <span>3D</span>
                  </button>
                </div>
              </div>
            </div>

            <div className={chart1Dim === '2D' ? 'h-56 sm:h-72 w-full' : 'hidden'}>
              <canvas ref={chart1Ref} />
            </div>
            {chart1Dim === '3D' && (
              <div className="w-full animate-in fade-in duration-200">
                <ThreeDChart
                  title={tr('Grafik Customer vs Qty Drawing (3D WebGL)', 'Customer vs Drawing Qty (3D WebGL)', '顧客別 図面枚数 (3D WebGL)')}
                  labels={chart1Data3D.labels}
                  series={chart1Data3D.series}
                  unit={tr('lembar', 'sheets', '枚')}
                  height={360}
                />
              </div>
            )}
          </div>

          {/* Chart 2: Permintaan Drawing (Customer vs SPK) */}
          <div className="bg-slate-50/80 p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-sm transition-all duration-200">
            <div className="flex flex-wrap justify-between items-center mb-3 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0"></span>
                  <span>{tr('2. Grafik Permintaan Drawing (Customer vs SPK)', '2. Drawing Requests (Customer vs SPK)', '2. 図面依頼数（顧客別 SPK件数）')}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {tr('Jumlah nomor SPK aktif per customer', 'Active SPK count per customer', '顧客別の有効SPK件数')} • <span className="font-semibold text-emerald-600">{filterMonth === 'ALL' ? tx('Semua Bulan') : formatMonth(filterMonth)} {filterYear ? `(${filterYear})` : ''}</span>
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="hidden sm:inline-block text-[10px] bg-emerald-100 text-emerald-700 font-semibold px-2.5 py-1 rounded-full border border-emerald-200">
                  {filterMonth === 'ALL' ? tr('Semua Periode', 'All Periods', '全期間') : formatMonth(filterMonth)} {filterYear ? `(${filterYear})` : ''}
                </span>

                {/* Per-chart 2D / 3D pill toggle */}
                <div className="flex items-center space-x-0.5 bg-slate-200/80 p-0.5 rounded-lg border border-slate-300">
                  <button
                    type="button"
                    onClick={() => setChart2Dim('2D')}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition ${
                      chart2Dim === '2D' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setChart2Dim('3D')}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition flex items-center space-x-1 ${
                      chart2Dim === '3D' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Box className="w-2.5 h-2.5" />
                    <span>3D</span>
                  </button>
                </div>
              </div>
            </div>

            <div className={chart2Dim === '2D' ? 'h-56 sm:h-72 w-full' : 'hidden'}>
              <canvas ref={chart2Ref} />
            </div>
            {chart2Dim === '3D' && (
              <div className="w-full animate-in fade-in duration-200">
                <ThreeDChart
                  title={tr('Grafik Permintaan Drawing (Customer vs SPK) (3D WebGL)', 'Drawing Requests (Customer vs SPK) (3D WebGL)', '顧客別 図面依頼数 (3D WebGL)')}
                  labels={chart2Data3D.labels}
                  series={chart2Data3D.series}
                  unit="SPK"
                  height={360}
                />
              </div>
            )}
          </div>

          {/* Chart 3: Rekap Engineering Bulanan & Kuartal */}
          <div className="bg-slate-50/80 p-3.5 sm:p-5 rounded-xl border border-slate-200 shadow-sm transition-all duration-200">
            <div className="flex flex-wrap justify-between items-center mb-3 gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-600 shrink-0"></span>
                  <span>{tr('3. Grafik Rekap Engineering Bulanan & Kuartal', '3. Monthly & Quarterly Engineering Recap', '3. 月次・四半期 技術実績サマリー')}</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  {tr('Tren kuantitas drawing & project per bulan', 'Monthly drawing quantity & project trends', '月別の図面枚数・案件数の推移')} • <span className="font-semibold text-purple-600">{filterMonth === 'ALL' ? `${formatMonth('Jan')} - ${formatMonth('Des')}` : formatMonth(filterMonth)} {filterYear ? `(${filterYear})` : ''}</span>
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="hidden sm:inline-block text-[10px] bg-purple-100 text-purple-700 font-semibold px-2.5 py-1 rounded-full border border-purple-200">
                  {filterMonth === 'ALL' ? `${formatMonth('Jan')} - ${formatMonth('Des')}` : formatMonth(filterMonth)} {filterYear ? `(${filterYear})` : ''}
                </span>

                {/* Per-chart 2D / 3D pill toggle */}
                <div className="flex items-center space-x-0.5 bg-slate-200/80 p-0.5 rounded-lg border border-slate-300">
                  <button
                    type="button"
                    onClick={() => setChart3Dim('2D')}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition ${
                      chart3Dim === '2D' ? 'bg-white text-purple-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setChart3Dim('3D')}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition flex items-center space-x-1 ${
                      chart3Dim === '3D' ? 'bg-purple-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Box className="w-2.5 h-2.5" />
                    <span>3D</span>
                  </button>
                </div>
              </div>
            </div>

            <div className={chart3Dim === '2D' ? 'h-60 sm:h-80 w-full' : 'hidden'}>
              <canvas ref={chart3Ref} />
            </div>
            {chart3Dim === '3D' && (
              <div className="w-full animate-in fade-in duration-200">
                <ThreeDChart
                  title={tr('Grafik Rekap Engineering Bulanan & Kuartal (3D WebGL Multi-Series)', 'Monthly & Quarterly Engineering Recap (3D WebGL)', '月次・四半期 技術実績 (3D WebGL)')}
                  labels={chart3Data3D.labels}
                  series={chart3Data3D.series}
                  unit=""
                  height={380}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Viewer / Tamu Read-Only Notice Banner */}
      {isReadOnly && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-amber-900 shadow-sm">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold">
                {userRole === 'Tamu'
                  ? 'Akses Role: Tamu (Mode Read-Only Terbatas)'
                  : 'Akses Role: Viewer (Mode Hanya Melihat)'}
              </p>
              <p className="text-[11px] text-amber-700">
                {userRole === 'Tamu'
                  ? 'Anda masuk dengan akses Tamu sesuai konfigurasi tampilan yang diatur oleh Manager. Hak akses menambah, mengedit, checklist, atau menghapus data terkunci. Untuk mengedit, pilih Nama Akun Staff Anda dan masukkan PIN pribadi pada menu header.'
                  : 'Tampilan mengikuti izin akses yang diatur oleh Manager. Hak akses menambah, mengedit, checklist, atau menghapus data terkunci. Untuk mengedit, pilih Nama Akun Staff Anda dan masukkan PIN pribadi pada menu header.'}
              </p>
            </div>
          </div>
          <span className="shrink-0 px-3 py-1 text-[11px] font-bold bg-amber-200/80 text-amber-900 rounded-xl border border-amber-300">
            {userRole === 'Tamu' ? 'Mode Tamu Aktif' : 'Read-Only Aktif'}
          </span>
        </div>
      )}

      {/* Toolbar & Filters */}
      <div className="bg-white/95 rounded-2xl shadow-sm border border-indigo-100 p-3 sm:p-4 space-y-3">
        {/* Buttons Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            {!isReadOnly && (
              <button
                onClick={onAddClick}
                className="min-w-0 w-full sm:w-auto min-h-[42px] theme-btn-primary font-bold text-xs px-2.5 sm:px-4 py-2 rounded-xl transition flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">{tx('Tambah Data')}</span>
              </button>
            )}

            <button
              onClick={onSyncCloud}
              className="min-w-0 w-full sm:w-auto min-h-[42px] bg-gradient-to-r from-slate-800 to-indigo-900 hover:from-slate-700 hover:to-indigo-800 text-white font-bold text-xs px-2.5 sm:px-4 py-2 rounded-xl shadow-md transition flex items-center justify-center space-x-1.5"
            >
              <RotateCw className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">{tr('Sinkron Cloud', 'Sync Cloud', 'クラウド同期')}</span>
            </button>

            {rolePermissions.cadDriveLink && (
              <button
                onClick={() => onOpenCadViewer('SPK-DEMO', 'Default Machine Assembly', 'Engineering General')}
                className="min-w-0 w-full sm:w-auto min-h-[42px] bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:via-violet-500 hover:to-purple-500 text-white font-bold text-xs px-2.5 sm:px-4 py-2 rounded-xl shadow-md shadow-violet-500/20 transition flex items-center justify-center space-x-1.5"
              >
                <Box className="w-4 h-4 shrink-0" />
                <span className="truncate">3D CAD Viewer</span>
              </button>
            )}

            {rolePermissions.exportData && (
              <>
                <button
                  onClick={handleExportPDF}
                  className="min-w-0 w-full sm:w-auto min-h-[42px] bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 text-white font-bold text-xs px-2.5 sm:px-4 py-2 rounded-xl shadow-md shadow-rose-500/20 transition flex items-center justify-center space-x-1.5"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tx('Cetak PDF')}</span>
                </button>

                <button
                  onClick={handleExportExcel}
                  className="min-w-0 w-full sm:w-auto min-h-[42px] bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold text-xs px-2.5 sm:px-4 py-2 rounded-xl shadow-md shadow-emerald-500/20 transition flex items-center justify-center space-x-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tr('Ekspor Excel', 'Export Excel', 'Excel出力')}</span>
                </button>
              </>
            )}

            {rolePermissions.standartPart && (
              <button
                type="button"
                onClick={() => setActiveMonitoringTab('standartPartHandover')}
                className="min-w-0 w-full sm:w-auto min-h-[42px] bg-gradient-to-r from-[#8B2635] via-rose-700 to-pink-600 hover:from-[#721f2b] hover:to-pink-500 text-white font-bold text-xs px-2.5 sm:px-3.5 py-2 rounded-xl shadow-md shadow-rose-900/20 transition flex items-center justify-center space-x-1.5"
                title={tr('Buka Form Serah Terima Standart Part (KMIL/FM-ENG/01-004)', 'Open Standard Part Handover Form (KMIL/FM-ENG/01-004)', '標準部品引渡フォームを開く (KMIL/FM-ENG/01-004)')}
              >
                <Layers className="w-4 h-4 text-amber-200 shrink-0" />
                <span className="truncate">{tr('Standart Part', 'Standard Parts', '標準部品')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleDeadlineNotif}
              className={`min-w-0 w-full sm:w-auto min-h-[42px] font-bold text-xs px-2.5 sm:px-3 py-2 rounded-xl border transition flex items-center justify-center space-x-1.5 ${
                deadlineNotifEnabled
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title={tr('Aktifkan/matikan notifikasi browser lokal untuk Target Design ≤ 3 hari', 'Toggle local browser notifications for Target Design ≤ 3 days', '設計目標3日以内のローカルブラウザ通知を切り替え')}
            >
              {deadlineNotifEnabled ? (
                <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <Bell className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <span className="truncate">{deadlineNotifEnabled ? tr('Notif H-3 Aktif', 'D-3 Alert On', 'H-3通知オン') : tr('Notif H-3', 'D-3 Alert', 'H-3通知')}</span>
              {dueSoonProjects.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold tabular-nums shrink-0">
                  {dueSoonProjects.length}
                </span>
              )}
            </button>

            {userRole === 'Manager' && onMigrateSpks && (
              <button
                type="button"
                onClick={() => setIsSpkMigrationOpen(true)}
                className="min-w-0 w-full sm:w-auto min-h-[42px] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-bold text-xs px-2.5 sm:px-3 py-2 rounded-xl transition flex items-center justify-center space-x-1.5 whitespace-nowrap"
                title={tr(
                  'Konversi otomatis nomor SPK lama ke format SPK-YYYY-MM-NNN dengan preview aman',
                  'Bulk-convert legacy SPK numbers to SPK-YYYY-MM-NNN with safe preview',
                  '旧SPK形式をSPK-YYYY-MM-NNNへ安全にプレビュー付き一括変換'
                )}
              >
                <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="truncate">{tr('Format SPK', 'SPK Format', 'SPK形式')}</span>
                {legacySpkCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-mono font-bold tabular-nums shrink-0">
                    {legacySpkCount}
                  </span>
                )}
              </button>
            )}

            {userRole === 'Manager' && onSaveColumns && (
              <button
                type="button"
                onClick={() => setIsColumnManagerOpen(true)}
                className="min-w-0 w-full sm:w-auto min-h-[42px] bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-2.5 sm:px-3.5 py-2 rounded-xl shadow-md transition flex items-center justify-center space-x-1.5 whitespace-nowrap"
                title={tr('Tambah kolom baru (mis. APPROVAL KASTAMER), sembunyikan, urutkan, atau hapus kolom tabel', 'Add new columns, hide, reorder, or remove table columns', '列の追加・非表示・並び替え・削除を管理')}
              >
                <Columns3 className="w-4 h-4 text-cyan-300 shrink-0" />
                <span className="truncate">{tx('Kelola Kolom')}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-cyan-200 text-[10px] font-mono font-bold tabular-nums shrink-0">
                  {visibleColumns.length}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Quick Search & Filter/Mode Toggle */}
        <div className="flex sm:hidden items-center gap-2 pt-2 border-t border-slate-100">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={tr('Cari SPK, Customer, atau Nama Project...', 'Search SPK, Customer, or Project...', 'SPK・顧客・案件名を検索...')}
              className="text-base bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-9 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                aria-label={tr('Hapus pencarian', 'Clear search', '検索をクリア')}
                className="absolute right-2.5 top-2.5 p-0.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 transition ${
              showMobileFilters || filterStatus || filterMonth !== 'ALL' || Boolean(filterYear)
                ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                : 'bg-slate-50 border-slate-300 text-slate-700'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>{tx('Filter')}</span>
          </button>
        </div>

        {/* Search & Filter Inputs (Always visible sm+, toggleable on mobile) */}
        <div className={`${showMobileFilters ? 'grid' : 'hidden sm:grid'} grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-3 border-t border-slate-100`}>
          <div className="hidden sm:block sm:col-span-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[10px] font-bold text-slate-500">
                {tr('Pencarian (SPK, Customer, Nama Project, PO, PIC)', 'Search (SPK, Customer, Project Name, PO, PIC)', '検索 (SPK・顧客・案件名・PO・担当者)')}
              </label>
              {searchQuery.trim() && (
                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded">
                  {filteredProjects.length} {tr('hasil disorot', 'highlighted results', '件ヒット')}
                </span>
              )}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={tr('Cari No. SPK, nama customer, nama project, No. PO, atau PIC...', 'Search SPK No., customer, project name, PO No., or PIC...', 'SPK番号・顧客名・案件名・PO番号・担当者を検索...')}
                className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-8 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  aria-label={tr('Hapus pencarian', 'Clear search', '検索をクリア')}
                  className="absolute right-2 top-1.5 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">{tr('Tahun Proyek', 'Project Year', '案件年')}</label>
            <select
              value={filterYear}
              onChange={(e) => {
                setFilterYear(e.target.value);
                setCurrentPage(1);
              }}
              className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-blue-600"
            >
              <option value="">{tx('Semua Tahun')}</option>
              {availableProjectYears.map((yr) => (
                <option key={yr} value={yr}>
                  {tx('Tahun')} {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">{tr('Status Desain', 'Design Status', '設計ステータス')}</label>
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">{tx('Semua Status')}</option>
              <option value="Selesai">{formatStatus('Selesai')}</option>
              <option value="In Progress">{formatStatus('In Progress')}</option>
              <option value="Revisi">{formatStatus('Revisi')}</option>
              <option value="Batal">{formatStatus('Batal')}</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">{tr('Filter Bulan / Kuartal', 'Month / Quarter Filter', '月・四半期フィルター')}</label>
            <select
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value);
                setFilterCarryOverOnly(false);
                setFilterPendingNotesOnly(false);
                setFilterIncompleteChecklistOnly(false);
                setCurrentPage(1);
              }}
              className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="ALL">{tx('Semua Bulan')}</option>
              <optgroup label={tr('Kuartal', 'Quarter', '四半期')}>
                <option value="Q1">Q1 ({formatMonth('Jan')} - {formatMonth('Mar')})</option>
                <option value="Q2">Q2 ({formatMonth('Apr')} - {formatMonth('Jun')})</option>
                <option value="Q3">Q3 ({formatMonth('Jul')} - {formatMonth('Sep')})</option>
                <option value="Q4">Q4 ({formatMonth('Okt')} - {formatMonth('Des')})</option>
              </optgroup>
              <optgroup label={tx('Bulan')}>
                <option value="Januari">{formatMonth('Januari')}</option>
                <option value="Februari">{formatMonth('Februari')}</option>
                <option value="Maret">{formatMonth('Maret')}</option>
                <option value="April">{formatMonth('April')}</option>
                <option value="Mei">{formatMonth('Mei')}</option>
                <option value="Juni">{formatMonth('Juni')}</option>
                <option value="Juli">{formatMonth('Juli')}</option>
                <option value="Agustus">{formatMonth('Agustus')}</option>
                <option value="September">{formatMonth('September')}</option>
                <option value="Oktober">{formatMonth('Oktober')}</option>
                <option value="November">{formatMonth('November')}</option>
                <option value="Desember">{formatMonth('Desember')}</option>
              </optgroup>
            </select>
          </div>
        </div>

        {/* Compact Summary Strip Replacing Stacked Alert Banners (Full Details Live in Collapsible Right Sidebar) */}
        {renderCompactAlertStrip(false)}
      </div>

      {/* Pending Checklist Scope Approval Queue (Supervisor -> Manager) */}
      {(userRole === 'Manager' || userRole === 'Supervisor') && pendingChecklistApprovals.length > 0 && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-white shadow-xs shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-amber-950">
                  {tr('Pengajuan Pengaturan Checklist Wajib Menunggu Persetujuan Manager', 'Required Checklist Configuration Requests Pending Manager Approval', 'マネージャー承認待ちの必須チェックリスト設定申請')} ({pendingChecklistApprovals.length})
                </h3>
                <p className="text-[11px] text-amber-800">
                  {userRole === 'Manager'
                    ? tr('Supervisor mengajukan perubahan item checklist wajib. Setujui untuk menerapkan atau tolak jika perlu revisi.', 'Supervisor requested required checklist changes. Approve to apply or reject for revision.', 'スーパーバイザーが必須チェックリスト変更を申請しました。承認して適用するか、修正のため却下してください。')
                    : 'Pengajuan pengaturan checklist Anda sedang menunggu peninjauan dan persetujuan dari Manager.'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {pendingChecklistApprovals.map((req) => (
              <div
                key={req.id}
                className="bg-white rounded-xl border border-amber-200 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                      {tr('Checklist Wajib SPK', 'SPK Required Checklist', 'SPK必須チェックリスト')}
                    </span>
                    <span className="text-xs font-bold text-slate-900 truncate">{req.targetLabel}</span>
                    <span className="text-[11px] text-slate-500">
                      • {tr('oleh', 'by', '申請者')} <strong className="text-slate-700">{req.requestedBy}</strong> ({req.requestedAt})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                      <span className="font-semibold text-slate-400 block text-[10px]">{tr('Saat Ini:', 'Current:', '現在：')}</span>
                      <span className="break-words">{req.summaryOld}</span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-950 font-semibold">
                      <span className="font-semibold text-emerald-700 block text-[10px]">{tr('Usulan Baru Supervisor:', 'Supervisor Proposal:', 'スーパーバイザー提案：')}</span>
                      <span className="break-words">{req.summaryNew}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  {userRole === 'Manager' ? (
                    rejectingApprovalId === req.id ? (
                      <div className="flex flex-wrap items-center gap-1.5 bg-rose-50 border border-rose-200 p-2 rounded-xl">
                        <input
                          type="text"
                          value={rejectReasonInput}
                          onChange={(e) => setRejectReasonInput(e.target.value)}
                          placeholder={tr('Alasan penolakan (opsional)...', 'Rejection reason (optional)...', '却下理由（任意）...')}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 w-44 focus:outline-none focus:ring-2 focus:ring-rose-500"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (onRejectRequest) {
                              onRejectRequest(req.id, rejectReasonInput.trim() || 'Perlu revisi cakupan checklist');
                            }
                            setRejectingApprovalId(null);
                            setRejectReasonInput('');
                          }}
                          className="min-h-[36px] px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold"
                        >
                          {tr('Konfirmasi Tolak', 'Confirm Reject', '却下を確定')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingApprovalId(null);
                            setRejectReasonInput('');
                          }}
                          className="min-h-[36px] px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold"
                        >
                          {tx('Batal')}
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onApproveRequest && onApproveRequest(req.id)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{tr('Setujui & Terapkan', 'Approve & Apply', '承認して適用')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingApprovalId(req.id);
                            setRejectReasonInput('');
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{tx('Tolak')}</span>
                        </button>
                      </>
                    )
                  ) : (
                    <span className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold text-center">
                      Menunggu ACC Manager
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile View Switcher (Kartu Mobile vs Tabel Lengkap) */}
      <div className="flex md:hidden items-center justify-between gap-2 bg-white/95 rounded-2xl px-3.5 py-2.5 border border-indigo-100 shadow-xs">
        <div className="text-xs font-bold text-slate-700">
          {tr('Daftar Proyek', 'Project List', '案件一覧')} <span className="text-blue-600 tabular-nums">({filteredProjects.length})</span>
        </div>
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setMobileDisplayMode('cards')}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
              mobileDisplayMode === 'cards' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{tr('Kartu', 'Cards', 'カード')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileDisplayMode('table')}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
              mobileDisplayMode === 'table' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>{tr('Tabel', 'Table', '表')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Cards List (< md when mobileDisplayMode === 'cards') */}
      {mobileDisplayMode === 'cards' && (
        <div className="md:hidden space-y-3">
          {paginatedData.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-slate-500 border border-slate-200 text-xs space-y-3">
              {yearEndHandoffInfo ? (
                <>
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 mx-auto">
                    <History className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-800 text-sm">
                      {tr(
                        `Belum ada proyek untuk ${filterMonth === 'ALL' ? `tahun ${filterYear}` : `${filterMonth} ${filterYear}`}`,
                        `No projects yet for ${filterMonth === 'ALL' ? filterYear : `${formatMonth(filterMonth)} ${filterYear}`}`,
                        `${filterYear}年${filterMonth === 'ALL' ? '' : formatMonth(filterMonth)}の案件はまだありません`
                      )}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {tr(
                        `Data tahun ${yearEndHandoffInfo.prevYear} tersedia: ${yearEndHandoffInfo.total} proyek • ${yearEndHandoffInfo.unfinished} belum selesai • ${yearEndHandoffInfo.incompleteChecklist} checklist <100%.`,
                        `Previous year (${yearEndHandoffInfo.prevYear}): ${yearEndHandoffInfo.total} projects • ${yearEndHandoffInfo.unfinished} unfinished • ${yearEndHandoffInfo.incompleteChecklist} checklist <100%.`,
                        `前年(${yearEndHandoffInfo.prevYear})のデータ: 全${yearEndHandoffInfo.total}件 • 未完了${yearEndHandoffInfo.unfinished}件 • 未達チェック${yearEndHandoffInfo.incompleteChecklist}件。`
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterYear(yearEndHandoffInfo.prevYear);
                        setFilterMonth('ALL');
                        setFilterCarryOverOnly(false);
                        setFilterPendingNotesOnly(false);
                        setFilterIncompleteChecklistOnly(false);
                        setCurrentPage(1);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition"
                    >
                      {tr(`Lihat Tahun ${yearEndHandoffInfo.prevYear}`, `View ${yearEndHandoffInfo.prevYear}`, `${yearEndHandoffInfo.prevYear}年を表示`)}
                    </button>
                    {yearEndHandoffInfo.unfinished > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterYear(yearEndHandoffInfo.prevYear);
                          setFilterMonth('ALL');
                          setFilterCarryOverOnly(true);
                          setFilterPendingNotesOnly(false);
                          setFilterIncompleteChecklistOnly(false);
                          setCurrentPage(1);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition"
                      >
                        {tr(`Belum Selesai (${yearEndHandoffInfo.unfinished})`, `Unfinished (${yearEndHandoffInfo.unfinished})`, `未完了 (${yearEndHandoffInfo.unfinished})`)}
                      </button>
                    )}
                    {yearEndHandoffInfo.incompleteChecklist > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterYear(yearEndHandoffInfo.prevYear);
                          setFilterMonth('ALL');
                          setFilterIncompleteChecklistOnly(true);
                          setFilterCarryOverOnly(false);
                          setFilterPendingNotesOnly(false);
                          setCurrentPage(1);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-xs shadow-xs transition"
                      >
                        {tr(`Checklist <100% (${yearEndHandoffInfo.incompleteChecklist})`, `Checklist <100% (${yearEndHandoffInfo.incompleteChecklist})`, `未達 (${yearEndHandoffInfo.incompleteChecklist})`)}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="italic">
                    {filterMonth !== 'ALL'
                      ? tr(`Belum ada proyek pada filter bulan ${filterMonth}.`, `No projects found for month filter ${formatMonth(filterMonth)}.`, `選択月（${formatMonth(filterMonth)}）の案件はありません。`)
                      : tr('Tidak ada proyek yang sesuai dengan kriteria filter.', 'No projects match the current filter criteria.', 'フィルター条件に一致する案件がありません。')}
                  </p>
                  {filterMonth !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterMonth('ALL');
                        setFilterCarryOverOnly(false);
                        setFilterPendingNotesOnly(false);
                        setFilterIncompleteChecklistOnly(false);
                        setCurrentPage(1);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition"
                    >
                      {tr('Tampilkan Semua Bulan', 'Show All Months', 'すべての月を表示')}
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            paginatedData.map((item, idx) => {
              const globalIdx = idx + 1;
              const milestoneStatus = calculateProjectMilestoneOverdue(item['Target Design'], item.Status);
              const deadlineInfo = getTargetDesignDeadlineInfo(item['Target Design'], item.Status);
              const isOverdue = milestoneStatus.isOverdue;
              const isDueSoon = milestoneStatus.isDueSoon;
              const actualFinishDate = item['Tanggal Penyelesaian'] || item['Aktual Engineering'];
              const isCancelled = item.Status === 'Batal';
              const isCarryOver = isCarryOverInActiveView(item);
              const isPendingNoteCarryOver = isPendingNoteCarryOverInActiveView(item);
              const isIncompleteChecklistCarryOver = isIncompleteChecklistCarryOverInActiveView(item);
              const openPendingNotes = getOpenPendingNotes(item);
              const allPendingNotes = getProjectPendingNotes(item);
              const isLate = !isCancelled && Boolean(actualFinishDate && item['Target Design'] && new Date(actualFinishDate) > new Date(item['Target Design']));
              const {
                requiredKeys,
                completedCount: completedChecklists,
                totalRequired: totalRequiredChecklists,
                percent: checklistPercent,
                isCustom: isCustomChecklist
              } = getProjectChecklistProgress(item, activeChecklistKeys);
              const isChecklistOpen = expandedChecklistSpk === item.SPK;
              const driveUrl = item['File CAD Drive'];
              const driveFileNameLower = String(item.driveFileName || '').toLowerCase();
              const isPdfDoc =
                driveFileNameLower.endsWith('.pdf') ||
                (typeof driveUrl === 'string' &&
                  (driveUrl.toLowerCase().includes('.pdf') ||
                    driveUrl.startsWith('data:application/pdf') ||
                    driveUrl.includes('/pdf_')));

              return (
                <div
                  key={item.SPK}
                  className={`rounded-2xl shadow-sm border overflow-hidden transition-all ${
                    isOverdue || isLate
                      ? 'bg-rose-50/70 border-rose-300 border-l-4 border-l-rose-600'
                      : isDueSoon
                      ? 'bg-amber-50/35 border-amber-200 border-l-4 border-l-amber-500'
                      : isCancelled
                      ? 'bg-slate-50/90 border-slate-200 opacity-85'
                      : isCarryOver
                      ? 'bg-indigo-50/25 border-indigo-200'
                      : isPendingNoteCarryOver
                      ? 'bg-amber-50/25 border-amber-200'
                      : isIncompleteChecklistCarryOver
                      ? 'bg-cyan-50/25 border-cyan-200'
                      : 'bg-white border-indigo-100'
                  }`}
                >
                  <div className="p-3.5 space-y-3">
                    {/* Card Header Badges */}
                    <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-start min-[420px]:justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums">
                          #{globalIdx}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[11px] font-bold max-w-full whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
                          <HighlightedText text={item.SPK} query={searchQuery} />
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                          {formatMonth(item.Bulan)}
                        </span>
                        {isCarryOver && (
                          <span className="text-[10px] font-bold text-indigo-700">
                            · {tr('Lanjutan dari', 'Carry-over from', '繰越元：')} {formatMonth(item.Bulan)}
                          </span>
                        )}
                        {isPendingNoteCarryOver && (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                            · {tr('Pending dari', 'Pending from', '保留元：')} {formatMonth(item.Bulan)}
                          </span>
                        )}
                        {isIncompleteChecklistCarryOver && (
                          <span className="text-[10px] font-bold text-cyan-800 bg-cyan-50 border border-cyan-200 px-1.5 py-0.5 rounded tabular-nums">
                            · {tr('Checklist', 'Checklist', 'チェック')} {completedChecklists}/{totalRequiredChecklists} ({checklistPercent}%)
                          </span>
                        )}
                        {(() => {
                          const spkKey = String(item.SPK || '').trim().toLowerCase();
                          const spkDfma = dfmaBySpk.get(spkKey);
                          const openDelCount = openDelegationsBySpk.get(spkKey) || 0;
                          return (
                            <>
                              {canDfmaGuideTab && spkDfma && (
                                <button
                                  type="button"
                                  onClick={() => setActiveMonitoringTab('dfmaGuide')}
                                  title={tr('Buka Scorecard DFMA proyek ini', 'Open DFMA Scorecard', 'DFMAスコアカードを開く')}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                                    spkDfma.overallDfmaScore >= 80
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : spkDfma.overallDfmaScore >= 60
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-rose-50 text-rose-700 border-rose-200'
                                  }`}
                                >
                                  DFMA {spkDfma.overallDfmaScore}%
                                </button>
                              )}
                              {!isReadOnly && openDelCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setActiveMonitoringTab('delegation4m1e')}
                                  title={tr('Buka tugas Delegasi 4M+1E aktif SPK ini', 'Open active 4M+1E delegations', '4M+1E委任を開く')}
                                  className="px-1.5 py-0.5 rounded border bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px] font-bold cursor-pointer"
                                >
                                  4M+1E: {openDelCount}
                                </button>
                              )}
                            </>
                          );
                        })()}
                      </div>

                      <div className="flex flex-wrap items-center justify-start min-[420px]:justify-end gap-1 shrink-0">
                        {(() => {
                          if (!isProjectScheduleEnabled(item)) return null;
                          const badge = getProjectScheduleBadgeInfo(item, activeChecklistKeys);
                          return (
                            <button
                              type="button"
                              onClick={() => setScheduleModalSpk(item.SPK)}
                              title={tr(
                                `Schedule SPK: ${badge.label} (${badge.done}/${badge.total} selesai) — Klik untuk membuka`,
                                `SPK Schedule: ${badge.label} (${badge.done}/${badge.total} done) — Click to open`,
                                `SPK工程表: ${badge.label} (${badge.done}/${badge.total}完了)`
                              )}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer ${badge.badgeClass}`}
                            >
                              <CalendarRange className="w-2.5 h-2.5 shrink-0" />
                              <span>{tr('Schedule', 'Schedule', '工程表')}</span>
                            </button>
                          );
                        })()}
                        {(isOverdue || isLate) && (
                          <span
                            title={isOverdue ? milestoneStatus.warningMessage : tr('Selesai melewati Target Design', 'Completed past Target Design', '設計目標期限超過後に完了')}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold ${
                              milestoneStatus.severity === 'critical' ? 'animate-pulse' : ''
                            }`}
                          >
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            <span>{isOverdue ? milestoneStatus.badgeLabel : tr('Late', 'Late', '遅延')}</span>
                          </span>
                        )}
                        {isDueSoon && deadlineInfo && (
                          <span
                            title={deadlineInfo.title}
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold inline-flex items-center gap-1 ${
                              deadlineInfo.diffDays === 0
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            <Clock3 className="w-2.5 h-2.5 shrink-0" />
                            <span>{deadlineInfo.label}</span>
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                            item.Status === 'Selesai'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.Status === 'In Progress'
                              ? 'bg-amber-100 text-amber-800'
                              : item.Status === 'Batal'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {formatStatus(item.Status)}
                        </span>
                      </div>
                    </div>

                    {/* Project Title & Client */}
                    <div>
                      <h4 className={`text-sm font-extrabold leading-snug whitespace-normal break-words [overflow-wrap:anywhere] ${isCancelled ? 'text-slate-500 line-through decoration-slate-400' : 'text-slate-900'}`}>
                        <HighlightedText text={item['Nama Project']} query={searchQuery} />
                      </h4>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-600">
                        <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                          <span>
                            <HighlightedText text={item.Customer} query={searchQuery} />
                          </span>
                          {onOpenCustomerBarcode && item.Customer && (
                            <button
                              type="button"
                              onClick={() => onOpenCustomerBarcode(item.Customer)}
                              title={`${tr('Buka Barcode & Rekam Jejak', 'Open Barcode & Track Record', 'バーコード・履歴を開く')} ${item.Customer}`}
                              className="p-1 rounded-md text-indigo-600 hover:bg-indigo-50 inline-flex items-center"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </span>
                        <span>
                          • {tx('PIC')}:{' '}
                          <strong className="text-slate-800">
                            <HighlightedText text={item.PIC} query={searchQuery} />
                          </strong>
                        </span>
                        <span>• {tr('Qty', 'Qty', '枚数')}: <strong className="text-blue-700 tabular-nums">{item['Qty Drawing']}</strong></span>
                      </div>
                      {item['Nomor PO'] && (
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                          PO: <HighlightedText text={item['Nomor PO']} query={searchQuery} />
                        </p>
                      )}
                      {item.lastModifiedBy && (
                        <p className="text-[10px] text-indigo-700 font-semibold mt-1">
                          {tr('Diubah oleh:', 'Modified by:', '更新者：')} {item.lastModifiedBy}
                          {item.lastModifiedAt ? ` • ${item.lastModifiedAt}` : ''}
                        </p>
                      )}
                    </div>

                    {/* Key Dates Strip */}
                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]">
                      <div>
                        <span className="text-[10px] text-slate-500 block">{tx('Target Design')}</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`font-mono font-bold tabular-nums ${isOverdue ? 'text-rose-700' : 'text-slate-800'}`}>
                            {item['Target Design'] || '-'}
                          </span>
                          {isOverdue && (
                            <span
                              title={milestoneStatus.warningMessage}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-300"
                            >
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                              <span>{milestoneStatus.shortLabel}</span>
                            </span>
                          )}
                          {isDueSoon && deadlineInfo && (
                            <span
                              title={deadlineInfo.title}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                deadlineInfo.diffDays === 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {deadlineInfo.label}
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">{tx('Delivery Time')}</span>
                        <span className="font-mono font-bold text-slate-800 tabular-nums">
                          {item['Delivery Time'] || '-'}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] text-slate-500 block">{tx('Tanggal Penyelesaian')}</span>
                        <span className="font-mono font-semibold text-slate-700 tabular-nums">
                          {item['Tanggal Penyelesaian'] || '-'}
                        </span>
                      </div>
                    </div>

                    {item.keterangan && (
                      <p className="text-[11px] text-slate-600 bg-amber-50/70 border border-amber-100 rounded-xl px-3 py-2">
                        <HighlightedText text={item.keterangan} query={searchQuery} />
                      </p>
                    )}

                    {rolePermissions.pendingNotes && (allPendingNotes.length > 0 || !isReadOnly) && (
                      <div className="rounded-xl border border-amber-200/90 bg-amber-50/55 px-3 py-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-amber-950 inline-flex items-center gap-1.5">
                            <ClipboardList className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                              {tr('Catatan Tindak Lanjut', 'Follow-Up Notes', 'フォローメモ')} ·{' '}
                              <span className="tabular-nums">
                                {openPendingNotes.length} {tr('Pending', 'Pending', '保留')}
                              </span>
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => openPendingNotesModal(item)}
                            className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 transition shrink-0"
                          >
                            {isReadOnly ? tx('Lihat') : allPendingNotes.length > 0 ? tr('Kelola', 'Manage', '管理') : `+ ${tr('Catatan', 'Note', 'メモ')}`}
                          </button>
                        </div>
                        {openPendingNotes.length > 0 && (
                          <div className="space-y-1">
                            {openPendingNotes.slice(0, 2).map((pn) => (
                              <p key={pn.id} className="text-[11px] text-slate-800 leading-snug">
                                <span className="font-bold text-amber-900">{pn.category}:</span>{' '}
                                <HighlightedText text={pn.note} query={searchQuery} />
                              </p>
                            ))}
                            {openPendingNotes.length > 2 && (
                              <p className="text-[10px] font-semibold text-amber-800">
                                +{openPendingNotes.length - 2} {tr('catatan pending lainnya', 'more pending notes', '件の保留メモ')}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {customFormColumns.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]">
                        {customFormColumns.map((col) => {
                          const rawVal = item[col.key];
                          const displayVal = rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '' ? String(rawVal) : '-';
                          return (
                            <div key={col.id} className="min-w-0">
                              <span className="text-[10px] text-slate-500 block truncate">{tx(col.label)}</span>
                              <span className="font-semibold text-slate-800 block truncate tabular-nums">
                                <HighlightedText text={displayVal} query={searchQuery} />
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Expandable Checklist Accordion */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="bg-slate-50 flex items-center justify-between gap-1.5 pr-2">
                        <button
                          type="button"
                          onClick={() => setExpandedChecklistSpk(isChecklistOpen ? null : item.SPK)}
                          className="flex-1 min-h-[44px] px-3 py-2 hover:bg-slate-100 flex items-center justify-between gap-2 text-xs font-bold text-slate-800 transition min-w-0"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
                            <span className="truncate">
                              {tr('Checklist', 'Checklist', 'チェック')} ({completedChecklists}/{totalRequiredChecklists})
                            </span>
                            {isCustomChecklist && (
                              <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 text-[9px] font-extrabold shrink-0">
                                Custom
                              </span>
                            )}
                            {pendingSpkApprovalMap.has(item.SPK) && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-extrabold shrink-0">
                                {tr('Pending ACC', 'Pending Approval', '承認待ち')}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] font-mono text-blue-700 tabular-nums">
                              {totalRequiredChecklists > 0 ? `${checklistPercent}%` : 'N/A'}
                            </span>
                            {isChecklistOpen ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                          </div>
                        </button>

                        {canConfigureChecklist && onUpdateRequiredChecklists && (
                          <button
                            type="button"
                            onClick={() => openChecklistScopeModal(item)}
                            title={
                              userRole === 'Manager'
                                ? tr('Atur item checklist yang wajib dikerjakan (Manager)', 'Configure required checklist items (Manager)', '必須チェックリスト項目を設定（マネージャー）')
                                : 'Ajukan perubahan item checklist wajib (Butuh ACC Manager)'
                            }
                            className="px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold flex items-center gap-1 shrink-0 transition"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>{tr('Atur', 'Setup', '設定')}</span>
                          </button>
                        )}
                      </div>
                      <div className="h-1 w-full bg-slate-200">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all"
                          style={{ width: `${checklistPercent}%` }}
                        />
                      </div>

                      {isChecklistOpen && (
                        <div className="p-2.5 bg-white divide-y divide-slate-100 space-y-1">
                          {activeChecklistColumns.map((col) => {
                            const ck = col.key;
                            const isRequired = requiredKeys.includes(ck);
                            const val = item[ck] || '';
                            const isChecked = isRequired && val !== '';
                            if (!isRequired) {
                              return (
                                <div key={ck} className="pt-2 first:pt-0 flex items-center justify-between gap-2 min-h-[38px] opacity-60">
                                  <span className="text-xs text-slate-400 line-through truncate pl-1">{tx(ck)}</span>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-bold shrink-0">
                                    {tr('N/A (Tidak Wajib)', 'N/A (Optional)', 'N/A (任意)')}
                                  </span>
                                </div>
                              );
                            }
                            return (
                              <div key={ck} className="pt-2 first:pt-0 flex items-center justify-between gap-2 min-h-[44px]">
                                <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer py-1">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    disabled={isReadOnly}
                                    onChange={(e) => onChecklistToggle(item.SPK, ck, e.target.checked)}
                                    className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500 shrink-0"
                                  />
                                  <span className={`text-xs truncate ${isChecked ? 'font-bold text-slate-900' : 'text-slate-600'}`}>
                                    {tx(ck)}
                                  </span>
                                </label>
                                <input
                                  type="date"
                                  value={val}
                                  disabled={isReadOnly}
                                  onChange={(e) => onChecklistDateChange(item.SPK, ck, e.target.value)}
                                  className="text-xs bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 w-32 text-center font-mono disabled:opacity-60"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Touch Action Dock */}
                    <div className="space-y-2 pt-1">
                      {rolePermissions.cadDriveLink && (
                        <div className={`grid gap-2 ${driveUrl ? 'grid-cols-2' : 'grid-cols-1'}`}>
                          <button
                            type="button"
                            onClick={() => onOpenCadViewer(item.SPK, item['Nama Project'], item.Customer)}
                            className="min-w-0 min-h-[42px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Box className="w-4 h-4 shrink-0" />
                            <span className="truncate">3D CAD</span>
                          </button>

                          {driveUrl && (
                            <a
                              href={driveUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`min-w-0 min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                                isPdfDoc
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {isPdfDoc ? <FileText className="w-4 h-4 shrink-0" /> : <ExternalLink className="w-4 h-4 shrink-0" />}
                              <span className="truncate">{isPdfDoc ? 'PDF' : 'Drive'}</span>
                            </a>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setScheduleModalSpk(item.SPK)}
                          className={`flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                            isProjectScheduleEnabled(item)
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600'
                              : 'bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border-slate-200'
                          }`}
                          title={tr('Lihat / Atur Schedule Checklist SPK', 'View / Edit SPK Checklist Schedule', 'SPKチェックリスト工程表')}
                        >
                          <CalendarRange className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tr('Schedule', 'Schedule', '工程表')}</span>
                        </button>

                        {!isReadOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => onUploadClick(item.SPK)}
                              className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold flex items-center justify-center gap-1.5"
                              title={tx('Upload')}
                            >
                              <CloudUpload className="w-4 h-4 shrink-0" />
                              <span className="truncate">{tx('Upload')}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onEditClick(item)}
                              className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs"
                              title={tx('Edit')}
                            >
                              <PenSquare className="w-4 h-4 shrink-0" />
                              <span className="truncate">{tx('Edit')}</span>
                            </button>

                            {userRole === 'Manager' && (
                              <button
                                type="button"
                                onClick={() => onDeleteClick(item.SPK)}
                                className="min-h-[42px] min-w-[44px] p-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-xs shrink-0"
                                title={tx('Hapus')}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Mobile Single-Page Summary Footer */}
          <div className="bg-white rounded-2xl p-3 border border-slate-200 shadow-xs text-center text-xs text-slate-500 space-y-2">
            <div>
              {tr('Menampilkan', 'Showing', '表示中')}{' '}
              <strong className="text-slate-800">{paginatedData.length}</strong>{' '}
              {tr('dari', 'of', '／')}{' '}
              <strong className="text-slate-800">{filteredProjects.length}</strong>{' '}
              {tr('proyek (1 halaman scroll vertikal)', 'projects (1 vertically scrollable page)', '案件（縦スクロール1ページ）')}
            </div>
            {hasMoreRows && (
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setVisibleRowCount((prev) => Math.min(filteredProjects.length, prev + TABLE_WINDOW_STEP))}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs transition"
                >
                  {tr(`Muat +${Math.min(TABLE_WINDOW_STEP, filteredProjects.length - paginatedData.length)}`, `Load +${Math.min(TABLE_WINDOW_STEP, filteredProjects.length - paginatedData.length)}`, `+${Math.min(TABLE_WINDOW_STEP, filteredProjects.length - paginatedData.length)}件表示`)}
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleRowCount(filteredProjects.length)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 font-bold text-xs transition"
                >
                  {tr('Muat Semua', 'Load All', '全件表示')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Table with Frozen Sticky Columns (supports dedicated Fullscreen mode) */}
      <div
        className={
          isTableFullscreen
            ? 'fixed inset-0 z-[120] bg-white flex flex-col overflow-hidden'
            : `${mobileDisplayMode === 'table' ? 'flex' : 'hidden md:flex'} bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex-col`
        }
      >
        {/* Fullscreen Collapsible Header Wrapper (Filter Bar + Quick Column Toolbar) */}
        <div
          className={
            isTableFullscreen
              ? `grid shrink-0 transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                  isFsHeaderCollapsed
                    ? 'grid-rows-[0fr] opacity-0 pointer-events-none'
                    : 'grid-rows-[1fr] opacity-100'
                }`
              : ''
          }
        >
          <div
            className={
              isTableFullscreen && (isFsHeaderCollapsed || isFsHeaderAnimating)
                ? 'overflow-hidden min-h-0'
                : 'min-h-0'
            }
          >
        {/* Fullscreen Top Control Bar Matching Main Filter Bar & Compact Alert Strip */}
        {isTableFullscreen && (
          <div className="px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-white border-b border-slate-200 space-y-2.5 shrink-0 shadow-2xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              <div className="sm:col-span-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[10px] font-bold text-slate-500">
                    {tr('Pencarian (SPK, Customer, Nama Project, PO, PIC)', 'Search (SPK, Customer, Project Name, PO, PIC)', '検索 (SPK・顧客・案件名・PO・担当者)')}
                  </label>
                  {searchQuery.trim() && (
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded">
                      {filteredProjects.length} {tr('hasil disorot', 'highlighted results', '件ヒット')}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder={tr('Cari No. SPK, nama customer, nama project, No. PO, atau PIC...', 'Search SPK No., customer, project name, PO No., or PIC...', 'SPK番号・顧客名・案件名・PO番号・担当者を検索...')}
                    className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-8 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCurrentPage(1);
                      }}
                      aria-label={tr('Hapus pencarian', 'Clear search', '検索をクリア')}
                      className="absolute right-2 top-1.5 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">{tr('Tahun Proyek', 'Project Year', '案件年')}</label>
                <select
                  value={filterYear}
                  onChange={(e) => {
                    setFilterYear(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-blue-600"
                >
                  <option value="">{tx('Semua Tahun')}</option>
                  {availableProjectYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {tx('Tahun')} {yr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">{tr('Status Desain', 'Design Status', '設計ステータス')}</label>
                <select
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="">{tx('Semua Status')}</option>
                  <option value="Selesai">{formatStatus('Selesai')}</option>
                  <option value="In Progress">{formatStatus('In Progress')}</option>
                  <option value="Revisi">{formatStatus('Revisi')}</option>
                  <option value="Batal">{formatStatus('Batal')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">{tr('Filter Bulan / Kuartal', 'Month / Quarter Filter', '月・四半期フィルター')}</label>
                <select
                  value={filterMonth}
                  onChange={(e) => {
                    setFilterMonth(e.target.value);
                    setFilterCarryOverOnly(false);
                    setFilterPendingNotesOnly(false);
                    setFilterIncompleteChecklistOnly(false);
                    setCurrentPage(1);
                  }}
                  className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="ALL">{tx('Semua Bulan')}</option>
                  <optgroup label={tr('Kuartal', 'Quarter', '四半期')}>
                    <option value="Q1">Q1 ({formatMonth('Jan')} - {formatMonth('Mar')})</option>
                    <option value="Q2">Q2 ({formatMonth('Apr')} - {formatMonth('Jun')})</option>
                    <option value="Q3">Q3 ({formatMonth('Jul')} - {formatMonth('Sep')})</option>
                    <option value="Q4">Q4 ({formatMonth('Okt')} - {formatMonth('Des')})</option>
                  </optgroup>
                  <optgroup label={tx('Bulan')}>
                    {FULL_MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>
                        {formatMonth(m)}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {renderCompactAlertStrip(true)}
          </div>
        )}

        {/* Per-User Quick Column Hide/Show + Dropdown Preset + Sticky Freeze Switcher + Fullscreen Toggle */}
        <div className="relative z-20 px-3 sm:px-4 py-2.5 bg-slate-50/90 border-b border-slate-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 shrink-0">
            {/* Quick Individual Toggle Buttons (Opsi 1) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 sm:pb-0 w-full sm:w-auto">
              <span className="text-[11px] font-bold text-slate-600 mr-0.5 whitespace-nowrap shrink-0">
                {tr('Kolom Identitas:', 'Identity Columns:', '基本列表示：')}
              </span>
              {availableToggleCoreCols.map((tc) => {
                const isHidden = userHiddenCoreColSet.has(tc.key);
                return (
                  <button
                    key={tc.key}
                    type="button"
                    onClick={() => toggleUserCoreColumn(tc.key)}
                    aria-pressed={!isHidden}
                    title={
                      isHidden
                        ? `${tr('Klik untuk memunculkan kolom', 'Click to show column', '列を表示：')} ${tx(tc.label)}`
                        : `${tr('Klik untuk menyembunyikan kolom', 'Click to hide column', '列を非表示：')} ${tx(tc.label)}`
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition whitespace-nowrap shrink-0 ${
                      isHidden
                        ? 'bg-slate-100/80 border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-white'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100 shadow-2xs'
                    }`}
                  >
                    {isHidden ? (
                      <EyeOff className="w-3 h-3 text-slate-400 shrink-0" />
                    ) : (
                      <Eye className="w-3 h-3 text-blue-600 shrink-0" />
                    )}
                    <span className={isHidden ? 'line-through' : ''}>{tx(tc.shortLabel)}</span>
                  </button>
                );
              })}

              {userHiddenCoreCols.length > 0 && (
                <button
                  type="button"
                  onClick={() => applyUserColumnPreset('all')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white transition whitespace-nowrap shrink-0"
                >
                  {tr('Tampilkan Semua', 'Show All', 'すべて表示')}
                </button>
              )}
            </div>

            {/* Right Group: Freeze Mode (Opsi 3) + Preset & Checklist Dropdown (Opsi 2) */}
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
              <div
                className="flex items-center p-0.5 bg-slate-200/75 rounded-lg border border-slate-200 overflow-x-auto no-scrollbar max-w-full"
                title={tr('Atur mode tempel (freeze) kolom kiri saat geser ke kanan', 'Configure left column freeze mode during horizontal scroll', '横スクロール時の左列固定モードを設定')}
              >
                <button
                  type="button"
                  onClick={() => setFreezeMode('full')}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap ${
                    freezeMode === 'full'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Pin className="w-3 h-3 shrink-0" />
                  <span>{tr('Freeze Penuh', 'Full Freeze', '全固定')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFreezeMode('compact')}
                  title={tr('Hanya SPK & Nama Project yang menempel di kiri saat digeser ke kanan', 'Only SPK & Project Name stay frozen when scrolling horizontally', 'SPK・案件名のみ左端に固定')}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition whitespace-nowrap ${
                    freezeMode === 'compact'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tr('Ringkas', 'Compact', '簡易')}
                </button>
                <button
                  type="button"
                  onClick={() => setFreezeMode('none')}
                  title={tr('Lepas semua freeze kiri agar seluruh tabel bebas digeser', 'Unfreeze all left columns for free scrolling', 'すべての固定を解除')}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap ${
                    freezeMode === 'none'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PinOff className="w-3 h-3 shrink-0" />
                  <span>{tr('Lepas Freeze', 'Unfreeze', '固定解除')}</span>
                </button>
              </div>

              <div className="relative" ref={userColumnMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsUserColumnMenuOpen((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                    isUserColumnMenuOpen || userHiddenCoreCols.length > 0
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums">
                    {tr('Tampilan', 'View', '表示')} ({availableToggleCoreCols.length - availableToggleCoreCols.filter((c) => userHiddenCoreColSet.has(c.key)).length}/{availableToggleCoreCols.length})
                  </span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>

                {isUserColumnMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-64 bg-white rounded-xl border border-slate-200 shadow-xl z-40 p-3 space-y-2.5 text-xs">
                    <div className="space-y-1">
                      <p className="text-[11px] font-extrabold text-slate-800">
                        {tr('Preset Cepat Tampilan Saya', 'My Quick View Presets', 'クイック表示プリセット')}
                      </p>
                      <div className="grid grid-cols-1 gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            applyUserColumnPreset('all');
                            setIsUserColumnMenuOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 font-semibold text-slate-700 transition"
                        >
                          {tr('Tampilkan Semua (Lengkap)', 'Show All (Complete)', 'すべて表示（完全）')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            applyUserColumnPreset('compact');
                            setIsUserColumnMenuOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 font-semibold text-slate-700 transition"
                        >
                          {tr('Ringkas (SPK, Customer, Status, Project)', 'Compact (SPK, Customer, Status, Project)', '簡易表示（SPK・顧客・状態・案件）')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            applyUserColumnPreset('checklist_focus');
                            setIsUserColumnMenuOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 font-semibold text-slate-700 transition"
                        >
                          {tr('Fokus Checklist (SPK & Project Saja)', 'Checklist Focus (SPK & Project Only)', 'チェック集中（SPK・案件名のみ）')}
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-2 space-y-1">
                      <p className="text-[11px] font-extrabold text-slate-800 mb-1">
                        {tr('Centang Kolom yang Ditampilkan', 'Select Columns to Display', '表示する列を選択')}
                      </p>
                      {availableToggleCoreCols.map((tc) => {
                        const checked = !userHiddenCoreColSet.has(tc.key);
                        return (
                          <label
                            key={tc.key}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <span className="font-semibold text-slate-700">{tx(tc.label)}</span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleUserCoreColumn(tc.key)}
                              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsTableFullscreen((v) => !v)}
                title={
                  isTableFullscreen
                    ? tr('Keluar dari mode layar penuh (Esc)', 'Exit fullscreen mode (Esc)', '全画面モードを終了 (Esc)')
                    : tr('Tampilkan tabel dalam layar penuh agar area kerja lebih luas', 'Expand table to fullscreen for a wider workspace', 'テーブルを全画面表示にして作業領域を広げる')
                }
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                  isTableFullscreen
                    ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                    : 'bg-white hover:bg-blue-50 text-blue-700 border-blue-300 shadow-2xs'
                }`}
              >
                {isTableFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isTableFullscreen ? tr('Keluar Penuh', 'Exit Full', '全画面終了') : tr('Layar Penuh', 'Fullscreen', '全画面')}</span>
              </button>
            </div>
          </div>
          </div>
        </div>

        {/* Fullscreen Vertical Slide-Tab Handle (always right above frozen NO..AKSI table header row) */}
        {isTableFullscreen && (
          <div
            className={`shrink-0 flex items-center justify-between gap-2 px-2.5 bg-slate-900 border-b border-cyan-400/35 text-white z-30 shadow-sm ${
              isFsHeaderCollapsed ? 'pt-[max(0.25rem,env(safe-area-inset-top))] pb-1' : 'py-1'
            }`}
          >
            <button
              type="button"
              onClick={handleFsSlideClick}
              onPointerDown={handleFsSlidePointerDown}
              onPointerMove={handleFsSlidePointerMove}
              onPointerUp={handleFsSlidePointerUp}
              onPointerCancel={handleFsSlidePointerUp}
              aria-expanded={!isFsHeaderCollapsed}
              aria-label={
                isFsHeaderCollapsed
                  ? tr('Tampilkan filter & kolom tabel', 'Show table filters & columns', 'フィルターと列を表示')
                  : tr('Sembunyikan filter & kolom ke atas', 'Slide filters & columns up', 'フィルターと列を上に隠す')
              }
              className="flex-1 min-w-0 min-h-[28px] select-none touch-none cursor-ns-resize flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 active:bg-white/20 px-2.5 py-1 text-[11px] font-bold transition"
            >
              <GripHorizontal className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="truncate">
                {isFsHeaderCollapsed
                  ? tr('Filter & Kolom', 'Filters & Columns', 'フィルター・列')
                  : tr('Tutup Header Atas', 'Hide Top Bar', '上部バーを閉じる')}
              </span>
              {isFsHeaderCollapsed && (searchQuery.trim() || filterYear || filterStatus || filterMonth !== 'ALL') && (
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title={tr('Filter aktif', 'Active filter', 'フィルター適用中')} />
              )}
              {isFsHeaderCollapsed && (
                <span className="px-1.5 py-0.2 rounded bg-cyan-500/25 text-cyan-100 text-[10px] font-extrabold tabular-nums shrink-0">
                  {filteredProjects.length}
                </span>
              )}
              {isFsHeaderCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              )}
            </button>

            {isFsHeaderCollapsed && !isReadOnly && (
              <button
                type="button"
                onClick={onAddClick}
                className="theme-btn-primary min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition"
                title={tr('Tambah data SPK baru', 'Add new SPK data', '新しいSPKデータを追加')}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{tx('Tambah Data')}</span>
              </button>
            )}

            {isFsHeaderCollapsed && (
              <button
                type="button"
                onClick={() => setIsTableFullscreen(false)}
                className="min-h-[28px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition"
                title={tr('Keluar dari mode layar penuh', 'Exit fullscreen mode', '全画面モードを終了')}
              >
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                <span>{tr('Keluar', 'Exit', '終了')}</span>
              </button>
            )}
          </div>
        )}

        <div
          onScroll={handleTableScroll}
          className={`${isTableFullscreen ? 'flex-1 min-h-0 overflow-auto' : 'overflow-auto max-h-[640px]'} relative scrollbar-thin`}
        >
          <table className="w-full text-left border-collapse text-xs whitespace-nowrap">
            <thead>
              <tr className="sticky-header">
                {visibleColumns.map((col) => {
                  const sticky = stickyOffsets.get(col.id);
                  const isActionCol = col.key === '__action__';
                  const alignClass =
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : '';
                  const stickyClass = sticky
                    ? `dynamic-sticky-col ${sticky.isLastFrozen ? 'dynamic-sticky-col-last' : ''}`
                    : isActionCol
                    ? 'sticky-col-action'
                    : '';
                  const stickyStyle = sticky
                    ? ({
                        '--sticky-left': `${sticky.leftPx}px`,
                        '--sticky-w': `${sticky.widthPx}px`,
                      } as React.CSSProperties)
                    : undefined;

                  if (col.key === 'SPK') {
                    return (
                      <th
                        key={col.id}
                        style={stickyStyle}
                        className={`p-3 border-b border-slate-700 font-bold ${stickyClass}`}
                      >
                        <div
                          onClick={() => setSortSpkAsc(!sortSpkAsc)}
                          className="flex items-center justify-between cursor-pointer select-none group"
                          title={tr('Klik untuk urutkan SPK Asc/Desc', 'Click to sort SPK Asc/Desc', 'SPK昇順/降順を切替')}
                        >
                          <span>{tx(col.label)}</span>
                          {sortSpkAsc ? (
                            <ArrowUp className="w-3.5 h-3.5 text-blue-400" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-blue-400" />
                          )}
                        </div>
                      </th>
                    );
                  }

                  return (
                    <th
                      key={col.id}
                      style={stickyStyle}
                      className={`p-3 border-b border-slate-700 ${alignClass} ${
                        sticky || isActionCol ? 'font-bold' : ''
                      } ${stickyClass}`}
                    >
                      {tx(col.label)}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, visibleColumns.length)} className="p-8 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-3 max-w-xl mx-auto">
                      {isProjectsSyncing ? (
                        <div className="flex flex-col items-center gap-2 py-2">
                          <RotateCw className="w-5 h-5 text-blue-600 animate-spin" />
                          <p className="text-xs font-bold text-slate-700">
                            {tr(
                              'Menyinkronkan data terbaru dari cloud...',
                              'Syncing latest data from cloud...',
                              'クラウドから最新データを同期中...'
                            )}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tr(
                              'Mohon tunggu sebentar, daftar proyek bulan berjalan akan otomatis tampil.',
                              'Please wait a moment, current month projects will appear automatically.',
                              'しばらくお待ちください。当月の案件が自動的に表示されます。'
                            )}
                          </p>
                        </div>
                      ) : yearEndHandoffInfo ? (
                        <>
                          <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-indigo-50 text-indigo-600">
                            <History className="w-5 h-5" />
                          </div>
                          <div className="space-y-1">
                            <p className="font-bold text-slate-800 text-sm">
                              {tr(
                                `Belum ada proyek untuk periode ${filterMonth === 'ALL' ? `tahun ${filterYear}` : `${filterMonth} ${filterYear}`}`,
                                `No projects yet for ${filterMonth === 'ALL' ? filterYear : `${formatMonth(filterMonth)} ${filterYear}`}`,
                                `${filterYear}年${filterMonth === 'ALL' ? '' : formatMonth(filterMonth)}の案件はまだありません`
                              )}
                            </p>
                            <p className="text-xs text-slate-600">
                              {tr(
                                `Transisi Tahun Baru: Data ${yearEndHandoffInfo.prevYear} masih tersimpan lengkap (${yearEndHandoffInfo.total} proyek total • ${yearEndHandoffInfo.unfinished} masih In Progress/Revisi • ${yearEndHandoffInfo.incompleteChecklist} checklist wajib <100%).`,
                                `Year-End Hand-Off: ${yearEndHandoffInfo.prevYear} has ${yearEndHandoffInfo.total} projects • ${yearEndHandoffInfo.unfinished} unfinished • ${yearEndHandoffInfo.incompleteChecklist} with checklist <100%.`,
                                `年次引き継ぎ：${yearEndHandoffInfo.prevYear}年のデータは全${yearEndHandoffInfo.total}件（未完了${yearEndHandoffInfo.unfinished}件・チェック未達${yearEndHandoffInfo.incompleteChecklist}件）あります。`
                              )}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setFilterYear(yearEndHandoffInfo.prevYear);
                                setFilterMonth('ALL');
                                setFilterCarryOverOnly(false);
                                setFilterPendingNotesOnly(false);
                                setFilterIncompleteChecklistOnly(false);
                                setCurrentPage(1);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition"
                            >
                              {tr(`Lihat Data Tahun ${yearEndHandoffInfo.prevYear}`, `View ${yearEndHandoffInfo.prevYear} Data`, `${yearEndHandoffInfo.prevYear}年を表示`)}
                            </button>
                            {yearEndHandoffInfo.unfinished > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFilterYear(yearEndHandoffInfo.prevYear);
                                  setFilterMonth('ALL');
                                  setFilterCarryOverOnly(true);
                                  setFilterPendingNotesOnly(false);
                                  setFilterIncompleteChecklistOnly(false);
                                  setCurrentPage(1);
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition"
                              >
                                {tr(`Proyek Belum Selesai (${yearEndHandoffInfo.unfinished})`, `Unfinished (${yearEndHandoffInfo.unfinished})`, `未完了案件 (${yearEndHandoffInfo.unfinished})`)}
                              </button>
                            )}
                            {yearEndHandoffInfo.incompleteChecklist > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFilterYear(yearEndHandoffInfo.prevYear);
                                  setFilterMonth('ALL');
                                  setFilterIncompleteChecklistOnly(true);
                                  setFilterCarryOverOnly(false);
                                  setFilterPendingNotesOnly(false);
                                  setCurrentPage(1);
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-xs shadow-xs transition"
                              >
                                {tr(`Checklist <100% (${yearEndHandoffInfo.incompleteChecklist})`, `Checklist <100% (${yearEndHandoffInfo.incompleteChecklist})`, `未達チェック (${yearEndHandoffInfo.incompleteChecklist})`)}
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="space-y-1">
                            <p className="italic">
                              {filterMonth !== 'ALL'
                                ? tr(
                                    `Belum ada proyek pada filter bulan ${filterMonth}${filterYear ? ` ${filterYear}` : ''}.`,
                                    `No projects found for ${formatMonth(filterMonth)}${filterYear ? ` ${filterYear}` : ''}.`,
                                    `選択期間（${filterYear ? `${filterYear}年` : ''}${formatMonth(filterMonth)}）の案件はありません。`
                                  )
                                : tr('Tidak ada proyek yang sesuai dengan kriteria filter.', 'No projects match the current filter criteria.', 'フィルター条件に一致する案件がありません。')}
                            </p>
                            {filterMonth !== 'ALL' && projects.length > 0 && (
                              <p className="text-[11px] text-slate-400">
                                {tr(
                                  `Tersedia ${projects.length} proyek total pada database. Pastikan tanggal/zona waktu perangkat sudah sesuai.`,
                                  `${projects.length} total projects exist in the database. Verify your device date/timezone.`,
                                  `データベースに全${projects.length}件の案件があります。端末の日付・タイムゾーンをご確認ください。`
                                )}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            {filterMonth !== 'ALL' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFilterMonth('ALL');
                                  setFilterCarryOverOnly(false);
                                  setFilterPendingNotesOnly(false);
                                  setFilterIncompleteChecklistOnly(false);
                                  setCurrentPage(1);
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition"
                              >
                                {tr('Tampilkan Semua Bulan', 'Show All Months', 'すべての月を表示')}
                              </button>
                            )}
                            {(searchQuery.trim() !== '' || filterStatus !== '' || filterDueSoonOnly || filterOverdueOnly) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchQuery('');
                                  setFilterStatus('');
                                  setFilterDueSoonOnly(false);
                                  setFilterOverdueOnly(false);
                                  setCurrentPage(1);
                                }}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 font-semibold text-xs transition"
                              >
                                {tr('Reset Filter', 'Reset Filters', 'フィルター解除')}
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedData.map((item, idx) => {
                  const globalIdx = idx + 1;
                  const milestoneStatus = calculateProjectMilestoneOverdue(item['Target Design'], item.Status);
                  const deadlineInfo = getTargetDesignDeadlineInfo(item['Target Design'], item.Status);
                  const isOverdue = milestoneStatus.isOverdue;
                  const isDueSoon = milestoneStatus.isDueSoon;
                  const actualFinishDate = item['Tanggal Penyelesaian'] || item['Aktual Engineering'];
                  const isCancelled = item.Status === 'Batal';
                  const isCarryOver = isCarryOverInActiveView(item);
                  const isPendingNoteCarryOver = isPendingNoteCarryOverInActiveView(item);
                  const isIncompleteChecklistCarryOver = isIncompleteChecklistCarryOverInActiveView(item);
                  const openPendingNotes = getOpenPendingNotes(item);
                  const allPendingNotes = getProjectPendingNotes(item);
                  const isLate = !isCancelled && Boolean(actualFinishDate && item['Target Design'] && new Date(actualFinishDate) > new Date(item['Target Design']));
                  const {
                    requiredKeys,
                    completedCount,
                    totalRequired,
                    percent: checklistPercent,
                    isCustom
                  } = getProjectChecklistProgress(item, activeChecklistKeys);
                  const rowBg =
                    isOverdue || isLate
                      ? 'overdue-row bg-rose-50/70 hover:bg-rose-100/60'
                      : isDueSoon
                      ? 'due-soon-row bg-amber-50/45 hover:bg-amber-50/80'
                      : isCancelled
                      ? 'bg-slate-50/80 text-slate-500 hover:bg-slate-100/70'
                      : isCarryOver
                      ? 'bg-indigo-50/30 hover:bg-indigo-50/60'
                      : isPendingNoteCarryOver
                      ? 'bg-amber-50/30 hover:bg-amber-50/60'
                      : isIncompleteChecklistCarryOver
                      ? 'bg-cyan-50/30 hover:bg-cyan-50/60'
                      : 'hover:bg-slate-50';

                  return (
                    <tr key={item.SPK} className={`${rowBg} transition-colors border-b border-slate-200`}>
                      {visibleColumns.map((col, colIdx) => {
                        const sticky = stickyOffsets.get(col.id);
                        const isFirstCol = colIdx === 0;
                        const firstColIndicator = isFirstCol
                          ? isOverdue || isLate
                            ? 'border-l-4 border-l-rose-600'
                            : isDueSoon
                            ? 'border-l-4 border-l-amber-500'
                            : ''
                          : '';
                        const stickyClass = sticky
                          ? `dynamic-sticky-col ${sticky.isLastFrozen ? 'dynamic-sticky-col-last' : ''}`
                          : '';
                        const stickyStyle = sticky
                          ? ({
                              '--sticky-left': `${sticky.leftPx}px`,
                              '--sticky-w': `${sticky.widthPx}px`,
                            } as React.CSSProperties)
                          : undefined;

                        // 1. Checklist Date Columns (built-in or custom Manager checklist columns)
                        if (col.inputType === 'checklist_date') {
                          const ck = col.key;
                          const isRequired = requiredKeys.includes(ck);
                          if (!isRequired) {
                            return (
                              <td key={col.id} className={`p-3 text-center bg-slate-50/70 ${firstColIndicator}`}>
                                <span
                                  title={tr('Item checklist tidak diwajibkan oleh Manager untuk project ini', 'Checklist item not required by Manager for this project', 'この案件では必須外のチェック項目')}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-400 border border-slate-200 text-[10px] font-bold select-none"
                                >
                                  N/A
                                </span>
                              </td>
                            );
                          }
                          const val = item[ck] || '';
                          const isChecked = val !== '';
                          return (
                            <td key={col.id} className={`p-3 text-center ${firstColIndicator}`}>
                              <div className="inline-flex items-center space-x-1.5">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={isReadOnly}
                                  onChange={(e) => onChecklistToggle(item.SPK, ck, e.target.checked)}
                                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <input
                                  type="date"
                                  value={val}
                                  disabled={isReadOnly}
                                  onChange={(e) => onChecklistDateChange(item.SPK, ck, e.target.value)}
                                  className="text-[10px] bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 focus:ring-1 focus:ring-blue-500 focus:outline-none w-28 text-center disabled:opacity-60"
                                />
                              </div>
                            </td>
                          );
                        }

                        // 2. Custom Non-Checklist Columns (Text / Date / Number)
                        if (col.isCustom) {
                          const rawVal = item[col.key] ?? '';
                          if (col.inputType === 'date') {
                            return (
                              <td key={col.id} className={`p-3 text-center ${firstColIndicator}`}>
                                <input
                                  type="date"
                                  value={String(rawVal || '')}
                                  disabled={isReadOnly}
                                  onChange={(e) =>
                                    onCustomFieldChange &&
                                    onCustomFieldChange(item.SPK, col.key, col.label, e.target.value)
                                  }
                                  className="text-[10px] bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 focus:ring-1 focus:ring-blue-500 focus:outline-none w-28 text-center font-mono disabled:opacity-60"
                                />
                              </td>
                            );
                          }

                          const isEditingThis =
                            editingCustomCell?.spk === item.SPK && editingCustomCell?.key === col.key;

                          if (isEditingThis) {
                            const commitCustomEdit = () => {
                              if (onCustomFieldChange && editingCustomCell) {
                                const trimmed = editingCustomCell.value.trim();
                                const nextVal =
                                  col.inputType === 'number' && trimmed !== ''
                                    ? Number(trimmed)
                                    : trimmed;
                                onCustomFieldChange(item.SPK, col.key, col.label, nextVal);
                              }
                              setEditingCustomCell(null);
                            };

                            return (
                              <td key={col.id} className={`p-2 min-w-[140px] ${firstColIndicator}`}>
                                <input
                                  type={col.inputType === 'number' ? 'number' : 'text'}
                                  value={editingCustomCell.value}
                                  onChange={(e) =>
                                    setEditingCustomCell((prev) =>
                                      prev ? { ...prev, value: e.target.value } : null
                                    )
                                  }
                                  onBlur={commitCustomEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitCustomEdit();
                                    } else if (e.key === 'Escape') {
                                      setEditingCustomCell(null);
                                    }
                                  }}
                                  autoFocus
                                  className={`w-full text-xs bg-white border border-indigo-400 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                    col.inputType === 'number' ? 'text-right font-mono tabular-nums' : ''
                                  }`}
                                />
                              </td>
                            );
                          }

                          return (
                            <td
                              key={col.id}
                              onClick={() => {
                                if (!isReadOnly && onCustomFieldChange) {
                                  setEditingCustomCell({
                                    spk: item.SPK,
                                    key: col.key,
                                    label: col.label,
                                    value: String(rawVal ?? ''),
                                  });
                                }
                              }}
                              title={
                                !isReadOnly && onCustomFieldChange
                                  ? `${tr('Klik untuk mengisi/ubah', 'Click to enter/edit', 'クリックして入力・編集：')} ${tx(col.label)}`
                                  : String(rawVal || '')
                              }
                              className={`p-3 max-w-[180px] truncate ${
                                col.inputType === 'number'
                                  ? 'text-right font-mono font-bold tabular-nums text-slate-800'
                                  : 'text-slate-700'
                              } ${
                                !isReadOnly && onCustomFieldChange
                                  ? 'cursor-pointer hover:bg-indigo-50/70'
                                  : ''
                              } ${firstColIndicator}`}
                            >
                              {String(rawVal || '').trim() !== '' ? (
                                <HighlightedText text={String(rawVal)} query={searchQuery} />
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          );
                        }

                        // 3. Built-in Project Columns
                        switch (col.key) {
                          case '__no__':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 text-center font-medium text-slate-600 tabular-nums ${stickyClass} ${firstColIndicator}`}
                              >
                                {globalIdx}
                              </td>
                            );
                          case 'Bulan':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 text-center font-semibold text-indigo-700 ${stickyClass} ${firstColIndicator}`}
                              >
                                <div className="flex flex-col items-center leading-tight">
                                  <span>{formatMonth(item.Bulan)}</span>
                                  {isCarryOver && (
                                    <span
                                      title={tr(`Pekerjaan lanjutan dari bulan ${item.Bulan} yang belum selesai`, `Unfinished carry-over work from ${formatMonth(item.Bulan)}`, `${formatMonth(item.Bulan)}からの未完了繰越案件`)}
                                      className="mt-0.5 text-[9px] font-bold text-indigo-600 whitespace-nowrap"
                                    >
                                      {tr('Lanjutan · Carry-over', 'Carry-over', '繰越案件')}
                                    </span>
                                  )}
                                  {isPendingNoteCarryOver && (
                                    <span
                                      title={tr(`Proyek bulan ${item.Bulan} ikut muncul karena masih ada Catatan Pending terbuka`, `Shown from ${formatMonth(item.Bulan)} due to open Pending Notes`, `${formatMonth(item.Bulan)}の未解決保留メモにより表示`)}
                                      className="mt-0.5 text-[9px] font-bold text-amber-700 whitespace-nowrap"
                                    >
                                      {tr('Pending · Lintas Bulan', 'Pending · Carry-Over', '保留・繰越')}
                                    </span>
                                  )}
                                  {isIncompleteChecklistCarryOver && (
                                    <span
                                      title={tr(`Proyek bulan ${item.Bulan} ikut muncul karena Progress Checklist wajib belum 100% (${completedCount}/${totalRequired} · ${checklistPercent}%)`, `Shown from ${formatMonth(item.Bulan)} because required checklist is below 100% (${completedCount}/${totalRequired} · ${checklistPercent}%)`, `${formatMonth(item.Bulan)}の必須チェックリストが100%未達のため表示 (${completedCount}/${totalRequired} · ${checklistPercent}%)`)}
                                      className="mt-0.5 text-[9px] font-bold text-cyan-700 whitespace-nowrap tabular-nums"
                                    >
                                      {tr('Checklist', 'Checklist', 'チェック')} {completedCount}/{totalRequired} ({checklistPercent}%)
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          case 'SPK':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 font-bold text-blue-600 font-mono whitespace-normal break-words align-top ${stickyClass} ${firstColIndicator}`}
                              >
                                <div className="flex flex-col items-start gap-0.5 min-w-0 w-full">
                                  <span className="w-full whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
                                    <HighlightedText text={item.SPK} query={searchQuery} />
                                  </span>
                                  {isOverdue && (
                                    <span
                                      title={milestoneStatus.warningMessage}
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-sans text-[9px] font-extrabold ${
                                        milestoneStatus.severity === 'critical'
                                          ? 'bg-rose-600 text-white animate-pulse'
                                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                                      }`}
                                    >
                                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                      <span>{milestoneStatus.shortLabel}</span>
                                    </span>
                                  )}
                                  {(() => {
                                    const spkKey = String(item.SPK || '').trim().toLowerCase();
                                    const spkDfma = dfmaBySpk.get(spkKey);
                                    const openDelCount = openDelegationsBySpk.get(spkKey) || 0;
                                    const hasSchedule = isProjectScheduleEnabled(item);
                                    const scheduleBadge = hasSchedule
                                      ? getProjectScheduleBadgeInfo(item, activeChecklistKeys)
                                      : null;
                                    if (!hasSchedule && (!canDfmaGuideTab || !spkDfma) && (!openDelCount || isReadOnly)) return null;
                                    return (
                                      <div className="flex flex-wrap items-center gap-1 mt-0.5 font-sans">
                                        {scheduleBadge && (
                                          <button
                                            type="button"
                                            onClick={() => setScheduleModalSpk(item.SPK)}
                                            title={tr(
                                              `SPK memiliki Schedule aktif: ${scheduleBadge.label} (${scheduleBadge.done}/${scheduleBadge.total}) — Klik untuk membuka`,
                                              `Active SPK Schedule: ${scheduleBadge.label} (${scheduleBadge.done}/${scheduleBadge.total}) — Click to open`,
                                              `SPK工程表有効: ${scheduleBadge.label} (${scheduleBadge.done}/${scheduleBadge.total})`
                                            )}
                                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${scheduleBadge.badgeClass}`}
                                          >
                                            <CalendarRange className="w-2.5 h-2.5 shrink-0" />
                                            <span>{tr('Schedule', 'Schedule', '工程表')}</span>
                                          </button>
                                        )}
                                        {canDfmaGuideTab && spkDfma && (
                                          <button
                                            type="button"
                                            onClick={() => setActiveMonitoringTab('dfmaGuide')}
                                            title={tr('Buka Scorecard DFMA proyek ini', 'Open DFMA Scorecard', 'DFMAスコアカードを開く')}
                                            className={`px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
                                              spkDfma.overallDfmaScore >= 80
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : spkDfma.overallDfmaScore >= 60
                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                : 'bg-rose-50 text-rose-700 border-rose-200'
                                            }`}
                                          >
                                            DFMA {spkDfma.overallDfmaScore}%
                                          </button>
                                        )}
                                        {!isReadOnly && openDelCount > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => setActiveMonitoringTab('delegation4m1e')}
                                            title={tr('Buka tugas Delegasi 4M+1E aktif SPK ini', 'Open active 4M+1E delegations', '4M+1E委任を開く')}
                                            className="px-1.5 py-0.5 rounded border bg-indigo-50 text-indigo-700 border-indigo-200 text-[9px] font-bold cursor-pointer"
                                          >
                                            4M+1E: {openDelCount}
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })()}
                                </div>
                              </td>
                            );
                          case 'Nomor PO':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 font-mono text-slate-700 truncate ${stickyClass} ${firstColIndicator}`}
                                title={item['Nomor PO']}
                              >
                                <HighlightedText text={item['Nomor PO']} query={searchQuery} />
                              </td>
                            );
                          case 'Customer':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 font-medium text-slate-800 ${stickyClass} ${firstColIndicator}`}
                                title={item.Customer}
                              >
                                <div className="flex items-center justify-between gap-1.5 max-w-[170px]">
                                  <span className="truncate">
                                    <HighlightedText text={item.Customer} query={searchQuery} />
                                  </span>
                                  {onOpenCustomerBarcode && item.Customer && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenCustomerBarcode(item.Customer)}
                                      title={`${tr('Buka Barcode & Rekam Jejak', 'Open Barcode & Track Record', 'バーコード・履歴を開く')} ${item.Customer}`}
                                      className="p-1 rounded hover:bg-indigo-100 text-indigo-600 shrink-0 transition"
                                    >
                                      <QrCode className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          case 'Status':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 text-center ${stickyClass} ${firstColIndicator}`}
                              >
                                <div className="flex flex-col items-center gap-1">
                                  <span
                                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                                      item.Status === 'Selesai'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : item.Status === 'In Progress'
                                        ? 'bg-amber-100 text-amber-800'
                                        : item.Status === 'Batal'
                                        ? 'bg-slate-200 text-slate-700'
                                        : 'bg-rose-100 text-rose-800'
                                    }`}
                                  >
                                    {formatStatus(item.Status)}
                                  </span>
                                  {openPendingNotes.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => openPendingNotesModal(item)}
                                      title={tr(`${openPendingNotes.length} catatan tindak lanjut masih pending — klik untuk kelola`, `${openPendingNotes.length} follow-up notes still pending — click to manage`, `保留フォローメモ ${openPendingNotes.length}件 — クリックして管理`)}
                                      className="text-[10px] font-bold text-amber-700 hover:text-amber-900 hover:underline whitespace-nowrap tabular-nums"
                                    >
                                      {openPendingNotes.length} {tr('Pending', 'Pending', '保留')}
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          case 'Delivery Time':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 text-center font-mono text-slate-600 tabular-nums ${stickyClass} ${firstColIndicator}`}
                              >
                                {item['Delivery Time']}
                              </td>
                            );
                          case 'Nama Project':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 font-semibold whitespace-normal break-words align-top ${
                                  sticky ? '' : 'min-w-[200px] max-w-[260px]'
                                } ${
                                  isCancelled ? 'text-slate-500 line-through decoration-slate-400' : 'text-slate-800'
                                } ${stickyClass} ${firstColIndicator}`}
                                title={item['Nama Project']}
                              >
                                <div className="w-full min-w-0 whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
                                  <HighlightedText text={item['Nama Project']} query={searchQuery} />
                                </div>
                              </td>
                            );
                          case 'PIC':
                            return (
                              <td
                                key={col.id}
                                style={stickyStyle}
                                className={`p-3 text-slate-700 font-medium truncate ${stickyClass} ${firstColIndicator}`}
                                title={item.PIC}
                              >
                                <HighlightedText text={item.PIC} query={searchQuery} />
                              </td>
                            );
                          case 'Qty Drawing':
                            return (
                              <td
                                key={col.id}
                                className={`p-3 text-right font-bold text-slate-800 tabular-nums ${firstColIndicator}`}
                              >
                                {item['Qty Drawing']}
                              </td>
                            );
                          case 'Permintaan Drawing/Design':
                            return (
                              <td
                                key={col.id}
                                className={`p-3 text-center font-mono text-slate-600 tabular-nums ${firstColIndicator}`}
                              >
                                {item['Permintaan Drawing/Design'] || '-'}
                              </td>
                            );
                          case 'Target Design':
                            return (
                              <td
                                key={col.id}
                                className={`p-3 text-center font-mono font-medium text-slate-700 tabular-nums ${firstColIndicator}`}
                              >
                                <div className="inline-flex items-center justify-center gap-1.5">
                                  <span className={isOverdue ? 'text-rose-700 font-bold' : ''}>
                                    {item['Target Design'] || '-'}
                                  </span>
                                  {isDueSoon && deadlineInfo && (
                                    <span
                                      title={deadlineInfo.title}
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border font-sans text-[10px] font-bold ${
                                        deadlineInfo.diffDays === 0
                                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                                          : 'bg-amber-50 text-amber-800 border-amber-200'
                                      }`}
                                    >
                                      <Clock3 className="w-2.5 h-2.5 shrink-0" />
                                      <span>{deadlineInfo.label}</span>
                                    </span>
                                  )}
                                  {isOverdue && (
                                    <span
                                      title={milestoneStatus.warningMessage}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-sans text-[10px] font-bold border ${
                                        milestoneStatus.severity === 'critical'
                                          ? 'bg-rose-600 text-white border-rose-700 shadow-xs animate-pulse'
                                          : 'bg-rose-100 text-rose-800 border-rose-300'
                                      }`}
                                    >
                                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                      <span>{milestoneStatus.badgeLabel}</span>
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          case 'Tanggal Penyelesaian':
                            return (
                              <td
                                key={col.id}
                                className={`p-3 text-center font-mono text-slate-600 tabular-nums ${firstColIndicator}`}
                              >
                                {item['Tanggal Penyelesaian'] || '-'}
                              </td>
                            );
                          case '__cad__':
                            return (
                              <td key={col.id} className={`p-3 text-center ${firstColIndicator}`}>
                                <div className="flex items-center justify-center space-x-1.5">
                                  {!isReadOnly && (
                                    <button
                                      onClick={() => onUploadClick(item.SPK)}
                                      className="p-1 rounded bg-sky-50 text-sky-600 hover:bg-sky-100 border border-sky-200 transition"
                                      title={tr('Upload File CAD atau Dokumen PDF Drawing', 'Upload CAD File or PDF Drawing Document', 'CADファイルまたはPDF図面をアップロード')}
                                    >
                                      <CloudUpload className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {item['File CAD Drive'] &&
                                    (() => {
                                      const driveUrl = item['File CAD Drive'];
                                      const driveFileNameLower = String(item.driveFileName || '').toLowerCase();
                                      const fileCount = Array.isArray(item.driveFiles) ? item.driveFiles.length : 0;
                                      const isPdfDoc =
                                        driveFileNameLower.endsWith('.pdf') ||
                                        (typeof driveUrl === 'string' &&
                                          (driveUrl.toLowerCase().includes('.pdf') ||
                                            driveUrl.startsWith('data:application/pdf') ||
                                            driveUrl.includes('/pdf_')));
                                      return (
                                        <a
                                          href={driveUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className={`px-1.5 py-1 rounded border transition flex items-center space-x-1 ${
                                            isPdfDoc
                                              ? 'bg-rose-50 text-rose-600 hover:bg-rose-100 border-rose-200 shadow-sm'
                                              : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border-emerald-200'
                                          }`}
                                          title={
                                            item.driveFileName
                                              ? `${item.driveFileName}${fileCount > 1 ? ` (+${fileCount - 1})` : ''}`
                                              : isPdfDoc
                                              ? tr(`Buka File Drawing PDF (${item.SPK})`, `Open PDF Drawing (${item.SPK})`, `PDF図面を開く (${item.SPK})`)
                                              : tr(`Buka File di Drive (${item.SPK})`, `Open File in Drive (${item.SPK})`, `Driveでファイルを開く (${item.SPK})`)
                                          }
                                        >
                                          {isPdfDoc ? (
                                            <>
                                              <FileText className="w-3.5 h-3.5 text-rose-600" />
                                              <span className="text-[10px] font-bold">
                                                PDF{fileCount > 1 ? ` (${fileCount})` : ''}
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <ExternalLink className="w-3.5 h-3.5" />
                                              {fileCount > 1 && (
                                                <span className="text-[10px] font-bold">{fileCount}</span>
                                              )}
                                            </>
                                          )}
                                        </a>
                                      );
                                    })()}
                                  <button
                                    onClick={() => onOpenCadViewer(item.SPK, item['Nama Project'], item.Customer)}
                                    className="p-1 rounded bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200 transition"
                                    title={tr('Buka 3D CAD .STEP Viewer', 'Open 3D CAD .STEP Viewer', '3D CAD .STEP ビューアーを開く')}
                                  >
                                    <Box className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            );
                          case '__progress__':
                            return (
                              <td key={col.id} className={`p-3 text-center ${firstColIndicator}`}>
                                <div className="inline-flex flex-col items-center gap-1 min-w-[105px]">
                                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                                    <span className="font-mono text-slate-800 tabular-nums">
                                      {totalRequired > 0 ? `${completedCount}/${totalRequired}` : '0/0'}
                                    </span>
                                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-mono text-[10px] tabular-nums">
                                      {totalRequired > 0 ? `${checklistPercent}%` : 'N/A'}
                                    </span>
                                    {isCustom && (
                                      <span
                                        title={tr('Checklist wajib disesuaikan oleh Manager', 'Required checklist customized by Manager', 'マネージャーにより必須チェックリストを調整済み')}
                                        className="px-1 py-0.2 rounded bg-indigo-100 text-indigo-700 text-[9px] font-extrabold"
                                      >
                                        {tr('Custom', 'Custom', 'カスタム')}
                                      </span>
                                    )}
                                    {pendingSpkApprovalMap.has(item.SPK) && (
                                      <span
                                        title={tr('Ada pengajuan perubahan checklist dari Supervisor menunggu ACC Manager', 'Supervisor checklist change proposal awaiting Manager approval', 'スーパーバイザーからのチェックリスト変更申請が承認待ちです')}
                                        className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-extrabold"
                                      >
                                        {tr('Pending ACC', 'Pending ACC', '承認待ち')}
                                      </span>
                                    )}
                                  </div>
                                  <div className="w-24 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-cyan-500 to-emerald-500 rounded-full transition-all"
                                      style={{ width: `${checklistPercent}%` }}
                                    />
                                  </div>
                                  {canConfigureChecklist && onUpdateRequiredChecklists && (
                                    <button
                                      type="button"
                                      onClick={() => openChecklistScopeModal(item)}
                                      title={
                                        userRole === 'Manager'
                                          ? tr('Atur item checklist wajib untuk project ini', 'Configure required checklist items for this project', 'この案件の必須チェックリストを設定')
                                          : tr('Atur usulan checklist wajib (memerlukan persetujuan Manager)', 'Propose required checklist (requires Manager approval)', '必須チェックリスト案を設定（マネージャー承認要）')
                                      }
                                      className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold inline-flex items-center gap-1 transition"
                                    >
                                      <SlidersHorizontal className="w-2.5 h-2.5" />
                                      <span>{tr('Atur Wajib', 'Set Required', '必須設定')}</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          case 'keterangan':
                            return (
                              <td
                                key={col.id}
                                className={`p-3 max-w-xs text-slate-600 ${firstColIndicator}`}
                                title={item.keterangan}
                              >
                                <div className="truncate">
                                  <HighlightedText text={item.keterangan} fallback="-" query={searchQuery} />
                                </div>
                                {rolePermissions.pendingNotes && openPendingNotes.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openPendingNotesModal(item)}
                                    title={tr('Klik untuk melihat & menandai selesai catatan pending', 'Click to view & resolve pending notes', 'クリックして保留メモを確認・完了にする')}
                                    className="mt-1 text-left w-full text-[10px] text-amber-800 hover:text-amber-950 font-semibold truncate block"
                                  >
                                    {tr('Pending', 'Pending', '保留')} ({openPendingNotes.length}): {openPendingNotes[0].category} · {openPendingNotes[0].note}
                                  </button>
                                )}
                                {rolePermissions.pendingNotes && openPendingNotes.length === 0 && allPendingNotes.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openPendingNotesModal(item)}
                                    className="mt-1 text-left text-[10px] text-emerald-700 hover:underline font-semibold block"
                                  >
                                    {allPendingNotes.length} {tr('catatan beres', 'notes resolved', '件のメモ完了')}
                                  </button>
                                )}
                                {item.lastModifiedBy && (
                                  <div
                                    className="text-[10px] text-indigo-600 font-semibold truncate mt-0.5"
                                    title={tr(`Terakhir diubah oleh ${item.lastModifiedBy} (${item.lastModifiedAt || ''})`, `Last modified by ${item.lastModifiedBy} (${item.lastModifiedAt || ''})`, `最終更新者: ${item.lastModifiedBy} (${item.lastModifiedAt || ''})`)}
                                  >
                                    {tr('Diubah:', 'Updated:', '更新:')} {item.lastModifiedBy}
                                  </div>
                                )}
                              </td>
                            );
                          case '__action__': {
                            const hasRowSchedule = isProjectScheduleEnabled(item);
                            const isSidebarSelected = actionSidebarSpk === item.SPK;
                            return (
                              <td key={col.id} className="p-2.5 sticky-col-action text-center">
                                {actionPanelMode === 'sidebar' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isAlertSidebarOpen) setIsAlertSidebarOpen(false);
                                      setActionSidebarSpk(isSidebarSelected ? null : item.SPK);
                                    }}
                                    title={tr(
                                      'Buka Sidebar Aksi (Schedule, Pending, Checklist, Edit, Hapus)',
                                      'Open Actions Sidebar (Schedule, Pending, Checklist, Edit, Delete)',
                                      'アクションサイドバーを開く'
                                    )}
                                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border shadow-2xs transition whitespace-nowrap ${
                                      isSidebarSelected
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-white hover:bg-slate-900 text-slate-700 hover:text-white border-slate-300 hover:border-slate-900'
                                    }`}
                                  >
                                    <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                                    <span>{tr('Aksi', 'Actions', '操作')}</span>
                                    {(hasRowSchedule || openPendingNotes.length > 0) && (
                                      <span className="inline-flex items-center gap-0.5 ml-0.5">
                                        {hasRowSchedule && (
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full ${
                                              isSidebarSelected ? 'bg-indigo-300' : 'bg-indigo-500'
                                            }`}
                                          />
                                        )}
                                        {openPendingNotes.length > 0 && (
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full ${
                                              isSidebarSelected ? 'bg-amber-300' : 'bg-amber-500'
                                            }`}
                                          />
                                        )}
                                      </span>
                                    )}
                                  </button>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setScheduleModalSpk(item.SPK)}
                                      className={`p-1.5 rounded-lg shadow text-xs transition ${
                                        hasRowSchedule
                                          ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                          : 'bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700'
                                      }`}
                                      title={
                                        hasRowSchedule
                                          ? tr('Schedule SPK aktif — Klik untuk lihat / ubah', 'Active SPK Schedule — Click to view / edit', 'SPK工程表（有効）')
                                          : tr('Aktifkan / Atur Schedule SPK (Mini-Gantt)', 'Enable / Set SPK Schedule (Mini-Gantt)', 'SPK工程表を設定')
                                      }
                                    >
                                      <CalendarRange className="w-3.5 h-3.5" />
                                    </button>
                                    {!isReadOnly ? (
                                      <>
                                        {rolePermissions.pendingNotes && (
                                          <button
                                            type="button"
                                            onClick={() => openPendingNotesModal(item)}
                                            className={`p-1.5 rounded-lg shadow text-xs transition relative ${
                                              openPendingNotes.length > 0
                                                ? 'bg-amber-600 hover:bg-amber-500 text-white'
                                                : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                                            }`}
                                            title={
                                              openPendingNotes.length > 0
                                                ? tr(`Kelola ${openPendingNotes.length} Catatan Pending`, `Manage ${openPendingNotes.length} Pending Notes`, `${openPendingNotes.length}件の保留メモを管理`)
                                                : tr('Catatan Pending / Tindak Lanjut', 'Pending / Follow-Up Notes', '保留・フォローアップメモ')
                                            }
                                          >
                                            <ClipboardList className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {canConfigureChecklist && onUpdateRequiredChecklists && (
                                          <button
                                            type="button"
                                            onClick={() => openChecklistScopeModal(item)}
                                            className="p-1.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg shadow text-xs transition"
                                            title={
                                              userRole === 'Manager'
                                                ? tr('Atur Checklist Wajib (Manager)', 'Set Required Checklist (Manager)', '必須チェックリスト設定（マネージャー）')
                                                : tr('Atur Usulan Checklist Wajib (Persetujuan Manager)', 'Propose Required Checklist (Manager Approval)', '必須チェックリスト案設定（マネージャー承認）')
                                            }
                                          >
                                            <SlidersHorizontal className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        <button
                                          onClick={() => onEditClick(item)}
                                          className="p-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg shadow text-xs transition"
                                          title={tr('Edit Data', 'Edit Data', 'データを編集')}
                                        >
                                          <PenSquare className="w-3.5 h-3.5" />
                                        </button>
                                        {userRole === 'Manager' && (
                                          <button
                                            onClick={() => onDeleteClick(item.SPK)}
                                            className="p-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg shadow text-xs transition"
                                            title={tr('Hapus Data (Manager Only)', 'Delete Data (Manager Only)', 'データ削除（マネージャー専用）')}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </>
                                    ) : (
                                      <span className="text-[10px] text-slate-400 italic ml-1">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isAlertSidebarOpen) setIsAlertSidebarOpen(false);
                                        setActionPanelMode('sidebar');
                                        setActionSidebarSpk(item.SPK);
                                      }}
                                      className="p-1.5 bg-slate-100 hover:bg-slate-900 text-slate-600 hover:text-white rounded-lg text-xs transition"
                                      title={tr('Ringkas ke Sidebar Aksi', 'Switch to Actions Sidebar', 'サイドバー表示に切替')}
                                    >
                                      <PanelRightOpen className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            );
                          }
                          default:
                            return (
                              <td key={col.id} className={`p-3 text-slate-700 ${firstColIndicator}`}>
                                {String(item[col.key] ?? '-')}
                              </td>
                            );
                        }
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Single-Page Summary Footer with Lightweight Scroll Loading */}
        <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500">
            {tr('Menampilkan', 'Showing', '表示中')}{' '}
            <strong className="text-slate-800">{paginatedData.length}</strong>{' '}
            {tr('dari', 'of', '／')}{' '}
            <strong className="text-slate-800">{filteredProjects.length}</strong>{' '}
            {tr('data proyek', 'projects', '件の案件')}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasMoreRows ? (
              <>
                <span className="text-xs text-slate-500 hidden sm:inline">
                  {tr('Scroll ke bawah untuk muat otomatis', 'Scroll down to load more', '下へスクロールして自動読込')}
                </span>
                <button
                  type="button"
                  onClick={() => setVisibleRowCount((prev) => Math.min(filteredProjects.length, prev + TABLE_WINDOW_STEP))}
                  className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs transition"
                >
                  {tr(`+${Math.min(TABLE_WINDOW_STEP, filteredProjects.length - paginatedData.length)} baris`, `+${Math.min(TABLE_WINDOW_STEP, filteredProjects.length - paginatedData.length)} rows`, `+${Math.min(TABLE_WINDOW_STEP, filteredProjects.length - paginatedData.length)}件`)}
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleRowCount(filteredProjects.length)}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs transition"
                >
                  {tr('Muat Semua', 'Load All', '全件表示')}
                </button>
              </>
            ) : (
              <div className="text-xs font-semibold text-slate-500">
                {tr('1 halaman • Semua data telah dimuat', '1 page • All rows loaded', '1ページ表示 • 全件読込完了')}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Minimized Right Sidebar Tab (Desktop/Tablet) */}
      {!isAlertSidebarOpen &&
        ((alertEnabled.overdue && overdueProjects.length > 0) ||
          (alertEnabled.carryOver && carryOverPendingProjects.length > 0) ||
          (alertEnabled.pending && rolePermissions.pendingNotes && projectsWithOpenPendingNotes.length > 0) ||
          (alertEnabled.checklist && incompleteChecklistCarryOverProjects.length > 0) ||
          (alertEnabled.dueSoon && dueSoonProjects.length > 0)) && (
          <button
            type="button"
            onClick={() => setIsAlertSidebarOpen(true)}
            title={tr('Buka Panel Peringatan & Filter Cepat', 'Open Alerts & Quick Filter Sidebar', '警告＆クイックフィルターパネルを開く')}
            className="hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-[115] flex-col items-center gap-1.5 py-2.5 px-1.5 bg-slate-900/95 hover:bg-slate-900 text-white rounded-l-2xl shadow-xl border border-r-0 border-slate-700 transition-all hover:pr-2.5"
          >
            <PanelRightOpen className="w-4 h-4 text-amber-300 shrink-0" />
            {alertEnabled.overdue && overdueProjects.length > 0 && (
              <span className={`w-7 py-0.5 rounded-lg text-[10px] font-mono font-bold text-center tabular-nums ${filterOverdueOnly ? 'bg-rose-500 text-white ring-2 ring-white' : 'bg-rose-500/20 text-rose-200'}`}>
                {overdueProjects.length}
              </span>
            )}
            {alertEnabled.carryOver && carryOverPendingProjects.length > 0 && (
              <span className={`w-7 py-0.5 rounded-lg text-[10px] font-mono font-bold text-center tabular-nums ${filterCarryOverOnly ? 'bg-indigo-500 text-white ring-2 ring-white' : 'bg-indigo-500/25 text-indigo-200'}`}>
                {carryOverPendingProjects.length}
              </span>
            )}
            {alertEnabled.pending && rolePermissions.pendingNotes && projectsWithOpenPendingNotes.length > 0 && (
              <span className={`w-7 py-0.5 rounded-lg text-[10px] font-mono font-bold text-center tabular-nums ${filterPendingNotesOnly ? 'bg-amber-500 text-white ring-2 ring-white' : 'bg-amber-500/25 text-amber-200'}`}>
                {projectsWithOpenPendingNotes.length}
              </span>
            )}
            {alertEnabled.checklist && incompleteChecklistCarryOverProjects.length > 0 && (
              <span className={`w-7 py-0.5 rounded-lg text-[10px] font-mono font-bold text-center tabular-nums ${filterIncompleteChecklistOnly ? 'bg-cyan-500 text-white ring-2 ring-white' : 'bg-cyan-500/25 text-cyan-200'}`}>
                {incompleteChecklistCarryOverProjects.length}
              </span>
            )}
            {alertEnabled.dueSoon && dueSoonProjects.length > 0 && (
              <span className={`w-7 py-0.5 rounded-lg text-[10px] font-mono font-bold text-center tabular-nums ${filterDueSoonOnly ? 'bg-amber-400 text-slate-950 ring-2 ring-white' : 'bg-yellow-500/25 text-yellow-200'}`}>
                {dueSoonProjects.length}
              </span>
            )}
          </button>
        )}

      {/* Collapsible Right Alert Sidebar Drawer */}
      {isAlertSidebarOpen && (
        <div
          className="fixed inset-0 z-[130] flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
          onClick={() => setIsAlertSidebarOpen(false)}
        >
          <aside
            className="w-full max-w-md sm:w-[420px] h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
            aria-label={tr('Panel Peringatan Monitoring', 'Monitoring Alerts Sidebar', '監視警告サイドバー')}
          >
            <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-xl bg-amber-400/20 text-amber-300 shrink-0">
                  <BellRing className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate">
                    {tr('Panel Peringatan & Filter Cepat', 'Alerts & Quick Filters', '警告＆クイックフィルター')}
                  </h3>
                  <p className="text-[10px] text-slate-300">
                    {tr('Klik minimize kapan saja agar tabel kembali lega', 'Minimize anytime for maximum table space', 'いつでも最小化してテーブルを広く表示できます')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAlertSidebarOpen(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition shrink-0"
              >
                <PanelRightClose className="w-3.5 h-3.5 text-amber-300" />
                <span>{tr('Minimize', 'Minimize', '最小化')}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/60">
              {/* Saklar Aktif / Nonaktif Kategori Peringatan */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-slate-800">
                    {tr('Aktif / Nonaktif Peringatan', 'Enable / Disable Alerts', '警告の有効・無効')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                      {enabledAlertCategoryCount}/5 {tr('Aktif', 'On', '有効')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        enabledAlertCategoryCount > 0 ? disableAllAlertCategories() : enableAllAlertCategories()
                      }
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition ${
                        enabledAlertCategoryCount > 0
                          ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {enabledAlertCategoryCount > 0
                        ? tr('Nonaktifkan Semua', 'Turn Off All', 'すべてオフ')
                        : tr('Aktifkan Semua', 'Enable All', 'すべて有効')}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {([
                    {
                      key: 'overdue' as AlertCategoryKey,
                      label: tr('Overdue (Lewat Target)', 'Overdue (Past Target)', '超過 (期限切れ)'),
                      count: overdueProjects.length,
                      activeCls: 'bg-rose-600 text-white border-rose-600',
                      offCls: 'bg-slate-50 text-slate-500 border-slate-200'
                    },
                    {
                      key: 'carryOver' as AlertCategoryKey,
                      label: tr('Carry-Over (Lanjutan)', 'Carry-Over (Unfinished)', '繰越 (前月未完了)'),
                      count: carryOverPendingProjects.length,
                      activeCls: 'bg-indigo-600 text-white border-indigo-600',
                      offCls: 'bg-slate-50 text-slate-500 border-slate-200'
                    },
                    ...(rolePermissions.pendingNotes
                      ? [
                          {
                            key: 'pending' as AlertCategoryKey,
                            label: tr('Pending (Catatan Terbuka)', 'Pending (Open Notes)', '保留 (未解決メモ)'),
                            count: projectsWithOpenPendingNotes.length,
                            activeCls: 'bg-amber-600 text-white border-amber-600',
                            offCls: 'bg-slate-50 text-slate-500 border-slate-200'
                          }
                        ]
                      : []),
                    {
                      key: 'checklist' as AlertCategoryKey,
                      label: tr('Checklist (<100%)', 'Checklist (<100%)', 'チェック未完了 (<100%)'),
                      count: incompleteChecklistCarryOverProjects.length,
                      activeCls: 'bg-cyan-600 text-white border-cyan-600',
                      offCls: 'bg-slate-50 text-slate-500 border-slate-200'
                    },
                    {
                      key: 'dueSoon' as AlertCategoryKey,
                      label: tr('Proyek Mendekati (≤3 Hari)', 'Due Soon (≤3 Days)', '期限間近 (3日以内)'),
                      count: dueSoonProjects.length,
                      activeCls: 'bg-amber-500 text-white border-amber-500',
                      offCls: 'bg-slate-50 text-slate-500 border-slate-200'
                    }
                  ]).map((item) => {
                    const isOn = alertEnabled[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleAlertCategoryEnabled(item.key)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 transition text-left"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-[11px] font-bold truncate ${isOn ? 'text-slate-800' : 'text-slate-400 line-through'}`}>
                            {item.label}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-slate-500 tabular-nums shrink-0">
                            ({item.count})
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold shrink-0 transition ${
                            isOn ? item.activeCls : item.offCls
                          }`}
                        >
                          {isOn ? tr('Aktif', 'On', '有効') : tr('Nonaktif', 'Off', '無効')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1. Peringatan Milestone Overdue */}
              {alertEnabled.overdue && overdueProjects.length > 0 && (
                <div className="bg-rose-50/95 border border-rose-300 rounded-xl p-3 text-xs text-rose-950 space-y-2 shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <div className="p-1.5 rounded-lg bg-rose-600 text-white shrink-0 animate-pulse">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-semibold leading-snug">
                        {tr('Peringatan Milestone:', 'Milestone Warning:', 'マイルストーン警告：')}{' '}
                        <strong className="tabular-nums text-rose-700">{overdueProjects.length}</strong>{' '}
                        {tr('proyek melewati', 'projects past', '件が超過：')} <strong>Target Design</strong>
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {overdueProjects.slice(0, 6).map(({ project, milestone }) => (
                      <button
                        key={project.SPK}
                        type="button"
                        onClick={() => {
                          setFilterMonth('ALL');
                          setSearchQuery(project.SPK);
                          setFilterOverdueOnly(false);
                          setFilterDueSoonOnly(false);
                          setFilterCarryOverOnly(false);
                          setFilterPendingNotesOnly(false);
                          setFilterIncompleteChecklistOnly(false);
                          setCurrentPage(1);
                          setIsAlertSidebarOpen(false);
                        }}
                        title={`${project['Nama Project']} • ${milestone.warningMessage}`}
                        className="px-2 py-0.5 rounded-md bg-white hover:bg-rose-100/70 border border-rose-300 text-[11px] font-mono font-bold text-rose-900 transition"
                      >
                        {project.SPK} <span className="text-rose-600 font-sans">({milestone.shortLabel})</span>
                      </button>
                    ))}
                    {overdueProjects.length > 6 && (
                      <span className="text-[11px] font-semibold text-rose-700">
                        +{overdueProjects.length - 6} {tr('lainnya', 'more', '件他')}
                      </span>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterOverdueOnly((v) => {
                          const next = !v;
                          if (next) {
                            setFilterDueSoonOnly(false);
                            setFilterCarryOverOnly(false);
                            setFilterPendingNotesOnly(false);
                            setFilterIncompleteChecklistOnly(false);
                            setFilterMonth('ALL');
                          }
                          return next;
                        });
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        filterOverdueOnly
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-100'
                      }`}
                    >
                      {filterOverdueOnly ? tr('Tampilkan Semua', 'Show All', 'すべて表示') : tr('Filter Overdue', 'Filter Overdue', '超過のみ表示')}
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Carry-Over Bulan Lalu */}
              {alertEnabled.carryOver && carryOverPendingProjects.length > 0 && (
                <div className="bg-indigo-50/90 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-950 space-y-2 shadow-2xs">
                  <div className="flex items-start gap-2">
                    <div className="p-1.5 rounded-lg bg-indigo-600 text-white shrink-0">
                      <History className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-semibold leading-snug">
                      {tr('Carry-Over Bulan Lalu:', 'Previous Month Carry-Over:', '前月からの繰越：')}{' '}
                      <strong className="tabular-nums text-indigo-800">{carryOverPendingProjects.length}</strong>{' '}
                      {tr('pekerjaan dari bulan sebelumnya belum selesai.', 'unfinished tasks from previous months.', '件の未完了繰越案件。')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {carryOverPendingProjects.slice(0, 6).map((project) => (
                      <button
                        key={project.SPK}
                        type="button"
                        onClick={() => {
                          setSearchQuery(project.SPK);
                          setFilterCarryOverOnly(true);
                          setFilterOverdueOnly(false);
                          setFilterDueSoonOnly(false);
                          setFilterPendingNotesOnly(false);
                          setFilterIncompleteChecklistOnly(false);
                          setCurrentPage(1);
                          setIsAlertSidebarOpen(false);
                        }}
                        title={`${project['Nama Project']} • ${tx('Bulan')} ${formatMonth(project.Bulan)} (${formatStatus(project.Status)})`}
                        className="px-2 py-0.5 rounded-md bg-white hover:bg-indigo-100/70 border border-indigo-200 text-[11px] font-mono font-bold text-indigo-900 transition"
                      >
                        {project.SPK} <span className="text-indigo-600 font-sans">({formatMonth(project.Bulan)})</span>
                      </button>
                    ))}
                    {carryOverPendingProjects.length > 6 && (
                      <span className="text-[11px] font-semibold text-indigo-700">
                        +{carryOverPendingProjects.length - 6} {tr('lainnya', 'more', '件他')}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {activeSingleMonthIdx >= 0 && !filterCarryOverOnly && !filterPendingNotesOnly && !filterIncompleteChecklistOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeCarryOver((v) => !v);
                          setCurrentPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                          includeCarryOver
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {includeCarryOver ? tr('Auto-Gabung: Aktif', 'Auto-Merge: On', '自動統合: オン') : tr('Auto-Gabung: Mati', 'Auto-Merge: Off', '自動統合: オフ')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setFilterCarryOverOnly((v) => {
                          const next = !v;
                          if (next) {
                            setFilterOverdueOnly(false);
                            setFilterDueSoonOnly(false);
                            setFilterPendingNotesOnly(false);
                            setFilterIncompleteChecklistOnly(false);
                          }
                          return next;
                        });
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        filterCarryOverOnly
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-indigo-700 border-indigo-300 hover:bg-indigo-100'
                      }`}
                    >
                      {filterCarryOverOnly ? tr('Tampilkan Semua', 'Show All', 'すべて表示') : tr('Filter Carry-Over', 'Filter Carry-Over', '繰越のみ表示')}
                    </button>
                  </div>
                </div>
              )}

              {/* 3. Catatan Pending Lintas Bulan */}
              {alertEnabled.pending && rolePermissions.pendingNotes && projectsWithOpenPendingNotes.length > 0 && (
                <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-3 text-xs text-amber-950 space-y-2 shadow-2xs">
                  {showPendingNotesPanel ? (
                    <>
                      <div className="flex items-start gap-2">
                        <div className="p-1.5 rounded-lg bg-amber-600 text-white shrink-0">
                          <ClipboardList className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-semibold leading-snug">
                          {tr('Catatan Pending Lintas Bulan:', 'Cross-Month Pending Notes:', '月跨ぎ保留メモ：')}{' '}
                          <strong className="tabular-nums text-amber-900">{projectsWithOpenPendingNotes.length}</strong> {tr('proyek', 'projects', '案件')} ({totalOpenPendingNotesCount}{' '}
                          {tr('item terbuka', 'open items', '件')}
                          {crossMonthPendingNotesProjects.length > 0 && (
                            <span className="text-amber-800"> · {crossMonthPendingNotesProjects.length} {tr('dari bulan lalu', 'from prior months', '件は前月以前')}</span>
                          )})
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {projectsWithOpenPendingNotes.slice(0, 6).map((project) => {
                          const openCount = getOpenPendingNotes(project).length;
                          return (
                            <button
                              key={project.SPK}
                              type="button"
                              onClick={() => openPendingNotesModal(project)}
                              className="px-2 py-0.5 rounded-md bg-white hover:bg-amber-100/70 border border-amber-200 text-[11px] font-mono font-bold text-amber-950 transition"
                            >
                              {project.SPK} <span className="text-amber-700 font-sans">({openCount} {tr('pending', 'pending', '保留')})</span>
                            </button>
                          );
                        })}
                        {projectsWithOpenPendingNotes.length > 6 && (
                          <span className="text-[11px] font-semibold text-amber-800">
                            +{projectsWithOpenPendingNotes.length - 6} {tr('lainnya', 'more', '件他')}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {activeSingleMonthIdx >= 0 && !filterCarryOverOnly && !filterPendingNotesOnly && !filterIncompleteChecklistOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              setIncludePendingNotes((v) => !v);
                              setCurrentPage(1);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              includePendingNotes
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {includePendingNotes ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{includePendingNotes ? tr('Bulan Berjalan: Tampil', 'Current Month: Shown', '当月表示: オン') : tr('Bulan Berjalan: Hide', 'Current Month: Hidden', '当月表示: オフ')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFilterPendingNotesOnly((v) => {
                              const next = !v;
                              if (next) {
                                setFilterCarryOverOnly(false);
                                setFilterIncompleteChecklistOnly(false);
                                setFilterOverdueOnly(false);
                                setFilterDueSoonOnly(false);
                              }
                              return next;
                            });
                            setCurrentPage(1);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                            filterPendingNotesOnly
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {filterPendingNotesOnly ? tr('Tampilkan Semua', 'Show All', 'すべて表示') : tr('Filter Catatan Pending', 'Filter Pending Notes', '保留メモのみ')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPendingNotesPanel(false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-amber-100/80 text-amber-900 border border-amber-300 transition"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>{tr('Hide', 'Hide', '非表示')}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold inline-flex items-center gap-1.5">
                        <ClipboardList className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        {tr('Catatan Pending disembunyikan', 'Pending Notes hidden', '保留メモ非表示中')} ({projectsWithOpenPendingNotes.length})
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeSingleMonthIdx >= 0 && !filterCarryOverOnly && !filterPendingNotesOnly && !filterIncompleteChecklistOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              setIncludePendingNotes((v) => !v);
                              setCurrentPage(1);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                              includePendingNotes
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {includePendingNotes ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            <span>{includePendingNotes ? tr('Tampil', 'Shown', '表示') : tr('Hide', 'Hidden', '非表示')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowPendingNotesPanel(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{tr('Lihat', 'Show', '表示')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 4. Checklist Belum 100% (Default: Hide, Unified with Main filterMonth & filterYear, Excludes Batal) */}
              {alertEnabled.checklist && incompleteChecklistAllProjects.length > 0 && (
                <div className="bg-cyan-50/90 border border-cyan-200 rounded-xl p-3 text-xs text-cyan-950 space-y-2 shadow-2xs">
                  {showIncompleteChecklistPanel ? (
                    <>
                      <div className="flex items-start gap-2">
                        <div className="p-1.5 rounded-lg bg-cyan-600 text-white shrink-0">
                          <ListChecks className="w-3.5 h-3.5" />
                        </div>
                        <div className="space-y-0.5">
                          <span className="font-semibold leading-snug block">
                            {tr('Checklist Belum 100%:', 'Incomplete Checklist:', '未完了チェックリスト：')}{' '}
                            <strong className="tabular-nums text-cyan-900">{incompleteChecklistCarryOverProjects.length}</strong>{' '}
                            {tr('proyek', 'projects', '件')}
                            <span className="text-cyan-700 font-normal">
                              {' '}
                              ({filterYear ? `${tx('Tahun')} ${filterYear}` : tx('Semua Tahun')}
                              {filterMonth !== 'ALL' ? ` · ${formatMonth(filterMonth)}` : ''})
                            </span>
                          </span>
                          <span className="text-[10px] text-cyan-700 block">
                            {tr(
                              'Mengikuti filter Tahun & Bulan utama. Status Batal & checklist wajib 100% dikecualikan.',
                              'Synced with main Year & Month filters. Cancelled projects & 100% required checklists are excluded.',
                              '上部の年・月フィルターと連動。キャンセル案件・必須100%完了案件は除外されます。'
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Unified Month Picker (syncs directly with main filterMonth) */}
                      <div className="bg-white/80 border border-cyan-200 rounded-lg p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-800">
                            {tr('Filter Bulan Utama', 'Main Month Filter', '対象月フィルター')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFilterMonth('ALL');
                              setCurrentPage(1);
                            }}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition ${
                              filterMonth === 'ALL'
                                ? 'bg-cyan-600 text-white border-cyan-600'
                                : 'bg-white text-cyan-700 border-cyan-300 hover:bg-cyan-50'
                            }`}
                          >
                            {tr('Semua Bulan', 'All Months', '全月')} ({incompleteChecklistAllProjects.length})
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {incompleteChecklistMonthOptions.map((opt) => {
                            const selected = filterMonth === opt.month;
                            return (
                              <button
                                key={opt.month}
                                type="button"
                                onClick={() => {
                                  setFilterMonth(selected ? 'ALL' : opt.month);
                                  setCurrentPage(1);
                                }}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition tabular-nums ${
                                  selected
                                    ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                                    : 'bg-cyan-50/70 text-cyan-900 border-cyan-200 hover:bg-cyan-100'
                                }`}
                              >
                                {formatMonth(opt.month).slice(0, 3)} ({opt.count})
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {incompleteChecklistCarryOverProjects.length === 0 ? (
                        <div className="text-[11px] text-cyan-800 bg-white/70 border border-dashed border-cyan-200 rounded-lg px-2.5 py-2 text-center">
                          {tr('Tidak ada proyek checklist <100% pada filter bulan ini.', 'No incomplete checklist projects for this month filter.', 'この月の未完了チェック案件はありません。')}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {incompleteChecklistCarryOverProjects.slice(0, 6).map((project) => {
                            const prog = getProjectChecklistProgress(project, activeChecklistKeys);
                            return (
                              <button
                                key={project.SPK}
                                type="button"
                                onClick={() => {
                                  setSearchQuery(project.SPK);
                                  setFilterIncompleteChecklistOnly(true);
                                  setFilterCarryOverOnly(false);
                                  setFilterPendingNotesOnly(false);
                                  setFilterOverdueOnly(false);
                                  setFilterDueSoonOnly(false);
                                  setCurrentPage(1);
                                  setIsAlertSidebarOpen(false);
                                }}
                                className="px-2 py-0.5 rounded-md bg-white hover:bg-cyan-100/70 border border-cyan-200 text-[11px] font-mono font-bold text-cyan-950 transition"
                              >
                                {project.SPK} <span className="text-cyan-700 font-sans">({formatMonth(getNormalizedProjectMonth(project) || project.Bulan)} · {prog.percent}%)</span>
                              </button>
                            );
                          })}
                          {incompleteChecklistCarryOverProjects.length > 6 && (
                            <span className="text-[11px] font-semibold text-cyan-800">
                              +{incompleteChecklistCarryOverProjects.length - 6} {tr('lainnya', 'more', '件他')}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {activeSingleMonthIdx >= 0 && !filterCarryOverOnly && !filterPendingNotesOnly && !filterIncompleteChecklistOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              setIncludeIncompleteChecklist((v) => !v);
                              setCurrentPage(1);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              includeIncompleteChecklist
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {includeIncompleteChecklist ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{includeIncompleteChecklist ? tr('Bulan Sebelumnya: Tampil', 'Prior Months: Shown', '前月以前: オン') : tr('Bulan Sebelumnya: Hide', 'Prior Months: Hidden', '前月以前: オフ')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setFilterIncompleteChecklistOnly((v) => {
                              const next = !v;
                              if (next) {
                                setFilterCarryOverOnly(false);
                                setFilterPendingNotesOnly(false);
                                setFilterOverdueOnly(false);
                                setFilterDueSoonOnly(false);
                              }
                              return next;
                            });
                            setCurrentPage(1);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                            filterIncompleteChecklistOnly
                              ? 'bg-cyan-600 text-white border-cyan-600'
                              : 'bg-white text-cyan-800 border-cyan-300 hover:bg-cyan-100'
                          }`}
                        >
                          {filterIncompleteChecklistOnly ? tr('Tampilkan Semua', 'Show All', 'すべて表示') : tr('Filter Checklist <100%', 'Filter <100% Checklist', '未完了のみ')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowIncompleteChecklistPanel(false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-cyan-100/80 text-cyan-900 border border-cyan-300 transition"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>{tr('Hide', 'Hide', '非表示')}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold inline-flex items-center gap-1.5">
                        <ListChecks className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                        <span>
                          {tr('Checklist Belum 100% disembunyikan', 'Incomplete Checklist hidden', '未完了チェックリスト非表示中')} ({incompleteChecklistCarryOverProjects.length}
                          {filterYear ? ` · ${filterYear}` : ''}
                          {filterMonth !== 'ALL' ? ` · ${formatMonth(filterMonth).slice(0, 3)}` : ''}
                          )
                        </span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeSingleMonthIdx >= 0 && !filterCarryOverOnly && !filterPendingNotesOnly && !filterIncompleteChecklistOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              setIncludeIncompleteChecklist((v) => !v);
                              setCurrentPage(1);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition ${
                              includeIncompleteChecklist
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {includeIncompleteChecklist ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            <span>{includeIncompleteChecklist ? tr('Tampil', 'Shown', '表示') : tr('Hide', 'Hidden', '非表示')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowIncompleteChecklistPanel(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-600 hover:bg-cyan-700 text-white transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{tr('Lihat & Pilih Bulan', 'Show & Pick Month', '表示・月選択')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 5. Target Design <= 3 Hari */}
              {alertEnabled.dueSoon && dueSoonProjects.length > 0 && (
                <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl p-3 text-xs text-amber-900 space-y-2 shadow-2xs">
                  <div className="flex items-start gap-2">
                    <Clock3 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="font-semibold leading-snug">
                      <strong className="tabular-nums">{dueSoonProjects.length}</strong>{' '}
                      {tr('proyek mendekati', 'projects approaching', '件が期限間近：')} <strong>Target Design</strong> ({tr('≤3 hari', '≤3 days', '3日以内')})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {dueSoonProjects.slice(0, 6).map(({ project, deadline }) => (
                      <button
                        key={project.SPK}
                        type="button"
                        onClick={() => {
                          setFilterMonth('ALL');
                          setSearchQuery(project.SPK);
                          setFilterDueSoonOnly(false);
                          setFilterOverdueOnly(false);
                          setFilterCarryOverOnly(false);
                          setFilterPendingNotesOnly(false);
                          setFilterIncompleteChecklistOnly(false);
                          setCurrentPage(1);
                          setIsAlertSidebarOpen(false);
                        }}
                        title={`${project['Nama Project']} • ${deadline.title}`}
                        className="px-2 py-0.5 rounded-md bg-white/90 hover:bg-white border border-amber-300/80 text-[11px] font-mono font-bold text-amber-900 transition"
                      >
                        {project.SPK} <span className="text-amber-700 font-sans">({deadline.label})</span>
                      </button>
                    ))}
                    {dueSoonProjects.length > 6 && (
                      <span className="text-[11px] font-semibold text-amber-700">
                        +{dueSoonProjects.length - 6} {tr('lainnya', 'more', '件他')}
                      </span>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterDueSoonOnly((v) => {
                          const next = !v;
                          if (next) {
                            setFilterOverdueOnly(false);
                            setFilterCarryOverOnly(false);
                            setFilterPendingNotesOnly(false);
                            setFilterIncompleteChecklistOnly(false);
                            setFilterMonth('ALL');
                          }
                          return next;
                        });
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        filterDueSoonOnly
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      {filterDueSoonOnly ? tr('Tampilkan Semua', 'Show All', 'すべて表示') : tr('Filter ≤3 Hari', 'Filter ≤3 Days', '3日以内のみ')}
                    </button>
                  </div>
                </div>
              )}

              {overdueProjects.length === 0 &&
                carryOverPendingProjects.length === 0 &&
                (!rolePermissions.pendingNotes || projectsWithOpenPendingNotes.length === 0) &&
                incompleteChecklistAllProjects.length === 0 &&
                dueSoonProjects.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl bg-white">
                    {tr('Tidak ada peringatan aktif saat ini.', 'No active alerts at the moment.', '現在アクティブな警告はありません。')}
                  </div>
                )}
            </div>
          </aside>
        </div>
      )}
      </>
      )}

      {/* Manager / Supervisor Quick Modal: Atur Item Checklist Wajib per Project */}
      {checklistScopeProject && canConfigureChecklist && onUpdateRequiredChecklists && (
        <div
          className="fixed inset-0 bg-slate-950/80 z-[155] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setChecklistScopeProject(null)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90dvh] border border-indigo-200 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="theme-header-bg text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-white/15 border border-white/20 shrink-0">
                  <ListChecks className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate">
                    {userRole === 'Manager'
                      ? `${tr('Atur Checklist Wajib', 'Set Required Checklist', '必須チェックリスト設定')} — ${checklistScopeProject.SPK}`
                      : `${tr('Ajukan Pengaturan Checklist', 'Propose Checklist Setup', 'チェックリスト設定申請')} — ${checklistScopeProject.SPK}`}
                  </h3>
                  <p className="text-[11px] text-indigo-100 truncate">
                    {checklistScopeProject['Nama Project']} • {checklistScopeProject.Customer}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChecklistScopeProject(null)}
                className="min-w-[38px] min-h-[38px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {userRole === 'Supervisor' && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Memerlukan Persetujuan Manager:</strong> Pengaturan checklist yang Anda ajukan akan masuk ke daftar persetujuan dan baru diterapkan setelah disetujui Manager.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  {tr(
                    'Pilih item checklist yang berlaku untuk project ini. Item yang tidak dipilih otomatis ditandai',
                    'Select the checklist items that apply to this project. Unselected items are automatically marked',
                    'この案件に適用するチェックリスト項目を選択してください。未選択項目は自動的に'
                  )}{' '}
                  <strong className="text-slate-800">N/A</strong>
                  {lang === 'ja' ? ' になります。' : '.'}
                </p>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-extrabold tabular-nums">
                  {scopeDraftKeys.length} / {activeChecklistKeys.length} {tr('Aktif', 'Active', '有効')}
                </span>
              </div>

              {/* Preset Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {CHECKLIST_PRESETS.map((preset) => {
                  const presetKeys =
                    preset.id === 'full'
                      ? activeChecklistKeys
                      : preset.keys.filter((k) => activeChecklistKeys.includes(k));
                  const isSame =
                    presetKeys.length === scopeDraftKeys.length &&
                    presetKeys.every((k) => scopeDraftKeys.includes(k));
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setScopeDraftKeys([...presetKeys])}
                      title={tx(preset.description)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                        isSame
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-indigo-50'
                      }`}
                    >
                      {preset.id === 'full' ? `${tr('Full', 'Full', '全')} ${activeChecklistKeys.length} ${tr('Item', 'Items', '項目')}` : tx(preset.label)}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setScopeDraftKeys([])}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    scopeDraftKeys.length === 0
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-500 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {tr('Tanpa Checklist', 'No Checklist', 'チェックリストなし')}
                </button>
              </div>

              {/* Dynamic Checklist Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeChecklistKeys.map((ck) => {
                  const active = scopeDraftKeys.includes(ck);
                  const alreadyHasDate = Boolean(checklistScopeProject[ck]);
                  return (
                    <button
                      key={ck}
                      type="button"
                      onClick={() =>
                        setScopeDraftKeys((prev) =>
                          prev.includes(ck)
                            ? prev.filter((k) => k !== ck)
                            : activeChecklistKeys.filter((k) => k === ck || prev.includes(k))
                        )
                      }
                      className={`px-3 py-2.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between gap-2 transition ${
                        active
                          ? 'bg-emerald-50/60 border-emerald-300 text-slate-900'
                          : 'bg-slate-100/80 border-slate-200 text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block truncate">{tx(ck)}</span>
                        {alreadyHasDate && (
                          <span className="text-[10px] font-mono text-emerald-700">
                            {tr('Terisi:', 'Filled:', '入力済:')} {checklistScopeProject[ck]}
                          </span>
                        )}
                      </div>
                      {active ? (
                        <span className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600 text-[10px] font-extrabold shrink-0">
                          N/A
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setChecklistScopeProject(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold transition"
              >
                {tx('Batal')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateRequiredChecklists(checklistScopeProject.SPK, scopeDraftKeys);
                  setChecklistScopeProject(null);
                }}
                className="min-h-[42px] px-5 py-2 rounded-xl theme-btn-primary text-xs font-bold flex items-center gap-1.5 shadow transition"
              >
                <Check className="w-4 h-4" />
                <span>
                  {userRole === 'Manager'
                    ? tr('Simpan Pengaturan Checklist', 'Save Checklist Settings', 'チェックリスト設定を保存')
                    : tr('Ajukan Persetujuan ke Manager', 'Submit to Manager Approval', 'マネージャー承認へ申請')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Pending / Follow-Up Notes Modal */}
      {rolePermissions.pendingNotes && pendingNotesModalProject && (
        <div
          className="fixed inset-0 bg-slate-950/80 z-[155] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setPendingNotesModalSpk(null)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90dvh] border border-amber-200 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="theme-header-bg text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-amber-500/20 border border-amber-300/30 shrink-0">
                  <ClipboardList className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate">
                    {tr('Catatan Pending', 'Pending Notes', '保留メモ')} — {pendingNotesModalProject.SPK}
                  </h3>
                  <p className="text-[11px] text-indigo-100 truncate">
                    {pendingNotesModalProject['Nama Project']} · {pendingNotesModalProject.Customer} · {tx('Status')}: {formatStatus(pendingNotesModalProject.Status)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingNotesModalSpk(null)}
                className="min-w-[38px] min-h-[38px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <p className="text-xs text-slate-600">
                {tr(
                  'Centang item di bawah saat sudah beres (misalnya part material yang tertunda sudah dipesan atau dokumen sudah lengkap). Status utama proyek',
                  'Check items below once resolved (e.g., delayed material parts ordered or documents completed). Main project status',
                  '解決した項目にチェックを入れてください（例：遅延部材の発注完了や書類の完備）。案件のメインステータス'
                )}{' '}
                (<strong className="text-slate-800">{formatStatus(pendingNotesModalProject.Status)}</strong>){' '}
                {tr('dan KPI tetap aman.', 'and KPI stay intact.', 'とKPIはそのまま維持されます。')}
              </p>

              {!isReadOnly && onUpdatePendingNotes && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = quickNoteText.trim();
                    if (!trimmed) return;
                    const newEntry = createPendingNote({
                      category: quickNoteCategory,
                      note: trimmed,
                      createdBy: userRole
                    });
                    const existing = normalizePendingNotes(pendingNotesModalProject.pendingNotes);
                    onUpdatePendingNotes(pendingNotesModalProject.SPK, [newEntry, ...existing]);
                    setQuickNoteText('');
                  }}
                  className="flex flex-col sm:flex-row gap-2 bg-amber-50/60 border border-amber-200 rounded-xl p-3"
                >
                  <select
                    value={quickNoteCategory}
                    onChange={(e) => setQuickNoteCategory(e.target.value)}
                    className="text-base sm:text-xs bg-white border border-slate-300 rounded-xl px-2.5 py-2 sm:w-48 focus:ring-2 focus:ring-amber-500 focus:outline-none font-semibold text-slate-700"
                  >
                    {noteCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {tx(cat)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={quickNoteText}
                    onChange={(e) => setQuickNoteText(e.target.value)}
                    placeholder={tr('Tambah catatan item yang masih pending...', 'Add a pending item note...', '保留中の項目メモを追加...')}
                    className="flex-1 text-base sm:text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!quickNoteText.trim()}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tx('Tambah')}</span>
                  </button>
                </form>
              )}

              {(() => {
                const notes = getProjectPendingNotes(pendingNotesModalProject);
                if (notes.length === 0) {
                  return (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      {tr('Belum ada catatan pending untuk proyek ini.', 'No pending notes for this project yet.', 'この案件の保留メモはまだありません。')}
                    </div>
                  );
                }
                const openCount = notes.filter((n) => n.status === 'open').length;
                const resolvedCount = notes.filter((n) => n.status === 'resolved').length;
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-semibold">
                        {tr('Daftar Catatan', 'Notes List', 'メモ一覧')} ({notes.length})
                      </span>
                      <span className="tabular-nums font-semibold">
                        <span className={openCount > 0 ? 'text-amber-700 font-bold' : ''}>
                          {openCount} {tr('Pending', 'Pending', '保留')}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-emerald-700">{resolvedCount} {tr('Beres', 'Resolved', '完了')}</span>
                      </span>
                    </div>
                    <div className="space-y-2">
                      {notes.map((pn) => {
                        const isResolved = pn.status === 'resolved';
                        return (
                          <div
                            key={pn.id}
                            className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs transition ${
                              isResolved
                                ? 'bg-emerald-50/50 border-emerald-200 text-slate-500'
                                : 'bg-white border-amber-200 text-slate-800'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={isReadOnly || !onUpdatePendingNotes}
                              onClick={() => {
                                if (isReadOnly || !onUpdatePendingNotes) return;
                                const nowIso = new Date().toISOString();
                                const next = notes.map((itemNote) => {
                                  if (itemNote.id !== pn.id) return itemNote;
                                  if (itemNote.status === 'open') {
                                    return {
                                      ...itemNote,
                                      status: 'resolved' as const,
                                      resolvedAt: nowIso,
                                      resolvedBy: userRole
                                    };
                                  }
                                  return {
                                    id: itemNote.id,
                                    category: itemNote.category,
                                    note: itemNote.note,
                                    status: 'open' as const,
                                    createdAt: itemNote.createdAt,
                                    ...(itemNote.createdBy ? { createdBy: itemNote.createdBy } : {})
                                  };
                                });
                                onUpdatePendingNotes(pendingNotesModalProject.SPK, next);
                              }}
                              title={
                                isReadOnly
                                  ? tr('Mode Read-Only', 'Read-Only Mode', '閲覧専用モード')
                                  : isResolved
                                  ? tr('Buka kembali sebagai Pending', 'Reopen as Pending', '保留として再開')
                                  : tr('Tandai catatan ini sudah beres', 'Mark this note as resolved', 'このメモを完了にする')
                              }
                              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition disabled:opacity-50 ${
                                isResolved
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-amber-400 hover:bg-amber-50'
                              }`}
                            >
                              {isResolved && <Check className="w-3.5 h-3.5" />}
                            </button>
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="font-bold text-slate-900">{tx(pn.category)}</span>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className={isResolved ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                  {isResolved ? tr('Beres', 'Resolved', '完了') : tr('Pending', 'Pending', '保留')}
                                </span>
                                {pn.createdAt && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-400">·</span>
                                    <span className="text-slate-500 tabular-nums">
                                      {tr('Dibuat', 'Created', '作成')} {formatPendingNoteTimestamp(pn.createdAt)}
                                    </span>
                                  </>
                                )}
                                {isResolved && pn.resolvedAt && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-400">·</span>
                                    <span className="text-emerald-700 tabular-nums">
                                      {tr('Selesai', 'Resolved', '完了')} {formatPendingNoteTimestamp(pn.resolvedAt)}
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className={`text-xs mt-1 break-words ${isResolved ? 'line-through text-slate-500' : 'text-slate-800'}`}>
                                {pn.note}
                              </p>
                            </div>
                            {!isReadOnly && onUpdatePendingNotes && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = notes.filter((itemNote) => itemNote.id !== pn.id);
                                  onUpdatePendingNotes(pendingNotesModalProject.SPK, next);
                                }}
                                title={tr('Hapus catatan', 'Delete note', 'メモを削除')}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setPendingNotesModalSpk(null)}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
              >
                {tx('Tutup')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manager-Only Column Configuration Modal */}
      {userRole === 'Manager' && onSaveColumns && (
        <ColumnManagerModal
          isOpen={isColumnManagerOpen}
          onClose={() => setIsColumnManagerOpen(false)}
          columns={effectiveColumns}
          onSaveColumns={onSaveColumns}
        />
      )}

      {/* Manager-Only SPK Format Migration Modal */}
      {userRole === 'Manager' && onMigrateSpks && (
        <SpkMigrationModal
          isOpen={isSpkMigrationOpen}
          onClose={() => setIsSpkMigrationOpen(false)}
          projects={projects}
          sources={{
            standartPartList,
            analysis4m1eWorkspace,
            delegation4m1eWorkspace,
            fmeaWorkspace,
            executiveWorkspace,
            dfmaWorkspace,
            staffDailyFocusWorkspace,
            meetingBriefWorkspace,
            approvalRequests,
            chatMessages,
            auditLogs
          }}
          onExecuteMigration={onMigrateSpks}
        />
      )}

      {/* Per-SPK Checklist Schedule Mini-Gantt Modal */}
      {scheduleModalProject && (
        <SpkScheduleModal
          project={scheduleModalProject}
          activeChecklistKeys={activeChecklistKeys}
          staffAccounts={staffAccounts}
          checklistLabelResolver={(key) => effectiveColumns.find((c) => c.key === key)?.label || key}
          canEdit={!isReadOnly && Boolean(onUpdateChecklistSchedule)}
          canConfigureChecklist={canConfigureChecklist && Boolean(onUpdateRequiredChecklists)}
          onClose={() => setScheduleModalSpk(null)}
          onSaveSchedule={(spk, nextSchedule, scheduleEnabled) => {
            if (onUpdateChecklistSchedule) {
              return onUpdateChecklistSchedule(spk, nextSchedule, scheduleEnabled);
            }
          }}
          onChecklistDateChange={onChecklistDateChange}
          onOpenChecklistScope={
            canConfigureChecklist && onUpdateRequiredChecklists
              ? (proj) => {
                  setScheduleModalSpk(null);
                  openChecklistScopeModal(proj);
                }
              : undefined
          }
        />
      )}
      {/* Right Slide-Over SPK Actions Sidebar Drawer */}
      {actionSidebarProject && (() => {
        const proj = actionSidebarProject;
        const projRequired = getProjectRequiredChecklists(proj, activeChecklistKeys);
        const projProgress = getProjectChecklistProgress(proj, activeChecklistKeys);
        const projOpenNotes = getOpenPendingNotes(proj);
        const projHasSchedule = isProjectScheduleEnabled(proj);
        const projScheduleBadge = projHasSchedule
          ? getProjectScheduleBadgeInfo(proj, activeChecklistKeys)
          : null;
        return (
          <div
            className="fixed inset-0 z-[135] flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setActionSidebarSpk(null)}
          >
            <aside
              className="w-full max-w-sm sm:w-[360px] h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col"
              onClick={(e) => e.stopPropagation()}
              aria-label={tr('Sidebar Aksi SPK', 'SPK Actions Sidebar', 'SPK操作サイドバー')}
            >
              {/* Header */}
              <div className="px-4 py-3.5 bg-slate-900 text-white flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-extrabold font-mono text-white truncate">
                      {proj.SPK}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                        proj.Status === 'Selesai'
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                          : proj.Status === 'In Progress'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                          : proj.Status === 'Batal'
                          ? 'bg-slate-600/50 text-slate-200 border border-slate-500'
                          : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                      }`}
                    >
                      {formatStatus(proj.Status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 font-semibold truncate mt-1" title={proj['Nama Project']}>
                    {proj['Nama Project']}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {proj.Customer || '-'} &middot; PIC: {proj.PIC || '-'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActionSidebarSpk(null)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition shrink-0"
                  title={tr('Tutup sidebar aksi (Esc)', 'Close actions sidebar (Esc)', '操作サイドバーを閉じる')}
                >
                  <PanelRightClose className="w-3.5 h-3.5 text-cyan-300" />
                  <span>{tr('Tutup', 'Close', '閉じる')}</span>
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70">
                {/* Compact Project Summary */}
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-600">
                      {tr('Progres Checklist', 'Checklist Progress', 'チェック進捗')}
                    </span>
                    <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                      {projProgress.completedCount}/{projProgress.totalRequired} ({projProgress.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all"
                      style={{ width: `${projProgress.percent}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-slate-500 border-t border-slate-100">
                    <span>
                      {tr('Target Design:', 'Target:', '目標:')} <strong className="text-slate-700 font-mono">{proj['Target Design'] || '-'}</strong>
                    </span>
                    <span>
                      {tr('Delivery:', 'Delivery:', '納期:')} <strong className="text-slate-700 font-mono">{proj['Delivery Time'] || '-'}</strong>
                    </span>
                  </div>
                </div>

                {/* Primary Actions List */}
                <div className="space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 px-1">
                    {tr('Menu Aksi SPK', 'SPK Actions', 'SPKアクション')}
                  </p>

                  {/* 1. Atur Schedule */}
                  <button
                    type="button"
                    onClick={() => {
                      const spk = proj.SPK;
                      setActionSidebarSpk(null);
                      setScheduleModalSpk(spk);
                    }}
                    className="w-full p-3 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 flex items-center gap-3 text-left transition shadow-2xs group"
                  >
                    <div
                      className={`p-2 rounded-xl shrink-0 ${
                        projHasSchedule
                          ? 'bg-indigo-600 text-white'
                          : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white'
                      } transition`}
                    >
                      <CalendarRange className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          {isReadOnly
                            ? tr('Lihat Schedule SPK', 'View SPK Schedule', 'SPK工程表を見る')
                            : tr('Atur Schedule SPK', 'Set SPK Schedule', 'SPK工程表を設定')}
                        </span>
                        {projScheduleBadge ? (
                          <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold shrink-0 ${projScheduleBadge.badgeClass}`}>
                            {projScheduleBadge.label}
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-semibold shrink-0">
                            {tr('Nonaktif', 'Off', '無効')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {tr(
                          'Jadwal target per checklist (Mini-Gantt)',
                          'Target timeline per checklist item',
                          'チェック項目ごとの予定スケジュール'
                        )}
                      </p>
                    </div>
                  </button>

                  {!isReadOnly ? (
                    <>
                      {/* 2. Catatan Pending */}
                      {rolePermissions.pendingNotes && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionSidebarSpk(null);
                            openPendingNotesModal(proj);
                          }}
                          className="w-full p-3 rounded-xl bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 flex items-center gap-3 text-left transition shadow-2xs group"
                        >
                          <div
                            className={`p-2 rounded-xl shrink-0 transition ${
                              projOpenNotes.length > 0
                                ? 'bg-amber-600 text-white'
                                : 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white'
                            }`}
                          >
                            <ClipboardList className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-slate-900">
                                {tr('Catatan Pending', 'Pending Notes', '保留メモ')}
                              </span>
                              {projOpenNotes.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[9px] font-extrabold tabular-nums shrink-0">
                                  {projOpenNotes.length} {tr('terbuka', 'open', '件')}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {tr(
                                'Kelola item pending & tindak lanjut',
                                'Manage pending items & follow-ups',
                                '保留項目・フォローアップを管理'
                              )}
                            </p>
                          </div>
                        </button>
                      )}

                      {/* 3. Atur Checklist Wajib */}
                      {canConfigureChecklist && onUpdateRequiredChecklists && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionSidebarSpk(null);
                            openChecklistScopeModal(proj);
                          }}
                          className="w-full p-3 rounded-xl bg-white hover:bg-violet-50 border border-slate-200 hover:border-violet-300 flex items-center gap-3 text-left transition shadow-2xs group"
                        >
                          <div className="p-2 rounded-xl bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white shrink-0 transition">
                            <SlidersHorizontal className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-slate-900">
                                {tr('Atur Checklist Wajib', 'Set Required Checklists', '必須チェックリスト設定')}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200 text-[9px] font-bold font-mono tabular-nums shrink-0">
                                {projRequired.length}/{activeChecklistKeys.length}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {userRole === 'Manager'
                                ? tr('Pilih item checklist wajib SPK ini', 'Choose required checklist items', '必須チェック項目を選択')
                                : tr('Usulkan perubahan (perlu ACC Manager)', 'Propose changes (Manager approval)', '変更案を提出（マネージャー承認）')}
                            </p>
                          </div>
                        </button>
                      )}

                      {/* 4. Edit Data */}
                      <button
                        type="button"
                        onClick={() => {
                          setActionSidebarSpk(null);
                          onEditClick(proj);
                        }}
                        className="w-full p-3 rounded-xl bg-white hover:bg-orange-50 border border-slate-200 hover:border-orange-300 flex items-center gap-3 text-left transition shadow-2xs group"
                      >
                        <div className="p-2 rounded-xl bg-amber-100 text-amber-700 group-hover:bg-amber-500 group-hover:text-white shrink-0 transition">
                          <PenSquare className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-extrabold text-slate-900 block">
                            {tr('Edit Data SPK', 'Edit SPK Data', 'SPKデータを編集')}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {tr(
                              'Ubah informasi proyek, PIC, target, & status',
                              'Update project details, PIC, target & status',
                              '案件情報・担当者・目標・状態を編集'
                            )}
                          </p>
                        </div>
                      </button>

                      {/* 5. Hapus Data (Manager Only) */}
                      {userRole === 'Manager' && (
                        <div className="pt-2 border-t border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              const spk = proj.SPK;
                              setActionSidebarSpk(null);
                              onDeleteClick(spk);
                            }}
                            className="w-full p-3 rounded-xl bg-rose-50/70 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 flex items-center gap-3 text-left transition group"
                          >
                            <div className="p-2 rounded-xl bg-rose-100 text-rose-600 group-hover:bg-white/20 group-hover:text-white shrink-0 transition">
                              <Trash2 className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-extrabold text-rose-700 group-hover:text-white block transition">
                                {tr('Hapus Data SPK', 'Delete SPK Data', 'SPKデータを削除')}
                              </span>
                              <p className="text-[11px] text-rose-600/80 group-hover:text-rose-100 mt-0.5 transition">
                                {tr('Khusus Manager · Menghapus permanen', 'Manager only · Permanent delete', 'マネージャー専用・完全削除')}
                              </p>
                            </div>
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                      {tr(
                        'Mode Read-Only aktif. Anda hanya dapat melihat jadwal SPK.',
                        'Read-Only mode active. You can only view the SPK schedule.',
                        '閲覧専用モードです。工程表のみ閲覧できます。'
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer: Display Mode Toggle */}
              <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0 pb-safe">
                <span className="text-[11px] font-bold text-slate-600">
                  {tr('Tampilan Kolom Aksi', 'Actions Column Style', '操作列の表示')}
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setActionPanelMode('sidebar')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition ${
                      actionPanelMode === 'sidebar'
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sidebar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionPanelMode('inline');
                      setActionSidebarSpk(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition ${
                      actionPanelMode === 'inline'
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tr('Ikon', 'Icons', 'アイコン')}
                  </button>
                </div>
              </div>
            </aside>
          </div>
        );
      })()}
    </div>
  );
};
