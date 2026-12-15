import React, { useState, useMemo, useEffect, useRef } from 'react';
import { EngineeringProject, ChecklistKey, MonitoringColumnConfig, ProjectPendingNote, UserRole, SerahTerimaStandartPartItem, KPIApprovalRequest, DelayFishboneCategory, DelayExecutiveSummary, DelaySpkRca, RoleViewPermissions, ReviewErrorItem, KPIItem, Analysis4M1EWorkspace, ReviewCostItem, DesignFeedbackItem, FmeaWorkspace, ExecutiveAnalyticsWorkspace } from '../types/engineering';
import { ALL_PERMISSIONS_ENABLED, isReadOnlyRole } from '../utils/roleAccess';
import { CHECKLIST_KEYS, CHECKLIST_PRESETS, FULL_MONTH_NAMES, getProjectChecklistProgress, getProjectRequiredChecklists, MONTH_NAMES, getCurrentIndonesianMonthName, getCurrentYearString } from '../data/initialData';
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
import { StandartPartHandoverView } from './StandartPartHandoverView';
import { DelayAnalysisView } from './DelayAnalysisView';
import { Analysis4M1EView } from './Analysis4M1EView';
import { ExecutiveAnalyticsView } from './ExecutiveAnalyticsView';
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
  ShieldAlert,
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
  Lock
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
  activeMonitoringTab?: 'drawingProjects' | 'standartPartHandover' | 'delayAnalysis' | 'analysis4m1e' | 'executiveAnalytics';
  onChangeMonitoringTab?: (tab: 'drawingProjects' | 'standartPartHandover' | 'delayAnalysis' | 'analysis4m1e' | 'executiveAnalytics') => void;
  onOpenCustomerBarcode?: (customerName: string) => void;
  onEditingActivityChange?: (target: string | null) => void;
  onUpdateRequiredChecklists?: (spk: string, requiredKeys: ChecklistKey[]) => void;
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
  actorLabel?: string;
}

export const MonitoringView: React.FC<MonitoringViewProps> = ({
  projects,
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
  actorLabel
}) => {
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
  const [editingCustomCell, setEditingCustomCell] = useState<{
    spk: string;
    key: string;
    label: string;
    value: string;
  } | null>(null);

  // Sub-tab state: Monitoring Drawing SPK vs Serah Terima Standart Part vs Analisa Keterlambatan vs Analisa 4M + 1E vs Analisa Eksekutif
  const [internalMonitoringTab, setInternalMonitoringTab] = useState<'drawingProjects' | 'standartPartHandover' | 'delayAnalysis' | 'analysis4m1e' | 'executiveAnalytics'>('drawingProjects');
  const activeMonitoringTab = controlledSubTab ?? internalMonitoringTab;
  const setActiveMonitoringTab = (tab: 'drawingProjects' | 'standartPartHandover' | 'delayAnalysis' | 'analysis4m1e' | 'executiveAnalytics') => {
    setInternalMonitoringTab(tab);
    if (onChangeMonitoringTab) onChangeMonitoringTab(tab);
  };

  const totalDelayedProjectsCount = useMemo(
    () => projects.filter((p) => Boolean(classifyDelayedProject(p))).length,
    [projects]
  );

  const isReadOnly = isReadOnlyRole(userRole);

  useEffect(() => {
    const canDelayTab = rolePermissions.delayAnalysis && !isReadOnly;
    const canManagerOnlyTab = userRole === 'Manager';
    const isTabAllowed =
      (activeMonitoringTab === 'drawingProjects' && rolePermissions.monitoringSpk) ||
      (activeMonitoringTab === 'standartPartHandover' && rolePermissions.standartPart) ||
      (activeMonitoringTab === 'delayAnalysis' && canDelayTab) ||
      (activeMonitoringTab === 'analysis4m1e' && canManagerOnlyTab) ||
      (activeMonitoringTab === 'executiveAnalytics' && canManagerOnlyTab);

    if (!isTabAllowed) {
      const fallback: 'drawingProjects' | 'standartPartHandover' | 'delayAnalysis' | 'analysis4m1e' | 'executiveAnalytics' =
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

  // Filters state (always defaults to the current up-to-date month on initial load)
  const [filterMonth, setFilterMonth] = useState<string>(() => getCurrentIndonesianMonthName());
  const [filterYear, setFilterYear] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterDueSoonOnly, setFilterDueSoonOnly] = useState<boolean>(false);
  const [filterOverdueOnly, setFilterOverdueOnly] = useState<boolean>(false);
  const [includeCarryOver, setIncludeCarryOver] = useState<boolean>(true);
  const [filterCarryOverOnly, setFilterCarryOverOnly] = useState<boolean>(false);
  const [filterPendingNotesOnly, setFilterPendingNotesOnly] = useState<boolean>(false);
  const [sortSpkAsc, setSortSpkAsc] = useState<boolean>(true);
  const [deadlineNotifEnabled, setDeadlineNotifEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eng_deadline_notif_enabled') === 'true';
    } catch {
      return false;
    }
  });
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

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
        const m = /^(\d{4})/.exec(String(ds || '').trim());
        if (m) yearSet.add(m[1]);
      });
      const spkMatch = /(20\d{2})/.exec(String(p.SPK || ''));
      if (spkMatch) yearSet.add(spkMatch[1]);
    });
    return Array.from(yearSet).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  // Helper to resolve project year & month index for cross-month carry-over detection
  const getProjectPeriodInfo = (project: EngineeringProject): { year: number; monthIdx: number } => {
    const currentYearNum = Number(getCurrentYearString());
    const rawMonth = String(project.Bulan || '').trim().toLowerCase();
    const monthIdx = FULL_MONTH_NAMES.findIndex((m) => m.toLowerCase() === rawMonth);

    const dateCandidates = [
      project['Delivery Time'],
      project['Target Design'],
      project['Permintaan Drawing/Design'],
      project['Tanggal Penyelesaian']
    ];
    let resolvedYear: number | null = null;
    for (const ds of dateCandidates) {
      const m = /^(\d{4})/.exec(String(ds || '').trim());
      if (m) {
        resolvedYear = Number(m[1]);
        break;
      }
    }
    if (resolvedYear === null) {
      const spkMatch = /(20\d{2})/.exec(String(project.SPK || ''));
      if (spkMatch) resolvedYear = Number(spkMatch[1]);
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

  const projectsWithOpenPendingNotes = useMemo(() => {
    return projects
      .filter((p) => getOpenPendingNotes(p).length > 0)
      .sort((a, b) => {
        const diff = getOpenPendingNotes(b).length - getOpenPendingNotes(a).length;
        if (diff !== 0) return diff;
        return a.SPK.localeCompare(b.SPK, undefined, { numeric: true });
      });
  }, [projects]);

  const totalOpenPendingNotesCount = useMemo(
    () => projectsWithOpenPendingNotes.reduce((sum, p) => sum + getOpenPendingNotes(p).length, 0),
    [projectsWithOpenPendingNotes]
  );

  const pendingNotesSpkSet = useMemo(
    () => new Set(projectsWithOpenPendingNotes.map((p) => p.SPK)),
    [projectsWithOpenPendingNotes]
  );

  // Filtered dataset for statistics & table
  const filteredProjects = useMemo(() => {
    const allowedMonths = getMonthsForFilter(filterMonth);
    const activeTargetYear = filterYear ? Number(filterYear) : currentRealYearNum;

    return projects.filter((item) => {
      const isCarryOverForMonth =
        activeSingleMonthIdx >= 0 && isCarryOverBeforePeriod(item, activeTargetYear, activeSingleMonthIdx);

      // Dedicated Carry-Over or Pending Notes cross-month filter modes
      if (filterPendingNotesOnly) {
        if (!pendingNotesSpkSet.has(item.SPK)) {
          return false;
        }
      } else if (filterCarryOverOnly) {
        if (!carryOverPendingSpkSet.has(item.SPK)) {
          return false;
        }
      } else {
        // Month (plus automatic carry-over from previous months when viewing a single month)
        if (allowedMonths) {
          const matchesMonth = allowedMonths.includes(String(item.Bulan || '').trim());
          const allowAsCarryOver = includeCarryOver && isCarryOverForMonth;
          if (!matchesMonth && !allowAsCarryOver) {
            return false;
          }
        }
        // Year (allow cross-year carry-overs when viewing current year + includeCarryOver)
        if (filterYear) {
          const dateStr = item['Delivery Time'] || item['Target Design'] || item['Permintaan Drawing/Design'] || '';
          const matchYear = (dateStr && dateStr.startsWith(filterYear)) || (item.SPK && item.SPK.includes(filterYear));
          if (!matchYear && !(includeCarryOver && isCarryOverForMonth)) {
            return false;
          }
        }
      }

      // Status
      if (filterStatus && item.Status !== filterStatus) {
        return false;
      }
      // Unified search: SPK, Customer, Nama Project, Nomor PO, PIC, Keterangan, Pending Notes + custom text fields
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const customSearchValues = customFormColumns
          .filter((col) => col.inputType === 'text' || col.inputType === 'number')
          .map((col) => item[col.key]);
        const pendingNoteSearchValues = getProjectPendingNotes(item).map(
          (n) => `${n.category} ${n.note}`
        );
        const searchable = [
          item.SPK,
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
    searchQuery,
    filterDueSoonOnly,
    filterOverdueOnly,
    includeCarryOver,
    filterCarryOverOnly,
    filterPendingNotesOnly,
    carryOverPendingSpkSet,
    pendingNotesSpkSet,
    activeSingleMonthIdx,
    currentRealYearNum,
    sortSpkAsc,
    customFormColumns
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
      const extra = items.length > 3 ? ` +${items.length - 3} proyek lain` : '';
      new Notification(`Pengingat Target Design (${items.length} Proyek)`, {
        body: `Mendekati batas Target Design (≤3 hari): ${preview}${extra}`,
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
      setNotifFeedback('Notifikasi browser dimatikan. Badge pengingat tetap tampil di daftar proyek.');
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifFeedback('Browser tidak mendukung Notification API. Gunakan badge pengingat di daftar proyek.');
      return;
    }

    try {
      if (Notification.permission === 'granted') {
        setDeadlineNotifEnabled(true);
        localStorage.setItem('eng_deadline_notif_enabled', 'true');
        if (dueSoonProjects.length > 0) {
          sendLocalDeadlineNotification(dueSoonProjects, true);
          setNotifFeedback(`Notifikasi lokal aktif (${dueSoonProjects.length} proyek Target Design ≤3 hari).`);
        } else {
          setNotifFeedback('Notifikasi lokal aktif. Anda akan diingatkan saat ada Target Design ≤3 hari.');
        }
        return;
      }

      if (Notification.permission === 'denied') {
        setNotifFeedback('Izin notifikasi diblokir oleh browser. Aktifkan izin situs atau pantau badge H-3 di tabel/kartu.');
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setDeadlineNotifEnabled(true);
        localStorage.setItem('eng_deadline_notif_enabled', 'true');
        if (dueSoonProjects.length > 0) {
          sendLocalDeadlineNotification(dueSoonProjects, true);
          setNotifFeedback(`Notifikasi lokal aktif (${dueSoonProjects.length} proyek Target Design ≤3 hari).`);
        } else {
          setNotifFeedback('Notifikasi lokal aktif untuk Target Design ≤3 hari.');
        }
      } else {
        setNotifFeedback('Izin notifikasi browser tidak diaktifkan. Badge H-3 tetap tampil di daftar proyek.');
      }
    } catch {
      setNotifFeedback('Notifikasi browser dibatasi pada tampilan iframe ini; gunakan badge H-3 di daftar proyek.');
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

  // Pagination slice
  const totalPages = Math.ceil(filteredProjects.length / rowsPerPage) || 1;
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredProjects.slice(start, start + rowsPerPage);
  }, [filteredProjects, currentPage]);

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
          name: 'Total Qty Drawing',
          color: '#2563eb',
          data: Object.values(customerQtyMap)
        }
      ]
    };
  }, [filteredProjects]);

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
          name: 'Jumlah SPK Project',
          color: '#059669',
          data: Object.values(customerSpkMap)
        }
      ]
    };
  }, [filteredProjects]);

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
      labels: activeMonths,
      series: [
        {
          name: 'Customer Aktif',
          color: '#3b82f6',
          data: activeMonths.map((m) => monthAgg[m].customers.size)
        },
        {
          name: 'Permintaan SPK',
          color: '#10b981',
          data: activeMonths.map((m) => monthAgg[m].permintaan)
        },
        {
          name: 'Total Qty Drawing',
          color: '#8b5cf6',
          data: activeMonths.map((m) => monthAgg[m].qty)
        }
      ]
    };
  }, [filteredProjects, filterMonth]);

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

    const c3Labels = activeMonths;
    const c3Cust = activeMonths.map((m) => monthAgg[m].customers.size);
    const c3Permintaan = activeMonths.map((m) => monthAgg[m].permintaan);
    const c3Qty = activeMonths.map((m) => monthAgg[m].qty);

    // Destroy old charts
    if (chartInstancesRef.current.c1) chartInstancesRef.current.c1.destroy();
    if (chartInstancesRef.current.c2) chartInstancesRef.current.c2.destroy();
    if (chartInstancesRef.current.c3) chartInstancesRef.current.c3.destroy();

    const paletteC1 = ['#2563eb', '#06b6d4', '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6'];
    const paletteC2 = ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#14b8a6', '#6366f1'];

    // Chart 1
    if (chart1Ref.current) {
      const c1Colors = (c1Labels.length ? c1Labels : ['None']).map((_, idx) => paletteC1[idx % paletteC1.length]);
      chartInstancesRef.current.c1 = new ChartJS(chart1Ref.current, {
        type: 'bar',
        data: {
          labels: c1Labels.length ? c1Labels : ['Tidak ada data pada periode ini'],
          datasets: [{
            label: 'Qty Drawing',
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
          labels: c2Labels.length ? c2Labels : ['Tidak ada data pada periode ini'],
          datasets: [{
            label: 'Jumlah SPK Marketing',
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
            { label: 'Customer Unik', data: c3Cust, backgroundColor: 'rgba(139, 92, 246, 0.9)', borderRadius: 5 },
            { label: 'Permintaan Proyek', data: c3Permintaan, backgroundColor: 'rgba(16, 185, 129, 0.9)', borderRadius: 5 },
            { label: 'Total Qty Drawing', data: c3Qty, backgroundColor: 'rgba(6, 182, 212, 0.9)', borderRadius: 5 }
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
  }, [filteredProjects, filterMonth, filterYear, rolePermissions.monitoringCharts, activeMonitoringTab]);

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
      {/* Sub-Navigation Tabs: Monitoring Drawing vs Serah Terima Standart Part vs Analisa Keterlambatan */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 bg-white/95 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl shadow-sm border border-indigo-100">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
          {rolePermissions.monitoringSpk && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('drawingProjects')}
              className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 ${
                activeMonitoringTab === 'drawingProjects'
                  ? 'theme-tab-active'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-indigo-50/70'
              }`}
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span className="truncate">Monitoring SPK</span>
              <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-lg font-mono tabular-nums shrink-0 ${
                activeMonitoringTab === 'drawingProjects' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700 font-semibold'
              }`}>
                {projects.length}
              </span>
            </button>
          )}

          {rolePermissions.standartPart && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('standartPartHandover')}
              className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 ${
                activeMonitoringTab === 'standartPartHandover'
                  ? 'bg-gradient-to-r from-rose-500 via-pink-600 to-amber-500 text-white shadow-lg shadow-rose-500/25'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-rose-50/70'
              }`}
            >
              <Layers className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'standartPartHandover' ? 'text-white' : 'text-rose-600'}`} />
              <span className="truncate">Standart Part</span>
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
              className={`col-span-2 sm:col-span-1 min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 ${
                activeMonitoringTab === 'delayAnalysis'
                  ? 'bg-slate-900 text-white shadow-md shadow-slate-900/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-amber-50/70'
              }`}
            >
              <GitBranch className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'delayAnalysis' ? 'text-amber-300' : 'text-amber-600'}`} />
              <span className="truncate">Analisa Keterlambatan</span>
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

          {userRole === 'Manager' && (
            <button
              type="button"
              onClick={() => setActiveMonitoringTab('analysis4m1e')}
              className={`col-span-2 sm:col-span-1 min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 ${
                activeMonitoringTab === 'analysis4m1e'
                  ? 'bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-md shadow-indigo-900/25 ring-1 ring-amber-400/40'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-indigo-50/80 border border-indigo-100/80'
              }`}
            >
              <ShieldAlert className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'analysis4m1e' ? 'text-amber-300' : 'text-indigo-600'}`} />
              <span className="truncate">Analisa 4M + 1E</span>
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
              className={`col-span-2 sm:col-span-1 min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center sm:justify-start space-x-1.5 sm:space-x-2 transition-all duration-200 ${
                activeMonitoringTab === 'executiveAnalytics'
                  ? 'bg-slate-900 text-white shadow-md shadow-slate-900/25 ring-1 ring-emerald-400/40'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-emerald-50/80 border border-slate-200'
              }`}
            >
              <BarChart2 className={`w-4 h-4 shrink-0 ${activeMonitoringTab === 'executiveAnalytics' ? 'text-emerald-300' : 'text-emerald-700'}`} />
              <span className="truncate">Analisa Eksekutif</span>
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
        </div>

        <div className="hidden md:flex items-center space-x-2 text-xs px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-50 via-cyan-50 to-emerald-50 border border-indigo-100">
          <span className="font-bold bg-gradient-to-r from-indigo-700 via-blue-700 to-emerald-700 bg-clip-text text-transparent">
            Departemen Engineering Plant CDR & BTG
          </span>
        </div>
      </div>

      {/* Render Active View */}
      {activeMonitoringTab === 'standartPartHandover' && rolePermissions.standartPart ? (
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
          activePeriodLabel={`${filterMonth === 'ALL' ? 'Semua Bulan' : filterMonth}${filterYear ? ` ${filterYear}` : ''}`}
          activeChecklistKeys={activeChecklistKeys}
          userRole={userRole}
          onEditProject={onEditClick}
          onUpdateDelayCause={onUpdateDelayCause}
          delaySummaries={delaySummaries}
          onSaveDelaySummary={onSaveDelaySummary}
          rolePermissions={rolePermissions}
        />
      ) : activeMonitoringTab === 'analysis4m1e' && userRole === 'Manager' && analysis4m1eWorkspace && onSaveAnalysis4M1E ? (
        <Analysis4M1EView
          userRole={userRole}
          actorLabel={actorLabel || 'Manager'}
          projects={projects}
          standartPartList={standartPartList}
          reviewErrorList={reviewErrorList}
          kpiItems={kpiItems}
          workspace={analysis4m1eWorkspace}
          onSaveWorkspace={onSaveAnalysis4M1E}
          showToast={showToast}
        />
      ) : activeMonitoringTab === 'executiveAnalytics' && userRole === 'Manager' && fmeaWorkspace && onSaveFmeaWorkspace && executiveWorkspace && onSaveExecutiveWorkspace ? (
        <ExecutiveAnalyticsView
          userRole={userRole}
          actorLabel={actorLabel || 'Manager'}
          projects={projects}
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
        />
      ) : (
        <>
          {/* 6 Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white/95 rounded-2xl shadow-sm border border-blue-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Project</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{stats.total}</h3>
              <p className="text-[11px] text-blue-600 font-semibold mt-1">Tahun {filterYear || 'Semua'}</p>
            </div>
            <div className="p-3 bg-gradient-to-br from-cyan-500 to-blue-600 text-white rounded-xl shadow-md shadow-blue-500/20">
              <FolderOpen className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-amber-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">On Progress</p>
              <h3 className="text-2xl font-extrabold text-amber-600 mt-1 tabular-nums">{stats.onProgress}</h3>
              <p className="text-[11px] text-amber-700 font-semibold mt-1">Aktif Desain</p>
            </div>
            <div className="p-3 bg-gradient-to-br from-amber-400 to-orange-500 text-white rounded-xl shadow-md shadow-amber-500/20">
              <RotateCw className="w-5 h-5 animate-spin-slow" />
            </div>
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-emerald-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Selesai (Done)</p>
              <h3 className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">{stats.done}</h3>
              <p className="text-[11px] text-emerald-700 font-semibold mt-1">Tuntas Rilis</p>
            </div>
            <div className="p-3 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-xl shadow-md shadow-emerald-500/20">
              <CheckCircle2 className="w-5 h-5" />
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
              }
              return next;
            });
            setCurrentPage(1);
          }}
          title="Klik untuk memfilter proyek yang melewati Target Design (Overdue)"
          className={`text-left bg-white/95 rounded-2xl shadow-sm border overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all ${
            filterOverdueOnly
              ? 'border-rose-500 ring-2 ring-rose-300'
              : 'border-rose-100'
          }`}
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Overdue</p>
              <h3 className="text-2xl font-extrabold text-rose-600 mt-1 tabular-nums">{stats.overdue}</h3>
              <p className="text-[11px] text-rose-700 font-semibold mt-1">
                {filterOverdueOnly ? 'Filter Aktif' : 'Lewat Target'}
              </p>
            </div>
            <div className={`p-3 bg-gradient-to-br from-rose-500 to-pink-600 text-white rounded-xl shadow-md shadow-rose-500/20 ${stats.overdue > 0 ? 'animate-pulse' : ''}`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
        </button>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-violet-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-gradient-to-r from-violet-500 via-purple-500 to-indigo-600" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Revisi / Menunggu</p>
              <h3 className="text-2xl font-extrabold text-violet-600 mt-1 tabular-nums">{stats.revisi}</h3>
              <p className="text-[11px] text-violet-700 font-semibold mt-1">Feedback Loop</p>
            </div>
            <div className="p-3 bg-gradient-to-br from-violet-500 to-indigo-600 text-white rounded-xl shadow-md shadow-violet-500/20">
              <Clock3 className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div className="bg-white/95 rounded-2xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div className="h-1.5 w-full bg-slate-400" />
          <div className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Batal</p>
              <h3 className="text-2xl font-extrabold text-slate-700 mt-1 tabular-nums">{stats.batal}</h3>
              <p className="text-[11px] text-slate-500 font-semibold mt-1">Dibatalkan</p>
            </div>
            <div className="p-3 bg-slate-600 text-white rounded-xl shadow-sm">
              <XCircle className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* AI Insight & Rekomendasi Section */}
      {rolePermissions.aiInsights && !isReadOnly && (
        <AIInsightsSection
          userRole={userRole}
          contextType="monitoring"
          period={`${filterMonth === 'ALL' ? 'Semua Bulan (Januari - Desember)' : filterMonth} ${filterYear ? `Tahun ${filterYear}` : ''}`}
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
                Analitik & Performa Drawing Engineering
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500">
                Visualisasi real-time permintaan gambar, beban kerja per customer & kuartal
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
                <span>2D Standar</span>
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
                  setCurrentPage(1);
                }}
                className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-2.5 sm:px-3 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700 w-full sm:w-auto"
              >
                <option value="ALL">Semua Bulan</option>
                <optgroup label="Kuartal">
                  <option value="Q1">Q1 (Jan - Mar)</option>
                  <option value="Q2">Q2 (Apr - Jun)</option>
                  <option value="Q3">Q3 (Jul - Sep)</option>
                  <option value="Q4">Q4 (Okt - Des)</option>
                </optgroup>
                <optgroup label="Bulan">
                  <option value="Januari">Januari</option>
                  <option value="Februari">Februari</option>
                  <option value="Maret">Maret</option>
                  <option value="April">April</option>
                  <option value="Mei">Mei</option>
                  <option value="Juni">Juni</option>
                  <option value="Juli">Juli</option>
                  <option value="Agustus">Agustus</option>
                  <option value="September">September</option>
                  <option value="Oktober">Oktober</option>
                  <option value="November">November</option>
                  <option value="Desember">Desember</option>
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
                <option value="">Semua Tahun</option>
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
                  <span>1. Grafik Customer vs Qty Drawing</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Total akumulasi lembar drawing per customer • <span className="font-semibold text-blue-600">{filterMonth === 'ALL' ? 'Semua Bulan' : filterMonth} {filterYear ? `(${filterYear})` : ''}</span>
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="hidden sm:inline-block text-[10px] bg-blue-100 text-blue-700 font-semibold px-2.5 py-1 rounded-full border border-blue-200">
                  {filterMonth === 'ALL' ? 'Semua Periode' : filterMonth} {filterYear ? `(${filterYear})` : ''}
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
                  title="Grafik Customer vs Qty Drawing (3D WebGL)"
                  labels={chart1Data3D.labels}
                  series={chart1Data3D.series}
                  unit="lembar"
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
                  <span>2. Grafik Permintaan Drawing (Customer vs SPK)</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Jumlah nomor SPK aktif per customer • <span className="font-semibold text-emerald-600">{filterMonth === 'ALL' ? 'Semua Bulan' : filterMonth} {filterYear ? `(${filterYear})` : ''}</span>
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="hidden sm:inline-block text-[10px] bg-emerald-100 text-emerald-700 font-semibold px-2.5 py-1 rounded-full border border-emerald-200">
                  {filterMonth === 'ALL' ? 'Semua Periode' : filterMonth} {filterYear ? `(${filterYear})` : ''}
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
                  title="Grafik Permintaan Drawing (Customer vs SPK) (3D WebGL)"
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
                  <span>3. Grafik Rekap Engineering Bulanan & Kuartal</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Tren kuantitas drawing & project per bulan • <span className="font-semibold text-purple-600">{filterMonth === 'ALL' ? 'Jan - Des' : filterMonth} {filterYear ? `(${filterYear})` : ''}</span>
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="hidden sm:inline-block text-[10px] bg-purple-100 text-purple-700 font-semibold px-2.5 py-1 rounded-full border border-purple-200">
                  {filterMonth === 'ALL' ? 'Jan - Des' : filterMonth} {filterYear ? `(${filterYear})` : ''}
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
                  title="Grafik Rekap Engineering Bulanan & Kuartal (3D WebGL Multi-Series)"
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
                className="min-h-[42px] theme-btn-primary font-bold text-xs px-3 sm:px-4 py-2 rounded-xl transition flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">Tambah Data</span>
              </button>
            )}

            <button
              onClick={onSyncCloud}
              className="min-h-[42px] bg-gradient-to-r from-slate-800 to-indigo-900 hover:from-slate-700 hover:to-indigo-800 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-md transition flex items-center justify-center space-x-1.5"
            >
              <RotateCw className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">Sinkron Cloud</span>
            </button>

            {rolePermissions.cadDriveLink && (
              <button
                onClick={() => onOpenCadViewer('SPK-DEMO', 'Default Machine Assembly', 'Engineering General')}
                className="min-h-[42px] bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:via-violet-500 hover:to-purple-500 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-md shadow-violet-500/20 transition flex items-center justify-center space-x-1.5"
              >
                <Box className="w-4 h-4 shrink-0" />
                <span className="truncate">3D CAD Viewer</span>
              </button>
            )}

            {rolePermissions.exportData && (
              <>
                <button
                  onClick={handleExportPDF}
                  className="min-h-[42px] bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-md shadow-rose-500/20 transition flex items-center justify-center space-x-1.5"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span className="truncate">Cetak PDF</span>
                </button>

                <button
                  onClick={handleExportExcel}
                  className="min-h-[42px] bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold text-xs px-3 sm:px-4 py-2 rounded-xl shadow-md shadow-emerald-500/20 transition flex items-center justify-center space-x-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span className="truncate">Ekspor Excel</span>
                </button>
              </>
            )}

            {rolePermissions.standartPart && (
              <button
                type="button"
                onClick={() => setActiveMonitoringTab('standartPartHandover')}
                className="min-h-[42px] bg-gradient-to-r from-[#8B2635] via-rose-700 to-pink-600 hover:from-[#721f2b] hover:to-pink-500 text-white font-bold text-xs px-3 sm:px-3.5 py-2 rounded-xl shadow-md shadow-rose-900/20 transition flex items-center justify-center space-x-1.5"
                title="Buka Form Serah Terima Standart Part (KMIL/FM-ENG/01-004)"
              >
                <Layers className="w-4 h-4 text-amber-200 shrink-0" />
                <span className="truncate">Standart Part</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleDeadlineNotif}
              className={`min-h-[42px] font-bold text-xs px-3 py-2 rounded-xl border transition flex items-center justify-center space-x-1.5 ${
                deadlineNotifEnabled
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title="Aktifkan/matikan notifikasi browser lokal untuk Target Design ≤ 3 hari"
            >
              {deadlineNotifEnabled ? (
                <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <Bell className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <span className="truncate">{deadlineNotifEnabled ? 'Notif H-3 Aktif' : 'Notif H-3'}</span>
              {dueSoonProjects.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold tabular-nums">
                  {dueSoonProjects.length}
                </span>
              )}
            </button>

            {userRole === 'Manager' && onSaveColumns && (
              <button
                type="button"
                onClick={() => setIsColumnManagerOpen(true)}
                className="min-h-[42px] bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3 sm:px-3.5 py-2 rounded-xl shadow-md transition flex items-center justify-center space-x-1.5 whitespace-nowrap"
                title="Tambah kolom baru (mis. APPROVAL KASTAMER), sembunyikan, urutkan, atau hapus kolom tabel"
              >
                <Columns3 className="w-4 h-4 text-cyan-300 shrink-0" />
                <span className="truncate">Kelola Kolom</span>
                <span className="px-1.5 py-0.5 rounded-md bg-white/15 text-cyan-200 text-[10px] font-mono font-bold tabular-nums">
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
              placeholder="Cari SPK, Customer, atau Nama Project..."
              className="text-base bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-9 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                aria-label="Hapus pencarian"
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
            <span>Filter</span>
          </button>
        </div>

        {/* Search & Filter Inputs (Always visible sm+, toggleable on mobile) */}
        <div className={`${showMobileFilters ? 'grid' : 'hidden sm:grid'} grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-3 border-t border-slate-100`}>
          <div className="hidden sm:block sm:col-span-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-[10px] font-bold text-slate-500">
                Pencarian (SPK, Customer, Nama Project, PO, PIC)
              </label>
              {searchQuery.trim() && (
                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded">
                  {filteredProjects.length} hasil disorot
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
                placeholder="Cari No. SPK, nama customer, nama project, No. PO, atau PIC..."
                className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-8 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1.5 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">Tahun Proyek</label>
            <select
              value={filterYear}
              onChange={(e) => {
                setFilterYear(e.target.value);
                setCurrentPage(1);
              }}
              className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-blue-600"
            >
              <option value="">Semua Tahun</option>
              {availableProjectYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">Status Desain</label>
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">Semua Status</option>
              <option value="Selesai">Selesai</option>
              <option value="In Progress">In Progress</option>
              <option value="Revisi">Revisi</option>
              <option value="Batal">Batal</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1">Filter Bulan / Kuartal</label>
            <select
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value);
                setFilterCarryOverOnly(false);
                setFilterPendingNotesOnly(false);
                setCurrentPage(1);
              }}
              className="text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 w-full focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="ALL">Semua Bulan</option>
              <optgroup label="Kuartal">
                <option value="Q1">Q1 (Jan - Mar)</option>
                <option value="Q2">Q2 (Apr - Jun)</option>
                <option value="Q3">Q3 (Jul - Sep)</option>
                <option value="Q4">Q4 (Okt - Des)</option>
              </optgroup>
              <optgroup label="Bulan">
                <option value="Januari">Januari</option>
                <option value="Februari">Februari</option>
                <option value="Maret">Maret</option>
                <option value="April">April</option>
                <option value="Mei">Mei</option>
                <option value="Juni">Juni</option>
                <option value="Juli">Juli</option>
                <option value="Agustus">Agustus</option>
                <option value="September">September</option>
                <option value="Oktober">Oktober</option>
                <option value="November">November</option>
                <option value="Desember">Desember</option>
              </optgroup>
            </select>
          </div>
        </div>

        {/* Visual Warning Banner for Overdue Target Design Milestones */}
        {overdueProjects.length > 0 && (
          <div className="pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-rose-950 bg-rose-50/95 border border-rose-300 rounded-xl px-3 py-2 text-xs shadow-xs">
              <div className="p-1.5 rounded-lg bg-rose-600 text-white shrink-0 animate-pulse">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <span className="font-semibold">
                Peringatan Milestone: <strong className="tabular-nums text-rose-700">{overdueProjects.length}</strong> proyek melewati <strong>Target Design</strong>:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {overdueProjects.slice(0, 4).map(({ project, milestone }) => (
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
                        setCurrentPage(1);
                      }}
                      title={`${project['Nama Project']} • ${milestone.warningMessage}`}
                      className="px-2 py-0.5 rounded-md bg-white hover:bg-rose-100/70 border border-rose-300 text-[11px] font-mono font-bold text-rose-900 transition"
                    >
                      {project.SPK}{' '}
                      <span className="text-rose-600 font-sans">({milestone.shortLabel})</span>
                    </button>
                  ))}
                  {overdueProjects.length > 4 && (
                    <span className="text-[11px] font-semibold text-rose-700">
                      +{overdueProjects.length - 4} lainnya
                    </span>
                  )}
                </div>
            <button
              type="button"
              onClick={() => {
                setFilterOverdueOnly((v) => {
                  const next = !v;
                  if (next) {
                    setFilterDueSoonOnly(false);
                    setFilterCarryOverOnly(false);
                    setFilterPendingNotesOnly(false);
                    setFilterMonth('ALL');
                  }
                  return next;
                });
                setCurrentPage(1);
              }}
              className={`ml-auto px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                filterOverdueOnly
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-100'
              }`}
            >
              {filterOverdueOnly ? 'Tampilkan Semua' : 'Filter Overdue'}
            </button>
          </div>
        </div>
        )}

        {/* Carry-Over Reminder Banner for Unfinished Previous-Month Projects */}
        {carryOverPendingProjects.length > 0 && (
          <div className="pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-indigo-950 bg-indigo-50/85 border border-indigo-200 rounded-xl px-3 py-2 text-xs">
              <div className="p-1.5 rounded-lg bg-indigo-600 text-white shrink-0">
                <History className="w-3.5 h-3.5" />
              </div>
              <span className="font-semibold">
                Carry-Over Bulan Lalu:{' '}
                <strong className="tabular-nums text-indigo-800">{carryOverPendingProjects.length}</strong> pekerjaan
                dari bulan sebelumnya belum selesai:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {carryOverPendingProjects.slice(0, 4).map((project) => (
                  <button
                    key={project.SPK}
                    type="button"
                    onClick={() => {
                      setSearchQuery(project.SPK);
                      setFilterCarryOverOnly(true);
                      setFilterOverdueOnly(false);
                      setFilterDueSoonOnly(false);
                      setFilterPendingNotesOnly(false);
                      setCurrentPage(1);
                    }}
                    title={`${project['Nama Project']} • Bulan ${project.Bulan} (${project.Status})`}
                    className="px-2 py-0.5 rounded-md bg-white hover:bg-indigo-100/70 border border-indigo-200 text-[11px] font-mono font-bold text-indigo-900 transition"
                  >
                    {project.SPK}{' '}
                    <span className="text-indigo-600 font-sans">({project.Bulan})</span>
                  </button>
                ))}
                {carryOverPendingProjects.length > 4 && (
                  <span className="text-[11px] font-semibold text-indigo-700">
                    +{carryOverPendingProjects.length - 4} lainnya
                  </span>
                )}
              </div>
              <div className="ml-auto flex flex-wrap items-center gap-1.5 shrink-0">
                {activeSingleMonthIdx >= 0 && !filterCarryOverOnly && !filterPendingNotesOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setIncludeCarryOver((v) => !v);
                      setCurrentPage(1);
                    }}
                    title="Otomatis tampilkan pekerjaan bulan sebelumnya yang belum selesai di tabel bulan aktif"
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                      includeCarryOver
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {includeCarryOver ? 'Auto-Gabung: Aktif' : 'Auto-Gabung: Mati'}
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
                  {filterCarryOverOnly ? 'Tampilkan Semua' : 'Filter Carry-Over'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cross-Month Follow-Up Reminder Banner for Projects with Open Pending Notes */}
        {rolePermissions.pendingNotes && projectsWithOpenPendingNotes.length > 0 && (
          <div className="pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-amber-950 bg-amber-50/85 border border-amber-200 rounded-xl px-3 py-2 text-xs">
              <div className="p-1.5 rounded-lg bg-amber-600 text-white shrink-0">
                <ClipboardList className="w-3.5 h-3.5" />
              </div>
              <span className="font-semibold">
                Catatan Pending Lintas Bulan:{' '}
                <strong className="tabular-nums text-amber-900">{projectsWithOpenPendingNotes.length}</strong> proyek ({' '}
                <strong className="tabular-nums text-amber-900">{totalOpenPendingNotesCount}</strong> item terbuka) butuh tindak lanjut:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {projectsWithOpenPendingNotes.slice(0, 4).map((project) => {
                  const openCount = getOpenPendingNotes(project).length;
                  return (
                    <button
                      key={project.SPK}
                      type="button"
                      onClick={() => openPendingNotesModal(project)}
                      title={`Buka & tandai selesai catatan pending ${project.SPK} (${project['Nama Project']})`}
                      className="px-2 py-0.5 rounded-md bg-white hover:bg-amber-100/70 border border-amber-200 text-[11px] font-mono font-bold text-amber-950 transition"
                    >
                      {project.SPK}{' '}
                      <span className="text-amber-700 font-sans">({openCount} pending)</span>
                    </button>
                  );
                })}
                {projectsWithOpenPendingNotes.length > 4 && (
                  <span className="text-[11px] font-semibold text-amber-800">
                    +{projectsWithOpenPendingNotes.length - 4} lainnya
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setFilterPendingNotesOnly((v) => {
                    const next = !v;
                    if (next) {
                      setFilterCarryOverOnly(false);
                      setFilterOverdueOnly(false);
                      setFilterDueSoonOnly(false);
                    }
                    return next;
                  });
                  setCurrentPage(1);
                }}
                className={`ml-auto px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                  filterPendingNotesOnly
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-100'
                }`}
              >
                {filterPendingNotesOnly ? 'Tampilkan Semua' : 'Filter Catatan Pending'}
              </button>
            </div>
          </div>
        )}

        {/* Subtle Target Design <= 3 Days Reminder Bar */}
        {(dueSoonProjects.length > 0 || notifFeedback) && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            {dueSoonProjects.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 text-amber-900 bg-amber-50/80 border border-amber-200/80 rounded-xl px-3 py-2 flex-1 min-w-[240px]">
                <Clock3 className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="font-semibold">
                  <strong className="tabular-nums">{dueSoonProjects.length}</strong> proyek mendekati <strong>Target Design</strong> (≤3 hari):
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {dueSoonProjects.slice(0, 3).map(({ project, deadline }) => (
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
                        setCurrentPage(1);
                      }}
                      title={`${project['Nama Project']} • ${deadline.title}`}
                      className="px-2 py-0.5 rounded-md bg-white/90 hover:bg-white border border-amber-300/80 text-[11px] font-mono font-bold text-amber-900 transition"
                    >
                      {project.SPK} <span className="text-amber-700 font-sans">({deadline.label})</span>
                    </button>
                  ))}
                  {dueSoonProjects.length > 3 && (
                    <span className="text-[11px] font-semibold text-amber-700">
                      +{dueSoonProjects.length - 3} lainnya
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFilterDueSoonOnly((v) => {
                      const next = !v;
                      if (next) {
                        setFilterOverdueOnly(false);
                        setFilterCarryOverOnly(false);
                        setFilterPendingNotesOnly(false);
                        setFilterMonth('ALL');
                      }
                      return next;
                    });
                    setCurrentPage(1);
                  }}
                  className={`ml-auto px-2.5 py-1 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                    filterDueSoonOnly
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  {filterDueSoonOnly ? 'Tampilkan Semua' : 'Filter ≤3 Hari'}
                </button>
              </div>
            ) : (
              <div />
            )}

            {notifFeedback && (
              <div className="flex items-center gap-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
                <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{notifFeedback}</span>
                <button
                  type="button"
                  onClick={() => setNotifFeedback(null)}
                  className="text-slate-400 hover:text-slate-700"
                  aria-label="Tutup pesan notifikasi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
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
                  Pengajuan Pengaturan Checklist Wajib Menunggu Persetujuan Manager ({pendingChecklistApprovals.length})
                </h3>
                <p className="text-[11px] text-amber-800">
                  {userRole === 'Manager'
                    ? 'Supervisor mengajukan perubahan item checklist wajib. Setujui untuk menerapkan atau tolak jika perlu revisi.'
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
                      Checklist Wajib SPK
                    </span>
                    <span className="text-xs font-bold text-slate-900 truncate">{req.targetLabel}</span>
                    <span className="text-[11px] text-slate-500">
                      • oleh <strong className="text-slate-700">{req.requestedBy}</strong> ({req.requestedAt})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] pt-1">
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                      <span className="font-semibold text-slate-400 block text-[10px]">Saat Ini:</span>
                      <span className="break-words">{req.summaryOld}</span>
                    </div>
                    <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-950 font-semibold">
                      <span className="font-semibold text-emerald-700 block text-[10px]">Usulan Baru Supervisor:</span>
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
                          placeholder="Alasan penolakan (opsional)..."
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
                          Konfirmasi Tolak
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingApprovalId(null);
                            setRejectReasonInput('');
                          }}
                          className="min-h-[36px] px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold"
                        >
                          Batal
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
                          <span>Setujui & Terapkan</span>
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
                          <span>Tolak</span>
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
          Daftar Proyek <span className="text-blue-600 tabular-nums">({filteredProjects.length})</span>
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
            <span>Kartu</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileDisplayMode('table')}
            className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
              mobileDisplayMode === 'table' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Tabel</span>
          </button>
        </div>
      </div>

      {/* Mobile Cards List (< md when mobileDisplayMode === 'cards') */}
      {mobileDisplayMode === 'cards' && (
        <div className="md:hidden space-y-3">
          {paginatedData.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-slate-500 border border-slate-200 text-xs space-y-2.5">
              <p className="italic">
                {filterMonth !== 'ALL'
                  ? `Belum ada proyek pada filter bulan ${filterMonth}.`
                  : 'Tidak ada proyek yang sesuai dengan kriteria filter.'}
              </p>
              {filterMonth !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterMonth('ALL');
                    setFilterCarryOverOnly(false);
                    setFilterPendingNotesOnly(false);
                    setCurrentPage(1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition"
                >
                  Tampilkan Semua Bulan
                </button>
              )}
            </div>
          ) : (
            paginatedData.map((item, idx) => {
              const globalIdx = (currentPage - 1) * rowsPerPage + idx + 1;
              const milestoneStatus = calculateProjectMilestoneOverdue(item['Target Design'], item.Status);
              const deadlineInfo = getTargetDesignDeadlineInfo(item['Target Design'], item.Status);
              const isOverdue = milestoneStatus.isOverdue;
              const isDueSoon = milestoneStatus.isDueSoon;
              const actualFinishDate = item['Tanggal Penyelesaian'] || item['Aktual Engineering'];
              const isCancelled = item.Status === 'Batal';
              const isCarryOver = isCarryOverInActiveView(item);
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
              const isPdfDoc =
                typeof driveUrl === 'string' &&
                (driveUrl.toLowerCase().includes('.pdf') ||
                  driveUrl.startsWith('data:application/pdf') ||
                  driveUrl.includes('/pdf_'));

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
                      : 'bg-white border-indigo-100'
                  }`}
                >
                  <div className="p-3.5 space-y-3">
                    {/* Card Header Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold tabular-nums">
                          #{globalIdx}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[11px] font-bold">
                          <HighlightedText text={item.SPK} query={searchQuery} />
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                          {item.Bulan}
                        </span>
                        {isCarryOver && (
                          <span className="text-[10px] font-bold text-indigo-700">
                            · Lanjutan dari {item.Bulan}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                        {(isOverdue || isLate) && (
                          <span
                            title={isOverdue ? milestoneStatus.warningMessage : 'Selesai melewati Target Design'}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold ${
                              milestoneStatus.severity === 'critical' ? 'animate-pulse' : ''
                            }`}
                          >
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            <span>{isOverdue ? milestoneStatus.badgeLabel : 'Late'}</span>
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
                          {item.Status}
                        </span>
                      </div>
                    </div>

                    {/* Project Title & Client */}
                    <div>
                      <h4 className={`text-sm font-extrabold leading-snug ${isCancelled ? 'text-slate-500 line-through decoration-slate-400' : 'text-slate-900'}`}>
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
                              title={`Buka Barcode & Rekam Jejak ${item.Customer}`}
                              className="p-1 rounded-md text-indigo-600 hover:bg-indigo-50 inline-flex items-center"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </span>
                        <span>
                          • PIC:{' '}
                          <strong className="text-slate-800">
                            <HighlightedText text={item.PIC} query={searchQuery} />
                          </strong>
                        </span>
                        <span>• Qty: <strong className="text-blue-700 tabular-nums">{item['Qty Drawing']}</strong></span>
                      </div>
                      {item['Nomor PO'] && (
                        <p className="text-[10px] font-mono text-slate-500 mt-0.5">
                          PO: <HighlightedText text={item['Nomor PO']} query={searchQuery} />
                        </p>
                      )}
                      {item.lastModifiedBy && (
                        <p className="text-[10px] text-indigo-700 font-semibold mt-1">
                          Diubah oleh: {item.lastModifiedBy}
                          {item.lastModifiedAt ? ` • ${item.lastModifiedAt}` : ''}
                        </p>
                      )}
                    </div>

                    {/* Key Dates Strip */}
                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Target Design</span>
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
                        <span className="text-[10px] text-slate-500 block">Delivery Time</span>
                        <span className="font-mono font-bold text-slate-800 tabular-nums">
                          {item['Delivery Time'] || '-'}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] text-slate-500 block">Tanggal Penyelesaian</span>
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
                              Catatan Tindak Lanjut ·{' '}
                              <span className="tabular-nums">
                                {openPendingNotes.length} Pending
                              </span>
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => openPendingNotesModal(item)}
                            className="px-2 py-0.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 transition shrink-0"
                          >
                            {isReadOnly ? 'Lihat' : allPendingNotes.length > 0 ? 'Kelola' : '+ Catatan'}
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
                                +{openPendingNotes.length - 2} catatan pending lainnya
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
                              <span className="text-[10px] text-slate-500 block truncate">{col.label}</span>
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
                              Checklist ({completedChecklists}/{totalRequiredChecklists})
                            </span>
                            {isCustomChecklist && (
                              <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 text-[9px] font-extrabold shrink-0">
                                Custom
                              </span>
                            )}
                            {pendingSpkApprovalMap.has(item.SPK) && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-extrabold shrink-0">
                                Pending ACC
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
                                ? 'Atur item checklist yang wajib dikerjakan (Manager)'
                                : 'Ajukan perubahan item checklist wajib (Butuh ACC Manager)'
                            }
                            className="px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold flex items-center gap-1 shrink-0 transition"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Atur</span>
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
                                  <span className="text-xs text-slate-400 line-through truncate pl-1">{ck}</span>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-bold shrink-0">
                                    N/A (Tidak Wajib)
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
                                    {ck}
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
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {rolePermissions.cadDriveLink && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenCadViewer(item.SPK, item['Nama Project'], item.Customer)}
                            className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <Box className="w-4 h-4" />
                            <span>3D CAD</span>
                          </button>

                          {driveUrl && (
                            <a
                              href={driveUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                                isPdfDoc
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {isPdfDoc ? <FileText className="w-4 h-4" /> : <ExternalLink className="w-4 h-4" />}
                              <span>{isPdfDoc ? 'PDF' : 'Drive'}</span>
                            </a>
                          )}
                        </>
                      )}

                      {!isReadOnly && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUploadClick(item.SPK)}
                            className="min-h-[42px] px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold flex items-center justify-center gap-1"
                            title="Upload File"
                          >
                            <CloudUpload className="w-4 h-4" />
                            <span>Upload</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onEditClick(item)}
                            className="min-h-[42px] px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center justify-center gap-1 shadow-xs"
                            title="Edit Data"
                          >
                            <PenSquare className="w-4 h-4" />
                            <span>Edit</span>
                          </button>

                          {userRole === 'Manager' && (
                            <button
                              type="button"
                              onClick={() => onDeleteClick(item.SPK)}
                              className="min-h-[42px] min-w-[42px] p-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-xs"
                              title="Hapus Data"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Mobile Pagination */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs space-y-2.5">
            <div className="text-xs text-slate-500 text-center">
              Menampilkan <strong className="text-slate-800">{filteredProjects.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1}</strong> - <strong className="text-slate-800">{Math.min(currentPage * rowsPerPage, filteredProjects.length)}</strong> dari <strong className="text-slate-800">{filteredProjects.length}</strong> proyek
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold hover:bg-slate-100 disabled:opacity-40 transition"
              >
                Sebelumnya
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages || filteredProjects.length === 0}
                className="min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold hover:bg-slate-100 disabled:opacity-40 transition"
              >
                Berikutnya ({currentPage}/{totalPages})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Table with Frozen Sticky Columns (desktop always, mobile only when toggled to 'table') */}
      <div className={`${mobileDisplayMode === 'table' ? 'flex' : 'hidden md:flex'} bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex-col`}>
        {/* Per-User Quick Column Hide/Show + Dropdown Preset + Sticky Freeze Switcher */}
        {availableToggleCoreCols.length > 0 && (
          <div className="px-3 sm:px-4 py-2.5 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            {/* Quick Individual Toggle Buttons (Opsi 1) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-600 mr-0.5 whitespace-nowrap">
                Kolom Identitas:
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
                        ? `Klik untuk memunculkan kolom ${tc.label}`
                        : `Klik untuk menyembunyikan kolom ${tc.label}`
                    }
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition whitespace-nowrap ${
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
                    <span className={isHidden ? 'line-through' : ''}>{tc.shortLabel}</span>
                  </button>
                );
              })}

              {userHiddenCoreCols.length > 0 && (
                <button
                  type="button"
                  onClick={() => applyUserColumnPreset('all')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white transition whitespace-nowrap"
                >
                  Tampilkan Semua
                </button>
              )}
            </div>

            {/* Right Group: Freeze Mode (Opsi 3) + Preset & Checklist Dropdown (Opsi 2) */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                className="flex items-center p-0.5 bg-slate-200/75 rounded-lg border border-slate-200"
                title="Atur mode tempel (freeze) kolom kiri saat geser ke kanan"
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
                  <span>Freeze Penuh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFreezeMode('compact')}
                  title="Hanya SPK & Nama Project yang menempel di kiri saat digeser ke kanan"
                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition whitespace-nowrap ${
                    freezeMode === 'compact'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ringkas
                </button>
                <button
                  type="button"
                  onClick={() => setFreezeMode('none')}
                  title="Lepas semua freeze kiri agar seluruh tabel bebas digeser"
                  className={`px-2 py-1 rounded-md text-[10px] font-bold inline-flex items-center gap-1 transition whitespace-nowrap ${
                    freezeMode === 'none'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PinOff className="w-3 h-3 shrink-0" />
                  <span>Lepas Freeze</span>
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
                    Tampilan ({availableToggleCoreCols.length - availableToggleCoreCols.filter((c) => userHiddenCoreColSet.has(c.key)).length}/{availableToggleCoreCols.length})
                  </span>
                  <ChevronDown className="w-3 h-3 shrink-0" />
                </button>

                {isUserColumnMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-64 bg-white rounded-xl border border-slate-200 shadow-xl z-40 p-3 space-y-2.5 text-xs">
                    <div className="space-y-1">
                      <p className="text-[11px] font-extrabold text-slate-800">
                        Preset Cepat Tampilan Saya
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
                          Tampilkan Semua (Lengkap)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            applyUserColumnPreset('compact');
                            setIsUserColumnMenuOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 font-semibold text-slate-700 transition"
                        >
                          Ringkas (SPK, Customer, Status, Project)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            applyUserColumnPreset('checklist_focus');
                            setIsUserColumnMenuOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 font-semibold text-slate-700 transition"
                        >
                          Fokus Checklist (SPK &amp; Project Saja)
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-2 space-y-1">
                      <p className="text-[11px] font-extrabold text-slate-800 mb-1">
                        Centang Kolom yang Ditampilkan
                      </p>
                      {availableToggleCoreCols.map((tc) => {
                        const checked = !userHiddenCoreColSet.has(tc.key);
                        return (
                          <label
                            key={tc.key}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            <span className="font-semibold text-slate-700">{tc.label}</span>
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
            </div>
          </div>
        )}

        <div className="overflow-x-auto max-h-[640px] relative scrollbar-thin">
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
                          title="Klik untuk urutkan SPK Asc/Desc"
                        >
                          <span>{col.label}</span>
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
                      {col.label}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, visibleColumns.length)} className="p-8 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2.5">
                      <span className="italic">
                        {filterMonth !== 'ALL'
                          ? `Belum ada proyek pada filter bulan ${filterMonth}.`
                          : 'Tidak ada proyek yang sesuai dengan kriteria filter.'}
                      </span>
                      {filterMonth !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterMonth('ALL');
                            setFilterCarryOverOnly(false);
                            setFilterPendingNotesOnly(false);
                            setCurrentPage(1);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition"
                        >
                          Tampilkan Semua Bulan
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedData.map((item, idx) => {
                  const globalIdx = (currentPage - 1) * rowsPerPage + idx + 1;
                  const milestoneStatus = calculateProjectMilestoneOverdue(item['Target Design'], item.Status);
                  const deadlineInfo = getTargetDesignDeadlineInfo(item['Target Design'], item.Status);
                  const isOverdue = milestoneStatus.isOverdue;
                  const isDueSoon = milestoneStatus.isDueSoon;
                  const actualFinishDate = item['Tanggal Penyelesaian'] || item['Aktual Engineering'];
                  const isCancelled = item.Status === 'Batal';
                  const isCarryOver = isCarryOverInActiveView(item);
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
                                  title="Item checklist tidak diwajibkan oleh Manager untuk project ini"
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
                                  ? `Klik untuk mengisi/ubah ${col.label}`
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
                                  <span>{item.Bulan}</span>
                                  {isCarryOver && (
                                    <span
                                      title={`Pekerjaan lanjutan dari bulan ${item.Bulan} yang belum selesai`}
                                      className="mt-0.5 text-[9px] font-bold text-indigo-600 whitespace-nowrap"
                                    >
                                      Lanjutan · Carry-over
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
                                className={`p-3 font-bold text-blue-600 font-mono ${stickyClass} ${firstColIndicator}`}
                              >
                                <div className="flex flex-col items-start gap-0.5">
                                  <span>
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
                                      title={`Buka Barcode & Rekam Jejak ${item.Customer}`}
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
                                    {item.Status}
                                  </span>
                                  {openPendingNotes.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => openPendingNotesModal(item)}
                                      title={`${openPendingNotes.length} catatan tindak lanjut masih pending — klik untuk kelola`}
                                      className="text-[10px] font-bold text-amber-700 hover:text-amber-900 hover:underline whitespace-nowrap tabular-nums"
                                    >
                                      {openPendingNotes.length} Pending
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
                                className={`p-3 font-semibold max-w-[220px] truncate ${
                                  isCancelled ? 'text-slate-500 line-through decoration-slate-400' : 'text-slate-800'
                                } ${stickyClass} ${firstColIndicator}`}
                                title={item['Nama Project']}
                              >
                                <HighlightedText text={item['Nama Project']} query={searchQuery} />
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
                                      title="Upload File CAD atau Dokumen PDF Drawing"
                                    >
                                      <CloudUpload className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {item['File CAD Drive'] &&
                                    (() => {
                                      const driveUrl = item['File CAD Drive'];
                                      const isPdfDoc =
                                        typeof driveUrl === 'string' &&
                                        (driveUrl.toLowerCase().includes('.pdf') ||
                                          driveUrl.startsWith('data:application/pdf') ||
                                          driveUrl.includes('/pdf_'));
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
                                            isPdfDoc
                                              ? `Buka File Drawing PDF (${item.SPK})`
                                              : `Buka File di Drive (${item.SPK})`
                                          }
                                        >
                                          {isPdfDoc ? (
                                            <>
                                              <FileText className="w-3.5 h-3.5 text-rose-600" />
                                              <span className="text-[10px] font-bold">PDF</span>
                                            </>
                                          ) : (
                                            <ExternalLink className="w-3.5 h-3.5" />
                                          )}
                                        </a>
                                      );
                                    })()}
                                  <button
                                    onClick={() => onOpenCadViewer(item.SPK, item['Nama Project'], item.Customer)}
                                    className="p-1 rounded bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200 transition"
                                    title="Buka 3D CAD .STEP Viewer"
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
                                        title="Checklist wajib disesuaikan oleh Manager"
                                        className="px-1 py-0.2 rounded bg-indigo-100 text-indigo-700 text-[9px] font-extrabold"
                                      >
                                        Custom
                                      </span>
                                    )}
                                    {pendingSpkApprovalMap.has(item.SPK) && (
                                      <span
                                        title="Ada pengajuan perubahan checklist dari Supervisor menunggu ACC Manager"
                                        className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-extrabold"
                                      >
                                        Pending ACC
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
                                          ? 'Atur item checklist wajib untuk project ini'
                                          : 'Atur usulan checklist wajib (memerlukan persetujuan Manager)'
                                      }
                                      className="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold inline-flex items-center gap-1 transition"
                                    >
                                      <SlidersHorizontal className="w-2.5 h-2.5" />
                                      <span>Atur Wajib</span>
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
                                    title="Klik untuk melihat & menandai selesai catatan pending"
                                    className="mt-1 text-left w-full text-[10px] text-amber-800 hover:text-amber-950 font-semibold truncate block"
                                  >
                                    Pending ({openPendingNotes.length}): {openPendingNotes[0].category} · {openPendingNotes[0].note}
                                  </button>
                                )}
                                {rolePermissions.pendingNotes && openPendingNotes.length === 0 && allPendingNotes.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openPendingNotesModal(item)}
                                    className="mt-1 text-left text-[10px] text-emerald-700 hover:underline font-semibold block"
                                  >
                                    {allPendingNotes.length} catatan beres
                                  </button>
                                )}
                                {item.lastModifiedBy && (
                                  <div
                                    className="text-[10px] text-indigo-600 font-semibold truncate mt-0.5"
                                    title={`Terakhir diubah oleh ${item.lastModifiedBy} (${item.lastModifiedAt || ''})`}
                                  >
                                    Diubah: {item.lastModifiedBy}
                                  </div>
                                )}
                              </td>
                            );
                          case '__action__':
                            return (
                              <td key={col.id} className="p-3 sticky-col-action text-center space-x-1">
                                {!isReadOnly ? (
                                  <div className="inline-flex items-center gap-1">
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
                                            ? `Kelola ${openPendingNotes.length} Catatan Pending`
                                            : 'Catatan Pending / Tindak Lanjut'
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
                                            ? 'Atur Checklist Wajib (Manager)'
                                            : 'Atur Usulan Checklist Wajib (Persetujuan Manager)'
                                        }
                                      >
                                        <SlidersHorizontal className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      onClick={() => onEditClick(item)}
                                      className="p-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg shadow text-xs transition"
                                      title="Edit Data"
                                    >
                                      <PenSquare className="w-3.5 h-3.5" />
                                    </button>
                                    {userRole === 'Manager' && (
                                      <button
                                        onClick={() => onDeleteClick(item.SPK)}
                                        className="p-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg shadow text-xs transition"
                                        title="Hapus Data (Manager Only)"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-slate-400 italic">Read-Only</span>
                                )}
                              </td>
                            );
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

        {/* Pagination Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Menampilkan <strong className="text-slate-800">{filteredProjects.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1}</strong> - <strong className="text-slate-800">{Math.min(currentPage * rowsPerPage, filteredProjects.length)}</strong> dari <strong className="text-slate-800">{filteredProjects.length}</strong> data proyek
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 transition"
            >
              Sebelumnya
            </button>
            <span className="text-xs font-semibold px-2 text-slate-700">
              Halaman {currentPage} dari {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages || filteredProjects.length === 0}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold hover:bg-slate-100 disabled:opacity-40 transition"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>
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
                      ? `Atur Checklist Wajib — ${checklistScopeProject.SPK}`
                      : `Ajukan Pengaturan Checklist — ${checklistScopeProject.SPK}`}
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
                  Pilih item checklist yang berlaku untuk project ini. Item yang tidak dipilih otomatis ditandai <strong className="text-slate-800">N/A</strong>.
                </p>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-extrabold tabular-nums">
                  {scopeDraftKeys.length} / {activeChecklistKeys.length} Aktif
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
                      title={preset.description}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                        isSame
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-indigo-50'
                      }`}
                    >
                      {preset.id === 'full' ? `Full ${activeChecklistKeys.length} Item` : preset.label}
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
                  Tanpa Checklist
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
                        <span className="block truncate">{ck}</span>
                        {alreadyHasDate && (
                          <span className="text-[10px] font-mono text-emerald-700">
                            Terisi: {checklistScopeProject[ck]}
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
                Batal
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
                    ? 'Simpan Pengaturan Checklist'
                    : 'Ajukan Persetujuan ke Manager'}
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
                    Catatan Pending — {pendingNotesModalProject.SPK}
                  </h3>
                  <p className="text-[11px] text-indigo-100 truncate">
                    {pendingNotesModalProject['Nama Project']} · {pendingNotesModalProject.Customer} · Status: {pendingNotesModalProject.Status}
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
                Centang item di bawah saat sudah beres (misalnya part material yang tertunda sudah dipesan atau dokumen sudah lengkap). Status utama proyek (<strong className="text-slate-800">{pendingNotesModalProject.Status}</strong>) dan KPI tetap aman.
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
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={quickNoteText}
                    onChange={(e) => setQuickNoteText(e.target.value)}
                    placeholder="Tambah catatan item yang masih pending..."
                    className="flex-1 text-base sm:text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!quickNoteText.trim()}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </form>
              )}

              {(() => {
                const notes = getProjectPendingNotes(pendingNotesModalProject);
                if (notes.length === 0) {
                  return (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      Belum ada catatan pending untuk proyek ini.
                    </div>
                  );
                }
                const openCount = notes.filter((n) => n.status === 'open').length;
                const resolvedCount = notes.filter((n) => n.status === 'resolved').length;
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="font-semibold">
                        Daftar Catatan ({notes.length})
                      </span>
                      <span className="tabular-nums font-semibold">
                        <span className={openCount > 0 ? 'text-amber-700 font-bold' : ''}>
                          {openCount} Pending
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-emerald-700">{resolvedCount} Beres</span>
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
                                  ? 'Mode Read-Only'
                                  : isResolved
                                  ? 'Buka kembali sebagai Pending'
                                  : 'Tandai catatan ini sudah beres'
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
                                <span className="font-bold text-slate-900">{pn.category}</span>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className={isResolved ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                  {isResolved ? 'Beres' : 'Pending'}
                                </span>
                                {pn.createdAt && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-400">·</span>
                                    <span className="text-slate-500 tabular-nums">
                                      Dibuat {formatPendingNoteTimestamp(pn.createdAt)}
                                    </span>
                                  </>
                                )}
                                {isResolved && pn.resolvedAt && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-400">·</span>
                                    <span className="text-emerald-700 tabular-nums">
                                      Selesai {formatPendingNoteTimestamp(pn.resolvedAt)}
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
                                title="Hapus catatan"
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
                Tutup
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
    </div>
  );
};
