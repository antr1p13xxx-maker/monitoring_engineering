import React, { useState, useMemo, useEffect, useRef } from 'react';
import { KPIItem, EngineeringProject, ReviewCostItem, ReviewErrorItem, DesignFeedbackItem, AuditLog, UserRole, KPIApprovalRequest, RoleViewPermissions, KpiComplianceWorkspace, StaffAccount } from '../types/engineering';
import { ALL_PERMISSIONS_ENABLED, isReadOnlyRole } from '../utils/roleAccess';
import { MONTH_NAMES, MONTH_FULL_NAMES, getCurrentIndonesianMonthName, getCurrentKpiMonthAbbr, getCurrentYearString } from '../data/initialData';
import { 
  ArrowLeft, 
  BarChart3, 
  Table, 
  PenTool, 
  DollarSign, 
  AlertCircle, 
  BarChart, 
  History, 
  Mail, 
  FileDown, 
  CheckCircle2, 
  FileSpreadsheet, 
  FileText, 
  Plus, 
  Trash2, 
  Upload, 
  Info, 
  UserCheck, 
  Building2, 
  ShieldAlert,
  Sparkles,
  Save,
  TrendingUp,
  TrendingDown,
  Activity,
  Sliders,
  Box,
  Clock,
  Check,
  XCircle,
  ShieldCheck,
  LayoutGrid,
  Table2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, PointElement, LineElement, BarController, LineController } from 'chart.js';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart as RechartsBarChart,
  Bar as RechartsBar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend as RechartsLegend,
  ReferenceLine,
  Cell
} from 'recharts';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { chartValueLabelsPlugin } from '../utils/chartPlugin';
import { AIInsightsSection } from './AIInsightsSection';
import { ThreeDChart } from './ThreeDChart';
import { KpiCompliancePanel, KpiComplianceCategory } from './KpiCompliancePanel';
import {
  compute5rMonthScore,
  computeHseMonthScore,
  computeSopMonthScore,
  computeTrainingMonthScore,
  normalizeKpiComplianceWorkspace
} from '../utils/kpiCompliance';
import { useI18n } from '../utils/i18n';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, BarController, LineController, Title, Tooltip, Legend);

interface KPIViewProps {
  kpiList: KPIItem[];
  allYearsData: Record<string, KPIItem[]>;
  activeYear: string;
  onYearChange: (year: string) => void;
  onUpdateActual: (year: string, kpiId: number, month: string, val: number | null, keterangan: string) => void;
  onBackToMonitoring: () => void;
  userRole: UserRole;
  projects: EngineeringProject[];
  onUpdateProject?: (project: EngineeringProject) => void;
  reviewCostList: ReviewCostItem[];
  onUpdateReviewCost: (list: ReviewCostItem[]) => void;
  reviewErrorList: ReviewErrorItem[];
  onUpdateReviewError: (list: ReviewErrorItem[]) => void;
  feedbackList: DesignFeedbackItem[];
  onUpdateFeedback: (list: DesignFeedbackItem[]) => void;
  auditLogs: AuditLog[];
  approvalRequests?: KPIApprovalRequest[];
  onSubmitApprovalRequest?: (req: Omit<KPIApprovalRequest, 'id' | 'requestedBy' | 'requestedAt' | 'status'>) => void;
  onApproveRequest?: (requestId: string) => void;
  onRejectRequest?: (requestId: string, note?: string) => void;
  onClearReviewedApprovals?: () => void;
  onEditingActivityChange?: (target: string | null) => void;
  rolePermissions?: RoleViewPermissions;
  kpiComplianceWorkspace?: KpiComplianceWorkspace;
  onSaveKpiComplianceWorkspace?: (next: KpiComplianceWorkspace, activityMessage?: string) => void;
  staffAccounts?: StaffAccount[];
  actorLabel?: string;
}

export const KPIView: React.FC<KPIViewProps> = ({
  kpiList,
  allYearsData,
  activeYear,
  onYearChange,
  onUpdateActual,
  onBackToMonitoring,
  userRole,
  projects,
  onUpdateProject,
  reviewCostList,
  onUpdateReviewCost,
  reviewErrorList,
  onUpdateReviewError,
  feedbackList,
  onUpdateFeedback,
  auditLogs,
  approvalRequests = [],
  onSubmitApprovalRequest,
  onApproveRequest,
  onRejectRequest,
  onClearReviewedApprovals,
  onEditingActivityChange,
  rolePermissions = ALL_PERMISSIONS_ENABLED,
  kpiComplianceWorkspace,
  onSaveKpiComplianceWorkspace,
  staffAccounts = [],
  actorLabel
}) => {
  const { tr, formatMonth, lang } = useI18n();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'trends' | 'matrix' | 'monitoring' | 'designInput' | 'reviewCost' | 'reviewError' | 'quarterly' | 'approvals' | 'audit'>('dashboard');
  const [selectedChartKpi, setSelectedChartKpi] = useState<string>('all');
  const [activeGlobalMonth, setActiveGlobalMonth] = useState<string>(() => getCurrentKpiMonthAbbr());
  const [searchKpi, setSearchKpi] = useState<string>('');
  const [trendKpiId, setTrendKpiId] = useState<number>(1);
  const [trendChartType, setTrendChartType] = useState<'area' | 'line' | 'variance'>('area');
  const [kpiPeriodFilter, setKpiPeriodFilter] = useState<string>('ALL'); // 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'H1' | 'H2' | month

  // Helper for KPI period filter
  const getKpiMonthsForFilter = (filter: string): readonly string[] => {
    if (filter === 'Q1') return ['Jan', 'Feb', 'Mar'];
    if (filter === 'Q2') return ['Apr', 'Mei', 'Jun'];
    if (filter === 'Q3') return ['Jul', 'Aug', 'Sep'];
    if (filter === 'Q4') return ['Okt', 'Nop', 'Des'];
    if (filter === 'H1') return ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];
    if (filter === 'H2') return ['Jul', 'Aug', 'Sep', 'Okt', 'Nop', 'Des'];
    if (MONTH_NAMES.includes(filter as any)) return [filter];
    return MONTH_NAMES;
  };

  // Design Input subtab states (KPI 1-5 Design + KPI 6-9 Compliance)
  const [designCategory, setDesignCategory] = useState<
    | 'designQuality'
    | 'onTimeDesign'
    | 'distribusiDrawing'
    | 'costEfficiency'
    | 'designErrorRate'
    | KpiComplianceCategory
  >('designQuality');
  const [designMonth, setDesignMonth] = useState<string>(() => getCurrentIndonesianMonthName());
  const isComplianceCategory =
    designCategory === 'audit5r' ||
    designCategory === 'hseLog' ||
    designCategory === 'trainingLog' ||
    designCategory === 'sopAudit';
  const safeComplianceWorkspace = useMemo(
    () => normalizeKpiComplianceWorkspace(kpiComplianceWorkspace),
    [kpiComplianceWorkspace]
  );
  const designMonthShort = useMemo(
    () => MONTH_NAMES.find((m) => MONTH_FULL_NAMES[m] === designMonth) || 'Jan',
    [designMonth]
  );

  // Review Cost & Review Error month filter
  const [costMonth, setCostMonth] = useState<string>(() => getCurrentIndonesianMonthName());
  const [errorMonth, setErrorMonth] = useState<string>(() => getCurrentIndonesianMonthName());

  // Edit Actual Value Modal state
  const [editModalItem, setEditModalItem] = useState<KPIItem | null>(null);
  const [editModalMonth, setEditModalMonth] = useState<string>(() => getCurrentKpiMonthAbbr());
  const [editModalValue, setEditModalValue] = useState<string>('');
  const [editModalKet, setEditModalKet] = useState<string>('');

  // Edit Feedback Modal state (Category 1: Design Quality)
  const [feedbackModalProject, setFeedbackModalProject] = useState<EngineeringProject | null>(null);
  const [modalFbProduksi, setModalFbProduksi] = useState<string>('');
  const [modalFbKastamer, setModalFbKastamer] = useState<string>('');

  // Edit Date Modal state (Category 2 & 3: On-Time Design & Distribusi Drawing)
  const [dateModalProject, setDateModalProject] = useState<EngineeringProject | null>(null);
  const [dateModalMode, setDateModalMode] = useState<'onTime' | 'distribusi'>('onTime');
  const [modalTargetDate, setModalTargetDate] = useState<string>('');
  const [modalFinishDate, setModalFinishDate] = useState<string>('');
  const [modal2DDate, setModal2DDate] = useState<string>('');

  // Edit Cost Modal state (Category 4 & Review Cost)
  const [costModalProject, setCostModalProject] = useState<EngineeringProject | null>(null);
  const [modalAnggaranInput, setModalAnggaranInput] = useState<string>('');
  const [modalExpenseDescInput, setModalExpenseDescInput] = useState<string>('');
  const [modalExpenseAmountInput, setModalExpenseAmountInput] = useState<string>('');

  // Edit Error Modal state (Category 5 & Review Error)
  const [errorModalProject, setErrorModalProject] = useState<EngineeringProject | null>(null);
  const [modalPartNameInput, setModalPartNameInput] = useState<string>('');
  const [modalFeedbackErrorInput, setModalFeedbackErrorInput] = useState<string>('');
  const [modalSubmitNotice, setModalSubmitNotice] = useState<string | null>(null);

  // Approval Review UI state (avoid window.prompt / window.confirm in sandboxed iframe)
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');
  const [confirmClearApprovals, setConfirmClearApprovals] = useState<boolean>(false);

  useEffect(() => {
    setModalSubmitNotice(null);
  }, [costModalProject, errorModalProject]);

  useEffect(() => {
    if (!onEditingActivityChange) return;
    if (editModalItem) {
      onEditingActivityChange(
        `Edit KPI: ${editModalItem.kpi} (${editModalMonth} ${activeYear})`
      );
    } else if (feedbackModalProject) {
      onEditingActivityChange(
        `Edit Feedback Design: ${feedbackModalProject.SPK} (${feedbackModalProject['Nama Project']})`
      );
    } else if (dateModalProject) {
      onEditingActivityChange(
        `Edit ${dateModalMode === 'distribusi' ? 'Tanggal Distribusi' : 'Tanggal On-Time'}: ${dateModalProject.SPK}`
      );
    } else if (costModalProject) {
      onEditingActivityChange(
        `Edit Review Cost: ${costModalProject.SPK} (${costModalProject['Nama Project']})`
      );
    } else if (errorModalProject) {
      onEditingActivityChange(
        `Edit Review Error: ${errorModalProject.SPK} (${errorModalProject['Nama Project']})`
      );
    } else {
      onEditingActivityChange(null);
    }
  }, [
    editModalItem,
    editModalMonth,
    activeYear,
    feedbackModalProject,
    dateModalProject,
    dateModalMode,
    costModalProject,
    errorModalProject,
    onEditingActivityChange
  ]);

  useEffect(() => {
    return () => {
      onEditingActivityChange?.(null);
    };
  }, [onEditingActivityChange]);

  // Email Modal state
  const [showEmailModal, setShowEmailModal] = useState<boolean>(false);
  const [emailTo, setEmailTo] = useState<string>('gm.plant@cdr.co.id, coo.cdr@cdr.co.id');
  const [emailSubject, setEmailSubject] = useState<string>(() =>
    tr(
      'Laporan Rekapitulasi KPI Engineering Departemen CDR',
      'Engineering Department CDR KPI Recap Report',
      'CDR技術部 KPI集計レポート'
    )
  );
  const [emailBody, setEmailBody] = useState<string>(() =>
    tr(
      'Berikut dilampirkan rekapitulasi pencapaian KPI Engineering Department Plant CDR & BTG.',
      'Please find attached the Engineering Department KPI achievement recap for Plant CDR & BTG.',
      'Plant CDR & BTG 技術部門のKPI達成集計レポートをお送りいたします。'
    )
  );

  // Export Modal state
  const [showExportModal, setShowExportModal] = useState<boolean>(false);

  // Chart refs
  const perfChartRef = useRef<HTMLCanvasElement>(null);
  const quarterlyChartRef = useRef<HTMLCanvasElement>(null);
  const chartInstanceRef = useRef<ChartJS | null>(null);
  const qChartInstanceRef = useRef<ChartJS | null>(null);

  const [kpiPerfDim, setKpiPerfDim] = useState<'2D' | '3D'>('2D');
  const [matrixMobileMode, setMatrixMobileMode] = useState<'cards' | 'table'>('cards');
  const [expandedMatrixKpi, setExpandedMatrixKpi] = useState<number | null>(1);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [emailSentMessage, setEmailSentMessage] = useState<string | null>(null);

  const getProjectsForMonthYear = (
    monthFullName: string,
    year: string,
    options?: { includeCancelled?: boolean }
  ) => {
    return projects.filter((p) => {
      if (!options?.includeCancelled && p.Status === 'Batal') return false;
      const pMonth = String(p.Bulan || '').trim();
      const matchMonth =
        pMonth.toLowerCase().includes(monthFullName.toLowerCase()) ||
        monthFullName.toLowerCase().includes(pMonth.toLowerCase());
      if (!matchMonth) return false;

      const dateStr = p['Delivery Time'] || p['Target Design'] || p['Permintaan Drawing/Design'] || '';
      const spk = p.SPK || '';
      const hasYearInDate = /^\d{4}/.test(dateStr);
      const hasYearInSpk = /20\d{2}/.test(spk);
      if (hasYearInDate) return dateStr.startsWith(year);
      if (hasYearInSpk) return spk.includes(year);
      return year === '2026';
    });
  };

  const calculateRecapCategoryPercentage = (
    category: 'designQuality' | 'onTimeDesign' | 'distribusiDrawing' | 'costEfficiency' | 'designErrorRate',
    monthFullName: string,
    monthProjects: EngineeringProject[]
  ): number | null => {
    const activeProjects = monthProjects.filter((p) => p.Status !== 'Batal');
    if (activeProjects.length === 0) return null;
    const totalCount = activeProjects.length;

    if (category === 'designQuality') {
      let noFeedbackCount = 0;
      activeProjects.forEach((p) => {
        const fb = feedbackList.find(
          (f) => f.customer === p.Customer && f.projectName === p['Nama Project'] && f.month === monthFullName
        );
        const hasFeedback =
          fb && ((fb.fbProduksi && fb.fbProduksi.trim() !== '') || (fb.fbKastamer && fb.fbKastamer.trim() !== ''));
        if (!hasFeedback) {
          noFeedbackCount++;
        }
      });
      return Number(((noFeedbackCount / totalCount) * 100).toFixed(1));
    }

    if (category === 'onTimeDesign') {
      let onTimeCount = 0;
      activeProjects.forEach((p) => {
        const target = p['Target Design'];
        const actual = p['Tanggal Penyelesaian'] || p['Aktual Engineering'];
        if (target && actual) {
          if (new Date(actual) <= new Date(target)) onTimeCount++;
        } else if (p.Status === 'Selesai') {
          onTimeCount++;
        }
      });
      return Number(((onTimeCount / totalCount) * 100).toFixed(1));
    }

    if (category === 'distribusiDrawing') {
      let delayCount = 0;
      activeProjects.forEach((p) => {
        const target = p['Target Design'];
        const date2D = p['2D'];
        if (target && date2D) {
          if (new Date(date2D) > new Date(target)) delayCount++;
        } else if (target && !date2D) {
          if (new Date(target) < new Date()) delayCount++;
        }
      });
      return Number(((delayCount / totalCount) * 100).toFixed(1));
    }

    if (category === 'costEfficiency') {
      let totalBudget = 0;
      let totalExp = 0;
      activeProjects.forEach((p) => {
        const item = reviewCostList.find(
          (c) => c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === monthFullName
        );
        if (item) {
          totalBudget += item.anggaran;
          totalExp += item.pengeluaran.reduce((sum, e) => sum + e.amount, 0);
        }
      });
      return totalBudget > 0 ? Number(((totalExp / totalBudget) * 100).toFixed(1)) : null;
    }

    if (category === 'designErrorRate') {
      let totalQtyDrawing = 0;
      let totalErrors = 0;
      activeProjects.forEach((p) => {
        totalQtyDrawing += Number(p['Qty Drawing'] || 0);
        const item = reviewErrorList.find(
          (e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === monthFullName
        );
        if (item) {
          totalErrors += item.errors.length;
        }
      });
      return totalQtyDrawing > 0 ? Number(((totalErrors / totalQtyDrawing) * 100).toFixed(1)) : null;
    }

    return null;
  };

  // Sinkronisasi otomatis Nilai Aktual (A) seluruh KPI 1-9 dari hasil Input Rekapitulasi & Kepatuhan
  const { syncedKpiList, autoSyncedCells } = useMemo(() => {
    const categoryByKpiId: Record<
      number,
      'designQuality' | 'onTimeDesign' | 'distribusiDrawing' | 'costEfficiency' | 'designErrorRate'
    > = {
      1: 'designQuality',
      2: 'onTimeDesign',
      3: 'distribusiDrawing',
      4: 'costEfficiency',
      5: 'designErrorRate'
    };

    const autoSet = new Set<string>();
    const list = kpiList.map((item) => {
      const updatedMonths: Record<string, number | null> = { ...item.months };
      const category = categoryByKpiId[item.id];

      if (category) {
        MONTH_NAMES.forEach((mShort) => {
          const fullMonth = MONTH_FULL_NAMES[mShort];
          const mProjects = getProjectsForMonthYear(fullMonth, activeYear);
          const autoScore = calculateRecapCategoryPercentage(category, fullMonth, mProjects);
          if (autoScore !== null) {
            updatedMonths[mShort] = autoScore;
            autoSet.add(`${item.id}_${mShort}`);
          }
        });
      } else if (item.id === 6) {
        MONTH_NAMES.forEach((mShort) => {
          const score = compute5rMonthScore(safeComplianceWorkspace, activeYear, mShort);
          if (score !== null) {
            updatedMonths[mShort] = score;
            autoSet.add(`${item.id}_${mShort}`);
          }
        });
      } else if (item.id === 7) {
        MONTH_NAMES.forEach((mShort) => {
          const score = computeHseMonthScore(safeComplianceWorkspace, activeYear, mShort);
          if (score !== null) {
            updatedMonths[mShort] = score;
            autoSet.add(`${item.id}_${mShort}`);
          }
        });
      } else if (item.id === 8) {
        MONTH_NAMES.forEach((mShort) => {
          const score = computeTrainingMonthScore(safeComplianceWorkspace, activeYear, mShort);
          if (score !== null) {
            updatedMonths[mShort] = score;
            autoSet.add(`${item.id}_${mShort}`);
          }
        });
      } else if (item.id === 9) {
        MONTH_NAMES.forEach((mShort) => {
          const score = computeSopMonthScore(safeComplianceWorkspace, activeYear, mShort);
          if (score !== null) {
            updatedMonths[mShort] = score;
            autoSet.add(`${item.id}_${mShort}`);
          }
        });
      } else {
        return item;
      }

      return {
        ...item,
        months: updatedMonths
      };
    });

    return { syncedKpiList: list, autoSyncedCells: autoSet };
  }, [kpiList, projects, activeYear, feedbackList, reviewCostList, reviewErrorList, safeComplianceWorkspace]);

  const kpiPerf3DData = useMemo(() => {
    const targetMonths = getKpiMonthsForFilter(kpiPeriodFilter);
    const targetVals: number[] = [];
    const actualVals: number[] = [];

    if (selectedChartKpi === 'all') {
      targetMonths.forEach((m) => {
        let sumTarget = 0;
        let countTarget = 0;
        let sumActual = 0;
        let countActual = 0;

        syncedKpiList.forEach((item) => {
          sumTarget += Number(item.targetVal);
          countTarget++;
          const val = item.months[m];
          if (val !== null && val !== undefined && !isNaN(val)) {
            sumActual += Number(val);
            countActual++;
          }
        });

        targetVals.push(countTarget > 0 ? Number((sumTarget / countTarget).toFixed(1)) : 0);
        actualVals.push(countActual > 0 ? Number((sumActual / countActual).toFixed(1)) : 0);
      });
    } else {
      const kpiObj = syncedKpiList.find((k) => String(k.id) === selectedChartKpi);
      if (kpiObj) {
        targetMonths.forEach((m) => {
          targetVals.push(kpiObj.targetVal);
          const val = kpiObj.months[m];
          actualVals.push(val !== null && val !== undefined && !isNaN(val) ? Number(val) : 0);
        });
      }
    }

    return {
      labels: targetMonths.map((m) => formatMonth(MONTH_FULL_NAMES[m] || m)),
      series: [
        { name: tr('Target KPI', 'KPI Target', 'KPI目標'), data: targetVals, color: '#64748b' },
        { name: tr('Aktual Tercapai', 'Actual Achieved', '実績達成'), data: actualVals, color: '#10b981' }
      ]
    };
  }, [syncedKpiList, selectedChartKpi, kpiPeriodFilter, lang]);

  const isManager = userRole === 'Manager';
  const isSupervisor = userRole === 'Supervisor';
  const canAccessFullKpiCdr = isManager || isSupervisor;
  const canDelete = isManager;
  const isReadOnly = isReadOnlyRole(userRole);

  useEffect(() => {
    if (
      (activeTab === 'reviewCost' && !rolePermissions.reviewCost) ||
      (activeTab === 'audit' && !rolePermissions.auditLog)
    ) {
      setActiveTab('dashboard');
    }
    if (designCategory === 'costEfficiency' && !rolePermissions.reviewCost) {
      setDesignCategory('designQuality');
    }
  }, [activeTab, designCategory, rolePermissions.reviewCost, rolePermissions.auditLog]);

  const pendingApprovals = useMemo(
    () => approvalRequests.filter((r) => r.status === 'pending'),
    [approvalRequests]
  );
  const reviewedApprovals = useMemo(
    () => approvalRequests.filter((r) => r.status !== 'pending'),
    [approvalRequests]
  );
  const pendingCount = pendingApprovals.length;

  // Normalize numeric KPI value (handles number, numeric string from Firestore/JSON, and treats empty/NaN as null)
  const parseKpiNumericValue = (raw: unknown): number | null => {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    const cleaned = String(raw).trim().replace(/%/g, '').replace(',', '.');
    if (cleaned === '' || cleaned === '-') return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  };

  // Evaluate single KPI status (konsisten MERAH untuk semua KPI yang tidak mencapai target)
  const evaluateKPI = (item: KPIItem, rawVal: number | string | null | undefined) => {
    const val = parseKpiNumericValue(rawVal);
    if (val === null) {
      return { achieved: false, label: tr('Belum Diisi', 'Not Filled', '未入力'), color: 'bg-slate-100 text-slate-600' };
    }
    const targetVal = Number(item.targetVal);
    const achievedObj = { achieved: true, label: tr('Tercapai', 'Achieved', '達成'), color: 'bg-emerald-100 text-emerald-800 border border-emerald-200' };
    const missedObj = { achieved: false, label: tr('Tidak Tercapai', 'Not Achieved', '未達成'), color: 'bg-rose-100 text-rose-700 border border-rose-200' };

    switch (item.ruleType) {
      case 'gte':
        return val >= targetVal ? achievedObj : missedObj;
      case 'lte':
        return val <= targetVal ? achievedObj : missedObj;
      case 'eq_100_percent':
        return val >= 100 ? achievedObj : missedObj;
      case 'eq_zero_accident':
        return val === 0 ? achievedObj : missedObj;
      default:
        return val >= targetVal ? achievedObj : missedObj;
    }
  };

  // KPI Dashboard Stats
  const kpiStats = useMemo(() => {
    let weightedScore = 0;
    let countWithData = 0;

    syncedKpiList.forEach((item) => {
      let sum = 0;
      let count = 0;
      MONTH_NAMES.forEach((m) => {
        const val = item.months[m];
        if (val !== null && val !== undefined && !isNaN(val)) {
          sum += Number(val);
          count++;
        }
      });
      if (count > 0) {
        const avg = sum / count;
        const ev = evaluateKPI(item, avg);
        weightedScore += (ev.achieved ? 1.0 : 0.65) * item.bobot * 100;
        countWithData++;
      }
    });

    const averageScore = countWithData > 0 ? Math.round(weightedScore) : 0;
    return {
      averageScore,
      health: averageScore >= 90 ? tr('Optimal & Prima', 'Optimal & Prime', '最適・優良') : averageScore >= 75 ? tr('Dalam Pemantauan', 'Under Monitoring', '監視中') : tr('Perlu Intervensi', 'Needs Intervention', '要改善')
    };
  }, [syncedKpiList, lang]);

  // Main Performance Chart setup (Synchronized with kpiPeriodFilter)
  useEffect(() => {
    if (activeTab !== 'dashboard' || !perfChartRef.current) return;

    const targetMonths = getKpiMonthsForFilter(kpiPeriodFilter);
    let targetVals: number[] = [];
    let actualVals: number[] = [];

    if (selectedChartKpi === 'all') {
      targetMonths.forEach((m) => {
        let sumTarget = 0;
        let countTarget = 0;
        let sumActual = 0;
        let countActual = 0;

        syncedKpiList.forEach((item) => {
          sumTarget += Number(item.targetVal);
          countTarget++;
          const val = item.months[m];
          if (val !== null && val !== undefined && !isNaN(val)) {
            sumActual += Number(val);
            countActual++;
          }
        });

        targetVals.push(countTarget > 0 ? Number((sumTarget / countTarget).toFixed(1)) : 0);
        actualVals.push(countActual > 0 ? Number((sumActual / countActual).toFixed(1)) : 0);
      });
    } else {
      const kpiObj = syncedKpiList.find((k) => String(k.id) === selectedChartKpi);
      if (kpiObj) {
        targetMonths.forEach((m) => {
          targetVals.push(kpiObj.targetVal);
          const val = kpiObj.months[m];
          actualVals.push(val !== null && val !== undefined && !isNaN(val) ? Number(val) : 0);
        });
      }
    }

    if (chartInstanceRef.current) chartInstanceRef.current.destroy();

    chartInstanceRef.current = new ChartJS(perfChartRef.current, {
      type: 'bar',
      data: {
        labels: targetMonths.map((m) => `${formatMonth(MONTH_FULL_NAMES[m] || m)}`),
        datasets: [
          {
            type: 'bar',
            label: tr('Target KPI', 'KPI Target', 'KPI目標'),
            data: targetVals,
            backgroundColor: 'rgba(99, 102, 241, 0.25)',
            borderColor: 'rgba(99, 102, 241, 0.7)',
            borderWidth: 1,
            borderRadius: 8,
            order: 2
          },
          {
            type: 'bar',
            label: tr('Aktual Tercapai (Bar)', 'Actual Achieved (Bar)', '実績達成（棒）'),
            data: actualVals,
            backgroundColor: 'rgba(16, 185, 129, 0.88)',
            borderRadius: 8,
            order: 2
          },
          {
            type: 'line',
            label: tr('Tren Aktual (Line)', 'Actual Trend (Line)', '実績推移（線）'),
            data: actualVals,
            borderColor: '#06b6d4',
            backgroundColor: '#06b6d4',
            borderWidth: 3,
            tension: 0.35,
            order: 1
          }
        ]
      },
      plugins: [chartValueLabelsPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 25, right: 16, left: 10, bottom: 5 } },
        scales: {
          y: { beginAtZero: true, grace: '20%' }
        }
      }
    });

    return () => {
      if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    };
  }, [activeTab, selectedChartKpi, kpiPeriodFilter, syncedKpiList, lang]);

  // Quarterly Chart setup
  useEffect(() => {
    if (activeTab !== 'quarterly' || !quarterlyChartRef.current) return;

    const calcQ = (months: readonly string[]) => {
      let sum = 0;
      let count = 0;
      months.forEach((m) => {
        syncedKpiList.forEach((item) => {
          const val = item.months[m];
          if (val !== null && val !== undefined && !isNaN(val)) {
            sum += Number(val);
            count++;
          }
        });
      });
      return count > 0 ? Math.round(sum / count) : 0;
    };

    const q1 = calcQ(['Jan', 'Feb', 'Mar']);
    const q2 = calcQ(['Apr', 'Mei', 'Jun']);
    const q3 = calcQ(['Jul', 'Aug', 'Sep']);
    const q4 = calcQ(['Okt', 'Nop', 'Des']);

    if (qChartInstanceRef.current) qChartInstanceRef.current.destroy();

    qChartInstanceRef.current = new ChartJS(quarterlyChartRef.current, {
      type: 'bar',
      data: {
        labels: [
          tr('Q1 (Jan-Mar)', 'Q1 (Jan-Mar)', 'Q1 (1-3月)'),
          tr('Q2 (Apr-Jun)', 'Q2 (Apr-Jun)', 'Q2 (4-6月)'),
          tr('Q3 (Jul-Sep)', 'Q3 (Jul-Sep)', 'Q3 (7-9月)'),
          tr('Q4 (Okt-Des)', 'Q4 (Oct-Dec)', 'Q4 (10-12月)')
        ],
        datasets: [{
          label: tr('Pencapaian Kuartal', 'Quarterly Achievement', '四半期達成率'),
          data: [q1, q2, q3, q4],
          backgroundColor: ['#06b6d4', '#10b981', '#f59e0b', '#8b5cf6'],
          borderRadius: 10,
          isPercentage: true
        } as any]
      },
      plugins: [chartValueLabelsPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 25, right: 16, left: 10, bottom: 5 } },
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, max: 115 } }
      }
    });

    return () => {
      if (qChartInstanceRef.current) qChartInstanceRef.current.destroy();
    };
  }, [activeTab, syncedKpiList, lang]);

  // Filter projects relevant to active category & month for recap (excluding Batal)
  const recapProjects = useMemo(() => {
    return getProjectsForMonthYear(designMonth, activeYear);
  }, [projects, designMonth, activeYear]);

  const cancelledDesignProjectsCount = useMemo(() => {
    return getProjectsForMonthYear(designMonth, activeYear, { includeCancelled: true }).filter(
      (p) => p.Status === 'Batal'
    ).length;
  }, [projects, designMonth, activeYear]);

  // Filter projects for Review Cost (excluding Batal)
  const costProjects = useMemo(() => {
    return getProjectsForMonthYear(costMonth, activeYear);
  }, [projects, costMonth, activeYear]);

  // Filter projects for Review Error (excluding Batal)
  const errorProjects = useMemo(() => {
    return getProjectsForMonthYear(errorMonth, activeYear);
  }, [projects, errorMonth, activeYear]);

  // Active KPI item for Recharts Trends analysis
  const activeTrendKpi = useMemo(() => {
    return syncedKpiList.find((k) => k.id === trendKpiId) || syncedKpiList[0] || null;
  }, [syncedKpiList, trendKpiId]);

  // Monthly data points for Recharts visualization (adapted to kpiPeriodFilter)
  const trendData = useMemo(() => {
    if (!activeTrendKpi) return [];

    let prevVal: number | null = null;
    const activeMonths = getKpiMonthsForFilter(kpiPeriodFilter);
    return activeMonths.map((m) => {
      const val = activeTrendKpi.months[m];
      const numVal = (val !== null && val !== undefined && !isNaN(val)) ? Number(val) : null;
      const targetVal = Number(activeTrendKpi.targetVal);
      const variance = numVal !== null ? Number((numVal - targetVal).toFixed(2)) : null;
      const momChange = (numVal !== null && prevVal !== null) ? Number((numVal - prevVal).toFixed(2)) : null;
      if (numVal !== null) prevVal = numVal;

      const evalResult = evaluateKPI(activeTrendKpi, numVal);

      return {
        month: formatMonth(m),
        monthKey: m,
        monthFull: formatMonth(MONTH_FULL_NAMES[m] || m),
        actual: numVal,
        target: targetVal,
        variance,
        momChange,
        achieved: evalResult.achieved,
        unit: activeTrendKpi.unit
      };
    });
  }, [activeTrendKpi, kpiPeriodFilter, lang]);

  // KPI Executive summary data for Manager AI Insights
  const kpiSummary = useMemo(() => {
    const activeMonths = getKpiMonthsForFilter(kpiPeriodFilter);
    const kpiStatusList = syncedKpiList.map((item) => {
      const values = activeMonths.map((m) => item.months[m]).filter((v) => v !== null && v !== undefined && !isNaN(v as any)) as number[];
      const avg = values.length > 0 ? Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)) : null;
      const evalRes = evaluateKPI(item, avg);
      return {
        no: item.no,
        kpi: item.objective,
        bobot: `${(item.bobot * 100).toFixed(0)}%`,
        target: item.target,
        actualAvg: avg !== null ? `${avg} ${item.unit}` : '-',
        status: evalRes.label,
        achieved: evalRes.achieved
      };
    });

    const achievedCount = kpiStatusList.filter((k) => k.achieved).length;

    return {
      activeYear,
      period: kpiPeriodFilter === 'ALL' ? tr('Setahun Penuh (Jan - Des)', 'Full Year (Jan - Dec)', '通年（1月〜12月）') : kpiPeriodFilter,
      healthStatus: kpiStats.health,
      targetAchievedCount: tr(`${achievedCount} dari ${syncedKpiList.length} parameter KPI`, `${achievedCount} of ${syncedKpiList.length} KPI parameters`, `${syncedKpiList.length}項目中 ${achievedCount}件達成`),
      totalWeightScore: `${kpiStats.averageScore}%`,
      kpiDetails: kpiStatusList
    };
  }, [syncedKpiList, kpiPeriodFilter, activeYear, kpiStats, lang]);

  // Statistical summary of monthly fluctuations
  const trendStats = useMemo(() => {
    if (!activeTrendKpi || trendData.length === 0) {
      return { min: 0, max: 0, avg: 0, spread: 0, count: 0, latestMoM: 0, minMonth: '-', maxMonth: '-' };
    }

    const validPoints = trendData.filter((d) => d.actual !== null) as Array<{ month: string; actual: number }>;
    if (validPoints.length === 0) {
      return { min: 0, max: 0, avg: 0, spread: 0, count: 0, latestMoM: 0, minMonth: '-', maxMonth: '-' };
    }

    let min = validPoints[0].actual;
    let max = validPoints[0].actual;
    let minMonth = validPoints[0].month;
    let maxMonth = validPoints[0].month;
    let sum = 0;

    validPoints.forEach((p) => {
      sum += p.actual;
      if (p.actual < min) { min = p.actual; minMonth = p.month; }
      if (p.actual > max) { max = p.actual; maxMonth = p.month; }
    });

    const avg = Number((sum / validPoints.length).toFixed(1));
    const spread = Number((max - min).toFixed(1));
    
    let latestMoM: number | null = null;
    for (let i = trendData.length - 1; i >= 0; i--) {
      if (trendData[i].momChange !== null) {
        latestMoM = trendData[i].momChange;
        break;
      }
    }

    return {
      min,
      max,
      avg,
      spread,
      count: validPoints.length,
      latestMoM: latestMoM ?? 0,
      minMonth,
      maxMonth
    };
  }, [activeTrendKpi, trendData]);

  // Calculate live formula score for Design Recap categories (1-5)
  const calculatedCategoryScore = useMemo(() => {
    if (isComplianceCategory) return 0;
    const score = calculateRecapCategoryPercentage(designCategory, designMonth, recapProjects);
    return score !== null ? score : 0;
  }, [designCategory, isComplianceCategory, designMonth, recapProjects, feedbackList, reviewCostList, reviewErrorList]);

  // Export Matrix to PDF (Sesuai Tampilan Matriks Resmi)
  const handleExportMatrixPDF = () => {
    try {
      const isEnPdf = lang !== 'id';
      const enMonthAbbr: Record<string, string> = { Mei: 'May', Agu: 'Aug', Agt: 'Aug', Okt: 'Oct', Nop: 'Nov', Des: 'Dec' };
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = 297;
      const pageHeight = 210;
      const marginX = 8;

      const formatPdfTarget = (txt: string, compact = false) => {
        const normalized = String(txt || '')
          .replace(/≥/g, '>=')
          .replace(/≤/g, '<=');
        if (compact) {
          return normalized.replace('0 Accident', '0\nAccident');
        }
        return normalized;
      };

      const fmtActualPdf = (val: number | null | undefined, unit: string) => {
        if (val === null || val === undefined) return '-';
        return unit === '%' ? `${val}%` : String(val);
      };

      // Top Header Banner
      doc.setFillColor(4, 120, 87);
      doc.rect(marginX, 7, pageWidth - marginX * 2, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(
        isEnPdf
          ? `KPI - ENGINEERING DEPARTMENT (Official Matrix ${activeYear})`
          : `KPI - ENGINEERING DEPARTMENT (Matriks Resmi ${activeYear})`,
        marginX,
        13.5
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        isEnPdf
          ? `PT. Kurnia Mustika Indah Lestari - Plant CDR & BTG - Printed: ${new Date().toLocaleDateString('en-US')}`
          : `PT. Kurnia Mustika Indah Lestari • Plant CDR & BTG • Dicetak: ${new Date().toLocaleDateString('id-ID')}`,
        marginX,
        17.8
      );

      // Header Right Badge (Auto-Sync Info)
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(191, 219, 254);
      doc.setLineWidth(0.25);
      doc.roundedRect(pageWidth - marginX - 58, 9.8, 58, 6.2, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(29, 78, 216);
      doc.text(
        isEnPdf ? 'Auto-Sync % Recap Input (KPI 1-9)' : 'Auto-Sync Input Rekapitulasi (KPI 1-9)',
        pageWidth - marginX - 29,
        13.8,
        { align: 'center' }
      );

      // Track which colSpan=5 row belongs to KPI 1-9 for drawing the "Auto % Input Rekapitulasi" badge
      const autoBadgeRows = new Set<number>();
      const bodyRows: any[] = [];

      syncedKpiList.forEach((item) => {
        const targetLabel = formatPdfTarget(item.target, false);
        const targetMonthLabel = formatPdfTarget(item.target, true);

        // Row 1: Target (T)
        bodyRows.push([
          {
            content: item.no,
            rowSpan: 2,
            styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', textColor: [30, 41, 59] }
          },
          {
            content: item.objective,
            styles: { halign: 'left', valign: 'middle', fontStyle: 'bold', textColor: [15, 23, 42] }
          },
          {
            content: item.kpi,
            styles: { halign: 'left', valign: 'middle', textColor: [71, 85, 105] }
          },
          {
            content: `${Math.round(item.bobot * 100)}%`,
            styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', textColor: [51, 65, 85] }
          },
          {
            content: item.id === 7 ? (isEnPdf ? 'Count' : 'Angka') : item.unit,
            styles: { halign: 'center', valign: 'middle', textColor: [51, 65, 85] }
          },
          {
            content: targetLabel,
            styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', textColor: [15, 23, 42] }
          },
          {
            content: 'T',
            styles: {
              halign: 'center',
              valign: 'middle',
              fontStyle: 'bold',
              fillColor: [236, 253, 245],
              textColor: [6, 95, 70]
            }
          },
          ...MONTH_NAMES.map(() => ({
            content: targetMonthLabel,
            styles: { halign: 'center', valign: 'middle', textColor: [51, 65, 85], fontSize: 5.7 }
          })),
          {
            content: item.keterangan || '-',
            rowSpan: 2,
            styles: { halign: 'left', valign: 'middle', textColor: [71, 85, 105], fontSize: 6 }
          }
        ]);

        // Row 2: Actual (A)
        const actualRowIndex = bodyRows.length;
        if (item.id >= 1 && item.id <= 9) {
          autoBadgeRows.add(actualRowIndex);
        }

        bodyRows.push([
          {
            content: isEnPdf ? 'Actual Department Achievement' : 'Pencapaian Aktual Departemen',
            colSpan: 5,
            styles: {
              halign: 'left',
              valign: 'middle',
              fontStyle: 'italic',
              textColor: [148, 163, 184],
              fontSize: 5.8
            }
          },
          {
            content: 'A',
            styles: {
              halign: 'center',
              valign: 'middle',
              fontStyle: 'bold',
              fillColor: [239, 246, 255],
              textColor: [30, 64, 175]
            }
          },
          ...MONTH_NAMES.map((m) => {
            const rawVal = item.months[m];
            const numVal = parseKpiNumericValue(rawVal);
            const isAuto = autoSyncedCells.has(`${item.id}_${m}`);
            const evalRes = evaluateKPI(item, rawVal);
            const hasVal = numVal !== null;
            const displayVal = hasVal ? fmtActualPdf(numVal, item.unit) : '-';

            let textColor: [number, number, number] = [148, 163, 184];
            let fillColor: [number, number, number] = [255, 255, 255];
            let fontStyle: 'normal' | 'bold' = 'normal';

            if (hasVal) {
              fontStyle = 'bold';
              if (evalRes.achieved) {
                textColor = [4, 120, 87];
                fillColor = isAuto ? [236, 253, 245] : [255, 255, 255];
              } else {
                textColor = [185, 28, 28];
                fillColor = [254, 226, 226];
              }
            }

            return {
              content: displayVal,
              styles: {
                halign: 'center',
                valign: 'middle',
                fontStyle,
                textColor,
                fillColor,
                fontSize: 6.2
              }
            };
          })
        ]);
      });

      autoTable(doc, {
        startY: 20.5,
        head: [
          [
            { content: 'No', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: 'Quality Objective', rowSpan: 2, styles: { halign: 'left', valign: 'middle' } },
            { content: 'KPI', rowSpan: 2, styles: { halign: 'left', valign: 'middle' } },
            { content: isEnPdf ? 'Weight' : 'Bobot', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: 'Unit', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: 'Target', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: 'T/A', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: String(activeYear), colSpan: 12, styles: { halign: 'center', valign: 'middle' } },
            { content: isEnPdf ? 'Notes' : 'Keterangan', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } }
          ],
          MONTH_NAMES.map((m) => ({
            content: isEnPdf ? (enMonthAbbr[m] || m) : m,
            styles: { halign: 'center', valign: 'middle', fillColor: [6, 95, 70] }
          }))
        ],
        body: bodyRows,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          cellPadding: { top: 1.7, right: 1.4, bottom: 1.7, left: 1.4 },
          overflow: 'linebreak'
        },
        headStyles: {
          fillColor: [4, 120, 87],
          textColor: [255, 255, 255],
          fontSize: 7,
          fontStyle: 'bold',
          lineColor: [6, 78, 59],
          lineWidth: 0.2,
          cellPadding: { top: 2.0, right: 1.2, bottom: 2.0, left: 1.2 }
        },
        bodyStyles: {
          fontSize: 6.4,
          minCellHeight: 7.2
        },
        columnStyles: {
          0: { cellWidth: 7 },
          1: { cellWidth: 34 },
          2: { cellWidth: 47 },
          3: { cellWidth: 10 },
          4: { cellWidth: 10 },
          5: { cellWidth: 18 },
          6: { cellWidth: 8 },
          7: { cellWidth: 10 },
          8: { cellWidth: 10 },
          9: { cellWidth: 10 },
          10: { cellWidth: 10 },
          11: { cellWidth: 10 },
          12: { cellWidth: 10 },
          13: { cellWidth: 10 },
          14: { cellWidth: 10 },
          15: { cellWidth: 10 },
          16: { cellWidth: 10 },
          17: { cellWidth: 10 },
          18: { cellWidth: 10 },
          19: { cellWidth: 27 }
        },
        margin: { left: marginX, right: marginX, bottom: 10 },
        didDrawCell: (data) => {
          if (
            data.section === 'body' &&
            data.column.index === 1 &&
            autoBadgeRows.has(data.row.index)
          ) {
            const badgeW = 31;
            const badgeH = 4.0;
            const badgeX = data.cell.x + data.cell.width - badgeW - 1.5;
            const badgeY = data.cell.y + (data.cell.height - badgeH) / 2;

            doc.setFillColor(239, 246, 255);
            doc.setDrawColor(191, 219, 254);
            doc.setLineWidth(0.2);
            doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 0.9, 0.9, 'FD');

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.1);
            doc.setTextColor(29, 78, 216);
            doc.text(
              isEnPdf ? 'Auto % Recap Input' : 'Auto % Input Rekapitulasi',
              badgeX + badgeW / 2,
              badgeY + 2.75,
              { align: 'center' }
            );
          }
        },
        didDrawPage: () => {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.5);
          doc.setTextColor(100, 116, 139);
          doc.text(
            isEnPdf
              ? `Official Engineering KPI Matrix Document - PT. Kurnia Mustika Indah Lestari - Year ${activeYear}`
              : `Dokumen Matriks Resmi KPI Engineering • PT. Kurnia Mustika Indah Lestari • Tahun ${activeYear}`,
            marginX,
            pageHeight - 4.5
          );
          doc.text(
            `Engineering Manager: Andry Setyawan`,
            pageWidth - marginX,
            pageHeight - 4.5,
            { align: 'right' }
          );
        }
      });

      doc.save(
        isEnPdf
          ? `Official_KPI_Engineering_Matrix_${activeYear}.pdf`
          : `Matriks_Resmi_KPI_Engineering_${activeYear}.pdf`
      );
      setShowExportModal(false);
    } catch (err) {
      console.error(err);
    }
  };

  // Export Matrix to Excel
  const handleExportMatrixExcel = () => {
    const aoa: any[][] = [
      ['No', 'Quality Objective', 'KPI', 'Bobot', 'Unit', 'Target', 'T/A', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nop', 'Des', 'Keterangan']
    ];

    syncedKpiList.forEach((item) => {
      aoa.push([
        item.no,
        item.objective,
        item.kpi,
        `${item.bobot * 100}%`,
        item.unit,
        item.target,
        'T',
        item.target, item.target, item.target, item.target, item.target, item.target, item.target, item.target, item.target, item.target, item.target, item.target,
        item.keterangan || ''
      ]);
      aoa.push([
        '', '', '', '', '', '', 'A',
        item.months.Jan, item.months.Feb, item.months.Mar, item.months.Apr, item.months.Mei, item.months.Jun,
        item.months.Jul, item.months.Aug, item.months.Sep, item.months.Okt, item.months.Nop, item.months.Des,
        ''
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `KPI_${activeYear}`);
    XLSX.writeFile(wb, `KPI_Engineering_Matrix_${activeYear}.xlsx`);
    setShowExportModal(false);
  };

  // Export Design Recap PDF
  const handleExportDesignRecapPDF = () => {
    try {
      const isEnPdf = lang !== 'id';
      const enFullMonth: Record<string, string> = {
        Januari: 'January', Februari: 'February', Maret: 'March', April: 'April',
        Mei: 'May', Juni: 'June', Juli: 'July', Agustus: 'August',
        September: 'September', Oktober: 'October', November: 'November', Desember: 'December'
      };
      const pdfMonth = isEnPdf ? (enFullMonth[designMonth] || designMonth) : designMonth;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(
        isEnPdf
          ? `DESIGN KPI RECAP REPORT - ${designCategory.toUpperCase()} (${pdfMonth} ${activeYear})`
          : `LAPORAN REKAPITULASI KPI DESIGN - ${designCategory.toUpperCase()} (${pdfMonth} ${activeYear})`,
        14,
        12
      );

      let head: string[][] = [];
      let body: (string | number)[][] = [];

      if (designCategory === 'designQuality') {
        head = [
          isEnPdf
            ? ['No', 'Customer', 'Project Name', 'Production Team Feedback', 'Customer Team Feedback', 'Approve']
            : ['No', 'Customer', 'Nama Project', 'FeedBack dr Team Produksi', 'FeedBack dr Team Kastamer', 'Approve']
        ];
        body = recapProjects.map((p, i) => {
          const fb = feedbackList.find((f) => f.customer === p.Customer && f.projectName === p['Nama Project'] && f.month === designMonth);
          const hasFb = fb && ((fb.fbProduksi && fb.fbProduksi.trim() !== '') || (fb.fbKastamer && fb.fbKastamer.trim() !== ''));
          return [
            i + 1,
            p.Customer,
            p['Nama Project'],
            fb?.fbProduksi || '-',
            fb?.fbKastamer || '-',
            !hasFb ? (isEnPdf ? 'Approved' : 'Approve') : (isEnPdf ? 'Revision' : 'Revisi')
          ];
        });
      } else if (designCategory === 'onTimeDesign') {
        head = [
          isEnPdf
            ? ['No', 'Customer', 'Project Name', 'Target Drawing/Design', 'Completion Date', 'On Time', 'Delay']
            : ['No', 'Customer', 'Nama Project', 'Target Drawing/Design', 'Tanggal Penyelesaian', 'On Time', 'Delay']
        ];
        body = recapProjects.map((p, i) => {
          const target = p['Target Design'] || '-';
          const actual = p['Tanggal Penyelesaian'] || p['Aktual Engineering'] || '-';
          const isOnTime = (actual !== '-' && target !== '-' && new Date(actual) <= new Date(target)) || (actual === '-' && p.Status === 'Selesai');
          const isDelay = (actual !== '-' && target !== '-' && new Date(actual) > new Date(target)) || (actual === '-' && target !== '-' && new Date(target) < new Date());
          return [
            i + 1,
            p.Customer,
            p['Nama Project'],
            target,
            actual,
            isOnTime ? 'On Time' : '-',
            isDelay ? 'Delay' : '-'
          ];
        });
      } else if (designCategory === 'distribusiDrawing') {
        head = [
          isEnPdf
            ? ['No', 'Customer', 'Project Name', 'Target Drawing/Design', '2D Completion Date', 'On Time', 'Delay']
            : ['No', 'Customer', 'Nama Project', 'Target Drawing/Design', 'Tanggal Penyelesaian 2D', 'On Time', 'Delay']
        ];
        body = recapProjects.map((p, i) => {
          const target = p['Target Design'] || '-';
          const date2D = p['2D'] || '-';
          const isOnTime = (date2D !== '-' && target !== '-' && new Date(date2D) <= new Date(target));
          const isDelay = (date2D !== '-' && target !== '-' && new Date(date2D) > new Date(target)) || (date2D === '-' && target !== '-' && new Date(target) < new Date());
          return [
            i + 1,
            p.Customer,
            p['Nama Project'],
            target,
            date2D,
            isOnTime ? 'On Time' : '-',
            isDelay ? 'Delay' : '-'
          ];
        });
      } else if (designCategory === 'costEfficiency') {
        head = [
          isEnPdf
            ? ['No', 'Customer', 'Project Name', 'Design Budget', 'Design Expense', 'Efficiency (%)']
            : ['No', 'Customer', 'Nama Project', 'Anggaran Design', 'Pengeluaran Design', 'Efisiensi (%)']
        ];
        body = recapProjects.map((p, i) => {
          const item = reviewCostList.find((c) => c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === designMonth);
          const anggaran = item?.anggaran || 0;
          const totalExp = item ? item.pengeluaran.reduce((sum, e) => sum + e.amount, 0) : 0;
          const eff = anggaran > 0 ? `${((totalExp / anggaran) * 100).toFixed(1)}%` : '-';
          return [
            i + 1,
            p.Customer,
            p['Nama Project'],
            `Rp ${anggaran.toLocaleString('id-ID')}`,
            `Rp ${totalExp.toLocaleString('id-ID')}`,
            eff
          ];
        });
      } else if (designCategory === 'designErrorRate') {
        head = [
          isEnPdf
            ? ['No', 'Customer', 'Project Name', 'Total Drawings', 'Drawing/Design Revisions', 'Error Rate (%)']
            : ['No', 'Customer', 'Nama Project', 'Total Drawing', 'Revisi Drawing/Design', 'Efisiensi (%)']
        ];
        body = recapProjects.map((p, i) => {
          const item = reviewErrorList.find((e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === designMonth);
          const totalDrawing = Number(p['Qty Drawing'] || 0);
          const errorCount = item ? item.errors.length : 0;
          const eff = totalDrawing > 0 ? `${((errorCount / totalDrawing) * 100).toFixed(1)}%` : '0.0%';
          return [
            i + 1,
            p.Customer,
            p['Nama Project'],
            totalDrawing,
            errorCount,
            eff
          ];
        });
      } else {
        head = [
          isEnPdf
            ? ['No', 'Customer', 'Project Name', 'Qty', 'Target Design', 'Finish', 'Status']
            : ['No', 'Customer', 'Nama Project', 'Qty', 'Target Design', 'Selesai', 'Status']
        ];
        body = recapProjects.map((p, i) => [
          i + 1,
          p.Customer,
          p['Nama Project'],
          p['Qty Drawing'],
          p['Target Design'] || '-',
          p['Tanggal Penyelesaian'] || p['Aktual Engineering'] || '-',
          p.Status
        ]);
      }

      autoTable(doc, {
        startY: 20,
        head: head,
        body: body,
        theme: 'grid',
        headStyles: { fillColor: [4, 120, 87], textColor: [255, 255, 255], fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8 },
        margin: { left: 14, right: 14 }
      });

      doc.save(
        isEnPdf
          ? `Design_KPI_Recap_${designCategory}_${pdfMonth}_${activeYear}.pdf`
          : `Rekap_${designCategory}_${designMonth}_${activeYear}.pdf`
      );
    } catch (err) {
      console.error(err);
    }
  };

  // Export Review Cost PDF
  const handleExportReviewCostPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(
        tr(
          `LAPORAN REVIEW COST ENGINEERING (${formatMonth(costMonth)} ${activeYear})`,
          `ENGINEERING COST REVIEW REPORT (${formatMonth(costMonth)} ${activeYear})`,
          `設計コスト評価レポート (${formatMonth(costMonth)} ${activeYear})`
        ),
        14,
        14
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `PT. Kurnia Mustika Indah Lestari • ${tr('Dicetak', 'Printed', '印刷')}: ${new Date().toLocaleDateString('id-ID')} • Total Proyek: ${costProjects.length}`,
        14,
        20
      );

      let totalBudget = 0;
      let totalExpense = 0;

      const body = costProjects.map((p, idx) => {
        const entry = reviewCostList.find(
          (c) => c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === costMonth
        );
        const anggaran = entry?.anggaran || 0;
        const pengeluaran = entry?.pengeluaran || [];
        const totalExp = pengeluaran.reduce((s, x) => s + x.amount, 0);
        totalBudget += anggaran;
        totalExpense += totalExp;
        const ratio = anggaran > 0 ? `${((totalExp / anggaran) * 100).toFixed(1)}%` : '-';
        const details =
          pengeluaran.length > 0
            ? pengeluaran.map((x) => `${x.desc}: Rp ${x.amount.toLocaleString('id-ID')}`).join(' | ')
            : '-';
        return [
          idx + 1,
          p.SPK || '-',
          p.Customer || '-',
          p['Nama Project'] || '-',
          `Rp ${anggaran.toLocaleString('id-ID')}`,
          `Rp ${totalExp.toLocaleString('id-ID')}`,
          ratio,
          details
        ];
      });

      autoTable(doc, {
        startY: 25,
        head: [['No', 'SPK', 'Customer', 'Nama Project', 'Anggaran Design', 'Total Pengeluaran', 'Rasio %', 'Rincian Pengeluaran']],
        body:
          body.length > 0
            ? [
                ...body,
                [
                  '',
                  '',
                  '',
                  'TOTAL',
                  `Rp ${totalBudget.toLocaleString('id-ID')}`,
                  `Rp ${totalExpense.toLocaleString('id-ID')}`,
                  totalBudget > 0 ? `${((totalExpense / totalBudget) * 100).toFixed(1)}%` : '-',
                  ''
                ]
              ]
            : [['-', '-', '-', tr('Tidak ada data proyek pada bulan ini.', 'No projects for this month.', '該当月の案件なし'), '-', '-', '-', '-']],
        theme: 'grid',
        headStyles: { fillColor: [202, 138, 4], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 }
      });

      doc.save(`Review_Cost_Engineering_${costMonth}_${activeYear}.pdf`);
    } catch (err) {
      console.error(err);
    }
  };

  // Export Review Error PDF
  const handleExportReviewErrorPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(
        tr(
          `LAPORAN REVIEW DRAWING & DESIGN ERROR (${formatMonth(errorMonth)} ${activeYear})`,
          `DRAWING & DESIGN ERROR REVIEW REPORT (${formatMonth(errorMonth)} ${activeYear})`,
          `図面・設計エラー評価レポート (${formatMonth(errorMonth)} ${activeYear})`
        ),
        14,
        14
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `PT. Kurnia Mustika Indah Lestari • ${tr('Dicetak', 'Printed', '印刷')}: ${new Date().toLocaleDateString('id-ID')} • Total Proyek: ${errorProjects.length}`,
        14,
        20
      );

      let totalDrawings = 0;
      let totalErrors = 0;

      const body = errorProjects.map((p, idx) => {
        const entry = reviewErrorList.find(
          (e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth
        );
        const errors = entry?.errors || [];
        const qty = Number(p['Qty Drawing'] || 0);
        totalDrawings += qty;
        totalErrors += errors.length;
        const errRate = qty > 0 ? `${((errors.length / qty) * 100).toFixed(1)}%` : '0.0%';
        const details =
          errors.length > 0
            ? errors.map((e, i) => `${i + 1}. ${e.partName}: ${e.feedback}`).join(' | ')
            : 'Zero Error';
        return [
          idx + 1,
          p.SPK || '-',
          p.Customer || '-',
          p['Nama Project'] || '-',
          qty,
          errors.length,
          errRate,
          details
        ];
      });

      autoTable(doc, {
        startY: 25,
        head: [['No', 'SPK', 'Customer', 'Nama Project', 'Qty Drawing', 'Jml Error', 'Error Rate', 'Detail Part & Temuan Error']],
        body:
          body.length > 0
            ? [
                ...body,
                [
                  '',
                  '',
                  '',
                  'TOTAL',
                  totalDrawings,
                  totalErrors,
                  totalDrawings > 0 ? `${((totalErrors / totalDrawings) * 100).toFixed(1)}%` : '0.0%',
                  ''
                ]
              ]
            : [['-', '-', '-', tr('Tidak ada data proyek pada bulan ini.', 'No projects for this month.', '該当月の案件なし'), '-', '-', '-', '-']],
        theme: 'grid',
        headStyles: { fillColor: [220, 38, 38], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 }
      });

      doc.save(`Review_Drawing_Error_${errorMonth}_${activeYear}.pdf`);
    } catch (err) {
      console.error(err);
    }
  };

  // Export Quarterly Q1-Q4 PDF
  const handleExportQuarterlyPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(
        tr(
          `ANALISIS KUARTALAN KPI ENGINEERING Q1–Q4 TAHUN ${activeYear}`,
          `QUARTERLY ENGINEERING KPI ANALYSIS Q1–Q4 (${activeYear})`,
          `エンジニアリングKPI 四半期分析 Q1〜Q4 (${activeYear}年)`
        ),
        14,
        14
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `PT. Kurnia Mustika Indah Lestari • ${tr('Dicetak', 'Printed', '印刷')}: ${new Date().toLocaleDateString('id-ID')}`,
        14,
        20
      );

      const calcRowQuarter = (item: KPIItem, months: readonly string[]) => {
        const vals = months
          .map((m) => item.months[m])
          .filter((v): v is number => v !== null && v !== undefined && !isNaN(Number(v)));
        if (vals.length === 0) return '-';
        const avg = vals.reduce((s, v) => s + Number(v), 0) / vals.length;
        return item.unit === '%' ? `${avg.toFixed(1)}%` : avg.toFixed(1);
      };

      autoTable(doc, {
        startY: 25,
        head: [['No', 'Quality Objective', 'KPI', 'Bobot', 'Target', 'Q1 (Jan-Mar)', 'Q2 (Apr-Jun)', 'Q3 (Jul-Sep)', 'Q4 (Okt-Des)', 'Rata-rata Tahunan']],
        body: syncedKpiList.map((item) => [
          item.no,
          item.objective,
          item.kpi,
          `${Math.round(item.bobot * 100)}%`,
          item.target,
          calcRowQuarter(item, ['Jan', 'Feb', 'Mar']),
          calcRowQuarter(item, ['Apr', 'Mei', 'Jun']),
          calcRowQuarter(item, ['Jul', 'Aug', 'Sep']),
          calcRowQuarter(item, ['Okt', 'Nop', 'Des']),
          calcRowQuarter(item, MONTH_NAMES)
        ]),
        theme: 'grid',
        headStyles: { fillColor: [4, 120, 87], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 }
      });

      doc.save(`Analisis_Kuartalan_KPI_${activeYear}.pdf`);
    } catch (err) {
      console.error(err);
    }
  };

  // Export KPI Audit Trail PDF
  const handleExportKpiAuditPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(
        tr(
          `LAPORAN AUDIT TRAIL & LOG PERUBAHAN KPI (${activeYear})`,
          `KPI AUDIT TRAIL & CHANGE LOG REPORT (${activeYear})`,
          `KPI監査証跡・変更ログ報告書 (${activeYear})`
        ),
        14,
        14
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `${tr('Total Log', 'Total Logs', '総ログ数')}: ${auditLogs.length} | ${tr('Dicetak', 'Printed', '印刷')}: ${new Date().toLocaleDateString('id-ID')}`,
        14,
        20
      );

      autoTable(doc, {
        startY: 25,
        head: [['No', 'Waktu (WIB)', 'Pengguna & Role', 'Modul', 'Aktivitas / Detail Perubahan', 'Tahun', 'Bulan', 'Nilai Baru']],
        body:
          auditLogs.length > 0
            ? auditLogs.map((log, i) => [
                i + 1,
                log.timestamp || '-',
                log.user || '-',
                log.module || 'KPI',
                log.activity || '-',
                log.year || '-',
                log.month || '-',
                log.newValue || '-'
              ])
            : [['-', '-', '-', '-', tr('Belum ada catatan audit log.', 'No audit logs recorded yet.', '記録なし'), '-', '-', '-']],
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 }
      });

      doc.save(`Audit_Trail_KPI_${activeYear}.pdf`);
    } catch (err) {
      console.error(err);
    }
  };

  // Custom tooltip for Recharts Trends chart
  const TrendCustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs backdrop-blur-md min-w-[200px]">
          <div className="font-bold text-slate-200 border-b border-slate-800 pb-1.5 mb-1.5 flex justify-between items-center gap-3">
            <span>{data.monthFull} ({activeYear})</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                data.actual !== null
                  ? data.achieved
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {data.actual !== null ? (data.achieved ? `✓ ${tr('Tercapai', 'Achieved', '達成')}` : `⚠ ${tr('Perhatian', 'Attention', '要注意')}`) : tr('Belum Ada Data', 'No Data Yet', 'データなし')}
            </span>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between items-center gap-4">
              <span className="text-slate-400">{tr('Aktual:', 'Actual:', '実績:')}</span>
              <span className="font-mono font-bold text-emerald-400 text-sm">
                {data.actual !== null ? `${data.actual} ${data.unit}` : '-'}
              </span>
            </div>
            <div className="flex justify-between items-center gap-4">
              <span className="text-slate-400">{tr('Target Acuan:', 'Benchmark Target:', '基準目標:')}</span>
              <span className="font-mono font-semibold text-amber-300">
                {data.target} {data.unit}
              </span>
            </div>
            {data.variance !== null && (
              <div className="flex justify-between items-center gap-4 pt-1 border-t border-slate-800">
                <span className="text-slate-400">{tr('Deviasi vs Target:', 'Variance vs Target:', '目標差異:')}</span>
                <span className={`font-mono font-bold ${data.variance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {data.variance > 0 ? `+${data.variance}` : data.variance} {data.unit}
                </span>
              </div>
            )}
            {data.momChange !== null && (
              <div className="flex justify-between items-center gap-4">
                <span className="text-slate-400">{tr('Fluktuasi MoM:', 'MoM Change:', '前月比:')}</span>
                <span className={`font-mono font-bold ${data.momChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {data.momChange > 0 ? `+${data.momChange}` : data.momChange} {data.unit}
                </span>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  // Renders the Recharts Trends Section
  const renderTrendsSection = () => {
    if (!activeTrendKpi) return null;

    return (
      <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4 sm:space-y-6">
        {/* Header Controls */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center space-x-2">
              <span className="p-1.5 bg-emerald-50 text-emerald-700 rounded-lg">
                <TrendingUp className="w-5 h-5" />
              </span>
              <h3 className="text-base font-bold text-slate-800">
                {tr(`Analisis Tren & Fluktuasi Bulanan KPI ${activeYear} (Recharts)`, `Monthly KPI Trend & Fluctuation Analysis ${activeYear}`, `${activeYear}年 KPI月次推移・変動分析`)}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {tr(`Visualisasi fluktuasi capaian aktual per bulan sepanjang tahun ${activeYear} dengan kurva tren dan deviasi target`, `Visualization of monthly actual performance throughout ${activeYear} with trend curves and target variance`, `${activeYear}年通年の月別実績推移および目標差異を可視化します`)}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto">
            {/* Filter Periode */}
            <div className="flex items-center justify-between sm:justify-start space-x-1.5">
              <span className="text-xs font-semibold text-slate-500 shrink-0">{tr('Periode:', 'Period:', '期間:')}</span>
              <select
                value={kpiPeriodFilter}
                onChange={(e) => setKpiPeriodFilter(e.target.value)}
                className="flex-1 sm:flex-none bg-slate-50 border border-slate-300 text-slate-800 text-base sm:text-xs font-semibold rounded-xl px-2.5 py-2 min-h-[40px] sm:min-h-0 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="ALL">{tr('Semua Bulan (Jan - Des)', 'All Months (Jan - Dec)', '全月 (1月〜12月)')}</option>
                <option value="Q1">{tr('Kuartal 1 (Jan - Mar)', 'Quarter 1 (Jan - Mar)', '第1四半期 (1月〜3月)')}</option>
                <option value="Q2">{tr('Kuartal 2 (Apr - Jun)', 'Quarter 2 (Apr - Jun)', '第2四半期 (4月〜6月)')}</option>
                <option value="Q3">{tr('Kuartal 3 (Jul - Sep)', 'Quarter 3 (Jul - Sep)', '第3四半期 (7月〜9月)')}</option>
                <option value="Q4">{tr('Kuartal 4 (Okt - Des)', 'Quarter 4 (Oct - Dec)', '第4四半期 (10月〜12月)')}</option>
                <option value="H1">{tr('Semester 1 (Jan - Jun)', 'Half 1 (Jan - Jun)', '上半期 (1月〜6月)')}</option>
                <option value="H2">{tr('Semester 2 (Jul - Des)', 'Half 2 (Jul - Dec)', '下半期 (7月〜12月)')}</option>
              </select>
            </div>

            {/* KPI Item Selector */}
            <div className="flex items-center justify-between sm:justify-start space-x-1.5">
              <span className="text-xs font-semibold text-slate-500 shrink-0">KPI:</span>
              <select
                value={trendKpiId}
                onChange={(e) => setTrendKpiId(Number(e.target.value))}
                className="flex-1 sm:flex-none max-w-full sm:max-w-xs bg-slate-50 border border-slate-300 text-slate-800 text-base sm:text-xs font-semibold rounded-xl px-3 py-2 min-h-[40px] sm:min-h-0 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                {syncedKpiList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.no}. {k.objective} ({tr('Target', 'Target', '目標')}: {k.target})
                  </option>
                ))}
              </select>
            </div>

            {/* Chart Style Switcher */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTrendChartType('area')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition ${
                  trendChartType === 'area'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Area Fluktuasi', 'Fluctuation Area', '変動エリア')}
              </button>
              <button
                type="button"
                onClick={() => setTrendChartType('line')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition ${
                  trendChartType === 'line'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Garis Tren', 'Trend Line', 'トレンド線')}
              </button>
              <button
                type="button"
                onClick={() => setTrendChartType('variance')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition ${
                  trendChartType === 'variance'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Deviasi Target', 'Target Variance', '目標差異')}
              </button>
            </div>
          </div>
        </div>

        {/* Active KPI Item Information Banner */}
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-slate-50 border border-emerald-200/80 rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 bg-emerald-600 text-white font-bold rounded text-xs font-mono">
                {activeTrendKpi.no}
              </span>
              <h4 className="font-bold text-slate-800 text-sm">{activeTrendKpi.objective}</h4>
            </div>
            <p className="text-xs text-slate-600 font-medium">
              <span className="text-slate-400">{tr('Parameter:', 'Parameter:', '評価指標:')} </span>
              {activeTrendKpi.kpi}
            </p>
            <p className="text-[11px] text-slate-500">
              <span className="font-semibold text-slate-600">{tr('Basis Ukur:', 'Measurement Basis:', '測定基準:')} </span>{activeTrendKpi.measurementBasis} • <span className="font-semibold text-slate-600">{tr('Aturan:', 'Rule:', '判定ルール:')} </span>{activeTrendKpi.ruleDesc}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-white/90 border border-emerald-200 px-3 py-1.5 rounded-lg text-center shadow-xs">
              <span className="block text-[10px] text-slate-400 font-semibold uppercase">{tr('Bobot', 'Weight', 'ウェイト')}</span>
              <span className="font-bold text-slate-800 text-xs font-mono">{activeTrendKpi.bobot * 100}%</span>
            </div>
            <div className="bg-white/90 border border-emerald-200 px-3 py-1.5 rounded-lg text-center shadow-xs">
              <span className="block text-[10px] text-slate-400 font-semibold uppercase">{tr('Target Resmi', 'Official Target', '公式目標')}</span>
              <span className="font-bold text-amber-700 text-xs font-mono">{activeTrendKpi.target}</span>
            </div>
            <div className="bg-white/90 border border-emerald-200 px-3 py-1.5 rounded-lg text-center shadow-xs">
              <span className="block text-[10px] text-slate-400 font-semibold uppercase">{tr('Satuan', 'Unit', '単位')}</span>
              <span className="font-bold text-emerald-800 text-xs">{activeTrendKpi.unit}</span>
            </div>
          </div>
        </div>

        {/* 6 Key Statistics Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{tr('Target Acuan', 'Target Benchmark', '基準目標')}</span>
            <div className="text-base font-bold text-amber-700 mt-1 font-mono">
              {activeTrendKpi.target}
            </div>
            <span className="text-[10px] text-slate-500 font-medium">{tr('Nilai standar resmi', 'Official standard value', '公式基準値')}</span>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{tr('Rata-Rata Aktual', 'Actual Average', '実績平均')}</span>
            <div className="text-base font-bold text-emerald-700 mt-1 font-mono">
              {trendStats.avg} <span className="text-xs font-normal">{activeTrendKpi.unit}</span>
            </div>
            <span className="text-[10px] text-emerald-600 font-semibold">
              {evaluateKPI(activeTrendKpi, trendStats.avg).achieved ? `✓ ${tr('Tercapai', 'Achieved', '達成')}` : `⚠ ${tr('Perhatian', 'Attention', '要注意')}`}
            </span>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{tr('Puncak Tertinggi', 'Peak High', '最高値')}</span>
            <div className="text-base font-bold text-slate-800 mt-1 font-mono">
              {trendStats.max} <span className="text-xs font-normal">{activeTrendKpi.unit}</span>
            </div>
            <span className="text-[10px] text-slate-500">{tr('Bulan', 'Month', '月:')} {trendStats.maxMonth}</span>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{tr('Titik Terendah', 'Lowest Point', '最低値')}</span>
            <div className="text-base font-bold text-slate-800 mt-1 font-mono">
              {trendStats.min} <span className="text-xs font-normal">{activeTrendKpi.unit}</span>
            </div>
            <span className="text-[10px] text-slate-500">{tr('Bulan', 'Month', '月:')} {trendStats.minMonth}</span>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{tr('Rentang Fluktuasi', 'Fluctuation Range', '変動幅')}</span>
            <div className="text-base font-bold text-indigo-700 mt-1 font-mono">
              ± {trendStats.spread} <span className="text-xs font-normal">{activeTrendKpi.unit}</span>
            </div>
            <span className="text-[10px] text-slate-500">{tr('Rentang Max - Min', 'Max - Min Spread', '最大−最小差')}</span>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{tr('Fluktuasi Terkini', 'Latest Change', '直近変動')}</span>
            <div className="text-base font-bold flex items-center space-x-1 mt-1 font-mono text-slate-800">
              {trendStats.latestMoM >= 0 ? (
                <TrendingUp className="w-4 h-4 text-emerald-600 inline" />
              ) : (
                <TrendingDown className="w-4 h-4 text-rose-600 inline" />
              )}
              <span className={trendStats.latestMoM >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                {trendStats.latestMoM > 0 ? `+${trendStats.latestMoM}` : trendStats.latestMoM}
              </span>
            </div>
            <span className="text-[10px] text-slate-500">{tr('MoM vs bulan lalu', 'MoM vs prior month', '前月比')}</span>
          </div>
        </div>

        {/* Recharts Visualization Container */}
        <div className="p-3 sm:p-4 bg-slate-50/70 rounded-2xl border border-slate-200">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 mb-3 px-1 sm:px-2">
            <span className="text-xs font-bold text-slate-700 flex items-center space-x-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">{tr(`Grafik Fluktuasi Bulanan: ${activeTrendKpi.objective} (${activeYear})`, `Monthly Fluctuation Chart: ${activeTrendKpi.objective} (${activeYear})`, `月次変動チャート：${activeTrendKpi.objective} (${activeYear})`)}</span>
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span className="flex items-center space-x-1.5">
                <span className="w-3 h-3 bg-emerald-500 rounded-full inline-block"></span>
                <span>{tr('Aktual Bulanan', 'Monthly Actual', '月次実績')}</span>
              </span>
              <span className="flex items-center space-x-1.5">
                <span className="w-3 h-0.5 bg-amber-500 border-t border-dashed border-amber-600 inline-block"></span>
                <span>{tr('Target', 'Target', '目標')} ({activeTrendKpi.targetVal} {activeTrendKpi.unit})</span>
              </span>
            </div>
          </div>

          <div className="w-full h-60 sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              {trendChartType === 'area' ? (
                <AreaChart data={trendData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="trendActualGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" stroke="#64748b" fontSize={12} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                  <RechartsTooltip content={<TrendCustomTooltip />} />
                  <ReferenceLine
                    y={Number(activeTrendKpi.targetVal)}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    label={{
                      value: `${tr('Target', 'Target', '目標')}: ${activeTrendKpi.target}`,
                      position: 'insideTopRight',
                      fill: '#b45309',
                      fontSize: 11,
                      fontWeight: 'bold'
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="actual"
                    name={`${tr('Aktual', 'Actual', '実績')} (${activeTrendKpi.unit})`}
                    stroke="#10b981"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#trendActualGradient)"
                    activeDot={{ r: 7, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : trendChartType === 'line' ? (
                <LineChart data={trendData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" stroke="#64748b" fontSize={12} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                  <RechartsTooltip content={<TrendCustomTooltip />} />
                  <ReferenceLine
                    y={Number(activeTrendKpi.targetVal)}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    label={{
                      value: `${tr('Target', 'Target', '目標')}: ${activeTrendKpi.target}`,
                      position: 'insideTopRight',
                      fill: '#b45309',
                      fontSize: 11,
                      fontWeight: 'bold'
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name={`${tr('Aktual', 'Actual', '実績')} (${activeTrendKpi.unit})`}
                    stroke="#059669"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                    activeDot={{ r: 8, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="target"
                    name={`${tr('Target', 'Target', '目標')} (${activeTrendKpi.unit})`}
                    stroke="#f59e0b"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </LineChart>
              ) : (
                <RechartsBarChart data={trendData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" stroke="#64748b" fontSize={12} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
                  <RechartsTooltip content={<TrendCustomTooltip />} />
                  <ReferenceLine y={0} stroke="#64748b" strokeWidth={1.5} />
                  <RechartsBar dataKey="variance" name={`${tr('Deviasi vs Target', 'Variance vs Target', '目標差異')} (${activeTrendKpi.unit})`} radius={[4, 4, 0, 0]}>
                    {trendData.map((entry, index) => {
                      const isGood = activeTrendKpi.ruleType === 'lte' ? (entry.variance !== null && entry.variance <= 0) : (entry.variance !== null && entry.variance >= 0);
                      return <Cell key={`cell-${index}`} fill={isGood ? '#10b981' : '#f43f5e'} />;
                    })}
                  </RechartsBar>
                </RechartsBarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Fluctuation Cards Strip */}
        <div>
          <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center justify-between">
            <span>{tr(`Rincian Fluktuasi Bulanan (${activeYear})`, `Monthly Fluctuation Breakdown (${activeYear})`, `${activeYear}年 月次変動詳細`)}</span>
            <span className="text-[11px] text-slate-400 font-normal">{tr('Evaluasi capaian bulanan dan perubahan MoM', 'Monthly performance & MoM change evaluation', '月別達成状況と前月比推移')}</span>
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12 gap-2">
            {trendData.map((d) => (
              <div
                key={d.monthKey}
                className={`p-2.5 rounded-xl border text-center transition flex flex-col justify-between ${
                  d.actual === null
                    ? 'bg-slate-50 border-slate-200 opacity-60'
                    : d.achieved
                    ? 'bg-emerald-50/60 border-emerald-200'
                    : 'bg-rose-50/60 border-rose-200'
                }`}
              >
                <div>
                  <span className="text-[11px] font-bold text-slate-700 block">{d.month}</span>
                  <div className="font-mono font-bold text-xs mt-1 text-slate-900">
                    {d.actual !== null ? `${d.actual} ${activeTrendKpi.unit}` : '-'}
                  </div>
                </div>

                <div className="mt-2 pt-1 border-t border-slate-200/60 text-[10px]">
                  {d.actual !== null ? (
                    <>
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                          d.achieved ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {d.achieved ? tr('Tercapai', 'Achieved', '達成') : tr('Perhatian', 'Attention', '要注意')}
                      </span>
                      {d.momChange !== null && (
                        <span className={`block font-mono text-[9px] mt-0.5 ${d.momChange >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {d.momChange > 0 ? `+${d.momChange}` : d.momChange}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-400 italic text-[9px]">{tr('Kosong', 'Empty', '未入力')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Bar Navigation */}
      <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="h-1 w-full theme-accent-line" />
        <div className="p-3 sm:p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center space-x-2.5 min-w-0">
              <button
                onClick={onBackToMonitoring}
                className="theme-header-bg text-white px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-sm shrink-0 hover:brightness-110"
              >
                <ArrowLeft className="w-4 h-4 text-white" />
                <span className="hidden sm:inline">{tr('Kembali ke Monitoring Drawing', 'Back to Drawing Monitor', '図面モニタリングへ戻る')}</span>
                <span className="sm:hidden">{tr('Kembali', 'Back', '戻る')}</span>
              </button>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
                  {tr('KPI Engineering Department CDR', 'KPI Engineering Department CDR', 'エンジニアリング部 KPI (CDR)')}
                </h2>
                <p className="text-[11px] text-slate-500 font-medium truncate">
                  {tr('Plant CDR & BTG • Target vs Aktual Terukur', 'Plant CDR & BTG • Measured Target vs Actual', 'CDR & BTG 工場 • 目標 vs 実績測定')}
                </p>
              </div>
            </div>

            {/* Year selector */}
            <select
              value={activeYear}
              onChange={(e) => onYearChange(e.target.value)}
              className="theme-header-bg border border-white/20 text-white text-base sm:text-xs font-bold rounded-xl px-3 py-2 min-h-[40px] focus:ring-2 focus:ring-cyan-400 focus:outline-none shadow-sm shrink-0"
            >
              {Array.from(
                new Set(['2026', '2027', '2028', '2029', '2030', getCurrentYearString(), ...Object.keys(allYearsData)])
              )
                .sort((a, b) => a.localeCompare(b))
                .map((yr) => (
                  <option key={yr} value={yr} className="bg-slate-900 text-white">
                    {tr(`Tahun ${yr}`, `Year ${yr}`, `${yr}年`)}
                  </option>
                ))}
            </select>
          </div>

          {/* Action Controls & Horizontally Scrollable Subtabs on Mobile */}
          <div className="flex overflow-x-auto no-scrollbar lg:flex-wrap items-center gap-1.5 sm:gap-2 pb-1 pt-2 border-t border-slate-100">
            {/* Subtab Buttons */}
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                activeTab === 'dashboard'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/25'
                  : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{tr('Dashboard', 'Dashboard', 'ダッシュボード')}</span>
            </button>

            <button
              onClick={() => setActiveTab('trends')}
              className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                activeTab === 'trends'
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/25'
                  : 'bg-slate-100 text-slate-700 hover:bg-cyan-50 hover:text-cyan-700'
              }`}
            >
              <TrendingUp className={`w-3.5 h-3.5 ${activeTab === 'trends' ? 'text-white' : 'text-cyan-600'}`} />
              <span>{tr('Trends', 'Trends', '推移・トレンド')}</span>
            </button>

            <button
              onClick={() => setActiveTab('matrix')}
              className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                activeTab === 'matrix'
                  ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-md shadow-teal-500/25'
                  : 'bg-slate-100 text-slate-700 hover:bg-teal-50 hover:text-teal-700'
              }`}
            >
              <Table className={`w-3.5 h-3.5 ${activeTab === 'matrix' ? 'text-white' : 'text-teal-600'}`} />
              <span>{tr('Matriks Resmi', 'Official Matrix', '公式マトリクス')}</span>
            </button>

            <button
              onClick={() => setActiveTab('monitoring')}
              className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                activeTab === 'monitoring'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                  : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              <PenTool className={`w-3.5 h-3.5 ${activeTab === 'monitoring' ? 'text-white' : 'text-blue-600'}`} />
              <span>{tr('Tabel & Input', 'Table & Input', '一覧・入力')}</span>
            </button>

            {canAccessFullKpiCdr && (
              <>
                <button
                  onClick={() => setActiveTab('designInput')}
                  className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                    activeTab === 'designInput'
                      ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-500/25'
                      : 'bg-slate-100 text-slate-700 hover:bg-violet-50 hover:text-violet-700'
                  }`}
                >
                  <Sparkles className={`w-3.5 h-3.5 ${activeTab === 'designInput' ? 'text-amber-200' : 'text-violet-600'}`} />
                  <span>{tr('Input Rekapitulasi', 'Recap Input', '集計入力')}</span>
                </button>

                {rolePermissions.reviewCost && (
                  <button
                    onClick={() => setActiveTab('reviewCost')}
                    className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                      activeTab === 'reviewCost'
                        ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/25'
                        : 'bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-700'
                    }`}
                  >
                    <DollarSign className={`w-3.5 h-3.5 ${activeTab === 'reviewCost' ? 'text-white' : 'text-amber-600'}`} />
                    <span>{tr('Review Cost', 'Cost Review', 'コスト評価')}</span>
                  </button>
                )}

                <button
                  onClick={() => setActiveTab('reviewError')}
                  className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                    activeTab === 'reviewError'
                      ? 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-md shadow-rose-500/25'
                      : 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                  }`}
                >
                  <AlertCircle className={`w-3.5 h-3.5 ${activeTab === 'reviewError' ? 'text-white' : 'text-rose-600'}`} />
                  <span>{tr('Review Error', 'Error Review', 'エラー評価')}</span>
                </button>
              </>
            )}

            <button
              onClick={() => setActiveTab('quarterly')}
              className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                activeTab === 'quarterly'
                  ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-md shadow-sky-500/25'
                  : 'bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-700'
              }`}
            >
              <BarChart className={`w-3.5 h-3.5 ${activeTab === 'quarterly' ? 'text-white' : 'text-sky-600'}`} />
              <span>Q1-Q4</span>
            </button>

            <button
              onClick={() => setActiveTab('approvals')}
              className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                activeTab === 'approvals'
                  ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-md shadow-amber-500/25'
                  : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{tr('Persetujuan Manager', 'Manager Approval', 'マネージャー承認')}</span>
              {pendingCount > 0 && (
                <span className={`px-1.5 py-0.5 rounded-lg text-[10px] font-bold tabular-nums ${
                  activeTab === 'approvals' ? 'bg-white text-amber-700' : 'bg-rose-600 text-white'
                }`}>
                  {pendingCount}
                </span>
              )}
            </button>

            {rolePermissions.auditLog && (
              <button
                onClick={() => setActiveTab('audit')}
                className={`whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl transition flex items-center space-x-1.5 ${
                  activeTab === 'audit'
                    ? 'bg-gradient-to-r from-slate-700 to-indigo-800 text-white shadow-md'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{tr('Audit', 'Audit', '監査')}</span>
              </button>
            )}

            <button
              onClick={() => setShowEmailModal(true)}
              className="whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white transition shadow-md shadow-cyan-500/20 flex items-center space-x-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{tr('Email', 'Email', 'メール')}</span>
            </button>

            {rolePermissions.exportData && (
              <button
                onClick={() => setShowExportModal(true)}
                className="whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-bold rounded-xl theme-btn-primary transition flex items-center space-x-1.5"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{tr('Ekspor PDF/Excel', 'Export PDF/Excel', 'PDF/Excel出力')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {emailSentMessage && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs text-emerald-900 shadow-sm">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{emailSentMessage}</span>
          </div>
          <button
            onClick={() => setEmailSentMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold px-2 py-1 rounded-lg"
          >
            ✕
          </button>
        </div>
      )}

      {/* Role Supervisor & Pending Approval Status Banners */}
      {isSupervisor && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shadow-sm">
          <div className="flex items-start sm:items-center space-x-2.5 text-xs text-amber-950">
            <Clock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-bold">{tr('Akses Supervisor Engineering (Persetujuan Manager Aktif):', 'Engineering Supervisor Access (Manager Approval Active):', 'スーパーバイザー権限（マネージャー承認制）：')}</span>{' '}
              {tr(
                'Anda dapat mengakses & menginput seluruh menu di Dashboard KPI CDR. Setiap pengajuan perubahan akan masuk ke antrean Persetujuan Manager sebelum diterapkan ke data resmi, dan tombol Hapus dinonaktifkan.',
                'You can access & enter data across KPI CDR menus. All submitted changes go to the Manager Approval queue before updating official data, and Delete is disabled.',
                'KPI CDRの全メニューにアクセス・入力可能です。変更申請はすべてマネージャー承認キューに入り、承認後に公式データへ反映されます（削除ボタンは無効）。'
              )}
            </div>
          </div>
          {pendingCount > 0 && (
            <button
              onClick={() => setActiveTab('approvals')}
              className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white rounded-xl text-[11px] font-bold whitespace-nowrap shadow-sm transition"
            >
              {tr(`Lihat ${pendingCount} Pengajuan Pending`, `View ${pendingCount} Pending Requests`, `保留中 ${pendingCount}件を確認`)}
            </button>
          )}
        </div>
      )}

      {isManager && pendingCount > 0 && activeTab !== 'approvals' && (
        <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-cyan-50 border border-blue-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shadow-sm">
          <div className="flex items-center space-x-2.5 text-xs text-blue-950">
            <ShieldCheck className="w-4 h-4 text-blue-600 flex-shrink-0" />
            <span>
              {tr(
                `Terdapat ${pendingCount} pengajuan input data dari Supervisor yang menunggu persetujuan Manager.`,
                `There are ${pendingCount} data submissions from Supervisor awaiting Manager approval.`,
                `スーパーバイザーからのデータ申請が ${pendingCount}件 承認待ちです。`
              )}
            </span>
          </div>
          <button
            onClick={() => setActiveTab('approvals')}
            className="px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-[11px] font-bold whitespace-nowrap shadow-sm transition"
          >
            {tr('Tinjau & Setujui Sekarang →', 'Review & Approve Now →', '今すぐ確認・承認 →')}
          </button>
        </div>
      )}

      {/* SUBTAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white/95 rounded-2xl shadow-sm border border-blue-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="h-1.5 w-full bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600" />
              <div className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{tr('Total KPI Departemen', 'Total Department KPIs', '部門KPI総数')}</p>
                  <h3 className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{tr('9 KPI Resmi', '9 Official KPIs', '公式KPI 9項目')}</h3>
                  <p className="text-xs text-blue-600 font-semibold mt-1.5">{tr(`Aktif Tahun ${activeYear}`, `Active Year ${activeYear}`, `${activeYear}年度 稼働中`)}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
                  <Table className="w-6 h-6" />
                </div>
              </div>
            </div>

            <div className="bg-white/95 rounded-2xl shadow-sm border border-violet-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="h-1.5 w-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500" />
              <div className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{tr('Bobot Keseluruhan', 'Total Weight', '全体ウエイト')}</p>
                  <h3 className="text-2xl font-extrabold text-indigo-700 mt-1 tabular-nums">100%</h3>
                  <p className="text-xs text-violet-600 font-semibold mt-1.5">{tr('Terdistribusi Sempurna', 'Fully Distributed', '完全配分済み')}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
                  <ShieldAlert className="w-6 h-6" />
                </div>
              </div>
            </div>

            <div className="bg-white/95 rounded-2xl shadow-sm border border-emerald-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500" />
              <div className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{tr('Rata-Rata Pencapaian', 'Average Achievement', '平均達成率')}</p>
                  <h3 className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">{kpiStats.averageScore}%</h3>
                  <p className="text-xs text-emerald-700 font-semibold mt-1.5">{tr('Terbobot Berjalan', 'Weighted Running Score', '加重累計スコア')}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
              </div>
            </div>

            <div className="bg-white/95 rounded-2xl shadow-sm border border-amber-100 overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all">
              <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500" />
              <div className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{tr('Status Kesehatan KPI', 'KPI Health Status', 'KPI健全性ステータス')}</p>
                  <h3 className="text-xl font-extrabold text-amber-600 mt-1">{kpiStats.health}</h3>
                  <p className="text-xs text-orange-600 font-semibold mt-1.5">{tr('Target vs Aktual', 'Target vs Actual', '目標 vs 実績')}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-amber-500/20">
                  <Sparkles className="w-6 h-6" />
                </div>
              </div>
            </div>
          </div>

          {/* AI Insight & Rekomendasi Section for KPI */}
          {rolePermissions.aiInsights && !isReadOnly && (
            <AIInsightsSection
              userRole={userRole}
              contextType="kpi"
              period={`${kpiPeriodFilter === 'ALL' ? tr('Setahun Penuh (Jan - Des)', 'Full Year (Jan - Dec)', '通年 (1月〜12月)') : formatMonth(kpiPeriodFilter)} ${activeYear}`}
              dataSummary={kpiSummary}
              hasPermission={rolePermissions.aiInsights}
            />
          )}

          {/* Performance Chart & Dept Info */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
            <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 lg:col-span-2 flex flex-col">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 sm:mb-6 gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800 flex flex-wrap items-center gap-2">
                    <span>{tr(`Perbandingan Target vs Aktual KPI ${activeYear}`, `KPI Target vs Actual Comparison (${activeYear})`, `${activeYear}年 KPI 目標 vs 実績比較`)}</span>
                    <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full border border-emerald-200">
                      {kpiPeriodFilter === 'ALL' ? tr('Semua Bulan (Jan - Des)', 'All Months (Jan - Dec)', '全月 (1月〜12月)') : formatMonth(kpiPeriodFilter)}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {tr('Grafik komparasi modern Target vs Aktual (Bar & Line Combo)', 'Modern Target vs Actual comparison chart (Bar & Line Combo)', '目標と実績の比較チャート（棒グラフ＆折れ線）')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="flex items-center space-x-1.5 flex-1 sm:flex-none">
                    <span className="text-xs font-semibold text-slate-500 hidden sm:inline">{tr('Filter Periode:', 'Period Filter:', '期間:')}</span>
                    <select
                      value={kpiPeriodFilter}
                      onChange={(e) => setKpiPeriodFilter(e.target.value)}
                      className="w-full sm:w-auto bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-base sm:text-xs rounded-xl px-2.5 py-1.5 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="ALL">{tr('Semua Bulan (Jan - Des)', 'All Months (Jan - Dec)', '全月 (1月〜12月)')}</option>
                      <optgroup label={tr('Kuartal', 'Quarter', '四半期')}>
                        <option value="Q1">{tr('Kuartal 1 (Jan - Mar)', 'Quarter 1 (Jan - Mar)', '第1四半期 (1〜3月)')}</option>
                        <option value="Q2">{tr('Kuartal 2 (Apr - Jun)', 'Quarter 2 (Apr - Jun)', '第2四半期 (4〜6月)')}</option>
                        <option value="Q3">{tr('Kuartal 3 (Jul - Sep)', 'Quarter 3 (Jul - Sep)', '第3四半期 (7〜9月)')}</option>
                        <option value="Q4">{tr('Kuartal 4 (Okt - Des)', 'Quarter 4 (Oct - Dec)', '第4四半期 (10〜12月)')}</option>
                      </optgroup>
                      <optgroup label={tr('Semester', 'Half-Year', '半期')}>
                        <option value="H1">{tr('Semester 1 (Jan - Jun)', 'Half 1 (Jan - Jun)', '上半期 (1〜6月)')}</option>
                        <option value="H2">{tr('Semester 2 (Jul - Des)', 'Half 2 (Jul - Dec)', '下半期 (7〜12月)')}</option>
                      </optgroup>
                      <optgroup label={tr('Bulan', 'Month', '月別')}>
                        {MONTH_NAMES.map((m) => (
                          <option key={m} value={m}>
                            {formatMonth(MONTH_FULL_NAMES[m])} ({formatMonth(m)})
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <div className="flex items-center space-x-1.5 flex-1 sm:flex-none">
                    <span className="text-xs font-semibold text-slate-500 hidden sm:inline">{tr('Pilih KPI:', 'Select KPI:', 'KPI選択:')}</span>
                    <select
                      value={selectedChartKpi}
                      onChange={(e) => setSelectedChartKpi(e.target.value)}
                      className="w-full sm:w-auto max-w-full sm:max-w-[180px] bg-slate-50 border border-slate-300 text-slate-700 text-base sm:text-xs rounded-xl px-3 py-1.5 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    >
                      <option value="all">{tr('Rata-Rata Seluruh KPI', 'Average of All KPIs', '全KPI平均')}</option>
                      {syncedKpiList.map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {item.no}. {item.objective}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 2D / 3D toggle */}
                  <div className="flex items-center space-x-0.5 bg-slate-200/80 p-0.5 rounded-lg border border-slate-300">
                    <button
                      type="button"
                      onClick={() => setKpiPerfDim('2D')}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${
                        kpiPerfDim === '2D' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      2D
                    </button>
                    <button
                      type="button"
                      onClick={() => setKpiPerfDim('3D')}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition flex items-center space-x-1 ${
                        kpiPerfDim === '3D' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Box className="w-3 h-3" />
                      <span>3D</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className={kpiPerfDim === '2D' ? 'relative flex-grow w-full h-60 sm:h-80' : 'hidden'}>
                <canvas ref={perfChartRef} />
              </div>
              {kpiPerfDim === '3D' && (
                <div className="w-full animate-in fade-in duration-200">
                  <ThreeDChart
                    title={`${tr('Pencapaian KPI vs Target (3D WebGL Multi-Series)', 'KPI Achievement vs Target (3D WebGL Multi-Series)', 'KPI 達成 vs 目標 (3D WebGL マルチシリーズ)')} - ${selectedChartKpi === 'all' ? tr('Rata-Rata Seluruh KPI', 'Average of All KPIs', '全KPI平均') : syncedKpiList.find(k => String(k.id) === selectedChartKpi)?.objective || ''}`}
                    labels={kpiPerf3DData.labels}
                    series={kpiPerf3DData.series}
                    unit="%"
                    height={360}
                  />
                </div>
              )}
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-800 mb-1">{tr('Informasi Departemen', 'Department Information', '部門情報')}</h3>
                <p className="text-xs text-slate-500 mb-4">{tr('Engineering Department CDR', 'Engineering Department CDR', 'CDR エンジニアリング部')}</p>

                <div className="space-y-4 text-xs">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-start space-x-3">
                    <div className="bg-blue-600 text-white p-2 rounded-lg">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-slate-400">{tr('Engineering Manager', 'Engineering Manager', 'エンジニアリング部長')}</p>
                      <p className="font-bold text-slate-800 text-sm">Andry Setyawan</p>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-start space-x-3">
                    <div className="bg-indigo-600 text-white p-2 rounded-lg">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-slate-400">{tr('Plant / Lokasi', 'Plant / Location', '工場 / 拠点')}</p>
                      <p className="font-bold text-slate-800 text-sm">Plant CDR & BTG</p>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-start space-x-3">
                    <div className="bg-emerald-600 text-white p-2 rounded-lg">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-slate-400">{tr('Sistem Mutu & Audit', 'Quality System & Audit', '品質マネジメント・監査')}</p>
                      <p className="font-bold text-slate-800 text-sm">ISO 9001:2015 & 5R Compliance</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex justify-between items-center text-xs">
                <span className="text-slate-400">{tr('Zona Waktu', 'Time Zone', 'タイムゾーン')}</span>
                <span className="text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded-full">
                  WIB (UTC+7)
                </span>
              </div>
            </div>
          </div>

          {/* TRENDS & FLUCTUATION ANALYSIS SECTION (RECHARTS) IN DASHBOARD */}
          <div className="pt-2">
            {renderTrendsSection()}
          </div>
        </div>
      )}

      {/* SUBTAB: DEDICATED TRENDS VIEW */}
      {activeTab === 'trends' && (
        <div className="space-y-6">
          {renderTrendsSection()}
        </div>
      )}

      {/* SUBTAB 2: MATRIKS RESMI */}
      {activeTab === 'matrix' && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 sm:gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-800">
                  {tr(`KPI - ENGINEERING DEPARTMENT (Matriks Resmi ${activeYear})`, `KPI - ENGINEERING DEPARTMENT (Official Matrix ${activeYear})`, `KPI - エンジニアリング部 (公式マトリクス ${activeYear}年)`)}
                </h3>
                <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  <CheckCircle2 className="w-3 h-3 text-blue-600" />
                  <span>{tr('Auto-Sync Input Rekapitulasi (KPI 1–9)', 'Auto-Sync Recap Input (KPI 1–9)', '自動同期 集計入力 (KPI 1–9)')}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr('Rekapitulasi target dan pencapaian aktual bulanan resmi • KPI 1–9 terisi otomatis dari Input Rekapitulasi', 'Official monthly target & actual summary • KPI 1–9 auto-populated from Recap Input', '月次公式目標・実績集計 • KPI 1–9は集計入力から自動反映')}
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[10px] font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-400 inline-block" />
                  {tr('Tercapai', 'Achieved', '達成')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-100 border border-rose-500 inline-block" />
                  {tr('Tidak Tercapai (Merah)', 'Not Achieved (Red)', '未達成 (赤)')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-100 border border-slate-300 inline-block" />
                  {tr('Belum Diisi', 'Not Filled', '未入力')}
                </span>
              </div>
            </div>
            {rolePermissions.exportData && (
              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full md:w-auto">
                <button
                  onClick={handleExportMatrixPDF}
                  className="px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm flex items-center justify-center space-x-1.5 transition"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span>{tr('Cetak PDF Resmi', 'Print Official PDF', '公式PDF印刷')}</span>
                </button>
                <button
                  onClick={handleExportMatrixExcel}
                  className="px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center justify-center space-x-1.5 transition"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>{tr('Excel Matriks', 'Excel Matrix', 'Excelマトリクス')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Mobile Mode Switcher for Matrix */}
          <div className="md:hidden flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
            <div className="flex items-center space-x-1.5">
              <span className="text-[11px] font-bold text-slate-600">{tr('Bulan:', 'Month:', '月:')}</span>
              <select
                value={activeGlobalMonth}
                onChange={(e) => setActiveGlobalMonth(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-base sm:text-xs font-bold text-emerald-800"
              >
                {MONTH_NAMES.map((m) => (
                  <option key={m} value={m}>{formatMonth(MONTH_FULL_NAMES[m])}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center space-x-1 bg-slate-200/70 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setMatrixMobileMode('cards')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center space-x-1 ${
                  matrixMobileMode === 'cards' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{tr('Kartu', 'Cards', 'カード')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMatrixMobileMode('table')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center space-x-1 ${
                  matrixMobileMode === 'table' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>{tr('Matriks', 'Matrix', 'マトリクス')}</span>
              </button>
            </div>
          </div>

          {/* Mobile Matrix Summary Cards */}
          {matrixMobileMode === 'cards' && (
            <div className="md:hidden space-y-2.5">
              {syncedKpiList.map((item) => {
                const currentVal = item.months[activeGlobalMonth];
                const evalRes = evaluateKPI(item, currentVal);
                const isExpanded = expandedMatrixKpi === item.id;
                const unitLabel = item.id === 7 ? tr('Angka', 'Points', '数値') : item.unit;
                return (
                  <div key={item.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                    <div
                      onClick={() => setExpandedMatrixKpi(isExpanded ? null : item.id)}
                      className="p-3 flex items-start justify-between gap-2 cursor-pointer active:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white font-mono text-[10px] font-bold">
                            KPI #{item.no}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                            {tr('Bobot', 'Weight', '配点')} {item.bobot * 100}%
                          </span>
                          {item.id >= 1 && item.id <= 9 && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                              Auto-Sync
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-extrabold text-slate-900">{item.objective}</h4>
                        <p className="text-[11px] text-slate-500 line-clamp-2">{item.kpi}</p>
                      </div>
                      <div className="text-right shrink-0 flex flex-col items-end space-y-1">
                        <span className="text-[10px] font-semibold text-slate-400">
                          {formatMonth(activeGlobalMonth)} {activeYear}
                        </span>
                        <span
                          className={`text-sm font-black font-mono ${
                            parseKpiNumericValue(currentVal) === null
                              ? 'text-slate-400'
                              : evalRes.achieved
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {parseKpiNumericValue(currentVal) !== null
                            ? item.unit === '%' ? `${parseKpiNumericValue(currentVal)}%` : parseKpiNumericValue(currentVal)
                            : '-'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${evalRes.color}`}>
                          {evalRes.label}
                        </span>
                      </div>
                    </div>

                    <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span>
                        {tr('Target:', 'Target:', '目標:')} <strong className="text-emerald-700">{item.target}</strong> ({unitLabel})
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedMatrixKpi(isExpanded ? null : item.id)}
                        className="font-bold text-indigo-700 flex items-center space-x-1"
                      >
                        <span>{isExpanded ? tr('Tutup 12 Bulan', 'Hide 12 Months', '12ヶ月を閉じる') : tr('Lihat Jan–Des', 'View Jan–Dec', '1〜12月を見る')}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="p-3 bg-slate-50/70 border-t border-slate-200 space-y-2.5">
                        <div className="grid grid-cols-3 gap-1.5">
                          {MONTH_NAMES.map((m) => {
                            const rawVal = item.months[m];
                            const numVal = parseKpiNumericValue(rawVal);
                            const hasVal = numVal !== null;
                            const mEval = evaluateKPI(item, rawVal);
                            const disp = hasVal ? (item.unit === '%' ? `${numVal}%` : numVal) : '-';
                            return (
                              <div
                                key={m}
                                className={`p-2 rounded-lg border text-center ${
                                  !hasVal
                                    ? 'bg-white border-slate-200 text-slate-400'
                                    : mEval.achieved
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-rose-100 border-rose-300 text-rose-700'
                                }`}
                              >
                                <span className="block text-[10px] font-bold text-slate-500">{formatMonth(m)}</span>
                                <span className="block font-mono font-extrabold text-xs mt-0.5">{disp}</span>
                              </div>
                            );
                          })}
                        </div>
                        {item.keterangan && (
                          <p className="text-[11px] text-slate-600 bg-white p-2 rounded-lg border border-slate-200">
                            <strong className="text-slate-700">{tr('Keterangan:', 'Notes:', '備考:')}</strong> {item.keterangan}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className={`overflow-x-auto rounded-xl border border-slate-300 shadow-inner ${matrixMobileMode === 'table' ? 'block' : 'hidden md:block'}`}>
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-emerald-700 text-white text-center font-bold">
                  <th className="p-2 border border-emerald-800 w-10" rowSpan={2}>{tr('No', 'No', 'No')}</th>
                  <th className="p-2 border border-emerald-800 text-left min-w-[200px]" rowSpan={2}>{tr('Quality Objective', 'Quality Objective', '品質目標')}</th>
                  <th className="p-2 border border-emerald-800 text-left min-w-[240px]" rowSpan={2}>KPI</th>
                  <th className="p-2 border border-emerald-800 w-16" rowSpan={2}>{tr('Bobot', 'Weight', '配点')}</th>
                  <th className="p-2 border border-emerald-800 w-16" rowSpan={2}>{tr('Unit', 'Unit', '単位')}</th>
                  <th className="p-2 border border-emerald-800 w-24" rowSpan={2}>{tr('Target', 'Target', '目標')}</th>
                  <th className="p-2 border border-emerald-800 w-12" rowSpan={2}>T/A</th>
                  <th className="p-2 border border-emerald-800" colSpan={12}>{activeYear}</th>
                  <th className="p-2 border border-emerald-800 min-w-[160px]" rowSpan={2}>{tr('Keterangan', 'Remarks', '備考')}</th>
                </tr>
                <tr className="bg-emerald-800 text-white text-center font-bold">
                  {MONTH_NAMES.map((m) => (
                    <th key={m} className="p-1 border border-emerald-900 w-12">{formatMonth(m)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300 text-slate-800 bg-white">
                {syncedKpiList.map((item) => (
                  <React.Fragment key={item.id}>
                    {/* Row 1: Target (T) */}
                    <tr className="border-b border-slate-300 text-center bg-white hover:bg-slate-50">
                      <td className="p-2 border border-slate-300 font-bold" rowSpan={2}>{item.no}</td>
                      <td className="p-2 border border-slate-300 font-bold text-left">{item.objective}</td>
                      <td className="p-2 border border-slate-300 text-left text-slate-600">{item.kpi}</td>
                      <td className="p-2 border border-slate-300 font-medium">{item.bobot * 100}%</td>
                      <td className="p-2 border border-slate-300">{item.id === 7 ? tr('Angka', 'Points', '数値') : item.unit}</td>
                      <td className="p-2 border border-slate-300 font-semibold">{item.target}</td>
                      <td className="p-2 border border-slate-300 font-bold bg-emerald-50 text-emerald-800">T</td>
                      {MONTH_NAMES.map((m) => (
                        <td key={m} className="p-1 border border-slate-300 font-medium text-slate-700">
                          {item.target}
                        </td>
                      ))}
                      <td className="p-2 border border-slate-300 text-left text-[10px] text-slate-600" rowSpan={2}>
                        {item.keterangan || '-'}
                      </td>
                    </tr>
                    {/* Row 2: Actual (A) */}
                    <tr className="border-b border-slate-300 text-center bg-white hover:bg-slate-50">
                      <td className="p-2 border border-slate-300 text-left" colSpan={5}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-400 italic">{tr('Pencapaian Aktual Departemen', 'Department Actual Achievement', '部門実績値')}</span>
                          {item.id >= 1 && item.id <= 9 && (
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                              {tr('Auto % Input Rekapitulasi', 'Auto % Recap Input', '自動 % 集計反映')}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-2 border border-slate-300 font-bold bg-blue-50 text-blue-800">A</td>
                      {MONTH_NAMES.map((m) => {
                        const rawVal = item.months[m];
                        const numVal = parseKpiNumericValue(rawVal);
                        const isAuto = autoSyncedCells.has(`${item.id}_${m}`);
                        const evalRes = evaluateKPI(item, rawVal);
                        const hasVal = numVal !== null;
                        const displayVal = hasVal ? (item.unit === '%' ? `${numVal}%` : numVal) : '-';
                        return (
                          <td
                            key={m}
                            title={
                              hasVal
                                ? `${MONTH_FULL_NAMES[m]}: ${displayVal} (${evalRes.achieved ? tr('Tercapai', 'Achieved', '達成') : tr('Tidak Tercapai', 'Not Achieved', '未達成')} | Target: ${item.target})${isAuto ? tr(' • Auto Rekapitulasi', ' • Auto Recap', ' • 自動集計') : ''}`
                                : undefined
                            }
                            className={`p-1 border border-slate-300 font-bold ${
                              !hasVal
                                ? 'text-slate-400'
                                : evalRes.achieved
                                ? isAuto
                                  ? 'text-emerald-700 bg-emerald-50/70'
                                  : 'text-emerald-700'
                                : 'text-rose-700 bg-rose-100/90'
                            }`}
                          >
                            {displayVal}
                          </td>
                        );
                      })}
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: TABEL & INPUT */}
      {activeTab === 'monitoring' && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 sm:gap-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800">{tr('Tabel Monitoring KPI & Pengukuran Aktual', 'KPI Monitoring & Actual Measurement Table', 'KPIモニタリング・実績計測テーブル')}</h3>
              <p className="text-xs text-slate-500">{tr('Kelola dan perbarui nilai aktual bulanan beserta keterangan', 'Manage and update monthly actual values and remarks', '月次実績値と備考の管理・更新')}</p>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-3 w-full md:w-auto">
              <div className="flex items-center justify-between sm:justify-start space-x-2">
                <span className="text-xs font-semibold text-slate-500 shrink-0">{tr('Bulan Aktif:', 'Active Month:', '対象月:')}</span>
                <select
                  value={activeGlobalMonth}
                  onChange={(e) => setActiveGlobalMonth(e.target.value)}
                  className="flex-1 sm:flex-none bg-slate-50 border border-slate-300 text-slate-700 text-base sm:text-xs rounded-xl px-3 py-2 min-h-[42px] sm:min-h-0 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold"
                >
                  {MONTH_NAMES.map((m) => (
                    <option key={m} value={m}>{formatMonth(MONTH_FULL_NAMES[m])}</option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                value={searchKpi}
                onChange={(e) => setSearchKpi(e.target.value)}
                placeholder={tr('Cari KPI...', 'Search KPI...', 'KPIを検索...')}
                className="px-3.5 py-2 bg-slate-50 border border-slate-300 text-base sm:text-xs rounded-xl min-h-[42px] sm:min-h-0 focus:ring-2 focus:ring-emerald-500 focus:outline-none w-full sm:w-48"
              />
            </div>
          </div>

          {/* Mobile KPI Cards (< md) */}
          <div className="md:hidden space-y-2.5">
            {syncedKpiList
              .filter((item) => !searchKpi || item.objective.toLowerCase().includes(searchKpi.toLowerCase()))
              .map((item) => {
                const val = item.months[activeGlobalMonth];
                const isAuto = autoSyncedCells.has(`${item.id}_${activeGlobalMonth}`);
                const status = evaluateKPI(item, val);
                const unitStr = item.id === 7 ? tr('Angka', 'Points', '数値') : item.unit;

                return (
                  <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center flex-wrap gap-1.5 mb-1">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                            #{item.no}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 text-[10px] font-semibold">
                            {tr('Bobot', 'Weight', '配点')} {item.bobot * 100}%
                          </span>
                          {isAuto && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                              {tr('Auto Rekapitulasi', 'Auto Recap', '自動集計')}
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-extrabold text-slate-900">{item.objective}</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">{item.kpi}</p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${status.color}`}>
                        {status.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-white p-2.5 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold block">{tr('Target', 'Target', '目標')} ({unitStr})</span>
                        <span className="font-bold text-slate-800">{item.target}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-semibold block">
                          {tr('Aktual', 'Actual', '実績')} ({formatMonth(MONTH_FULL_NAMES[activeGlobalMonth])})
                        </span>
                        <span
                          className={`font-extrabold font-mono ${
                            parseKpiNumericValue(val) === null
                              ? 'text-slate-400'
                              : status.achieved
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {parseKpiNumericValue(val) !== null ? `${parseKpiNumericValue(val)} ${unitStr}` : tr('Belum diisi', 'Not filled', '未入力')}
                        </span>
                      </div>
                    </div>

                    {item.keterangan && (
                      <p className="text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-100">
                        <strong className="text-slate-700">{tr('Ket:', 'Note:', '備考:')}</strong> {item.keterangan}
                      </p>
                    )}

                    {!isReadOnly ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditModalItem(item);
                          setEditModalMonth(activeGlobalMonth);
                          setEditModalValue(item.months[activeGlobalMonth] !== null ? String(item.months[activeGlobalMonth]) : '');
                          setEditModalKet(item.keterangan || '');
                        }}
                        className={`w-full min-h-[44px] text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 ${
                          isSupervisor ? 'bg-amber-600 hover:bg-amber-500' : 'bg-slate-900 hover:bg-slate-800'
                        }`}
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>{isSupervisor ? tr('Ajukan Edit Nilai', 'Request Value Edit', '数値変更を申請') : tr('Input Nilai Aktual', 'Input Actual Value', '実績値を入力')}</span>
                      </button>
                    ) : (
                      <div className="text-center text-[11px] text-slate-400 font-semibold py-1">
                        {tr('Mode Read-Only', 'Read-Only Mode', '閲覧専用モード')}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white uppercase text-[11px] tracking-wider">
                  <th className="p-3 text-center w-12">{tr('No', 'No', 'No')}</th>
                  <th className="p-3 min-w-[240px]">{tr('Quality Objective & Dasar Pengukuran', 'Quality Objective & Measurement Basis', '品質目標・計測基準')}</th>
                  <th className="p-3 text-center w-16">{tr('Bobot', 'Weight', '配点')}</th>
                  <th className="p-3 text-center w-16">{tr('Unit', 'Unit', '単位')}</th>
                  <th className="p-3 text-center w-24">{tr('Target', 'Target', '目標')}</th>
                  <th className="p-3 text-center w-32">{tr('Aktual', 'Actual', '実績')} ({formatMonth(MONTH_FULL_NAMES[activeGlobalMonth])})</th>
                  <th className="p-3 text-center w-24">{tr('Status', 'Status', '状態')}</th>
                  <th className="p-3 min-w-[180px]">{tr('Keterangan', 'Remarks', '備考')}</th>
                  <th className="p-3 text-center w-24">{tr('Aksi', 'Action', '操作')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {syncedKpiList
                  .filter((item) => !searchKpi || item.objective.toLowerCase().includes(searchKpi.toLowerCase()))
                  .map((item) => {
                    const val = item.months[activeGlobalMonth];
                    const isAuto = autoSyncedCells.has(`${item.id}_${activeGlobalMonth}`);
                    const status = evaluateKPI(item, val);
                    const unitStr = item.id === 7 ? tr('Angka', 'Points', '数値') : item.unit;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition border-b border-slate-100">
                        <td className="p-3 text-center font-semibold text-slate-500">{item.no}</td>
                        <td className="p-3">
                          <p className="font-bold text-slate-800">{item.objective}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-1">{item.kpi}</p>
                        </td>
                        <td className="p-3 text-center font-medium">{item.bobot * 100}%</td>
                        <td className="p-3 text-center">{unitStr}</td>
                        <td className="p-3 text-center font-semibold">{item.target}</td>
                        <td
                          className={`p-3 text-center font-bold ${
                            parseKpiNumericValue(val) === null
                              ? 'text-slate-400'
                              : status.achieved
                              ? 'text-emerald-600'
                              : 'text-rose-700 bg-rose-50/70'
                          }`}
                        >
                          {parseKpiNumericValue(val) !== null ? (
                            <div className="flex flex-col items-center">
                              <span>{`${parseKpiNumericValue(val)} ${unitStr}`}</span>
                              {isAuto && (
                                <span className="text-[9px] font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 mt-0.5">
                                  {tr('Auto Rekapitulasi', 'Auto Recap', '自動集計')}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">{tr('Belum diisi', 'Not filled', '未入力')}</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${status.color}`}>
                            {status.label}
                          </span>
                        </td>
                        <td className="p-3 text-[11px] text-slate-600">{item.keterangan || '-'}</td>
                        <td className="p-3 text-center">
                          {!isReadOnly ? (
                            <button
                              onClick={() => {
                                setEditModalItem(item);
                                setEditModalMonth(activeGlobalMonth);
                                setEditModalValue(item.months[activeGlobalMonth] !== null ? String(item.months[activeGlobalMonth]) : '');
                                setEditModalKet(item.keterangan || '');
                              }}
                              className={`px-2.5 py-1.5 text-white rounded-lg text-[11px] font-semibold transition ${
                                isSupervisor ? 'bg-amber-600 hover:bg-amber-500' : 'bg-slate-900 hover:bg-slate-800'
                              }`}
                            >
                              {isSupervisor ? tr('Ajukan Edit', 'Request Edit', '変更申請') : tr('Input Nilai', 'Input Value', '値入力')}
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 4: INPUT TABEL REKAPITULASI (MANAGER & SUPERVISOR) */}
      {activeTab === 'designInput' && canAccessFullKpiCdr && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4 sm:space-y-6">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800 flex items-center space-x-2">
                <PenTool className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{tr('Input Tabel Rekapitulasi Kategori KPI Design', 'Design KPI Category Recap Input Table', '設計KPIカテゴリ集計入力テーブル')}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr('Kelola parameter KPI Design lengkap dengan perhitungan formula otomatis sesuai standar CDR', 'Manage Design KPI parameters with automatic CDR formula calculation', 'CDR基準に準拠した自動数式計算で設計KPIパラメータを管理')}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
              <select
                value={designCategory}
                onChange={(e) => setDesignCategory(e.target.value as any)}
                className="w-full sm:w-auto text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 min-h-[42px] sm:min-h-0 font-semibold text-emerald-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              >
                <option value="designQuality">{tr('1. Design Quality (≥ 90%)', '1. Design Quality (≥ 90%)', '1. 設計品質 (≥ 90%)')}</option>
                <option value="onTimeDesign">{tr('2. On-Time Design (≥ 95%)', '2. On-Time Design (≥ 95%)', '2. 納期遵守設計 (≥ 95%)')}</option>
                <option value="distribusiDrawing">{tr('3. Distribusi Drawing (≤ 10%)', '3. Drawing Distribution (≤ 10%)', '3. 図面配布遅延 (≤ 10%)')}</option>
                {rolePermissions.reviewCost && (
                  <option value="costEfficiency">{tr('4. Cost Efficiency (≤ 95%)', '4. Cost Efficiency (≤ 95%)', '4. コスト効率 (≤ 95%)')}</option>
                )}
                <option value="designErrorRate">{tr('5. Design Error Rate (≤ 2%)', '5. Design Error Rate (≤ 2%)', '5. 設計エラー率 (≤ 2%)')}</option>
                <option value="audit5r">{tr('6. 5R (100%)', '6. 5S / 5R (100%)', '6. 5S活動 (100%)')}</option>
                <option value="hseLog">{tr('7. HSE (0 Accident)', '7. HSE (0 Accident)', '7. 安全衛生 HSE (事故0件)')}</option>
                <option value="trainingLog">{tr('8. Pengembangan Karyawan (100%)', '8. Employee Development (100%)', '8. 人材育成・研修 (100%)')}</option>
                <option value="sopAudit">{tr('9. Kesesuaian SOP (100%)', '9. SOP Compliance (100%)', '9. SOP遵守率 (100%)')}</option>
              </select>

              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <select
                  value={designMonth}
                  onChange={(e) => setDesignMonth(e.target.value)}
                  className="w-full sm:w-auto text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 min-h-[42px] sm:min-h-0 font-semibold text-emerald-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                >
                  {MONTH_NAMES.map((m) => (
                    <option key={m} value={MONTH_FULL_NAMES[m]}>{formatMonth(MONTH_FULL_NAMES[m])}</option>
                  ))}
                </select>

                {rolePermissions.exportData && !isComplianceCategory && (
                  <button
                    onClick={handleExportDesignRecapPDF}
                    className="w-full sm:w-auto min-h-[42px] sm:min-h-0 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs px-3.5 py-2 rounded-xl shadow transition flex items-center justify-center space-x-1.5"
                  >
                    <FileDown className="w-4 h-4 shrink-0" />
                    <span>{tr('Cetak PDF Rekap', 'Print Recap PDF', '集計PDF印刷')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {cancelledDesignProjectsCount > 0 && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-xs text-slate-700 flex items-center justify-between gap-2">
              <span>
                {tr(
                  `Terdapat ${cancelledDesignProjectsCount} proyek berstatus Batal pada bulan ${formatMonth(designMonth)} ${activeYear} dan otomatis dikecualikan dari seluruh perhitungan KPI.`,
                  `${cancelledDesignProjectsCount} Cancelled project(s) in ${formatMonth(designMonth)} ${activeYear} are automatically excluded from all KPI calculations.`,
                  `${activeYear}年${formatMonth(designMonth)}の中止案件 ${cancelledDesignProjectsCount}件 はすべてのKPI計算から自動除外されています。`
                )}
              </span>
            </div>
          )}

          {/* Interactive Recap Table Rendering based on selected Category */}
          <div className="rounded-xl border-2 border-black bg-white shadow-sm overflow-hidden">
            {/* KATEGORI 1: DESIGN QUALITY */}
            {designCategory === 'designQuality' && (
              <div>
                {/* Yellow Title Bar */}
                <div className="bg-[#ffff00] bg-yellow-300 text-black border-b border-black py-2 px-4 text-center font-bold text-sm tracking-wide">
                  {tr('Design Quality', 'Design Quality', '設計品質 (Design Quality)')}
                </div>

                {/* Mobile Cards: Design Quality */}
                <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50">
                  {recapProjects.length === 0 ? (
                    <div className="p-4 text-center italic text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                      {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                    </div>
                  ) : (
                    recapProjects.map((p, i) => {
                      const fb = feedbackList.find((f) => f.customer === p.Customer && f.projectName === p['Nama Project'] && f.month === designMonth);
                      const hasFeedback = fb && ((fb.fbProduksi && fb.fbProduksi.trim() !== '') || (fb.fbKastamer && fb.fbKastamer.trim() !== ''));
                      return (
                        <div key={p.SPK || i} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-slate-400">#{i + 1} • {p.Customer}</span>
                              <h4 className="text-xs font-extrabold text-slate-900">{p['Nama Project']}</h4>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              !hasFeedback ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {!hasFeedback ? tr('Approve ✓', 'Approved ✓', '承認済 ✓') : tr('Revisi', 'Revision', '修正')}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-1.5 text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-200">
                            <div>
                              <span className="font-bold text-slate-500">{tr('Feedback Produksi:', 'Production Feedback:', '製造フィードバック:')} </span>
                              <span className="text-slate-800">{fb?.fbProduksi?.trim() || '-'}</span>
                            </div>
                            <div>
                              <span className="font-bold text-slate-500">{tr('Feedback Kastamer:', 'Customer Feedback:', '顧客フィードバック:')} </span>
                              <span className="text-slate-800">{fb?.fbKastamer?.trim() || '-'}</span>
                            </div>
                          </div>
                          {!isReadOnly && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                onClick={() => {
                                  setFeedbackModalProject(p);
                                  setModalFbProduksi(fb?.fbProduksi || '');
                                  setModalFbKastamer(fb?.fbKastamer || '');
                                }}
                                className="flex-1 min-h-[42px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold"
                              >
                                {tr('Edit Feedback', 'Edit Feedback', 'フィードバック編集')}
                              </button>
                              {canDelete && (
                                <button
                                  onClick={() => {
                                    const updated = feedbackList.filter(
                                      (f) => !(f.customer === p.Customer && f.projectName === p['Nama Project'] && f.month === designMonth)
                                    );
                                    onUpdateFeedback(updated);
                                  }}
                                  className="min-h-[42px] px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
                                >
                                  {tr('Hapus', 'Delete', '削除')}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs bg-white">
                  <thead>
                    <tr className="bg-white text-black text-center font-bold">
                      <th className="p-2 border border-black w-12" rowSpan={2}>{tr('No', 'No', 'No')}</th>
                      <th className="p-2 border border-black min-w-[180px]" rowSpan={2}>{tr('Customer', 'Customer', '顧客')}</th>
                      <th className="p-2 border border-black min-w-[220px]" rowSpan={2}>{tr('Nama Project', 'Project Name', '案件名')}</th>
                      <th className="p-2 border border-black" colSpan={3}>{tr('Review Design', 'Design Review', '設計レビュー')}</th>
                      <th className="p-2 border border-black w-36" rowSpan={2}>{tr('Aksi', 'Action', '操作')}</th>
                    </tr>
                    <tr className="bg-white text-black text-center font-bold">
                      <th className="p-2 border border-black min-w-[180px]">{tr('FeedBack dr Team Produksi', 'Production Team Feedback', '製造チームからのフィードバック')}</th>
                      <th className="p-2 border border-black min-w-[180px]">{tr('FeedBack dr Team Kastamer', 'Customer Team Feedback', '顧客からのフィードバック')}</th>
                      <th className="p-2 border border-black w-28">{tr('Approve', 'Approve', '承認')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black text-black">
                    {recapProjects.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-4 text-center italic text-slate-500 border border-black">
                          {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                        </td>
                      </tr>
                    ) : (
                      recapProjects.map((p, i) => {
                        const fb = feedbackList.find((f) => f.customer === p.Customer && f.projectName === p['Nama Project'] && f.month === designMonth);
                        const hasFeedback = fb && (
                          (fb.fbProduksi && fb.fbProduksi.trim() !== '') ||
                          (fb.fbKastamer && fb.fbKastamer.trim() !== '')
                        );
                        return (
                          <tr key={p.SPK} className="hover:bg-yellow-50/40">
                            <td className="p-2 border border-black text-center font-semibold">{i + 1}</td>
                            <td className="p-2 border border-black font-medium">{p.Customer}</td>
                            <td className="p-2 border border-black font-medium">{p['Nama Project']}</td>
                            <td className="p-2 border border-black text-slate-700">
                              {fb?.fbProduksi && fb.fbProduksi.trim() !== '' ? (
                                <span>{fb.fbProduksi}</span>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">-</span>
                              )}
                            </td>
                            <td className="p-2 border border-black text-slate-700">
                              {fb?.fbKastamer && fb.fbKastamer.trim() !== '' ? (
                                <span>{fb.fbKastamer}</span>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">-</span>
                              )}
                            </td>
                            <td className="p-2 border border-black text-center">
                              {!hasFeedback ? (
                                <span className="text-emerald-600 font-bold">{tr('Approve ✓', 'Approved ✓', '承認済 ✓')}</span>
                              ) : (
                                <span className="text-amber-600 font-semibold">{tr('Revisi', 'Revision', '修正')}</span>
                              )}
                            </td>
                            <td className="p-2 border border-black text-center">
                              {isReadOnly ? (
                                <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                              ) : (
                                <div className="flex items-center justify-center space-x-1.5">
                                  <button
                                    onClick={() => {
                                      setFeedbackModalProject(p);
                                      setModalFbProduksi(fb?.fbProduksi || '');
                                      setModalFbKastamer(fb?.fbKastamer || '');
                                    }}
                                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-semibold transition shadow-sm"
                                  >
                                    {tr('Edit', 'Edit', '編集')}
                                  </button>
                                  {canDelete && (
                                    <button
                                      onClick={() => {
                                        const updated = feedbackList.filter(
                                          (f) => !(f.customer === p.Customer && f.projectName === p['Nama Project'] && f.month === designMonth)
                                        );
                                        onUpdateFeedback(updated);
                                      }}
                                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] font-semibold transition shadow-sm"
                                    >
                                      {tr('Hapus', 'Delete', '削除')}
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>

                {/* Footer Formula Design Quality */}
                <div className="border-t-2 border-black bg-white p-3 space-y-3 text-xs text-black">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center space-x-2 font-serif text-[13px]">
                      <span className="font-bold">{tr('Formula', 'Formula', '計算式')}</span>
                      <span className="font-bold">=</span>
                      <div className="inline-flex flex-col items-center text-center">
                        <span className="border-b border-black px-2 pb-0.5 font-medium">
                          {tr('Jumlah nama project yang tidak ada feedbacknya', 'Projects without revision feedback', 'フィードバック(指摘)なしの案件数')}
                        </span>
                        <span className="pt-0.5 font-medium">
                          {tr('total Semua nama project', 'Total projects', '全案件数')}
                        </span>
                      </div>
                      <span className="font-bold">x100</span>
                    </div>
                    <div className="font-bold text-sm bg-slate-50 px-3 py-1.5 rounded border border-black">
                      {tr('Target = ≥ 90%', 'Target = ≥ 90%', '目標 = ≥ 90%')}
                    </div>
                  </div>

                  <div className="p-2 bg-[#ffff00] bg-yellow-300 text-black font-bold text-center text-sm border border-black tracking-wide">
                    {tr('Design Quality', 'Design Quality', '設計品質')} = {calculatedCategoryScore}%
                  </div>
                </div>
              </div>
            )}

            {/* KATEGORI 2: ON-TIME DESIGN */}
            {designCategory === 'onTimeDesign' && (
              <div>
                {/* Green Title Bar */}
                <div className="bg-[#4ade80] bg-green-500 text-black border-b border-black py-2 px-4 text-center font-bold text-sm tracking-wide">
                  {tr('On-Time Design', 'On-Time Design', '納期遵守設計 (On-Time Design)')}
                </div>

                {/* Mobile Cards: On-Time Design */}
                <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50">
                  {recapProjects.length === 0 ? (
                    <div className="p-4 text-center italic text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                      {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                    </div>
                  ) : (
                    recapProjects.map((p, i) => {
                      const targetStr = p['Target Design'] || '';
                      const finishStr = p['Tanggal Penyelesaian'] || p['Aktual Engineering'] || '';
                      const isOnTime = Boolean(
                        (finishStr && targetStr && new Date(finishStr) <= new Date(targetStr)) ||
                        (!finishStr && targetStr && p.Status === 'Selesai')
                      );
                      const isDelay = Boolean(
                        (finishStr && targetStr && new Date(finishStr) > new Date(targetStr)) ||
                        (!finishStr && targetStr && p.Status !== 'Selesai' && new Date(targetStr) < new Date())
                      );
                      return (
                        <div key={p.SPK || i} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-slate-400">#{i + 1} • {p.Customer}</span>
                              <h4 className="text-xs font-extrabold text-slate-900">{p['Nama Project']}</h4>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              isOnTime ? 'bg-emerald-100 text-emerald-700' : isDelay ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
                            }`}>
                              {isOnTime ? tr('✓ On Time', '✓ On Time', '✓ 期限内') : isDelay ? tr('Delay', 'Delayed', '遅延') : tr('Proses', 'In Progress', '進行中')}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-200 font-mono">
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Target Design', 'Design Target', '設計予定日')}</span>
                              <strong className="text-slate-800">{targetStr || '-'}</strong>
                            </div>
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Tgl Penyelesaian', 'Completion Date', '完了日')}</span>
                              <strong className="text-slate-800">{finishStr || '-'}</strong>
                            </div>
                          </div>
                          {!isReadOnly && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                onClick={() => {
                                  setDateModalProject(p);
                                  setDateModalMode('onTime');
                                  setModalTargetDate(targetStr);
                                  setModalFinishDate(finishStr);
                                }}
                                className="flex-1 min-h-[42px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold"
                              >
                                {tr('Edit Tanggal', 'Edit Dates', '日付編集')}
                              </button>
                              {canDelete && (
                                <button
                                  onClick={() => {
                                    if (onUpdateProject) {
                                      onUpdateProject({ ...p, 'Tanggal Penyelesaian': '', 'Aktual Engineering': '' });
                                    }
                                  }}
                                  className="min-h-[42px] px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
                                >
                                  {tr('Hapus', 'Delete', '削除')}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs bg-white">
                  <thead>
                    <tr className="bg-white text-black text-center font-bold">
                      <th className="p-2 border border-black w-12" rowSpan={2}>{tr('No', 'No', 'No')}</th>
                      <th className="p-2 border border-black min-w-[180px]" rowSpan={2}>{tr('Customer', 'Customer', '顧客')}</th>
                      <th className="p-2 border border-black min-w-[220px]" rowSpan={2}>{tr('Nama Project', 'Project Name', '案件名')}</th>
                      <th className="p-2 border border-black" colSpan={4}>{tr('Review Design', 'Design Review', '設計レビュー')}</th>
                      <th className="p-2 border border-black w-36" rowSpan={2}>{tr('Aksi', 'Action', '操作')}</th>
                    </tr>
                    <tr className="bg-white text-black text-center font-bold">
                      <th className="p-2 border border-black min-w-[160px]">{tr('Target Drawing/Design', 'Drawing/Design Target', '設計/図面予定日')}</th>
                      <th className="p-2 border border-black min-w-[160px]">{tr('Tanggal Penyelesaian', 'Completion Date', '完了日')}</th>
                      <th className="p-2 border border-black w-24 text-emerald-600">{tr('On Time', 'On Time', '期限内')}</th>
                      <th className="p-2 border border-black w-24 text-rose-600">{tr('Delay', 'Delayed', '遅延')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black text-black">
                    {recapProjects.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-4 text-center italic text-slate-500 border border-black">
                          {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                        </td>
                      </tr>
                    ) : (
                      recapProjects.map((p, i) => {
                        const targetStr = p['Target Design'] || '';
                        const finishStr = p['Tanggal Penyelesaian'] || p['Aktual Engineering'] || '';
                        const isOnTime = Boolean(
                          (finishStr && targetStr && new Date(finishStr) <= new Date(targetStr)) ||
                          (!finishStr && targetStr && p.Status === 'Selesai')
                        );
                        const isDelay = Boolean(
                          (finishStr && targetStr && new Date(finishStr) > new Date(targetStr)) ||
                          (!finishStr && targetStr && p.Status !== 'Selesai' && new Date(targetStr) < new Date())
                        );

                        return (
                          <tr key={p.SPK} className="hover:bg-green-50/40">
                            <td className="p-2 border border-black text-center font-semibold">{i + 1}</td>
                            <td className="p-2 border border-black font-medium">{p.Customer}</td>
                            <td className="p-2 border border-black font-medium">{p['Nama Project']}</td>
                            <td className="p-2 border border-black text-center font-mono">{targetStr || '-'}</td>
                            <td className="p-2 border border-black text-center font-mono">{finishStr || '-'}</td>
                            <td className="p-2 border border-black text-center">
                              {isOnTime ? (
                                <span className="text-emerald-600 font-bold">{tr('✓ On Time', '✓ On Time', '✓ 期限内')}</span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="p-2 border border-black text-center">
                              {isDelay ? (
                                <span className="text-rose-600 font-bold">{tr('Delay', 'Delayed', '遅延')}</span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="p-2 border border-black text-center">
                              {isReadOnly ? (
                                <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                              ) : (
                                <div className="flex items-center justify-center space-x-1.5">
                                  <button
                                    onClick={() => {
                                      setDateModalProject(p);
                                      setDateModalMode('onTime');
                                      setModalTargetDate(targetStr);
                                      setModalFinishDate(finishStr);
                                    }}
                                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-semibold transition shadow-sm"
                                  >
                                    {tr('Edit', 'Edit', '編集')}
                                  </button>
                                  {canDelete && (
                                    <button
                                      onClick={() => {
                                        if (onUpdateProject) {
                                          onUpdateProject({ ...p, 'Tanggal Penyelesaian': '', 'Aktual Engineering': '' });
                                        }
                                      }}
                                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] font-semibold transition shadow-sm"
                                    >
                                      {tr('Hapus', 'Delete', '削除')}
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>

                {/* Footer Formula On-Time Design */}
                <div className="border-t-2 border-black bg-white p-3 space-y-3 text-xs text-black">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center space-x-2 font-serif text-[13px]">
                      <span className="font-bold">{tr('Formula', 'Formula', '計算式')}</span>
                      <span className="font-bold">=</span>
                      <div className="inline-flex flex-col items-center text-center">
                        <span className="border-b border-black px-2 pb-0.5 font-medium">
                          {tr('Jumlah Design yang On Time', 'On-Time Designs Count', '納期遵守設計数')}
                        </span>
                        <span className="pt-0.5 font-medium">
                          {tr('total Permintaan Drawing/Design', 'Total Drawing/Design Requests', '総図面/設計依頼数')}
                        </span>
                      </div>
                      <span className="font-bold">x100</span>
                    </div>
                    <div className="font-bold text-sm bg-slate-50 px-3 py-1.5 rounded border border-black">
                      {tr('Target = ≥ 95%', 'Target = ≥ 95%', '目標 = ≥ 95%')}
                    </div>
                  </div>

                  <div className="p-2 bg-[#4ade80] bg-green-500 text-black font-bold text-center text-sm border border-black tracking-wide">
                    {tr('On-Time Design', 'On-Time Design', '納期遵守設計')} = {calculatedCategoryScore}%
                  </div>
                </div>
              </div>
            )}

            {/* KATEGORI 3: DISTRIBUSI DRAWING */}
            {designCategory === 'distribusiDrawing' && (
              <div>
                {/* Grey Title Bar */}
                <div className="bg-[#94a3b8] bg-slate-400 text-black border-b border-black py-2 px-4 text-center font-bold text-sm tracking-wide">
                  {tr('Distribusi Drawing', 'Drawing Distribution', '図面配布 (Drawing Distribution)')}
                </div>

                {/* Mobile Cards: Distribusi Drawing */}
                <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50">
                  {recapProjects.length === 0 ? (
                    <div className="p-4 text-center italic text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                      {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                    </div>
                  ) : (
                    recapProjects.map((p, i) => {
                      const targetStr = p['Target Design'] || '';
                      const date2DStr = p['2D'] || '';
                      const isOnTime = Boolean(date2DStr && targetStr && new Date(date2DStr) <= new Date(targetStr));
                      const isDelay = Boolean(
                        (date2DStr && targetStr && new Date(date2DStr) > new Date(targetStr)) ||
                        (!date2DStr && targetStr && new Date(targetStr) < new Date())
                      );
                      return (
                        <div key={p.SPK || i} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-slate-400">#{i + 1} • {p.Customer}</span>
                              <h4 className="text-xs font-extrabold text-slate-900">{p['Nama Project']}</h4>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              isOnTime ? 'bg-emerald-100 text-emerald-700' : isDelay ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
                            }`}>
                              {isOnTime ? tr('✓ On Time', '✓ On Time', '✓ 期限内') : isDelay ? tr('Delay', 'Delayed', '遅延') : tr('Proses', 'In Progress', '進行中')}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-200 font-mono">
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Target Design', 'Design Target', '設計予定日')}</span>
                              <strong className="text-slate-800">{targetStr || '-'}</strong>
                            </div>
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Tgl Selesai 2D', '2D Completion Date', '2D完了日')}</span>
                              <strong className="text-slate-800">{date2DStr || '-'}</strong>
                            </div>
                          </div>
                          {!isReadOnly && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                onClick={() => {
                                  setDateModalProject(p);
                                  setDateModalMode('distribusi');
                                  setModalTargetDate(targetStr);
                                  setModal2DDate(date2DStr);
                                }}
                                className="flex-1 min-h-[42px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold"
                              >
                                {tr('Edit Tanggal 2D', 'Edit 2D Dates', '2D日付編集')}
                              </button>
                              {canDelete && (
                                <button
                                  onClick={() => {
                                    if (onUpdateProject) {
                                      onUpdateProject({ ...p, '2D': '' });
                                    }
                                  }}
                                  className="min-h-[42px] px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
                                >
                                  {tr('Hapus', 'Delete', '削除')}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs bg-white">
                  <thead>
                    <tr className="bg-white text-black text-center font-bold">
                      <th className="p-2 border border-black w-12" rowSpan={2}>{tr('No', 'No', 'No')}</th>
                      <th className="p-2 border border-black min-w-[180px]" rowSpan={2}>{tr('Customer', 'Customer', '顧客')}</th>
                      <th className="p-2 border border-black min-w-[220px]" rowSpan={2}>{tr('Nama Project', 'Project Name', '案件名')}</th>
                      <th className="p-2 border border-black" colSpan={4}>{tr('Review Design', 'Design Review', '設計レビュー')}</th>
                      <th className="p-2 border border-black w-36" rowSpan={2}>{tr('Aksi', 'Action', '操作')}</th>
                    </tr>
                    <tr className="bg-white text-black text-center font-bold">
                      <th className="p-2 border border-black min-w-[160px]">{tr('Target Drawing/Design', 'Drawing/Design Target', '設計/図面予定日')}</th>
                      <th className="p-2 border border-black min-w-[160px]">{tr('Tanggal Penyelesaian 2D', '2D Completion Date', '2D完了日')}</th>
                      <th className="p-2 border border-black w-24 text-emerald-600">{tr('On Time', 'On Time', '期限内')}</th>
                      <th className="p-2 border border-black w-24 text-rose-600">{tr('Delay', 'Delayed', '遅延')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black text-black">
                    {recapProjects.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-4 text-center italic text-slate-500 border border-black">
                          {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                        </td>
                      </tr>
                    ) : (
                      recapProjects.map((p, i) => {
                        const targetStr = p['Target Design'] || '';
                        const date2DStr = p['2D'] || '';
                        const isOnTime = Boolean(date2DStr && targetStr && new Date(date2DStr) <= new Date(targetStr));
                        const isDelay = Boolean(
                          (date2DStr && targetStr && new Date(date2DStr) > new Date(targetStr)) ||
                          (!date2DStr && targetStr && new Date(targetStr) < new Date())
                        );

                        return (
                          <tr key={p.SPK} className="hover:bg-slate-100/50">
                            <td className="p-2 border border-black text-center font-semibold">{i + 1}</td>
                            <td className="p-2 border border-black font-medium">{p.Customer}</td>
                            <td className="p-2 border border-black font-medium">{p['Nama Project']}</td>
                            <td className="p-2 border border-black text-center font-mono">{targetStr || '-'}</td>
                            <td className="p-2 border border-black text-center font-mono">{date2DStr || '-'}</td>
                            <td className="p-2 border border-black text-center">
                              {isOnTime ? (
                                <span className="text-emerald-600 font-bold">{tr('✓ On Time', '✓ On Time', '✓ 期限内')}</span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="p-2 border border-black text-center">
                              {isDelay ? (
                                <span className="text-rose-600 font-bold">{tr('Delay', 'Delayed', '遅延')}</span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                            <td className="p-2 border border-black text-center">
                              {isReadOnly ? (
                                <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                              ) : (
                                <div className="flex items-center justify-center space-x-1.5">
                                  <button
                                    onClick={() => {
                                      setDateModalProject(p);
                                      setDateModalMode('distribusi');
                                      setModalTargetDate(targetStr);
                                      setModal2DDate(date2DStr);
                                    }}
                                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-semibold transition shadow-sm"
                                  >
                                    {tr('Edit', 'Edit', '編集')}
                                  </button>
                                  {canDelete && (
                                    <button
                                      onClick={() => {
                                        if (onUpdateProject) {
                                          onUpdateProject({ ...p, '2D': '' });
                                        }
                                      }}
                                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] font-semibold transition shadow-sm"
                                    >
                                      {tr('Hapus', 'Delete', '削除')}
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>

                {/* Footer Formula Distribusi Drawing */}
                <div className="border-t-2 border-black bg-white p-3 space-y-3 text-xs text-black">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center space-x-2 font-serif text-[13px]">
                      <span className="font-bold">{tr('Formula', 'Formula', '計算式')}</span>
                      <span className="font-bold">=</span>
                      <div className="inline-flex flex-col items-center text-center">
                        <span className="border-b border-black px-2 pb-0.5 font-medium">
                          {tr('Jumlah Drawing yang Delay', 'Delayed Drawings Count', '遅延図面数')}
                        </span>
                        <span className="pt-0.5 font-medium">
                          {tr('total Permintaan Drawing/Design', 'Total Drawing/Design Requests', '総図面/設計依頼数')}
                        </span>
                      </div>
                      <span className="font-bold">x100</span>
                    </div>
                    <div className="font-bold text-sm bg-slate-50 px-3 py-1.5 rounded border border-black">
                      {tr('Target = ≤ 10%', 'Target = ≤ 10%', '目標 = ≤ 10%')}
                    </div>
                  </div>

                  <div className="p-2 bg-[#94a3b8] bg-slate-400 text-black font-bold text-center text-sm border border-black tracking-wide">
                    {tr('Distribusi Drawing', 'Drawing Distribution', '図面配布遅延率')} = {calculatedCategoryScore}%
                  </div>
                </div>
              </div>
            )}

            {/* KATEGORI 4: COST EFFICIENCY (≤ 95%) */}
            {designCategory === 'costEfficiency' && (
              <div className="border-2 border-black rounded-xl overflow-hidden bg-white shadow-sm">
                {/* Yellow Title Bar */}
                <div className="bg-[#facc15] bg-amber-400 text-black py-2.5 px-4 text-center font-bold text-sm tracking-wide border-b border-black">
                  {tr('Design Cost Efficiency (Efisiensi Biaya Design)', 'Design Cost Efficiency', '設計コスト効率 (Design Cost Efficiency)')}
                </div>

                {/* Mobile Cards: Cost Efficiency */}
                <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50">
                  {recapProjects.length === 0 ? (
                    <div className="p-4 text-center italic text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                      {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                    </div>
                  ) : (
                    recapProjects.map((p, i) => {
                      const item = reviewCostList.find((c) => c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === designMonth);
                      const anggaran = item?.anggaran || 0;
                      const totalExp = item ? item.pengeluaran.reduce((sum, e) => sum + e.amount, 0) : 0;
                      const effPercent = anggaran > 0 ? ((totalExp / anggaran) * 100).toFixed(1) : '-';
                      const delKey = `cost_recap_${p.SPK || i}`;
                      return (
                        <div key={p.SPK || i} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-slate-400">#{i + 1} • {p.Customer}</span>
                              <h4 className="text-xs font-extrabold text-slate-900">{p['Nama Project']}</h4>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-mono text-[11px] font-bold shrink-0">
                              {effPercent !== '-' ? `${effPercent}%` : '-'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-amber-50/40 p-2 rounded-lg border border-amber-200/70 font-mono">
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Anggaran', 'Budget', '予算')}</span>
                              <strong className="text-slate-900">{anggaran > 0 ? `Rp ${anggaran.toLocaleString('id-ID')}` : '-'}</strong>
                            </div>
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Pengeluaran', 'Expense', '支出')}</span>
                              <strong className="text-slate-900">{totalExp > 0 ? `Rp ${totalExp.toLocaleString('id-ID')}` : '-'}</strong>
                            </div>
                          </div>
                          {!isReadOnly && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                onClick={() => {
                                  setCostModalProject(p);
                                  setModalAnggaranInput(anggaran ? String(anggaran) : '10000000');
                                  setModalExpenseDescInput('');
                                  setModalExpenseAmountInput('');
                                }}
                                className="flex-1 min-h-[42px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold"
                              >
                                {tr('Kelola Biaya & Anggaran', 'Manage Cost & Budget', '予算・費用管理')}
                              </button>
                              {canDelete && (
                                confirmDeleteKey === delKey ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => {
                                        const updated = reviewCostList.filter((c) => !(c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === designMonth));
                                        onUpdateReviewCost(updated);
                                        setConfirmDeleteKey(null);
                                      }}
                                      className="min-h-[42px] px-3 bg-rose-600 text-white rounded-xl text-xs font-bold"
                                    >
                                      {tr('Ya', 'Yes', 'はい')}
                                    </button>
                                    <button
                                      onClick={() => setConfirmDeleteKey(null)}
                                      className="min-h-[42px] px-3 bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                                    >
                                      {tr('Batal', 'Cancel', 'キャンセル')}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setConfirmDeleteKey(delKey)}
                                    className="min-h-[42px] px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
                                  >
                                    {tr('Hapus', 'Delete', '削除')}
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs bg-white">
                    <thead>
                      <tr className="bg-white text-black text-center font-bold">
                        <th className="p-2 border border-black w-12" rowSpan={2}>{tr('No', 'No', 'No')}</th>
                        <th className="p-2 border border-black min-w-[180px]" rowSpan={2}>{tr('Customer', 'Customer', '顧客')}</th>
                        <th className="p-2 border border-black min-w-[220px]" rowSpan={2}>{tr('Nama Project', 'Project Name', '案件名')}</th>
                        <th className="p-2 border border-black" colSpan={2}>{tr('Efficiency Design', 'Design Efficiency', '設計コスト効率')}</th>
                        <th className="p-2 border border-black w-32" rowSpan={2}>{tr('Efisiensi (%)', 'Efficiency (%)', '効率 (%)')}</th>
                        <th className="p-2 border border-black w-36" rowSpan={2}>{tr('Aksi', 'Action', '操作')}</th>
                      </tr>
                      <tr className="bg-white text-black text-center font-bold">
                        <th className="p-2 border border-black min-w-[160px]">{tr('Anggaran Design', 'Design Budget', '設計予算')}</th>
                        <th className="p-2 border border-black min-w-[180px]">{tr('Pengeluaran Design', 'Design Expense', '設計支出')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black text-black">
                      {recapProjects.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-4 text-center italic text-slate-500 border border-black">
                            {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                          </td>
                        </tr>
                      ) : (
                        recapProjects.map((p, i) => {
                          const item = reviewCostList.find((c) => c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === designMonth);
                          const anggaran = item?.anggaran || 0;
                          const totalExp = item ? item.pengeluaran.reduce((sum, e) => sum + e.amount, 0) : 0;
                          const effPercent = anggaran > 0 ? ((totalExp / anggaran) * 100).toFixed(1) : '-';

                          return (
                            <tr key={p.SPK || i} className="hover:bg-amber-50/40">
                              <td className="p-2 text-center border border-black font-semibold">{i + 1}</td>
                              <td className="p-2 border border-black font-medium">{p.Customer}</td>
                              <td className="p-2 border border-black font-medium">{p['Nama Project']}</td>
                              <td className="p-2 border border-black text-right font-mono font-semibold">
                                {anggaran > 0 ? `Rp ${anggaran.toLocaleString('id-ID')}` : '-'}
                              </td>
                              <td className="p-2 border border-black text-right font-mono font-semibold">
                                {totalExp > 0 ? `Rp ${totalExp.toLocaleString('id-ID')}` : '-'}
                              </td>
                              <td className="p-2 border border-black text-center font-mono font-bold text-amber-700">
                                {effPercent !== '-' ? `${effPercent}%` : '-'}
                              </td>
                              <td className="p-2 border border-black text-center">
                                {isReadOnly ? (
                                  <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                                ) : (
                                  <div className="flex items-center justify-center space-x-1.5">
                                    <button
                                      onClick={() => {
                                        setCostModalProject(p);
                                        setModalAnggaranInput(anggaran ? String(anggaran) : '10000000');
                                        setModalExpenseDescInput('');
                                        setModalExpenseAmountInput('');
                                      }}
                                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-semibold shadow-sm transition"
                                    >
                                      {tr('Edit', 'Edit', '編集')}
                                    </button>
                                    {canDelete && (
                                      confirmDeleteKey === `cost_table_${p.SPK || i}` ? (
                                        <div className="flex items-center space-x-1">
                                          <button
                                            onClick={() => {
                                              const updated = reviewCostList.filter((c) => !(c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === designMonth));
                                              onUpdateReviewCost(updated);
                                              setConfirmDeleteKey(null);
                                            }}
                                            className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold"
                                          >
                                            {tr('Ya', 'Yes', 'はい')}
                                          </button>
                                          <button
                                            onClick={() => setConfirmDeleteKey(null)}
                                            className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-semibold"
                                          >
                                            {tr('Batal', 'Cancel', 'キャンセル')}
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          onClick={() => setConfirmDeleteKey(`cost_table_${p.SPK || i}`)}
                                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] font-semibold shadow-sm transition"
                                        >
                                          {tr('Hapus', 'Delete', '削除')}
                                        </button>
                                      )
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                      {/* Baris kosong pelengkap visual tabel */}
                      {Array.from({ length: Math.max(0, 19 - recapProjects.length) }).map((_, idx) => (
                        <tr key={`blank-cost-${idx}`} className="h-7 text-black">
                          <td className="p-2 text-center border border-black font-semibold text-slate-400">{recapProjects.length + idx + 1}</td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Formula Footer Cost Efficiency */}
                <div className="border-t-2 border-black bg-white p-3 space-y-3 text-xs text-black">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center space-x-2 font-serif text-[13px]">
                      <span className="font-bold">{tr('Formula', 'Formula', '計算式')}</span>
                      <span className="font-bold">=</span>
                      <div className="inline-flex flex-col items-center text-center">
                        <span className="border-b border-black px-2 pb-0.5 font-medium">{tr('Total Realisasi Biaya Design', 'Total Actual Design Cost', '設計費用実績合計')}</span>
                        <span className="pt-0.5 font-medium">{tr('total Anggaran Design', 'Total Design Budget', '総設計予算')}</span>
                      </div>
                      <span className="font-bold">x100%</span>
                    </div>
                    <div className="font-bold text-sm bg-slate-50 px-3 py-1.5 rounded border border-black">
                      {tr('Target = ≤ 95%', 'Target = ≤ 95%', '目標 = ≤ 95%')}
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#facc15] bg-amber-400 text-black font-bold text-center text-sm border border-black tracking-wide">
                    {tr('Design Cost Efisiensi', 'Design Cost Efficiency', '設計コスト効率')} = {calculatedCategoryScore}%
                  </div>
                </div>
              </div>
            )}

            {/* KATEGORI 5: DESIGN ERROR RATE (≤ 2%) */}
            {designCategory === 'designErrorRate' && (
              <div className="border-2 border-black rounded-xl overflow-hidden bg-white shadow-sm">
                {/* Red Title Bar */}
                <div className="bg-[#dc2626] bg-red-600 text-white py-2.5 px-4 text-center font-bold text-sm tracking-wide border-b border-black">
                  {tr('Drawing/Design Error Rate (Tingkat Kesalahan Design)', 'Drawing/Design Error Rate', '図面/設計エラー率')}
                </div>

                {/* Mobile Cards: Design Error Rate */}
                <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50">
                  {recapProjects.length === 0 ? (
                    <div className="p-4 text-center italic text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                      {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                    </div>
                  ) : (
                    recapProjects.map((p, i) => {
                      const item = reviewErrorList.find((e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === designMonth);
                      const totalDrawing = Number(p['Qty Drawing'] || 0);
                      const errorCount = item ? item.errors.length : 0;
                      const errRate = totalDrawing > 0 ? ((errorCount / totalDrawing) * 100).toFixed(1) : '0.0';
                      const delKey = `err_recap_${p.SPK || i}`;
                      return (
                        <div key={p.SPK || i} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2 shadow-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-slate-400">#{i + 1} • {p.Customer}</span>
                              <h4 className="text-xs font-extrabold text-slate-900">{p['Nama Project']}</h4>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-mono text-[11px] font-bold shrink-0">
                              {errRate}%
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-rose-50/40 p-2 rounded-lg border border-rose-200/70 font-mono">
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Total Drawing', 'Total Drawings', '総図面数')}</span>
                              <strong className="text-slate-900">{totalDrawing}</strong>
                            </div>
                            <div>
                              <span className="block text-[10px] font-sans text-slate-500">{tr('Revisi / Error', 'Revision / Error', '修正 / エラー')}</span>
                              <strong className={errorCount > 0 ? 'text-rose-600' : 'text-slate-700'}>
                                {errorCount > 0 ? `${errorCount} ${tr('revisi', 'revisions', '件修正')}` : '0'}
                              </strong>
                            </div>
                          </div>
                          {!isReadOnly && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                onClick={() => {
                                  setErrorModalProject(p);
                                  setModalPartNameInput('');
                                  setModalFeedbackErrorInput('');
                                }}
                                className="flex-1 min-h-[42px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold"
                              >
                                {tr('Kelola Error Drawing', 'Manage Drawing Errors', '図面エラー管理')}
                              </button>
                              {canDelete && (
                                confirmDeleteKey === delKey ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => {
                                        const updated = reviewErrorList.filter((e) => !(e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === designMonth));
                                        onUpdateReviewError(updated);
                                        setConfirmDeleteKey(null);
                                      }}
                                      className="min-h-[42px] px-3 bg-rose-600 text-white rounded-xl text-xs font-bold"
                                    >
                                      {tr('Ya', 'Yes', 'はい')}
                                    </button>
                                    <button
                                      onClick={() => setConfirmDeleteKey(null)}
                                      className="min-h-[42px] px-3 bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                                    >
                                      {tr('Batal', 'Cancel', 'キャンセル')}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setConfirmDeleteKey(delKey)}
                                    className="min-h-[42px] px-4 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
                                  >
                                    {tr('Hapus', 'Delete', '削除')}
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs bg-white">
                    <thead>
                      <tr className="bg-white text-black text-center font-bold">
                        <th className="p-2 border border-black w-12" rowSpan={2}>{tr('No', 'No', 'No')}</th>
                        <th className="p-2 border border-black min-w-[180px]" rowSpan={2}>{tr('Customer', 'Customer', '顧客')}</th>
                        <th className="p-2 border border-black min-w-[220px]" rowSpan={2}>{tr('Nama Project', 'Project Name', '案件名')}</th>
                        <th className="p-2 border border-black" colSpan={2}>{tr('Review Design', 'Design Review', '設計レビュー')}</th>
                        <th className="p-2 border border-black w-32" rowSpan={2}>{tr('Efisiensi (%)', 'Error Rate (%)', 'エラー率 (%)')}</th>
                        <th className="p-2 border border-black w-36" rowSpan={2}>{tr('Aksi', 'Action', '操作')}</th>
                      </tr>
                      <tr className="bg-white text-black text-center font-bold">
                        <th className="p-2 border border-black min-w-[140px]">{tr('Total Drawing', 'Total Drawings', '総図面数')}</th>
                        <th className="p-2 border border-black min-w-[180px]">{tr('Revisi Drawing/Design', 'Drawing/Design Revisions', '設計・図面修正')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black text-black">
                      {recapProjects.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-4 text-center italic text-slate-500 border border-black">
                            {tr(`Tidak ada data proyek di dashboard monitoring pada bulan ${formatMonth(designMonth)}.`, `No monitoring project data found for ${formatMonth(designMonth)}.`, `${formatMonth(designMonth)}の監視案件データがありません。`)}
                          </td>
                        </tr>
                      ) : (
                        recapProjects.map((p, i) => {
                          const item = reviewErrorList.find((e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === designMonth);
                          const totalDrawing = Number(p['Qty Drawing'] || 0);
                          const errorCount = item ? item.errors.length : 0;
                          const errRate = totalDrawing > 0 ? ((errorCount / totalDrawing) * 100).toFixed(1) : '0.0';

                          return (
                            <tr key={p.SPK || i} className="hover:bg-red-50/40">
                              <td className="p-2 text-center border border-black font-semibold">{i + 1}</td>
                              <td className="p-2 border border-black font-medium">{p.Customer}</td>
                              <td className="p-2 border border-black font-medium">{p['Nama Project']}</td>
                              <td className="p-2 border border-black text-center font-mono font-semibold">
                                {totalDrawing}
                              </td>
                              <td className="p-2 border border-black text-center font-mono font-semibold">
                                {errorCount > 0 ? (
                                  <span className="text-rose-600 font-bold">{errorCount} {tr('revisi', 'revisions', '件修正')}</span>
                                ) : (
                                  <span className="text-slate-400">0</span>
                                )}
                              </td>
                              <td className="p-2 border border-black text-center font-mono font-bold text-rose-600">
                                {errRate}%
                              </td>
                              <td className="p-2 border border-black text-center">
                                {isReadOnly ? (
                                  <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                                ) : (
                                  <div className="flex items-center justify-center space-x-1.5">
                                    <button
                                      onClick={() => {
                                        setErrorModalProject(p);
                                        setModalPartNameInput('');
                                        setModalFeedbackErrorInput('');
                                      }}
                                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-semibold shadow-sm transition"
                                    >
                                      {tr('Edit', 'Edit', '編集')}
                                    </button>
                                    {canDelete && (
                                      confirmDeleteKey === `err_table_${p.SPK || i}` ? (
                                        <div className="flex items-center space-x-1">
                                          <button
                                            onClick={() => {
                                              const updated = reviewErrorList.filter((e) => !(e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === designMonth));
                                              onUpdateReviewError(updated);
                                              setConfirmDeleteKey(null);
                                            }}
                                            className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold"
                                          >
                                            {tr('Ya', 'Yes', 'はい')}
                                          </button>
                                          <button
                                            onClick={() => setConfirmDeleteKey(null)}
                                            className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-semibold"
                                          >
                                            {tr('Batal', 'Cancel', 'キャンセル')}
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          onClick={() => setConfirmDeleteKey(`err_table_${p.SPK || i}`)}
                                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] font-semibold shadow-sm transition"
                                        >
                                          {tr('Hapus', 'Delete', '削除')}
                                        </button>
                                      )
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                      {/* Baris kosong pelengkap visual tabel */}
                      {Array.from({ length: Math.max(0, 19 - recapProjects.length) }).map((_, idx) => (
                        <tr key={`blank-err-${idx}`} className="h-7 text-black">
                          <td className="p-2 text-center border border-black font-semibold text-slate-400">{recapProjects.length + idx + 1}</td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                          <td className="p-2 border border-black"></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Sub-bar keterangan dari format foto */}
                <div className="border-t-2 border-b-2 border-black bg-slate-50 py-1.5 px-3 text-center text-xs font-semibold text-slate-700 italic">
                  {tr('(Total semua Drawing Setiap Bulan/total drawing yang turun ke produksi)', '(Total Drawings per Month / total drawings released to production)', '(月間総図面数 / 製造出図数)')}
                </div>

                {/* Formula Footer Design Error Rate */}
                <div className="bg-white p-3 space-y-3 text-xs text-black">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center space-x-2 font-serif text-[13px]">
                      <span className="font-bold">{tr('Formula', 'Formula', '計算式')}</span>
                      <span className="font-bold">=</span>
                      <div className="inline-flex flex-col items-center text-center">
                        <span className="border-b border-black px-2 pb-0.5 font-medium">{tr('Total kasus drawing error/revisi yang di temukan di produksi', 'Total drawing errors/revisions found in production', '製造工程で発見された図面エラー・修正件数')}</span>
                        <span className="pt-0.5 font-medium">{tr('total Drawing yang turun ke produksi', 'Total drawings released to production', '製造へ出図された総図面数')}</span>
                      </div>
                      <span className="font-bold">x100%</span>
                    </div>
                    <div className="font-bold text-sm bg-slate-50 px-3 py-1.5 rounded border border-black">
                      {tr('Target = ≤ 2%', 'Target = ≤ 2%', '目標 = ≤ 2%')}
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#dc2626] bg-red-600 text-white font-bold text-center text-sm border border-black tracking-wide">
                    {tr('Design Error Rate', 'Design Error Rate', '設計エラー率')} = {calculatedCategoryScore}%
                  </div>
                </div>
              </div>
            )}

            {isComplianceCategory && (
              <div className="p-3 sm:p-4 bg-slate-50/60">
                <KpiCompliancePanel
                  category={designCategory as KpiComplianceCategory}
                  year={activeYear}
                  monthShort={designMonthShort}
                  monthFull={designMonth}
                  workspace={safeComplianceWorkspace}
                  onSaveWorkspace={(next, activityMessage) => {
                    onSaveKpiComplianceWorkspace?.(next, activityMessage);
                  }}
                  staffAccounts={staffAccounts}
                  canEdit={!isReadOnly && canAccessFullKpiCdr && !!onSaveKpiComplianceWorkspace}
                  canExport={Boolean(rolePermissions.exportData)}
                  actorLabel={actorLabel || userRole}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 5: REVIEW COST (MANAGER & SUPERVISOR) */}
      {activeTab === 'reviewCost' && canAccessFullKpiCdr && rolePermissions.reviewCost && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800 flex items-center space-x-2">
                <DollarSign className="w-5 h-5 text-amber-500 shrink-0" />
                <span>{tr('Dashboard Review Cost Engineering', 'Engineering Cost Review Dashboard', 'エンジニアリングコスト評価ダッシュボード')}</span>
              </h3>
              <p className="text-xs text-slate-500">
                {tr('Kelola anggaran vs rincian pengeluaran per project (Sumber data Efisiensi Biaya Desain)', 'Manage budget vs itemized expenses per project (Design Cost Efficiency source)', '案件ごとの予算と支出明細を管理（設計コスト効率のデータ元）')}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full md:w-auto">
              <label className="text-xs font-semibold text-slate-600 shrink-0">{tr('Pilih Bulan:', 'Select Month:', '月を選択:')}</label>
              <select
                value={costMonth}
                onChange={(e) => setCostMonth(e.target.value)}
                className="flex-1 sm:flex-none text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 min-h-[42px] sm:min-h-0 font-semibold text-amber-800 focus:ring-2 focus:ring-amber-500 focus:outline-none"
              >
                {MONTH_NAMES.map((m) => (
                  <option key={m} value={MONTH_FULL_NAMES[m]}>{formatMonth(MONTH_FULL_NAMES[m])}</option>
                ))}
              </select>
              {rolePermissions.exportData && (
                <button
                  type="button"
                  onClick={handleExportReviewCostPDF}
                  className="px-3.5 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm flex items-center space-x-1.5 transition cursor-pointer"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span>{tr('Cetak PDF', 'Print PDF', 'PDF印刷')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="border-2 border-black rounded-xl overflow-hidden bg-white shadow-sm">
            {/* Title Bar matching Review_Cost_Engineering.png */}
            <div className="bg-[#facc15] bg-amber-400 text-black py-2.5 px-4 text-center font-bold text-sm tracking-wide border-b border-black">
              {tr('Dashboard Review Cost Engineering', 'Engineering Cost Review Dashboard', 'エンジニアリングコスト評価ダッシュボード')}
            </div>

            {/* Mobile Cards for Review Cost */}
            <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50">
              {costProjects.length === 0 ? (
                <div className="p-4 text-center italic text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                  {tr(`Tidak ada data proyek di bulan ${formatMonth(costMonth)}.`, `No project data in ${formatMonth(costMonth)}.`, `${formatMonth(costMonth)}の案件データはありません。`)}
                </div>
              ) : (
                costProjects.map((p, pIdx) => {
                  const entry = reviewCostList.find((c) => c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === costMonth);
                  const anggaran = entry?.anggaran || 0;
                  const pengeluaran = entry?.pengeluaran || [];
                  const totalExp = pengeluaran.reduce((s, x) => s + x.amount, 0);
                  return (
                    <div key={p.SPK || pIdx} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold text-slate-400">#{pIdx + 1} • {p.Customer}</span>
                          <h4 className="text-xs font-extrabold text-slate-900">{p['Nama Project']}</h4>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-yellow-100 border border-yellow-300 font-mono text-[11px] font-bold text-slate-900 shrink-0">
                          Rp {totalExp.toLocaleString('id-ID')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs bg-amber-50/50 px-2.5 py-2 rounded-lg border border-amber-200/70">
                        <span className="text-slate-600 font-semibold">{tr('Anggaran Design', 'Design Budget', '設計予算')}</span>
                        <span className="font-mono font-bold text-slate-900">
                          Rp {anggaran > 0 ? anggaran.toLocaleString('id-ID') : '0'}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {tr(`Rincian Pengeluaran (${pengeluaran.length})`, `Expense Breakdown (${pengeluaran.length})`, `支出明細 (${pengeluaran.length})`)}
                        </span>
                        {pengeluaran.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic">{tr('Belum ada rincian pengeluaran', 'No expense breakdown yet', '支出明細はまだありません')}</p>
                        ) : (
                          <div className="space-y-1">
                            {pengeluaran.map((exp) => (
                              <div key={exp.id} className="flex items-center justify-between text-[11px] bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
                                <span className="font-medium text-slate-800 truncate pr-2">{exp.desc}</span>
                                <div className="flex items-center space-x-2 shrink-0">
                                  <span className="font-mono font-bold text-slate-900">Rp {exp.amount.toLocaleString('id-ID')}</span>
                                  {!isReadOnly && canDelete && (
                                    <button
                                      onClick={() => {
                                        const updated = reviewCostList.map((c) => {
                                          if (c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === costMonth) {
                                            return { ...c, pengeluaran: c.pengeluaran.filter((x) => x.id !== exp.id) };
                                          }
                                          return c;
                                        });
                                        onUpdateReviewCost(updated);
                                      }}
                                      className="text-rose-500 hover:text-rose-700 font-bold px-1"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {!isReadOnly && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            onClick={() => {
                              setCostModalProject(p);
                              setModalAnggaranInput(anggaran ? String(anggaran) : '10000000');
                              setModalExpenseDescInput('');
                              setModalExpenseAmountInput('');
                            }}
                            className="min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold"
                          >
                            {tr('+ Tambah Biaya', '+ Add Expense', '+ 費用追加')}
                          </button>
                          <button
                            onClick={() => {
                              setModalSubmitNotice(null);
                              setCostModalProject(p);
                              setModalAnggaranInput(anggaran ? String(anggaran) : '10000000');
                              setModalExpenseDescInput('');
                              setModalExpenseAmountInput('');
                            }}
                            className="min-h-[42px] bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold"
                          >
                            {tr('Edit Anggaran', 'Edit Budget', '予算編集')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs bg-white">
                <thead>
                  <tr className="bg-[#dcfce7] text-black text-center font-bold border-b border-black">
                    <th className="p-2 border border-black w-12">{tr('No', 'No', 'No')}</th>
                    <th className="p-2 border border-black min-w-[180px]">{tr('Customer', 'Customer', '顧客')}</th>
                    <th className="p-2 border border-black min-w-[200px]">{tr('Nama Project', 'Project Name', '案件名')}</th>
                    <th className="p-2 border border-black min-w-[200px]">{tr('Anggaran Design', 'Design Budget', '設計予算')}</th>
                    <th className="p-2 border border-black min-w-[300px]">{tr('Pengeluaran Design', 'Design Expense', '設計支出')}</th>
                    <th className="p-2 border border-black min-w-[180px]">{tr('Total', 'Total', '合計')}</th>
                    <th className="p-2 border border-black w-36">{tr('Aksi', 'Action', '操作')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black text-black">
                  {costProjects.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-4 text-center italic text-slate-500 border border-black">
                        {tr(`Tidak ada data proyek di bulan ${formatMonth(costMonth)}.`, `No project data in ${formatMonth(costMonth)}.`, `${formatMonth(costMonth)}の案件データはありません。`)}
                      </td>
                    </tr>
                  ) : (
                    costProjects.map((p, pIdx) => {
                      const entry = reviewCostList.find((c) => c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === costMonth);
                      const anggaran = entry?.anggaran || 0;
                      const pengeluaran = entry?.pengeluaran || [];
                      const totalExp = pengeluaran.reduce((s, x) => s + x.amount, 0);
                      const rowCount = Math.max(1, pengeluaran.length);

                      if (pengeluaran.length === 0) {
                        return (
                          <tr key={p.SPK || pIdx} className="hover:bg-amber-50/30">
                            <td className="p-2 text-center border border-black font-semibold">{pIdx + 1}</td>
                            <td className="p-2 border border-black font-medium">{p.Customer}</td>
                            <td className="p-2 border border-black font-medium">{p['Nama Project']}</td>
                            <td className="p-2 border border-black">
                              <div className="flex justify-between items-center font-mono font-semibold px-1">
                                <span>Rp</span>
                                <span>{anggaran > 0 ? anggaran.toLocaleString('id-ID') : '0,00'}</span>
                              </div>
                            </td>
                            <td className="p-2 border border-black text-slate-400 italic text-[11px]">
                              {tr('Belum ada rincian pengeluaran', 'No expense breakdown yet', '支出明細はまだありません')}
                            </td>
                            <td className="p-2 border border-black">
                              <div className="border-2 border-black p-1 text-right font-mono font-bold bg-yellow-50/60">
                                <span>Rp {totalExp.toLocaleString('id-ID')},00</span>
                              </div>
                            </td>
                            <td className="p-2 border border-black text-center">
                              {isReadOnly ? (
                                <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                              ) : (
                                <div className="flex items-center justify-center space-x-1">
                                  <button
                                    onClick={() => {
                                      setCostModalProject(p);
                                      setModalAnggaranInput(anggaran ? String(anggaran) : '10000000');
                                      setModalExpenseDescInput('');
                                      setModalExpenseAmountInput('');
                                    }}
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-semibold transition"
                                  >
                                    {tr('+ Tambah Biaya', '+ Add Expense', '+ 費用追加')}
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      }

                      return pengeluaran.map((exp, expIdx) => {
                        const isFirst = expIdx === 0;
                        const isLast = expIdx === pengeluaran.length - 1;

                        return (
                          <tr key={exp.id || expIdx} className="hover:bg-amber-50/30">
                            {isFirst && (
                              <>
                                <td className="p-2 text-center border border-black font-semibold align-top" rowSpan={rowCount}>
                                  {pIdx + 1}
                                </td>
                                <td className="p-2 border border-black font-medium align-top" rowSpan={rowCount}>
                                  {p.Customer}
                                </td>
                                <td className="p-2 border border-black font-medium align-top" rowSpan={rowCount}>
                                  {p['Nama Project']}
                                </td>
                                <td className="p-2 border border-black align-top" rowSpan={rowCount}>
                                  <div className="flex justify-between items-center font-mono font-semibold px-1">
                                    <span>Rp</span>
                                    <span>{anggaran > 0 ? anggaran.toLocaleString('id-ID') : '0,00'}</span>
                                  </div>
                                </td>
                              </>
                            )}

                            {/* Pengeluaran Design: Keterangan | Nominal */}
                            <td className="p-2 border border-black">
                              <div className="flex justify-between items-center text-xs">
                                <span className="font-medium text-slate-800">{exp.desc}</span>
                                <div className="flex items-center space-x-2 font-mono font-semibold text-slate-900">
                                  <span>Rp {exp.amount.toLocaleString('id-ID')},00</span>
                                  {!isReadOnly && canDelete && (
                                    <button
                                      onClick={() => {
                                        const updated = reviewCostList.map((c) => {
                                          if (c.customer === p.Customer && c.projectName === p['Nama Project'] && c.month === costMonth) {
                                            return { ...c, pengeluaran: c.pengeluaran.filter((x) => x.id !== exp.id) };
                                          }
                                          return c;
                                        });
                                        onUpdateReviewCost(updated);
                                      }}
                                      className="text-rose-500 hover:text-rose-700 ml-1"
                                      title={tr('Hapus rincian ini', 'Delete this item', 'この明細を削除')}
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Total with thick border box at last row */}
                            <td className="p-2 border border-black align-bottom">
                              {isLast ? (
                                <div className="border-2 border-black p-1 text-right font-mono font-bold bg-yellow-50/80">
                                  <span>Rp {totalExp.toLocaleString('id-ID')},00</span>
                                </div>
                              ) : null}
                            </td>

                            {isFirst && (
                              <td className="p-2 border border-black text-center align-middle" rowSpan={rowCount}>
                                {isReadOnly ? (
                                  <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                                ) : (
                                  <div className="flex flex-col items-center justify-center space-y-1">
                                    <button
                                      onClick={() => {
                                        setCostModalProject(p);
                                        setModalAnggaranInput(anggaran ? String(anggaran) : '10000000');
                                        setModalExpenseDescInput('');
                                        setModalExpenseAmountInput('');
                                      }}
                                      className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-semibold w-full transition"
                                    >
                                      {tr('+ Tambah Biaya', '+ Add Expense', '+ 費用追加')}
                                    </button>
                                    <button
                                      onClick={() => {
                                        setModalSubmitNotice(null);
                                        setCostModalProject(p);
                                        setModalAnggaranInput(anggaran ? String(anggaran) : '10000000');
                                        setModalExpenseDescInput('');
                                        setModalExpenseAmountInput('');
                                      }}
                                      className="px-2 py-0.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-[10px] font-semibold w-full transition"
                                    >
                                      {tr('Edit Anggaran', 'Edit Budget', '予算編集')}
                                    </button>
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      });
                    })
                  )}

                  {/* Blank rows filling up to 15 rows like photo */}
                  {Array.from({ length: Math.max(0, 15 - costProjects.length) }).map((_, idx) => (
                    <tr key={`blank-rcost-${idx}`} className="h-7 text-black">
                      <td className="p-2 text-center border border-black font-semibold text-slate-400">{costProjects.length + idx + 1}</td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 6: REVIEW ERROR (MANAGER & SUPERVISOR) */}
      {activeTab === 'reviewError' && canAccessFullKpiCdr && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800 flex items-center space-x-2">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                <span>{tr('Dashboard Review Drawing & Design Error', 'Drawing & Design Error Review Dashboard', '図面・設計エラー評価ダッシュボード')}</span>
              </h3>
              <p className="text-xs text-slate-500">
                {tr('Pencatatan rincian kesalahan drawing yang ditemukan saat trial atau produksi manufaktur', 'Logging drawing error details found during trial or manufacturing production', '試作・製造工程で発見された図面エラー明細の記録')}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full md:w-auto">
              <label className="text-xs font-semibold text-slate-600 shrink-0">{tr('Pilih Bulan:', 'Select Month:', '月を選択:')}</label>
              <select
                value={errorMonth}
                onChange={(e) => setErrorMonth(e.target.value)}
                className="flex-1 sm:flex-none text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 min-h-[42px] sm:min-h-0 font-semibold text-rose-700 focus:ring-2 focus:ring-rose-500 focus:outline-none"
              >
                {MONTH_NAMES.map((m) => (
                  <option key={m} value={MONTH_FULL_NAMES[m]}>{formatMonth(MONTH_FULL_NAMES[m])}</option>
                ))}
              </select>
              {rolePermissions.exportData && (
                <button
                  type="button"
                  onClick={handleExportReviewErrorPDF}
                  className="px-3.5 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm flex items-center space-x-1.5 transition cursor-pointer"
                >
                  <FileDown className="w-4 h-4 shrink-0" />
                  <span>{tr('Cetak PDF', 'Print PDF', 'PDF印刷')}</span>
                </button>
              )}
            </div>
          </div>

          <div className="border-2 border-black rounded-xl overflow-hidden bg-white shadow-sm">
            {/* Title Bar matching Review_Drawing___Design_Error.png */}
            <div className="bg-[#dc2626] bg-red-600 text-white py-2.5 px-4 text-center font-bold text-sm tracking-wide border-b border-black">
              {tr('Review Drawing/Design Error', 'Drawing/Design Error Review', '図面・設計エラー評価')}
            </div>

            {/* Mobile Cards for Review Error */}
            <div className="md:hidden p-2.5 space-y-2.5 bg-slate-50">
              {errorProjects.length === 0 ? (
                <div className="p-4 text-center italic text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                  {tr(`Tidak ada data proyek di bulan ${formatMonth(errorMonth)}.`, `No project data in ${formatMonth(errorMonth)}.`, `${formatMonth(errorMonth)}の案件データはありません。`)}
                </div>
              ) : (
                <>
                  {errorProjects.map((p, pIdx) => {
                    const entry = reviewErrorList.find((e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth);
                    const errors = entry?.errors || [];
                    const delKey = `rerr_mob_${p.SPK || pIdx}`;
                    return (
                      <div key={p.SPK || pIdx} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-slate-400">#{pIdx + 1} • {p.Customer}</span>
                            <h4 className="text-xs font-extrabold text-slate-900">{p['Nama Project']}</h4>
                          </div>
                          <div className="flex items-center space-x-1.5 shrink-0">
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[10px] font-bold text-slate-700">
                              {tr('Qty:', 'Qty:', '枚数:')} {p['Qty Drawing'] || 0}
                            </span>
                            <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                              errors.length > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                            }`}>
                              {errors.length} {tr('Err', 'Err', '件')}
                            </span>
                          </div>
                        </div>

                        {errors.length === 0 ? (
                          <p className="text-[11px] text-emerald-700 font-semibold italic bg-emerald-50/60 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                            {tr('✓ Zero Error (Tidak Ada Revisi)', '✓ Zero Error (No Revision)', '✓ エラーゼロ（修正なし）')}
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {errors.map((err, errIdx) => (
                              <div key={err.id || errIdx} className="p-2 bg-rose-50/40 rounded-lg border border-rose-200/80 flex items-start justify-between gap-2 text-[11px]">
                                <div>
                                  <span className="font-bold text-slate-800">{errIdx + 1}. {err.partName}</span>
                                  <p className="text-slate-600 mt-0.5">{err.feedback}</p>
                                </div>
                                {!isReadOnly && canDelete && (
                                  <button
                                    onClick={() => {
                                      const updated = reviewErrorList.map((e) => {
                                        if (e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth) {
                                          return { ...e, errors: e.errors.filter((x) => x.id !== err.id) };
                                        }
                                        return e;
                                      });
                                      onUpdateReviewError(updated);
                                    }}
                                    className="text-rose-600 font-bold px-1.5 py-0.5"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {!isReadOnly && (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => {
                                setErrorModalProject(p);
                                setModalPartNameInput('');
                                setModalFeedbackErrorInput('');
                              }}
                              className="flex-1 min-h-[42px] bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
                            >
                              {tr('+ Tambah Error', '+ Add Error', '+ エラー追加')}
                            </button>
                            {canDelete && errors.length > 0 && (
                              confirmDeleteKey === delKey ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => {
                                      const updated = reviewErrorList.filter((e) => !(e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth));
                                      onUpdateReviewError(updated);
                                      setConfirmDeleteKey(null);
                                    }}
                                    className="min-h-[42px] px-3 bg-rose-600 text-white rounded-xl text-xs font-bold"
                                  >
                                    {tr('Ya', 'Yes', 'はい')}
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteKey(null)}
                                    className="min-h-[42px] px-3 bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                                  >
                                    {tr('Batal', 'Cancel', 'キャンセル')}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteKey(delKey)}
                                  className="min-h-[42px] px-3 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold"
                                >
                                  {tr('Hapus Semua', 'Delete All', 'すべて削除')}
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Mobile Summary Bar */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="bg-red-600 text-white p-2.5 rounded-xl text-center">
                      <span className="block text-[10px] font-semibold opacity-90">{tr('Total Qty Drawing', 'Total Drawing Qty', '総図面枚数')}</span>
                      <span className="font-mono font-extrabold text-sm">
                        {errorProjects.reduce((s, p) => s + Number(p['Qty Drawing'] || 0), 0)}
                      </span>
                    </div>
                    <div className="bg-red-600 text-white p-2.5 rounded-xl text-center">
                      <span className="block text-[10px] font-semibold opacity-90">{tr('Total Revisi Bulan Ini', 'Monthly Total Revisions', '今月の総修正件数')}</span>
                      <span className="font-mono font-extrabold text-sm">
                        {errorProjects.reduce((s, p) => {
                          const entry = reviewErrorList.find((e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth);
                          return s + (entry ? entry.errors.length : 0);
                        }, 0)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs bg-white">
                <thead>
                  {/* Tier 1 Header */}
                  <tr className="bg-[#fed7aa] text-black text-center font-bold">
                    <th className="p-2 border border-black w-12" rowSpan={3}>{tr('No', 'No', 'No')}</th>
                    <th className="p-2 border border-black min-w-[170px]" rowSpan={3}>{tr('Customer', 'Customer', '顧客')}</th>
                    <th className="p-2 border border-black min-w-[190px]" rowSpan={3}>{tr('Nama Project', 'Project Name', '案件名')}</th>
                    <th className="p-2 border border-black w-24" rowSpan={3}>{tr('Qty Drawing', 'Drawing Qty', '図面枚数')}</th>
                    <th className="p-2 border border-black bg-[#bae6fd]" colSpan={4}>{tr('Review Design', 'Design Review', '設計レビュー')}</th>
                    <th className="p-2 border border-black w-36" rowSpan={3}>{tr('Aksi', 'Action', '操作')}</th>
                  </tr>
                  {/* Tier 2 Header */}
                  <tr className="bg-[#e0f2fe] text-black text-center font-bold">
                    <th className="p-2 border border-black" colSpan={4}>{tr('Revisi Drawing/Design', 'Drawing/Design Revisions', '図面・設計修正')}</th>
                  </tr>
                  {/* Tier 3 Header */}
                  <tr className="bg-[#dcfce7] text-black text-center font-bold">
                    <th className="p-1.5 border border-black w-12">NO</th>
                    <th className="p-1.5 border border-black min-w-[150px]">{tr('Part Name', 'Part Name', '部品名')}</th>
                    <th className="p-1.5 border border-black min-w-[220px]">{tr('Feedback Drawing/Design', 'Drawing/Design Feedback', '図面・設計フィードバック')}</th>
                    <th className="p-1.5 border border-black min-w-[160px]">{tr('Total', 'Total', '合計')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black text-black">
                  {errorProjects.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-4 text-center italic text-slate-500 border border-black">
                        {tr(`Tidak ada data proyek di bulan ${formatMonth(errorMonth)}.`, `No project data in ${formatMonth(errorMonth)}.`, `${formatMonth(errorMonth)}の案件データはありません。`)}
                      </td>
                    </tr>
                  ) : (
                    errorProjects.map((p, pIdx) => {
                      const entry = reviewErrorList.find((e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth);
                      const errors = entry?.errors || [];
                      const rowCount = Math.max(1, errors.length);

                      if (errors.length === 0) {
                        return (
                          <tr key={p.SPK || pIdx} className="hover:bg-red-50/20">
                            <td className="p-2 text-center border border-black font-semibold">{pIdx + 1}</td>
                            <td className="p-2 border border-black font-medium">{p.Customer}</td>
                            <td className="p-2 border border-black font-medium">{p['Nama Project']}</td>
                            <td className="p-2 border border-black text-center font-bold font-mono">{p['Qty Drawing'] || 0}</td>
                            <td className="p-2 border border-black text-center text-slate-400">-</td>
                            <td className="p-2 border border-black text-slate-400 italic text-[11px]">-</td>
                            <td className="p-2 border border-black text-emerald-700 italic font-semibold text-[11px]">
                              {tr('Zero Error (Tidak Ada Revisi)', 'Zero Error (No Revision)', 'エラーゼロ（修正なし）')}
                            </td>
                            <td className="p-2 border border-black">
                              <div className="border-2 border-black p-1 text-center font-mono font-bold bg-[#fef08a] text-black text-[11px]">
                                0
                              </div>
                            </td>
                            <td className="p-2 border border-black text-center">
                              {isReadOnly ? (
                                <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                              ) : (
                                <button
                                  onClick={() => {
                                    setErrorModalProject(p);
                                    setModalPartNameInput('');
                                    setModalFeedbackErrorInput('');
                                  }}
                                  className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[10px] font-semibold transition"
                                >
                                  {tr('+ Tambah Error', '+ Add Error', '+ エラー追加')}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      }

                      return errors.map((err, errIdx) => {
                        const isFirst = errIdx === 0;
                        const isLast = errIdx === errors.length - 1;

                        return (
                          <tr key={err.id || errIdx} className="hover:bg-red-50/20">
                            {isFirst && (
                              <>
                                <td className="p-2 text-center border border-black font-semibold align-top" rowSpan={rowCount}>
                                  {pIdx + 1}
                                </td>
                                <td className="p-2 border border-black font-medium align-top" rowSpan={rowCount}>
                                  {p.Customer}
                                </td>
                                <td className="p-2 border border-black font-medium align-top" rowSpan={rowCount}>
                                  {p['Nama Project']}
                                </td>
                                <td className="p-2 border border-black text-center font-bold font-mono align-top" rowSpan={rowCount}>
                                  {p['Qty Drawing'] || 0}
                                </td>
                              </>
                            )}

                            {/* Sub-rows of error */}
                            <td className="p-2 border border-black text-center font-mono font-semibold">{errIdx + 1}</td>
                            <td className="p-2 border border-black font-medium text-slate-800">{err.partName}</td>
                            <td className="p-2 border border-black text-slate-700">
                              <div className="flex justify-between items-center">
                                <span>{err.feedback}</span>
                                {!isReadOnly && canDelete && (
                                  <button
                                    onClick={() => {
                                      const updated = reviewErrorList.map((e) => {
                                        if (e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth) {
                                          return { ...e, errors: e.errors.filter((x) => x.id !== err.id) };
                                        }
                                        return e;
                                      });
                                      onUpdateReviewError(updated);
                                    }}
                                    className="text-rose-500 hover:text-rose-700 ml-2"
                                    title={tr('Hapus error ini', 'Delete this error', 'このエラーを削除')}
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            </td>

                            {/* Total Box per customer */}
                            <td className="p-2 border border-black align-bottom">
                              {isLast ? (
                                <div className="border-2 border-black p-1 text-center font-mono font-bold bg-[#fef08a] text-black text-[11px] leading-tight">
                                  <span>{errors.length}</span>
                                  <span className="block text-[9px] font-normal text-slate-700">{tr('(total drawing yang direvisi per kastamer)', '(total revised drawings per customer)', '(顧客別の総修正図面数)')}</span>
                                </div>
                              ) : null}
                            </td>

                            {isFirst && (
                              <td className="p-2 border border-black text-center align-middle" rowSpan={rowCount}>
                                {isReadOnly ? (
                                  <span className="text-[11px] text-slate-400 font-semibold">{tr('Read-Only', 'Read-Only', '閲覧専用')}</span>
                                ) : (
                                  <div className="flex flex-col items-center justify-center space-y-1">
                                    <button
                                      onClick={() => {
                                        setErrorModalProject(p);
                                        setModalPartNameInput('');
                                        setModalFeedbackErrorInput('');
                                      }}
                                      className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-[10px] font-semibold w-full transition"
                                    >
                                      {tr('+ Tambah Error', '+ Add Error', '+ エラー追加')}
                                    </button>
                                    {canDelete && (
                                      confirmDeleteKey === `rerr_tbl_${p.SPK || pIdx}` ? (
                                        <div className="flex items-center justify-center space-x-1">
                                          <button
                                            onClick={() => {
                                              const updated = reviewErrorList.filter((e) => !(e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth));
                                              onUpdateReviewError(updated);
                                              setConfirmDeleteKey(null);
                                            }}
                                            className="px-2 py-0.5 bg-rose-600 text-white rounded text-[10px] font-bold"
                                          >
                                            {tr('Ya', 'Yes', 'はい')}
                                          </button>
                                          <button
                                            onClick={() => setConfirmDeleteKey(null)}
                                            className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-semibold"
                                          >
                                            {tr('Batal', 'Cancel', 'キャンセル')}
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          onClick={() => setConfirmDeleteKey(`rerr_tbl_${p.SPK || pIdx}`)}
                                          className="px-2 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] font-semibold w-full transition"
                                        >
                                          {tr('Hapus Semua', 'Delete All', 'すべて削除')}
                                        </button>
                                      )
                                    )}
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    })
                  )}

                  {/* Blank rows filling up to 15 rows like photo */}
                  {Array.from({ length: Math.max(0, 15 - errorProjects.length) }).map((_, idx) => (
                    <tr key={`blank-rerr-${idx}`} className="h-7 text-black">
                      <td className="p-2 text-center border border-black font-semibold text-slate-400">{errorProjects.length + idx + 1}</td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                      <td className="p-2 border border-black"></td>
                    </tr>
                  ))}

                  {/* Bottom Summary Row from Screenshot */}
                  <tr className="bg-slate-50 font-bold border-t-2 border-black">
                    <td colSpan={3} className="p-2 border border-black text-center uppercase tracking-wider text-xs">
                      {tr('Total', 'Total', '合計')}
                    </td>
                    <td className="p-1 border border-black text-center">
                      <div className="bg-[#dc2626] bg-red-600 text-white font-bold py-1 px-2 font-mono text-center">
                        {errorProjects.reduce((s, p) => s + Number(p['Qty Drawing'] || 0), 0)}
                      </div>
                    </td>
                    <td colSpan={3} className="p-2 border border-black text-right text-xs">
                      {tr('Total Seluruh Drawing Revisi Bulan Ini:', 'Total Revised Drawings This Month:', '今月の総修正図面数:')}
                    </td>
                    <td className="p-1 border border-black text-center">
                      <div className="bg-[#dc2626] bg-red-600 text-white font-bold py-1 px-2 font-mono text-center">
                        {errorProjects.reduce((s, p) => {
                          const entry = reviewErrorList.find((e) => e.customer === p.Customer && e.projectName === p['Nama Project'] && e.month === errorMonth);
                          return s + (entry ? entry.errors.length : 0);
                        }, 0)}
                      </div>
                    </td>
                    <td className="p-2 border border-black"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 7: ANALISIS Q1 - Q4 */}
      {activeTab === 'quarterly' && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4 sm:space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800">{tr(`Analisis Kuartalan (Q1 – Q4) KPI ${activeYear}`, `Quarterly KPI Analysis (Q1 – Q4) ${activeYear}`, `四半期KPI分析 (Q1〜Q4) ${activeYear}年`)}</h3>
              <p className="text-xs text-slate-500">{tr('Evaluasi pencapaian performa departemen engineering per kuartal', 'Quarterly engineering department performance evaluation', 'エンジニアリング部の四半期別パフォーマンス評価')}</p>
            </div>
            {rolePermissions.exportData && (
              <button
                type="button"
                onClick={handleExportQuarterlyPDF}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm flex items-center space-x-1.5 transition cursor-pointer"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                <span>{tr('Cetak PDF Kuartalan', 'Print Quarterly PDF', '四半期PDF印刷')}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            <div className="bg-slate-50 p-3.5 sm:p-5 rounded-2xl border border-slate-200 flex flex-col">
              <h4 className="text-xs font-bold text-slate-700 mb-3 sm:mb-4 flex items-center space-x-1.5">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                <span>{tr('Grafik Komparasi Kuartalan Q1 - Q4', 'Q1 - Q4 Quarterly Comparison Chart', 'Q1〜Q4 四半期比較グラフ')}</span>
              </h4>
              <div className="relative flex-grow w-full h-56 sm:h-72">
                <canvas ref={quarterlyChartRef} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="bg-emerald-50/60 p-3.5 sm:p-5 rounded-2xl border border-emerald-200 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-emerald-800 uppercase tracking-wider">{tr('Kuartal 1 (Jan - Mar)', 'Quarter 1 (Jan - Mar)', '第1四半期 (1〜3月)')}</span>
                  <h4 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 sm:mt-2">94%</h4>
                </div>
                <span className="text-[11px] sm:text-xs text-emerald-700 font-semibold bg-emerald-100 px-2.5 py-1 rounded-full w-max mt-3 sm:mt-4">
                  {tr('Selesai Evaluasi', 'Evaluation Completed', '評価完了')}
                </span>
              </div>

              <div className="bg-blue-50/60 p-3.5 sm:p-5 rounded-2xl border border-blue-200 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-blue-800 uppercase tracking-wider">{tr('Kuartal 2 (Apr - Jun)', 'Quarter 2 (Apr - Jun)', '第2四半期 (4〜6月)')}</span>
                  <h4 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 sm:mt-2">95%</h4>
                </div>
                <span className="text-[11px] sm:text-xs text-blue-700 font-semibold bg-blue-100 px-2.5 py-1 rounded-full w-max mt-3 sm:mt-4">
                  {tr('Selesai Evaluasi', 'Evaluation Completed', '評価完了')}
                </span>
              </div>

              <div className="bg-amber-50/60 p-3.5 sm:p-5 rounded-2xl border border-amber-200 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-800 uppercase tracking-wider">{tr('Kuartal 3 (Jul - Sep)', 'Quarter 3 (Jul - Sep)', '第3四半期 (7〜9月)')}</span>
                  <h4 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 sm:mt-2">93%</h4>
                </div>
                <span className="text-[11px] sm:text-xs text-amber-700 font-semibold bg-amber-100 px-2.5 py-1 rounded-full w-max mt-3 sm:mt-4">
                  {tr('Selesai Evaluasi', 'Evaluation Completed', '評価完了')}
                </span>
              </div>

              <div className="bg-purple-50/60 p-3.5 sm:p-5 rounded-2xl border border-purple-200 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-purple-800 uppercase tracking-wider">{tr('Kuartal 4 (Okt - Des)', 'Quarter 4 (Oct - Dec)', '第4四半期 (10〜12月)')}</span>
                  <h4 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 sm:mt-2">96%</h4>
                </div>
                <span className="text-[11px] sm:text-xs text-purple-700 font-semibold bg-purple-100 px-2.5 py-1 rounded-full w-max mt-3 sm:mt-4">
                  {tr('Sedang Berjalan', 'In Progress', '進行中')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 8: PERSETUJUAN MANAGER (ANTREAN PENGAJUAN SUPERVISOR) */}
      {activeTab === 'approvals' && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4 sm:space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 sm:pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800 flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0" />
                <span>{tr('Antrean Persetujuan Manager (KPI Engineering CDR)', 'Manager Approval Queue (KPI Engineering CDR)', 'マネージャー承認キュー（KPI CDR）')}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr('Seluruh pengajuan input/perubahan data oleh Supervisor wajib disetujui oleh Manager sebelum masuk ke data resmi KPI.', 'All Supervisor data submissions/edits require Manager approval before applying to official KPI data.', 'スーパーバイザーによるすべての入力・変更申請は、マネージャー承認後に公式KPIへ反映されます。')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <span className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold">
                {tr(`Menunggu: ${pendingCount}`, `Pending: ${pendingCount}`, `承認待ち: ${pendingCount}`)}
              </span>
              {isManager && reviewedApprovals.length > 0 && onClearReviewedApprovals && (
                confirmClearApprovals ? (
                  <div className="flex items-center space-x-1.5 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-xl">
                    <span className="text-[11px] font-semibold text-rose-800">{tr('Hapus riwayat?', 'Clear history?', '履歴を削除？')}</span>
                    <button
                      onClick={() => {
                        onClearReviewedApprovals();
                        setConfirmClearApprovals(false);
                      }}
                      className="min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[11px] font-bold"
                    >
                      {tr('Ya', 'Yes', 'はい')}
                    </button>
                    <button
                      onClick={() => setConfirmClearApprovals(false)}
                      className="min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-[11px] font-semibold"
                    >
                      {tr('Batal', 'Cancel', 'キャンセル')}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmClearApprovals(true)}
                    className="min-h-[40px] sm:min-h-0 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
                  >
                    {tr('Bersihkan Riwayat', 'Clear History', '履歴を消去')}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Pending Requests Section */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              {tr(`Menunggu Persetujuan Manager (${pendingCount})`, `Awaiting Manager Approval (${pendingCount})`, `マネージャー承認待ち (${pendingCount})`)}
            </h4>
            {pendingApprovals.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-xs text-slate-500">
                {tr('Tidak ada pengajuan perubahan yang sedang menunggu persetujuan.', 'No pending change requests awaiting approval.', '承認待ちの変更申請はありません。')}
              </div>
            ) : (
              <div className="space-y-3">
                {pendingApprovals.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 sm:p-4 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-900 text-[10px] font-bold">
                          {req.categoryLabel}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{req.targetLabel}</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-semibold">
                          {tr('Menunggu Persetujuan', 'Awaiting Approval', '承認待ち')}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                        <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                          <span className="text-[10px] font-semibold text-slate-400 block">{tr('Data Resmi Saat Ini:', 'Current Official Data:', '現在の公式データ:')}</span>
                          <span className="text-slate-700 font-medium">{req.summaryOld}</span>
                        </div>
                        <div className="p-2.5 bg-emerald-50/60 rounded-lg border border-emerald-200">
                          <span className="text-[10px] font-semibold text-emerald-700 block">{tr('Usulan Data Baru (Supervisor):', 'Proposed Data (Supervisor):', '新しい申請データ（スーパーバイザー）:')}</span>
                          <span className="text-emerald-950 font-bold">{req.summaryNew}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {tr('Diajukan oleh', 'Submitted by', '申請者:')} <strong className="text-slate-700">{req.requestedBy}</strong> • {req.requestedAt}
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-shrink-0 w-full lg:w-auto">
                      {isManager ? (
                        rejectingRequestId === req.id ? (
                          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 bg-white border border-rose-300 p-2.5 rounded-xl shadow-sm w-full lg:w-auto">
                            <input
                              type="text"
                              value={rejectReasonInput}
                              onChange={(e) => setRejectReasonInput(e.target.value)}
                              placeholder={tr('Alasan penolakan (opsional)...', 'Rejection reason (optional)...', '却下理由（任意）...')}
                              className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-base sm:text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500 w-full sm:w-48"
                              autoFocus
                            />
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  if (onRejectRequest) {
                                    onRejectRequest(req.id, rejectReasonInput.trim() || tr('Perlu revisi data', 'Needs data revision', 'データ修正が必要'));
                                  }
                                  setRejectingRequestId(null);
                                  setRejectReasonInput('');
                                }}
                                className="flex-1 sm:flex-none min-h-[42px] sm:min-h-0 px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold"
                              >
                                {tr('Konfirmasi Tolak', 'Confirm Reject', '却下を確定')}
                              </button>
                              <button
                                onClick={() => {
                                  setRejectingRequestId(null);
                                  setRejectReasonInput('');
                                }}
                                className="min-h-[42px] sm:min-h-0 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                              >
                                {tr('Batal', 'Cancel', 'キャンセル')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              onClick={() => onApproveRequest && onApproveRequest(req.id)}
                              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center justify-center space-x-1.5"
                            >
                              <Check className="w-4 h-4" />
                              <span>{tr('Setujui & Terapkan', 'Approve & Apply', '承認して適用')}</span>
                            </button>
                            <button
                              onClick={() => {
                                setRejectingRequestId(req.id);
                                setRejectReasonInput('');
                              }}
                              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center justify-center space-x-1.5"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>{tr('Tolak', 'Reject', '却下')}</span>
                            </button>
                          </>
                        )
                      ) : (
                        <span className="px-3 py-2 bg-amber-100 text-amber-800 rounded-xl text-[11px] font-semibold border border-amber-300 text-center">
                          {tr('Menunggu Tinjauan Manager', 'Awaiting Manager Review', 'マネージャー確認待ち')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Reviewed History Section */}
          {reviewedApprovals.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {tr(`Riwayat Persetujuan (${reviewedApprovals.length})`, `Approval History (${reviewedApprovals.length})`, `承認履歴 (${reviewedApprovals.length})`)}
              </h4>

              {/* Mobile History Cards */}
              <div className="md:hidden space-y-2.5">
                {reviewedApprovals.map((req) => (
                  <div key={req.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-xs text-slate-800 block">{req.categoryLabel}</span>
                        <span className="text-[11px] text-slate-500">{req.targetLabel}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          req.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {req.status === 'approved' ? tr('Disetujui', 'Approved', '承認済') : tr('Ditolak', 'Rejected', '却下')}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-slate-800 bg-white p-2 rounded-lg border border-slate-200">
                      {req.summaryNew}
                    </p>
                    <div className="flex flex-wrap justify-between gap-1 text-[11px] text-slate-500 pt-0.5">
                      <span>{tr('Pengaju:', 'Applicant:', '申請者:')} <strong className="text-slate-700">{req.requestedBy}</strong></span>
                      <span>{req.requestedAt}</span>
                    </div>
                    {req.reviewNote && (
                      <p className="text-[11px] text-slate-600 italic">
                        {tr('Catatan:', 'Note:', 'メモ:')} {req.reviewNote} {req.reviewedAt ? `• ${req.reviewedAt}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                      <th className="p-2.5">{tr('Kategori & Target', 'Category & Target', 'カテゴリ・対象')}</th>
                      <th className="p-2.5">{tr('Perubahan Diajukan', 'Proposed Changes', '申請変更内容')}</th>
                      <th className="p-2.5">{tr('Pengaju', 'Applicant', '申請者')}</th>
                      <th className="p-2.5 text-center">{tr('Status', 'Status', '状態')}</th>
                      <th className="p-2.5">{tr('Catatan Manager', 'Manager Note', 'マネージャー備考')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-slate-700">
                    {reviewedApprovals.map((req) => (
                      <tr key={req.id} className="hover:bg-slate-50">
                        <td className="p-2.5">
                          <span className="font-bold text-slate-800 block">{req.categoryLabel}</span>
                          <span className="text-[11px] text-slate-500">{req.targetLabel}</span>
                        </td>
                        <td className="p-2.5 font-medium">{req.summaryNew}</td>
                        <td className="p-2.5 text-[11px]">
                          <span className="block font-semibold">{req.requestedBy}</span>
                          <span className="text-slate-400">{req.requestedAt}</span>
                        </td>
                        <td className="p-2.5 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              req.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {req.status === 'approved' ? tr('Disetujui', 'Approved', '承認済') : tr('Ditolak', 'Rejected', '却下')}
                          </span>
                        </td>
                        <td className="p-2.5 text-[11px] text-slate-600">
                          {req.reviewNote || '-'}
                          {req.reviewedAt && <span className="block text-[10px] text-slate-400">{req.reviewedAt}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 9: AUDIT TRAIL */}
      {activeTab === 'audit' && (
        <div className="bg-white p-3.5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800">{tr('Audit Trail & Log Perubahan KPI', 'KPI Audit Trail & Change Log', 'KPI監査証跡・変更ログ')}</h3>
              <p className="text-xs text-slate-500">
                {tr('Riwayat pencatatan aktivitas pembaruan nilai aktual dan otentikasi role', 'Log history of actual value updates and role authentication', '実績値更新とロール認証の履歴記録')}
              </p>
            </div>
            {rolePermissions.exportData && (
              <button
                type="button"
                onClick={handleExportKpiAuditPDF}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-sm flex items-center space-x-1.5 transition cursor-pointer"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                <span>{tr('Cetak PDF Audit KPI', 'Print KPI Audit PDF', 'KPI監査PDF印刷')}</span>
              </button>
            )}
          </div>

          {/* Mobile Audit Cards */}
          <div className="md:hidden space-y-2.5">
            {auditLogs.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-xs italic text-slate-400">
                {tr('Belum ada catatan audit log baru.', 'No new audit log entries yet.', '新しい監査ログはまだありません。')}
              </div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">{log.user}</span>
                    <span className="font-mono text-[10px] text-slate-500">{log.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-700">{log.activity}</p>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 text-[11px]">
                    <span className="font-semibold text-emerald-700">{formatMonth(log.month)} {log.year}</span>
                    <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {tr('Nilai:', 'Value:', '値:')} {log.newValue}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white uppercase text-[11px] tracking-wider">
                  <th className="p-3 w-40">{tr('Waktu (WIB)', 'Time (WIB)', '日時 (WIB)')}</th>
                  <th className="p-3 w-36">{tr('Pengguna & Role', 'User & Role', 'ユーザー・役割')}</th>
                  <th className="p-3">{tr('Aktivitas / Detail Perubahan', 'Activity / Change Detail', '操作内容・変更詳細')}</th>
                  <th className="p-3 w-24 text-center">{tr('Tahun', 'Year', '年')}</th>
                  <th className="p-3 w-28 text-center">{tr('Bulan', 'Month', '月')}</th>
                  <th className="p-3 w-32 text-center">{tr('Nilai Baru', 'New Value', '新しい値')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-4 text-center italic text-slate-400">
                      {tr('Belum ada catatan audit log baru.', 'No new audit log entries yet.', '新しい監査ログはまだありません。')}
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono text-[11px] text-slate-500">{log.timestamp}</td>
                      <td className="p-3 font-semibold text-slate-800">{log.user}</td>
                      <td className="p-3">{log.activity}</td>
                      <td className="p-3 text-center font-mono">{log.year}</td>
                      <td className="p-3 text-center font-semibold text-emerald-700">{formatMonth(log.month)}</td>
                      <td className="p-3 text-center font-bold text-slate-900">{log.newValue}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: INPUT NILAI AKTUAL KPI */}
      {editModalItem && (
        <div className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 border border-slate-200 space-y-4 max-h-[92dvh] overflow-y-auto pb-safe">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-800">
                  {tr('Perbarui Nilai KPI:', 'Update KPI Value:', 'KPI値を更新:')} {editModalItem.objective}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(`Tahun ${activeYear}`, `Year ${activeYear}`, `${activeYear}年`)} • {tr('Target:', 'Target:', '目標:')} <strong className="text-emerald-700">{editModalItem.target}</strong>
                </p>
              </div>
              <button
                onClick={() => setEditModalItem(null)}
                className="text-slate-400 hover:text-slate-600 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1 text-xs">
              <p className="font-bold text-slate-700 flex items-center space-x-1">
                <Info className="w-3.5 h-3.5 text-blue-600" />
                <span>{tr('Dasar Pengukuran:', 'Measurement Basis:', '計測基準:')}</span>
              </p>
              <p className="text-slate-600 whitespace-pre-line text-[11px]">
                {editModalItem.measurementBasis}
              </p>
              <p className="text-emerald-800 font-semibold pt-1 border-t border-slate-200 text-[11px]">
                {editModalItem.ruleDesc}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = editModalValue !== '' ? parseFloat(editModalValue) : null;
                if (isSupervisor && onSubmitApprovalRequest) {
                  const prevVal = editModalItem.months[editModalMonth];
                  onSubmitApprovalRequest({
                    category: 'kpi_actual',
                    categoryLabel: 'Input Nilai Aktual KPI',
                    targetLabel: `${editModalItem.objective} • ${MONTH_FULL_NAMES[editModalMonth] || editModalMonth} ${activeYear}`,
                    summaryOld: prevVal !== null && prevVal !== undefined ? `${prevVal} ${editModalItem.unit}` : 'Kosong',
                    summaryNew: val !== null ? `${val} ${editModalItem.unit}${editModalKet ? ` (${editModalKet})` : ''}` : 'Kosong',
                    payload: {
                      year: activeYear,
                      kpiId: editModalItem.id,
                      month: editModalMonth,
                      actualValue: val,
                      keterangan: editModalKet
                    }
                  });
                  setEditModalItem(null);
                  return;
                }
                onUpdateActual(activeYear, editModalItem.id, editModalMonth, val, editModalKet);
                setEditModalItem(null);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{tr('Pilih Bulan', 'Select Month', '月を選択')}</label>
                <select
                  value={editModalMonth}
                  onChange={(e) => {
                    const m = e.target.value;
                    setEditModalMonth(m);
                    setEditModalValue(editModalItem.months[m] !== null ? String(editModalItem.months[m]) : '');
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-semibold"
                >
                  {MONTH_NAMES.map((m) => (
                    <option key={m} value={m}>{formatMonth(MONTH_FULL_NAMES[m])}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tr('Nilai Aktual', 'Actual Value', '実績値')} ({editModalItem.id === 7 ? tr('Angka', 'Points', '数値') : editModalItem.unit})
                </label>
                <input
                  type="number"
                  step="any"
                  value={editModalValue}
                  onChange={(e) => setEditModalValue(e.target.value)}
                  required
                  placeholder={tr('Masukkan angka capaian aktual...', 'Enter actual achievement value...', '実績値を入力...')}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{tr('Keterangan / Catatan Manajerial', 'Remarks / Managerial Notes', '備考 / 管理メモ')}</label>
                <input
                  type="text"
                  value={editModalKet}
                  onChange={(e) => setEditModalKet(e.target.value)}
                  placeholder={tr('Cth: Peningkatan efisiensi berkat standardisasi CAD...', 'e.g., Improved efficiency via CAD standardization...', '例: CAD標準化による効率化...')}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditModalItem(null)}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-white rounded-xl text-xs font-semibold shadow-md flex items-center justify-center space-x-1.5 ${
                    isSupervisor ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  <span>{isSupervisor ? tr('Ajukan Persetujuan Manager', 'Submit for Manager Approval', 'マネージャー承認を申請') : tr('Simpan Perubahan', 'Save Changes', '変更を保存')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EMAIL REPORT */}
      {showEmailModal && (
        <div className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-md p-4 sm:p-6 border border-slate-200 space-y-4 max-h-[92dvh] overflow-y-auto pb-safe">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm sm:text-base font-bold text-slate-800 flex items-center space-x-2">
                <Mail className="w-5 h-5 text-blue-600" />
                <span>{tr('Kirim Laporan via Email (Gmail)', 'Send Report via Email (Gmail)', 'メールでレポート送信 (Gmail)')}</span>
              </h3>
              <button
                onClick={() => setShowEmailModal(false)}
                className="text-slate-400 hover:text-slate-600 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{tr('Penerima (To)', 'Recipient (To)', '宛先 (To)')}</label>
                <input
                  type="text"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{tr('Subjek', 'Subject', '件名')}</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{tr('Isi Pesan', 'Message Body', '本文')}</label>
                <textarea
                  rows={3}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowEmailModal(false)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                {tr('Batal', 'Cancel', 'キャンセル')}
              </button>
              <button
                onClick={() => {
                  setEmailSentMessage(tr('Laporan KPI telah disiapkan untuk dikirim melalui Google Mail / MailApp API.', 'KPI report is prepared for sending via Google Mail / MailApp API.', 'KPIレポートをGoogle Mail / MailApp API送信用に準備しました。'));
                  setShowEmailModal(false);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-md flex items-center justify-center space-x-1.5"
              >
                <Mail className="w-4 h-4" />
                <span>{tr('Kirim Laporan', 'Send Report', 'レポート送信')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EXPORT MATRIKS */}
      {showExportModal && rolePermissions.exportData && (
        <div className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-sm p-4 sm:p-6 border border-slate-200 space-y-4 max-h-[92dvh] overflow-y-auto pb-safe">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <h3 className="text-sm sm:text-base font-bold text-slate-800">{tr('Ekspor Laporan Resmi KPI', 'Export Official KPI Report', '公式KPIレポート出力')}</h3>
              <button
                onClick={() => setShowExportModal(false)}
                className="text-slate-400 hover:text-slate-600 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 py-2">
              <button
                onClick={handleExportMatrixExcel}
                className="flex flex-col items-center justify-center min-h-[110px] p-4 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-2xl transition group"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-lg mb-2 shadow">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <span className="font-bold text-emerald-900 text-xs">{tr('Format Excel', 'Excel Format', 'Excel形式')}</span>
                <span className="text-[10px] text-emerald-700">{tr('.xlsx Spreadsheet', '.xlsx Spreadsheet', '.xlsx スプレッドシート')}</span>
              </button>

              <button
                onClick={handleExportMatrixPDF}
                className="flex flex-col items-center justify-center min-h-[110px] p-4 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-2xl transition group"
              >
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center text-lg mb-2 shadow">
                  <FileDown className="w-5 h-5" />
                </div>
                <span className="font-bold text-rose-900 text-xs">{tr('Format PDF', 'PDF Format', 'PDF形式')}</span>
                <span className="text-[10px] text-rose-700">{tr('Matriks Resmi A4', 'Official Matrix A4', '公式マトリクス A4')}</span>
              </button>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowExportModal(false)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 bg-slate-100 text-slate-600 rounded-xl text-xs font-semibold"
              >
                {tr('Tutup', 'Close', '閉じる')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT FEEDBACK DESIGN QUALITY (CATEGORY 1) */}
      {feedbackModalProject && (
        <div className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 border border-slate-200 space-y-4 max-h-[92dvh] overflow-y-auto pb-safe">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {tr('Edit Feedback Design Quality', 'Edit Design Quality Feedback', '設計品質フィードバック編集')}
                </h3>
                <p className="text-xs text-slate-500">
                  {feedbackModalProject.Customer} • {feedbackModalProject['Nama Project']} ({formatMonth(designMonth)})
                </p>
              </div>
              <button
                onClick={() => setFeedbackModalProject(null)}
                className="text-slate-400 hover:text-slate-600 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tr('FeedBack dr Team Produksi', 'Production Team Feedback', '製造チームからのフィードバック')}
                </label>
                <textarea
                  rows={2}
                  value={modalFbProduksi}
                  onChange={(e) => setModalFbProduksi(e.target.value)}
                  placeholder={tr('Ketik feedback dari tim produksi jika ada revisi...', 'Enter production team feedback if revision is needed...', '製造チームからのフィードバック（修正がある場合）を入力...')}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-yellow-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tr('FeedBack dr Team Kastamer', 'Customer Team Feedback', '顧客チームからのフィードバック')}
                </label>
                <textarea
                  rows={2}
                  value={modalFbKastamer}
                  onChange={(e) => setModalFbKastamer(e.target.value)}
                  placeholder={tr('Ketik feedback dari tim kastamer jika ada revisi...', 'Enter customer feedback if revision is needed...', '顧客からのフィードバック（修正がある場合）を入力...')}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-yellow-500 focus:outline-none"
                />
              </div>

              <div className="p-3 bg-yellow-50 rounded-xl border border-yellow-200 text-[11px] text-amber-900">
                💡 <strong>{tr('Catatan Formula:', 'Formula Note:', '計算式メモ:')}</strong>{' '}
                {tr(
                  'Jika kedua kolom feedback dikosongkan, proyek ini secara otomatis berstatus Approve ✓ dan dihitung memenuhi target Design Quality (≥ 90%).',
                  'If both feedback fields are left empty, this project is automatically marked Approved ✓ and counts toward the Design Quality target (≥ 90%).',
                  '両方のフィードバック欄が空欄の場合、この案件は自動的に承認済 ✓ となり、設計品質目標（≥ 90%）達成としてカウントされます。'
                )}
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setFeedbackModalProject(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                {tr('Batal', 'Cancel', 'キャンセル')}
              </button>
              <button
                onClick={() => {
                  const fbProd = modalFbProduksi.trim();
                  const fbKast = modalFbKastamer.trim();
                  const isClean = !fbProd && !fbKast;
                  const newFeedbackItem: DesignFeedbackItem = {
                    month: designMonth,
                    customer: feedbackModalProject.Customer,
                    projectName: feedbackModalProject['Nama Project'],
                    fbProduksi: fbProd,
                    fbKastamer: fbKast,
                    isNoRevision: isClean
                  };

                  if (isSupervisor && onSubmitApprovalRequest) {
                    const existingFb = feedbackList.find(
                      (f) =>
                        f.customer === feedbackModalProject.Customer &&
                        f.projectName === feedbackModalProject['Nama Project'] &&
                        f.month === designMonth
                    );
                    onSubmitApprovalRequest({
                      category: 'design_quality_feedback',
                      categoryLabel: '1. Design Quality Feedback',
                      targetLabel: `${designMonth} • ${feedbackModalProject.Customer} - ${feedbackModalProject['Nama Project']}`,
                      summaryOld: existingFb
                        ? `Produksi: "${existingFb.fbProduksi || '-'}" | Kastamer: "${existingFb.fbKastamer || '-'}"`
                        : 'Belum ada feedback (Approve)',
                      summaryNew: `Produksi: "${fbProd || '-'}" | Kastamer: "${fbKast || '-'}"`,
                      payload: {
                        year: activeYear,
                        month: designMonth,
                        feedbackItem: newFeedbackItem
                      }
                    });
                    setFeedbackModalProject(null);
                    return;
                  }

                  const updated = [...feedbackList];
                  const idx = updated.findIndex(
                    (f) =>
                      f.customer === feedbackModalProject.Customer &&
                      f.projectName === feedbackModalProject['Nama Project'] &&
                      f.month === designMonth
                  );
                  if (idx !== -1) {
                    updated[idx] = {
                      ...updated[idx],
                      fbProduksi: fbProd,
                      fbKastamer: fbKast,
                      isNoRevision: isClean
                    };
                  } else {
                    updated.push(newFeedbackItem);
                  }
                  onUpdateFeedback(updated);
                  setFeedbackModalProject(null);
                }}
                className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 font-bold rounded-xl text-xs shadow-md ${
                  isSupervisor
                    ? 'bg-amber-600 hover:bg-amber-500 text-white'
                    : 'bg-yellow-500 hover:bg-yellow-400 text-slate-900'
                }`}
              >
                {isSupervisor ? tr('Ajukan Feedback ke Manager', 'Submit Feedback to Manager', 'マネージャーへ承認申請') : tr('Simpan Feedback', 'Save Feedback', 'フィードバック保存')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT DATES FOR ON-TIME DESIGN & DISTRIBUSI DRAWING (CATEGORY 2 & 3) */}
      {dateModalProject && (
        <div className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-md p-4 sm:p-6 border border-slate-200 space-y-4 max-h-[92dvh] overflow-y-auto pb-safe">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {dateModalMode === 'onTime' ? tr('Edit On-Time Design', 'Edit On-Time Design', '納期遵守設計の編集') : tr('Edit Distribusi Drawing', 'Edit Drawing Distribution', '図面配布日の編集')}
                </h3>
                <p className="text-xs text-slate-500">
                  {dateModalProject.Customer} • {dateModalProject['Nama Project']}
                </p>
              </div>
              <button
                onClick={() => setDateModalProject(null)}
                className="text-slate-400 hover:text-slate-600 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tr('Target Drawing/Design', 'Drawing/Design Target', '設計・図面予定日')}
                </label>
                <input
                  type="date"
                  value={modalTargetDate}
                  onChange={(e) => setModalTargetDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                />
              </div>

              {dateModalMode === 'onTime' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Tanggal Penyelesaian', 'Completion Date', '完了日')}
                  </label>
                  <input
                    type="date"
                    value={modalFinishDate}
                    onChange={(e) => setModalFinishDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              )}

              {dateModalMode === 'distribusi' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Tanggal Penyelesaian 2D (Kolom 2D)', '2D Completion Date (2D Column)', '2D完了日 (2D列)')}
                  </label>
                  <input
                    type="date"
                    value={modal2DDate}
                    onChange={(e) => setModal2DDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-base sm:text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setDateModalProject(null)}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                {tr('Batal', 'Cancel', 'キャンセル')}
              </button>
              <button
                onClick={() => {
                  if (isSupervisor && onSubmitApprovalRequest) {
                    if (dateModalMode === 'onTime') {
                      onSubmitApprovalRequest({
                        category: 'on_time_design',
                        categoryLabel: '2. On-Time Design',
                        targetLabel: `${designMonth} • ${dateModalProject.Customer} - ${dateModalProject['Nama Project']}`,
                        summaryOld: `Target: ${dateModalProject['Target Design'] || '-'} | Selesai: ${dateModalProject['Tanggal Penyelesaian'] || dateModalProject['Aktual Engineering'] || '-'}`,
                        summaryNew: `Target: ${modalTargetDate || '-'} | Selesai: ${modalFinishDate || '-'}`,
                        payload: {
                          year: activeYear,
                          month: designMonth,
                          projectSpk: dateModalProject.SPK,
                          projectPatch: {
                            'Target Design': modalTargetDate,
                            'Tanggal Penyelesaian': modalFinishDate,
                            'Aktual Engineering': modalFinishDate
                          }
                        }
                      });
                    } else {
                      onSubmitApprovalRequest({
                        category: 'distribusi_drawing',
                        categoryLabel: '3. Distribusi Drawing',
                        targetLabel: `${designMonth} • ${dateModalProject.Customer} - ${dateModalProject['Nama Project']}`,
                        summaryOld: `Target: ${dateModalProject['Target Design'] || '-'} | 2D: ${dateModalProject['2D'] || '-'}`,
                        summaryNew: `Target: ${modalTargetDate || '-'} | 2D: ${modal2DDate || '-'}`,
                        payload: {
                          year: activeYear,
                          month: designMonth,
                          projectSpk: dateModalProject.SPK,
                          projectPatch: {
                            'Target Design': modalTargetDate,
                            '2D': modal2DDate
                          }
                        }
                      });
                    }
                    setDateModalProject(null);
                    return;
                  }

                  if (onUpdateProject) {
                    if (dateModalMode === 'onTime') {
                      onUpdateProject({
                        ...dateModalProject,
                        'Target Design': modalTargetDate,
                        'Tanggal Penyelesaian': modalFinishDate,
                        'Aktual Engineering': modalFinishDate
                      });
                    } else {
                      onUpdateProject({
                        ...dateModalProject,
                        'Target Design': modalTargetDate,
                        '2D': modal2DDate
                      });
                    }
                  }
                  setDateModalProject(null);
                }}
                className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 text-white font-semibold rounded-xl text-xs shadow-md ${
                  isSupervisor ? 'bg-amber-600 hover:bg-amber-500' : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {isSupervisor ? tr('Ajukan Perubahan ke Manager', 'Submit Change to Manager', 'マネージャーへ変更申請') : tr('Simpan Perubahan', 'Save Changes', '変更を保存')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT COST & TAMBAH PENGELUARAN */}
      {costModalProject && (
        <div className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 border border-slate-200 space-y-4 max-h-[92dvh] overflow-y-auto pb-safe">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-800 flex items-center space-x-2">
                  <DollarSign className="w-5 h-5 text-amber-500" />
                  <span>{tr('Kelola Cost Engineering', 'Manage Engineering Cost', 'エンジニアリングコスト管理')}</span>
                </h3>
                <p className="text-xs text-slate-500 font-semibold mt-0.5">
                  {costModalProject.Customer} • {costModalProject['Nama Project']} ({formatMonth(activeTab === 'reviewCost' ? costMonth : designMonth)})
                </p>
              </div>
              <button
                onClick={() => setCostModalProject(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            {/* Input Anggaran */}
            <div className="space-y-3 text-xs">
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200">
                <label className="block font-bold text-slate-800 mb-1">
                  {tr('Anggaran Design (Rp):', 'Design Budget (Rp):', '設計予算 (Rp):')}
                </label>
                <div className="flex items-center space-x-2">
                  <span className="font-mono font-bold text-slate-600">Rp</span>
                  <input
                    type="number"
                    value={modalAnggaranInput}
                    onChange={(e) => setModalAnggaranInput(e.target.value)}
                    placeholder={tr('Contoh: 10000000', 'Example: 10000000', '例: 10000000')}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-base sm:text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Form Tambah Rincian Biaya */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <h4 className="font-bold text-slate-700">{tr('+ Tambah Rincian Pengeluaran', '+ Add Expense Item', '+ 支出明細を追加')}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">{tr('Keterangan Biaya:', 'Expense Description:', '費用内訳:')}</label>
                    <input
                      type="text"
                      value={modalExpenseDescInput}
                      onChange={(e) => setModalExpenseDescInput(e.target.value)}
                      placeholder={tr('Cth: kesite, lembur 2hari', 'e.g., site visit, 2 days OT', '例: 現場訪問、残業2日')}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-base sm:text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">{tr('Nominal (Rp):', 'Amount (Rp):', '金額 (Rp):')}</label>
                    <input
                      type="number"
                      value={modalExpenseAmountInput}
                      onChange={(e) => setModalExpenseAmountInput(e.target.value)}
                      placeholder={tr('Cth: 500000', 'e.g., 500000', '例: 500000')}
                      className="w-full bg-white border border-slate-300 rounded-lg p-2 text-base sm:text-xs font-mono text-slate-900"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!modalExpenseDescInput.trim() || !modalExpenseAmountInput) return;
                    const m = activeTab === 'reviewCost' ? costMonth : designMonth;
                    const anggaranVal = modalAnggaranInput !== '' ? Number(modalAnggaranInput) || 0 : undefined;
                    const newExpense = {
                      id: `exp-${Date.now()}`,
                      desc: modalExpenseDescInput.trim(),
                      amount: Number(modalExpenseAmountInput) || 0
                    };

                    if (isSupervisor && onSubmitApprovalRequest) {
                      const existing = reviewCostList.find((c) => c.customer === costModalProject.Customer && c.projectName === costModalProject['Nama Project'] && c.month === m);
                      onSubmitApprovalRequest({
                        category: 'cost_efficiency',
                        categoryLabel: '4. Cost Efficiency / Review Cost',
                        targetLabel: `${m} • ${costModalProject.Customer} - ${costModalProject['Nama Project']}`,
                        summaryOld: `Anggaran: Rp ${(existing?.anggaran || 0).toLocaleString('id-ID')} (${existing?.pengeluaran.length || 0} item)`,
                        summaryNew: `+Pengeluaran "${newExpense.desc}" Rp ${newExpense.amount.toLocaleString('id-ID')}${anggaranVal !== undefined ? ` | Anggaran: Rp ${anggaranVal.toLocaleString('id-ID')}` : ''}`,
                        payload: {
                          year: activeYear,
                          month: m,
                          costTarget: { month: m, customer: costModalProject.Customer, projectName: costModalProject['Nama Project'] },
                          updatedAnggaran: anggaranVal,
                          addedExpense: newExpense
                        }
                      });
                      setModalExpenseDescInput('');
                      setModalExpenseAmountInput('');
                      setModalSubmitNotice(tr(
                        `Pengajuan rincian pengeluaran "${newExpense.desc}" telah dikirim ke antrean Persetujuan Manager.`,
                        `Expense submission "${newExpense.desc}" has been sent to Manager Approval queue.`,
                        `支出明細「${newExpense.desc}」の申請をマネージャー承認キューに送信しました。`
                      ));
                      return;
                    }

                    const updated = [...reviewCostList];
                    const idx = updated.findIndex((c) => c.customer === costModalProject.Customer && c.projectName === costModalProject['Nama Project'] && c.month === m);
                    if (idx !== -1) {
                      updated[idx] = {
                        ...updated[idx],
                        anggaran: anggaranVal !== undefined ? anggaranVal : updated[idx].anggaran,
                        pengeluaran: [...updated[idx].pengeluaran, newExpense]
                      };
                    } else {
                      updated.push({
                        month: m,
                        customer: costModalProject.Customer,
                        projectName: costModalProject['Nama Project'],
                        anggaran: anggaranVal ?? 0,
                        pengeluaran: [newExpense]
                      });
                    }
                    onUpdateReviewCost(updated);
                    setModalExpenseDescInput('');
                    setModalExpenseAmountInput('');
                  }}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-sm transition"
                >
                  {isSupervisor ? tr('+ Ajukan Rincian Pengeluaran', '+ Submit Expense Item', '+ 支出明細を申請') : tr('+ Tambah Rincian Pengeluaran', '+ Add Expense Item', '+ 支出明細を追加')}
                </button>
              </div>

              {/* Daftar Pengeluaran Saat Ini */}
              <div>
                <h4 className="font-bold text-slate-700 mb-1">{tr('Rincian Pengeluaran Tercatat:', 'Recorded Expense Breakdown:', '登録済み支出明細:')}</h4>
                {(() => {
                  const m = activeTab === 'reviewCost' ? costMonth : designMonth;
                  const item = reviewCostList.find((c) => c.customer === costModalProject.Customer && c.projectName === costModalProject['Nama Project'] && c.month === m);
                  const expList = item?.pengeluaran || [];

                  if (expList.length === 0) {
                    return <p className="text-slate-400 italic text-[11px]">{tr('Belum ada rincian pengeluaran untuk proyek ini.', 'No expense breakdown recorded for this project.', 'この案件の支出明細はまだありません。')}</p>;
                  }

                  return (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {expList.map((x) => (
                        <div key={x.id} className="flex justify-between items-center p-2 bg-white border border-slate-200 rounded-lg text-xs">
                          <span className="font-medium text-slate-800">{x.desc}</span>
                          <div className="flex items-center space-x-2">
                            <span className="font-mono font-semibold text-slate-900">Rp {x.amount.toLocaleString('id-ID')}</span>
                            {canDelete && (
                              <button
                                onClick={() => {
                                  const updated = reviewCostList.map((c) => {
                                    if (c.customer === costModalProject.Customer && c.projectName === costModalProject['Nama Project'] && c.month === m) {
                                      return { ...c, pengeluaran: c.pengeluaran.filter((p) => p.id !== x.id) };
                                    }
                                    return c;
                                  });
                                  onUpdateReviewCost(updated);
                                }}
                                className="text-rose-500 hover:text-rose-700 font-bold min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-rose-50"
                                title={tr('Hapus rincian', 'Delete item', '明細を削除')}
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {modalSubmitNotice && costModalProject && (
              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 font-semibold">
                {modalSubmitNotice}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => {
                  setCostModalProject(null);
                  setModalSubmitNotice(null);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                {tr('Tutup', 'Close', '閉じる')}
              </button>
              <button
                onClick={() => {
                  const m = activeTab === 'reviewCost' ? costMonth : designMonth;
                  const anggaranVal = Number(modalAnggaranInput) || 0;
                  const hasPendingExpense = modalExpenseDescInput.trim() !== '' && modalExpenseAmountInput !== '';
                  const pendingExp = hasPendingExpense
                    ? {
                        id: `exp-${Date.now()}`,
                        desc: modalExpenseDescInput.trim(),
                        amount: Number(modalExpenseAmountInput) || 0
                      }
                    : undefined;

                  if (isSupervisor && onSubmitApprovalRequest) {
                    const existing = reviewCostList.find((c) => c.customer === costModalProject.Customer && c.projectName === costModalProject['Nama Project'] && c.month === m);
                    onSubmitApprovalRequest({
                      category: 'cost_efficiency',
                      categoryLabel: '4. Cost Efficiency / Review Cost',
                      targetLabel: `${m} • ${costModalProject.Customer} - ${costModalProject['Nama Project']}`,
                      summaryOld: `Anggaran: Rp ${(existing?.anggaran || 0).toLocaleString('id-ID')}`,
                      summaryNew: `Anggaran: Rp ${anggaranVal.toLocaleString('id-ID')}${pendingExp ? ` + "${pendingExp.desc}" (Rp ${pendingExp.amount.toLocaleString('id-ID')})` : ''}`,
                      payload: {
                        year: activeYear,
                        month: m,
                        costTarget: { month: m, customer: costModalProject.Customer, projectName: costModalProject['Nama Project'] },
                        updatedAnggaran: anggaranVal,
                        addedExpense: pendingExp
                      }
                    });
                    setModalExpenseDescInput('');
                    setModalExpenseAmountInput('');
                    setCostModalProject(null);
                    return;
                  }

                  const updated = [...reviewCostList];
                  const idx = updated.findIndex((c) => c.customer === costModalProject.Customer && c.projectName === costModalProject['Nama Project'] && c.month === m);
                  if (idx !== -1) {
                    updated[idx] = {
                      ...updated[idx],
                      anggaran: anggaranVal,
                      pengeluaran: pendingExp ? [...updated[idx].pengeluaran, pendingExp] : updated[idx].pengeluaran
                    };
                  } else {
                    updated.push({
                      month: m,
                      customer: costModalProject.Customer,
                      projectName: costModalProject['Nama Project'],
                      anggaran: anggaranVal,
                      pengeluaran: pendingExp ? [pendingExp] : []
                    });
                  }
                  onUpdateReviewCost(updated);
                  setModalExpenseDescInput('');
                  setModalExpenseAmountInput('');
                  setCostModalProject(null);
                }}
                className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 font-bold rounded-xl text-xs shadow-md ${
                  isSupervisor
                    ? 'bg-amber-600 hover:bg-amber-500 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-900'
                }`}
              >
                {isSupervisor ? tr('Ajukan Anggaran ke Manager', 'Submit Budget to Manager', 'マネージャーへ予算申請') : tr('Simpan Anggaran', 'Save Budget', '予算を保存')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT ERROR & TAMBAH KASUS ERROR */}
      {errorModalProject && (
        <div className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 border border-slate-200 space-y-4 max-h-[92dvh] overflow-y-auto pb-safe">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-800 flex items-center space-x-2">
                  <AlertCircle className="w-5 h-5 text-rose-600" />
                  <span>{tr('Kelola Drawing & Design Error', 'Manage Drawing & Design Errors', '図面・設計エラー管理')}</span>
                </h3>
                <p className="text-xs text-slate-500 font-semibold mt-0.5">
                  {errorModalProject.Customer} • {errorModalProject['Nama Project']} ({formatMonth(activeTab === 'reviewError' ? errorMonth : designMonth)})
                </p>
              </div>
              <button
                onClick={() => setErrorModalProject(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 flex items-center justify-center"
              >
                ✕
              </button>
            </div>

            {/* Form Tambah Kasus Error */}
            <div className="space-y-3 text-xs">
              <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 space-y-2.5">
                <h4 className="font-bold text-rose-900">{tr('+ Catat Kasus Drawing Error Baru', '+ Record New Drawing Error', '+ 新規図面エラーを記録')}</h4>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">{tr('Nama Part / Komponen:', 'Part / Component Name:', '部品・コンポーネント名:')}</label>
                  <input
                    type="text"
                    value={modalPartNameInput}
                    onChange={(e) => setModalPartNameInput(e.target.value)}
                    placeholder={tr('Contoh: shaft well, bracket L, flange A', 'Example: shaft well, bracket L, flange A', '例: shaft well, bracket L, flange A')}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-base sm:text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">{tr('Feedback Drawing / Revisi:', 'Drawing / Revision Feedback:', '図面フィードバック / 修正内容:')}</label>
                  <textarea
                    rows={2}
                    value={modalFeedbackErrorInput}
                    onChange={(e) => setModalFeedbackErrorInput(e.target.value)}
                    placeholder={tr('Contoh: Dimention salah, posisi lubang baut geser 2mm', 'Example: Incorrect dimension, bolt hole shifted 2mm', '例: 寸法誤り、ボルト穴位置が2mmずれ')}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-base sm:text-xs text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!modalPartNameInput.trim() || !modalFeedbackErrorInput.trim()) return;
                    const m = activeTab === 'reviewError' ? errorMonth : designMonth;
                    const newErr = {
                      id: `err-${Date.now()}`,
                      partName: modalPartNameInput.trim(),
                      feedback: modalFeedbackErrorInput.trim()
                    };

                    if (isSupervisor && onSubmitApprovalRequest) {
                      const existing = reviewErrorList.find((e) => e.customer === errorModalProject.Customer && e.projectName === errorModalProject['Nama Project'] && e.month === m);
                      onSubmitApprovalRequest({
                        category: 'design_error_rate',
                        categoryLabel: '5. Design Error Rate / Review Error',
                        targetLabel: `${m} • ${errorModalProject.Customer} - ${errorModalProject['Nama Project']}`,
                        summaryOld: `${existing?.errors.length || 0} kasus error tercatat`,
                        summaryNew: `+Error Part "${newErr.partName}": ${newErr.feedback}`,
                        payload: {
                          year: activeYear,
                          month: m,
                          errorTarget: { month: m, customer: errorModalProject.Customer, projectName: errorModalProject['Nama Project'] },
                          addedError: newErr
                        }
                      });
                      setModalPartNameInput('');
                      setModalFeedbackErrorInput('');
                      setModalSubmitNotice(tr(
                        `Pengajuan kasus error "${newErr.partName}" telah dikirim ke antrean Persetujuan Manager.`,
                        `Error case "${newErr.partName}" has been sent to Manager Approval queue.`,
                        `エラー案件「${newErr.partName}」をマネージャー承認キューに送信しました。`
                      ));
                      return;
                    }

                    const updated = [...reviewErrorList];
                    const idx = updated.findIndex((e) => e.customer === errorModalProject.Customer && e.projectName === errorModalProject['Nama Project'] && e.month === m);
                    if (idx !== -1) {
                      updated[idx] = {
                        ...updated[idx],
                        errors: [...updated[idx].errors, newErr]
                      };
                    } else {
                      updated.push({
                        month: m,
                        customer: errorModalProject.Customer,
                        projectName: errorModalProject['Nama Project'],
                        errors: [newErr]
                      });
                    }
                    onUpdateReviewError(updated);
                    setModalPartNameInput('');
                    setModalFeedbackErrorInput('');
                  }}
                  className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold shadow-sm transition"
                >
                  {isSupervisor ? tr('+ Ajukan Kasus Error ke Manager', '+ Submit Error Case to Manager', '+ エラー案件をマネージャーへ申請') : tr('+ Tambah Kasus Error', '+ Add Error Case', '+ エラー案件を追加')}
                </button>
              </div>

              {/* Daftar Error Tercatat */}
              <div>
                <h4 className="font-bold text-slate-700 mb-1">{tr('Daftar Error Drawing Tercatat:', 'Recorded Drawing Errors:', '登録済み図面エラー一覧:')}</h4>
                {(() => {
                  const m = activeTab === 'reviewError' ? errorMonth : designMonth;
                  const item = reviewErrorList.find((e) => e.customer === errorModalProject.Customer && e.projectName === errorModalProject['Nama Project'] && e.month === m);
                  const errList = item?.errors || [];

                  if (errList.length === 0) {
                    return <p className="text-emerald-600 italic text-[11px]">{tr('✓ Tidak ada kasus error (Zero Error).', '✓ No error cases (Zero Error).', '✓ エラー案件なし（ゼロエラー）')}</p>;
                  }

                  return (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {errList.map((err, idx) => (
                        <div key={err.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-start text-xs">
                          <div>
                            <span className="font-bold text-slate-800">{idx + 1}. {err.partName}</span>
                            <p className="text-slate-600 mt-0.5">{err.feedback}</p>
                          </div>
                          {canDelete && (
                            <button
                              onClick={() => {
                                const updated = reviewErrorList.map((e) => {
                                  if (e.customer === errorModalProject.Customer && e.projectName === errorModalProject['Nama Project'] && e.month === m) {
                                    return { ...e, errors: e.errors.filter((x) => x.id !== err.id) };
                                  }
                                  return e;
                                });
                                onUpdateReviewError(updated);
                              }}
                              className="text-rose-500 hover:text-rose-700 font-bold ml-2 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-rose-50"
                              title={tr('Hapus error', 'Delete error', 'エラーを削除')}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {modalSubmitNotice && errorModalProject && (
              <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 font-semibold">
                {modalSubmitNotice}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => {
                  setErrorModalProject(null);
                  setModalSubmitNotice(null);
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs shadow-md"
              >
                {tr('Selesai', 'Done', '完了')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
