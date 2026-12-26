import React, { useEffect, useMemo, useState } from 'react';
import {
  Analysis4M1ECase,
  ChecklistKey,
  CrossModuleDelegationInput,
  DelayRcaActionStatus,
  DesignFeedbackItem,
  EightDReport,
  EngineeringProject,
  ExecutiveAnalyticsWorkspace,
  ExecutiveCalibration,
  FmeaDomain,
  FmeaItem,
  FmeaWorkspace,
  FourM1EDelegationTask,
  FourM1EDomain,
  ReviewCostItem,
  ReviewErrorItem,
  SerahTerimaStandartPartItem,
  SpcDataset,
  StaffAccount,
  UserRole,
  WlaConfig
} from '../types/engineering';
import { FULL_MONTH_NAMES } from '../data/initialData';
import {
  clampFmeaScore,
  computeCopqMetrics,
  computeCustomerSlaMetrics,
  computeLeadTimeAndBottlenecks,
  computePicWorkloadMetrics,
  getFmeaRiskLevel,
  scanOperationalDataToFmea
} from '../utils/executiveAnalytics';
import { RcaEightDView } from './RcaEightDView';
import { SixSigmaSpcView } from './SixSigmaSpcView';
import { WlaAnalysisView } from './WlaAnalysisView';
import { computeWlaAnalysis, normalizeWlaConfig } from '../utils/wlaAnalysis';
import { useI18n } from '../utils/i18n';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Activity,
  BarChart3,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  DollarSign,
  FileDown,
  Lock,
  PenSquare,
  Plus,
  RotateCw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';

export type ExecutiveModuleTab =
  | 'picWorkload'
  | 'wla'
  | 'leadTime'
  | 'fmea'
  | 'copq'
  | 'customerSla'
  | 'rca8d'
  | 'sixSigmaSpc';

interface ExecutiveAnalyticsViewProps {
  userRole: UserRole;
  actorLabel: string;
  projects: EngineeringProject[];
  staffAccounts?: StaffAccount[];
  delegationTasks?: FourM1EDelegationTask[];
  standartPartList: SerahTerimaStandartPartItem[];
  reviewCostList: ReviewCostItem[];
  reviewErrorList: ReviewErrorItem[];
  feedbackList: DesignFeedbackItem[];
  analysis4m1eCases: Analysis4M1ECase[];
  activeChecklistKeys: ChecklistKey[];
  fmeaWorkspace: FmeaWorkspace;
  onSaveFmeaWorkspace: (next: FmeaWorkspace, activityMessage?: string) => void;
  executiveWorkspace: ExecutiveAnalyticsWorkspace;
  onSaveExecutiveWorkspace: (
    next: ExecutiveAnalyticsWorkspace,
    activityMessage?: string
  ) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onDelegateAction?: (input: CrossModuleDelegationInput) => void;
  onJumpToSpk?: (spk: string) => void;
}

const FMEA_DOMAINS: FmeaDomain[] = [
  'Desain / Drawing',
  'Proses Kerja',
  'Produksi',
  'K3 / Keselamatan'
];

const STATUS_LABELS: Record<DelayRcaActionStatus, string> = {
  open: 'Open',
  in_progress: 'Proses',
  closed: 'Selesai'
};

function formatRupiah(num: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num || 0);
}

function extractProjectYear(p: EngineeringProject): string {
  const candidates = [
    p['Delivery Time'],
    p['Target Design'],
    p['Permintaan Drawing/Design'],
    p['Tanggal Penyelesaian']
  ];
  for (const ds of candidates) {
    const m = /^(\d{4})/.exec(String(ds || '').trim());
    if (m) return m[1];
  }
  const spkMatch = /(20\d{2})/.exec(String(p.SPK || ''));
  return spkMatch ? spkMatch[1] : '';
}

export const ExecutiveAnalyticsView: React.FC<ExecutiveAnalyticsViewProps> = ({
  userRole,
  actorLabel,
  projects,
  staffAccounts = [],
  delegationTasks = [],
  standartPartList,
  reviewCostList,
  reviewErrorList,
  feedbackList,
  analysis4m1eCases,
  activeChecklistKeys,
  fmeaWorkspace,
  onSaveFmeaWorkspace,
  executiveWorkspace,
  onSaveExecutiveWorkspace,
  showToast,
  onDelegateAction,
  onJumpToSpk
}) => {
  const { lang, tr, formatMonth, formatStatus } = useI18n();
  const [activeModule, setActiveModule] = useState<ExecutiveModuleTab>('picWorkload');
  const [filterMonth, setFilterMonth] = useState<string>('ALL');
  const [filterYear, setFilterYear] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Expandable drill-downs
  const [expandedPic, setExpandedPic] = useState<string | null>(null);
  const [expandedCustomer, setExpandedCustomer] = useState<string | null>(null);

  // COPQ filter & inline editable manager notes
  const [copqFilter, setCopqFilter] = useState<'ALL' | 'ISSUES' | 'EFFICIENT'>('ALL');
  const [editingCopqNoteKey, setEditingCopqNoteKey] = useState<string | null>(null);
  const [copqNoteDraft, setCopqNoteDraft] = useState<string>('');

  // Editable calibration draft states
  const cal = executiveWorkspace.calibration;
  const [calMaxSpk, setCalMaxSpk] = useState<string>(String(cal.maxActiveSpkPerPic));
  const [calMaxQty, setCalMaxQty] = useState<string>(String(cal.maxActiveQtyPerPic));
  const [calLeadDays, setCalLeadDays] = useState<string>(String(cal.targetLeadTimeDays));
  const [calAppDays, setCalAppDays] = useState<string>(String(cal.targetApprovalWaitDays));
  const [calMinOnTime, setCalMinOnTime] = useState<string>(String(cal.minCustomerOnTimePct));
  const [fmeaThresholdDraft, setFmeaThresholdDraft] = useState<string>(
    String(fmeaWorkspace.rpnThreshold || 120)
  );

  useEffect(() => {
    setCalMaxSpk(String(cal.maxActiveSpkPerPic));
    setCalMaxQty(String(cal.maxActiveQtyPerPic));
    setCalLeadDays(String(cal.targetLeadTimeDays));
    setCalAppDays(String(cal.targetApprovalWaitDays));
    setCalMinOnTime(String(cal.minCustomerOnTimePct));
  }, [
    cal.maxActiveSpkPerPic,
    cal.maxActiveQtyPerPic,
    cal.targetLeadTimeDays,
    cal.targetApprovalWaitDays,
    cal.minCustomerOnTimePct
  ]);

  useEffect(() => {
    setFmeaThresholdDraft(String(fmeaWorkspace.rpnThreshold || 120));
  }, [fmeaWorkspace.rpnThreshold]);

  // FMEA filters & modal
  const [fmeaDomainFilter, setFmeaDomainFilter] = useState<FmeaDomain | 'ALL'>('ALL');
  const [fmeaStatusFilter, setFmeaStatusFilter] = useState<DelayRcaActionStatus | 'ALL'>('ALL');
  const [isFmeaModalOpen, setIsFmeaModalOpen] = useState(false);
  const [editingFmeaId, setEditingFmeaId] = useState<string | null>(null);
  const [fmeaDraft, setFmeaDraft] = useState<FmeaItem | null>(null);

  // AI Brief state
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiBriefText, setAiBriefText] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      const y = extractProjectYear(p);
      if (y) set.add(y);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [projects]);

  const scopedProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filterMonth !== 'ALL' && String(p.Bulan || '').trim() !== filterMonth) {
        return false;
      }
      if (filterYear !== 'ALL' && extractProjectYear(p) !== filterYear) {
        return false;
      }
      return true;
    });
  }, [projects, filterMonth, filterYear]);

  const scopedCostList = useMemo(() => {
    if (filterMonth === 'ALL') return reviewCostList;
    return reviewCostList.filter((c) => String(c.month || '').trim() === filterMonth);
  }, [reviewCostList, filterMonth]);

  const scopedErrorList = useMemo(() => {
    if (filterMonth === 'ALL') return reviewErrorList;
    return reviewErrorList.filter((e) => String(e.month || '').trim() === filterMonth);
  }, [reviewErrorList, filterMonth]);

  const scopedFeedbackList = useMemo(() => {
    if (filterMonth === 'ALL') return feedbackList;
    return feedbackList.filter((f) => String(f.month || '').trim() === filterMonth);
  }, [feedbackList, filterMonth]);

  const scopedStandartParts = useMemo(() => {
    if (filterMonth === 'ALL') return standartPartList;
    return standartPartList.filter((s) => String(s.month || '').trim() === filterMonth);
  }, [standartPartList, filterMonth]);

  // 1. PIC Workload (driven by editable Manager calibration)
  const picWorkload = useMemo(
    () => computePicWorkloadMetrics(scopedProjects, new Date(), cal),
    [scopedProjects, cal]
  );

  const filteredPicRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return picWorkload.rows;
    return picWorkload.rows.filter((r) => r.pic.toLowerCase().includes(q));
  }, [picWorkload.rows, searchQuery]);

  // 2. Lead Time & Bottlenecks
  const leadTimeData = useMemo(
    () => computeLeadTimeAndBottlenecks(scopedProjects, activeChecklistKeys),
    [scopedProjects, activeChecklistKeys]
  );

  const filteredLeadTimeProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leadTimeData.projectRows;
    return leadTimeData.projectRows.filter((r) =>
      `${r.spk} ${r.projectName} ${r.customer} ${r.pic} ${r.stalledStage || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [leadTimeData.projectRows, searchQuery]);

  // 3. COPQ
  const copqData = useMemo(
    () =>
      computeCopqMetrics(
        scopedProjects,
        scopedCostList,
        scopedErrorList,
        scopedFeedbackList
      ),
    [scopedProjects, scopedCostList, scopedErrorList, scopedFeedbackList]
  );

  const filteredCopqRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return copqData.rows.filter((r) => {
      if (copqFilter === 'ISSUES' && r.copqFlag === 'Efisien') return false;
      if (copqFilter === 'EFFICIENT' && r.copqFlag !== 'Efisien') return false;
      if (q) {
        const hay = `${r.customer} ${r.projectName} ${r.spk || ''} ${r.pic || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [copqData.rows, copqFilter, searchQuery]);

  // 4. Customer SLA (driven by editable Manager calibration)
  const customerSlaData = useMemo(
    () =>
      computeCustomerSlaMetrics(
        scopedProjects,
        scopedStandartParts,
        scopedFeedbackList,
        scopedErrorList,
        new Date(),
        cal
      ),
    [scopedProjects, scopedStandartParts, scopedFeedbackList, scopedErrorList, cal]
  );

  const filteredCustomerRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customerSlaData.rows;
    return customerSlaData.rows.filter((r) => r.customer.toLowerCase().includes(q));
  }, [customerSlaData.rows, searchQuery]);

  // 5. FMEA
  const fmeaItems = fmeaWorkspace.items || [];
  const fmeaSummary = useMemo(() => {
    const threshold = fmeaWorkspace.rpnThreshold || 120;
    const total = fmeaItems.length;
    const aboveThreshold = fmeaItems.filter(
      (i) => i.rpn >= threshold && i.status !== 'closed'
    ).length;
    const maxRpn = total > 0 ? Math.max(...fmeaItems.map((i) => i.rpn)) : 0;
    const closedCount = fmeaItems.filter((i) => i.status === 'closed').length;
    return { threshold, total, aboveThreshold, maxRpn, closedCount };
  }, [fmeaItems, fmeaWorkspace.rpnThreshold]);

  const filteredFmeaItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fmeaItems.filter((it) => {
      if (fmeaDomainFilter !== 'ALL' && it.domain !== fmeaDomainFilter) return false;
      if (fmeaStatusFilter !== 'ALL' && it.status !== fmeaStatusFilter) return false;
      if (q) {
        const hay = `${it.code} ${it.processOrPart} ${it.failureMode} ${it.potentialCause} ${it.pic} ${it.relatedSpk || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fmeaItems, fmeaDomainFilter, fmeaStatusFilter, searchQuery]);

  const periodLabel = `${filterMonth === 'ALL' ? tr('Semua Bulan', 'All Months', '全月') : formatMonth(filterMonth)}${
    filterYear === 'ALL' ? '' : ` ${filterYear}`
  }`;

  const handleUpdateCalibration = (nextCal: ExecutiveCalibration, msg?: string) => {
    onSaveExecutiveWorkspace(
      {
        ...executiveWorkspace,
        calibration: nextCal
      },
      msg || 'Perbarui kalibrasi ambang analisa eksekutif'
    );
  };

  const handleSavePicCalibration = () => {
    const maxSpk = Math.max(2, Math.min(30, Math.round(Number(calMaxSpk) || 5)));
    const maxQty = Math.max(20, Math.min(1000, Math.round(Number(calMaxQty) || 120)));
    handleUpdateCalibration(
      { ...cal, maxActiveSpkPerPic: maxSpk, maxActiveQtyPerPic: maxQty },
      `Ubah batas overload PIC (SPK ≥${maxSpk}, Qty ≥${maxQty})`
    );
    showToast(`Ambang beban PIC diperbarui (SPK ≥ ${maxSpk}, Qty ≥ ${maxQty}).`);
  };

  const handleSaveLeadTimeTarget = () => {
    const days = Math.max(1, Math.min(120, Math.round(Number(calLeadDays) || 14)));
    handleUpdateCalibration(
      { ...cal, targetLeadTimeDays: days },
      `Ubah target SLA Lead Time menjadi ${days} hari`
    );
    showToast(`Target SLA Lead Time diperbarui ke ${days} hari.`);
  };

  const handleSaveCustomerCalibration = () => {
    const appDays = Math.max(1, Math.min(60, Math.round(Number(calAppDays) || 7)));
    const minPct = Math.max(20, Math.min(99, Math.round(Number(calMinOnTime) || 70)));
    handleUpdateCalibration(
      { ...cal, targetApprovalWaitDays: appDays, minCustomerOnTimePct: minPct },
      `Ubah ambang SLA Customer (Approval ≥${appDays} hr, On-Time <${minPct}%)`
    );
    showToast(`Ambang SLA Customer diperbarui.`);
  };

  const handleSaveFmeaThreshold = () => {
    const threshold = Math.max(20, Math.min(500, Math.round(Number(fmeaThresholdDraft) || 120)));
    onSaveFmeaWorkspace(
      { ...fmeaWorkspace, rpnThreshold: threshold },
      `Ubah ambang batas RPN FMEA menjadi ≥ ${threshold}`
    );
    showToast(`Ambang batas RPN FMEA diperbarui ke ≥ ${threshold}.`);
  };

  const handleSaveCopqNote = (rowKey: string) => {
    const nextNotes = { ...(executiveWorkspace.copqNotes || {}) };
    const clean = copqNoteDraft.trim();
    if (clean) nextNotes[rowKey] = clean;
    else delete nextNotes[rowKey];
    onSaveExecutiveWorkspace(
      { ...executiveWorkspace, copqNotes: nextNotes },
      'Simpan catatan evaluasi biaya kualitas (COPQ)'
    );
    setEditingCopqNoteKey(null);
    setCopqNoteDraft('');
    showToast('Catatan COPQ berhasil disimpan.');
  };

  const handleSaveEightDReports = (nextReports: EightDReport[], msg?: string) => {
    onSaveExecutiveWorkspace(
      { ...executiveWorkspace, eightDReports: nextReports },
      msg || 'Perbarui register RCA 8D'
    );
  };

  const handleSaveSpcDatasets = (nextDatasets: SpcDataset[], msg?: string) => {
    onSaveExecutiveWorkspace(
      { ...executiveWorkspace, spcDatasets: nextDatasets },
      msg || 'Perbarui dataset Six Sigma SPC'
    );
  };

  const handleRunFmeaScan = () => {
    const res = scanOperationalDataToFmea({
      projects,
      reviewErrorList,
      feedbackList,
      analysis4m1eCases,
      existingItems: fmeaItems,
      actorLabel
    });
    onSaveFmeaWorkspace(
      {
        ...fmeaWorkspace,
        items: res.mergedItems
      },
      `Scan otomatis FMEA (${res.addedCount} item baru, ${res.updatedAutoCount} diperbarui)`
    );
    if (res.addedCount > 0 || res.updatedAutoCount > 0) {
      showToast(
        `Scan FMEA selesai: ${res.addedCount} risiko baru ditambahkan & ${res.updatedAutoCount} diperbarui.`
      );
    } else {
      showToast('Register FMEA sudah sinkron dengan temuan operasional terbaru.', 'info');
    }
  };

  const openCreateFmeaModal = () => {
    const nextNum = fmeaItems.length + 1;
    setEditingFmeaId(null);
    setFmeaDraft({
      id: `fmea_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: `FMEA-${String(nextNum).padStart(3, '0')}`,
      domain: 'Desain / Drawing',
      processOrPart: '',
      failureMode: '',
      potentialEffect: '',
      potentialCause: '',
      currentControls: '',
      severity: 7,
      occurrence: 5,
      detection: 5,
      rpn: 175,
      recommendedAction: '',
      pic: '',
      dueDate: '',
      actionTaken: '',
      status: 'open',
      relatedSpk: '',
      isAutoGenerated: false
    });
    setIsFmeaModalOpen(true);
  };

  const openEditFmeaModal = (item: FmeaItem) => {
    setEditingFmeaId(item.id);
    setFmeaDraft({ ...item });
    setIsFmeaModalOpen(true);
  };

  const handleSaveFmeaDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fmeaDraft) return;
    if (!fmeaDraft.processOrPart.trim() || !fmeaDraft.failureMode.trim()) {
      showToast('Proses/Part dan Mode Kegagalan (Failure Mode) wajib diisi.', 'error');
      return;
    }

    const s = clampFmeaScore(fmeaDraft.severity, 5);
    const o = clampFmeaScore(fmeaDraft.occurrence, 4);
    const d = clampFmeaScore(fmeaDraft.detection, 4);
    const rpn = s * o * d;

    const hasRevised =
      fmeaDraft.revisedSeverity !== undefined &&
      fmeaDraft.revisedOccurrence !== undefined &&
      fmeaDraft.revisedDetection !== undefined;
    const revisedRpn = hasRevised
      ? clampFmeaScore(fmeaDraft.revisedSeverity, s) *
        clampFmeaScore(fmeaDraft.revisedOccurrence, o) *
        clampFmeaScore(fmeaDraft.revisedDetection, d)
      : undefined;

    const nowIso = new Date().toISOString();
    const cleanItem: FmeaItem = {
      ...fmeaDraft,
      severity: s,
      occurrence: o,
      detection: d,
      rpn,
      revisedRpn,
      updatedBy: actorLabel,
      updatedAt: nowIso,
      createdBy: fmeaDraft.createdBy || actorLabel,
      createdAt: fmeaDraft.createdAt || nowIso
    };

    const nextItems = editingFmeaId
      ? fmeaItems.map((it) => (it.id === editingFmeaId ? cleanItem : it))
      : [cleanItem, ...fmeaItems];

    nextItems.sort((a, b) => b.rpn - a.rpn);

    onSaveFmeaWorkspace(
      {
        ...fmeaWorkspace,
        items: nextItems
      },
      editingFmeaId
        ? `Edit item FMEA ${cleanItem.code} (RPN ${cleanItem.rpn})`
        : `Tambah item FMEA baru ${cleanItem.code} (RPN ${cleanItem.rpn})`
    );
    setIsFmeaModalOpen(false);
    setFmeaDraft(null);
    showToast(`Item FMEA ${cleanItem.code} berhasil disimpan (RPN ${cleanItem.rpn}).`);
  };

  const handleInlineFmeaStatus = (id: string, status: DelayRcaActionStatus) => {
    const nextItems = fmeaItems.map((it) =>
      it.id === id
        ? { ...it, status, updatedBy: actorLabel, updatedAt: new Date().toISOString() }
        : it
    );
    onSaveFmeaWorkspace(
      { ...fmeaWorkspace, items: nextItems },
      `Ubah status FMEA menjadi ${STATUS_LABELS[status]}`
    );
    showToast(`Status item FMEA diperbarui ke ${STATUS_LABELS[status]}.`);
  };

  const handleDeleteFmea = (id: string, code: string) => {
    const nextItems = fmeaItems.filter((it) => it.id !== id);
    onSaveFmeaWorkspace(
      { ...fmeaWorkspace, items: nextItems },
      `Hapus item FMEA ${code}`
    );
    showToast(`Item FMEA ${code} dihapus.`, 'info');
  };

  const handleGenerateAIBrief = async () => {
    setIsGeneratingAI(true);
    try {
      const response = await fetch('/api/ai-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contextType: 'monitoring',
          period: `Analisa Eksekutif Manager (${periodLabel})`,
          role: 'Manager',
          lang,
          dataSummary: {
            picWorkload: {
              totalPics: picWorkload.summary.totalPics,
              overloadPics: picWorkload.rows
                .filter((r) => r.loadLevel === 'Overload')
                .map((r) => ({
                  pic: r.pic,
                  activeSpk: r.activeTotal,
                  activeQty: r.activeQtyDrawing,
                  overdue: r.overdueActive
                }))
            },
            leadTime: {
              avgPlannedDays: leadTimeData.summary.avgPlannedDays,
              avgActualDays: leadTimeData.summary.avgActualDays,
              topBottleneckStage: leadTimeData.summary.topBottleneckStage,
              topStalledStage: leadTimeData.summary.topStalledStage
            },
            copq: {
              totalAnggaran: copqData.summary.totalAnggaran,
              totalRealisasi: copqData.summary.totalRealisasi,
              totalOverbudget: copqData.summary.totalOverbudget,
              totalErrors: copqData.summary.totalErrors,
              revisiSpkCount: copqData.summary.revisiSpkCount
            },
            customerSla: {
              highRiskCustomers: customerSlaData.rows
                .filter((c) => c.slaStatus === 'Risiko Tinggi')
                .map((c) => ({
                  customer: c.customer,
                  onTimeRate: c.onTimeRatePercent,
                  avgApprovalWaitDays: c.avgApprovalWaitDays,
                  delayed: c.delayedCount
                })),
              avgApprovalWaitDays: customerSlaData.summary.avgApprovalWaitDays
            },
            fmeaTopRisks: fmeaItems.slice(0, 5).map((f) => ({
              code: f.code,
              domain: f.domain,
              failureMode: f.failureMode,
              rpn: f.rpn
            }))
          }
        })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${response.status}`);
      }

      const data = await response.json();
      if (data.insights) {
        setAiBriefText(String(data.insights));
        showToast(tr('Ringkasan Analisa Eksekutif AI siap dibaca.', 'Executive AI summary is ready.', 'AI経営分析サマリーが準備できました。'));
      }
    } catch (err) {
      console.error('AI brief error:', err);
      showToast(tr('Layanan AI sedang tidak tersedia; periksa tabel metrik di bawah.', 'AI service unavailable; review the metric tables below.', 'AIサービスが一時利用できません。下の指標テーブルをご確認ください。'), 'info');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);

      const titles: Record<ExecutiveModuleTab, string> = {
        picWorkload: 'LAPORAN ANALISA BEBAN KERJA & KAPASITAS PIC ENGINEERING',
        wla: 'LAPORAN WORKLOAD ANALYSIS (WLA) — KAPASITAS & KEBUTUHAN FTE',
        leadTime: 'LAPORAN ANALISA LEAD TIME & BOTTLENECK SIKLUS KERJA',
        fmea: 'REGISTER FMEA (FAILURE MODE & EFFECTS ANALYSIS — RPN)',
        copq: 'LAPORAN BIAYA KUALITAS (COST OF POOR QUALITY: COST VS ERROR)',
        customerSla: 'LAPORAN PERFORMA SLA & WAKTU APPROVAL PER CUSTOMER',
        rca8d: 'LAPORAN ANALISA AKAR MASALAH RCA 8D (D1–D8)',
        sixSigmaSpc: 'LAPORAN SIX SIGMA SPC (CONTROL CHART & KAPABILITAS PROSES)'
      };

      doc.text(titles[activeModule], 14, 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `Periode: ${periodLabel} | Khusus Manager: ${actorLabel} | Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')}`,
        14,
        19
      );

      if (activeModule === 'wla') {
        const wlaSnap = computeWlaAnalysis({
          projects: scopedProjects,
          staffAccounts,
          delegationTasks,
          activeChecklistKeys,
          config: normalizeWlaConfig(executiveWorkspace.wlaConfig),
          calibration: cal,
          period: 'monthly'
        });
        autoTable(doc, {
          startY: 24,
          head: [['Staff', 'Role', 'SPK', 'Qty Dwg', 'Del.', 'Jam SPK', 'Jam Dwg', 'Jam Del.', 'Jam Rutin', 'Total Jam', 'Kapasitas', 'Util.', 'FTE', 'Status']],
          body: wlaSnap.rows.map((r) => [
            r.name,
            r.role,
            r.activeSpkCount,
            r.activeQtyDrawing,
            r.openDelegationCount,
            r.spkLoadHours,
            r.drawingLoadHours,
            r.delegationLoadHours,
            r.routineLoadHours,
            r.totalLoadHours,
            r.availableHours,
            `${r.utilizationPct}%`,
            r.fteRequired.toFixed(2),
            r.status
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.5 },
          bodyStyles: { fontSize: 7 },
          margin: { left: 14, right: 14 }
        });
      } else if (activeModule === 'picWorkload') {
        autoTable(doc, {
          startY: 24,
          head: [['PIC', 'Total SPK', 'Aktif (Prog/Rev)', 'Qty Aktif', 'Overdue', 'Selesai On-Time', 'On-Time %', 'Beban']],
          body: filteredPicRows.map((r) => [
            r.pic,
            r.totalProjects,
            `${r.activeTotal} (${r.activeInProgress}/${r.activeRevisi})`,
            r.activeQtyDrawing,
            r.overdueActive,
            `${r.completedOnTime}/${r.completedTotal}`,
            r.onTimeRatePercent !== null ? `${r.onTimeRatePercent}%` : '-',
            r.loadLevel
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 }
        });
      } else if (activeModule === 'leadTime') {
        autoTable(doc, {
          startY: 24,
          head: [['Tahap Checklist', 'Rata-rata Transisi (Hari)', 'Maks (Hari)', 'Sampel', 'SPK Tertahan', 'Selesai']],
          body: leadTimeData.stageMetrics.map((s) => [
            s.stageKey,
            s.avgTransitionDays !== null ? `${s.avgTransitionDays} hr` : '-',
            s.sampleCount > 0 ? `${s.maxTransitionDays} hr` : '-',
            s.sampleCount,
            s.stalledCount,
            s.completedCount
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 }
        });
      } else if (activeModule === 'fmea') {
        autoTable(doc, {
          startY: 24,
          head: [['Kode', 'Domain', 'Proses / Part', 'Mode Kegagalan', 'S', 'O', 'D', 'RPN', 'Tindakan Rekomendasi', 'Status']],
          body: filteredFmeaItems.map((f) => [
            f.code,
            f.domain,
            f.processOrPart,
            f.failureMode,
            f.severity,
            f.occurrence,
            f.detection,
            f.rpn,
            f.recommendedAction || '-',
            STATUS_LABELS[f.status]
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.5 },
          bodyStyles: { fontSize: 7 },
          margin: { left: 14, right: 14 }
        });
      } else if (activeModule === 'copq') {
        autoTable(doc, {
          startY: 24,
          head: [['Bulan', 'Customer', 'Project / SPK', 'Anggaran', 'Realisasi', 'Selisih', 'Error', 'Status Kualitas']],
          body: filteredCopqRows.map((c) => [
            c.month,
            c.customer,
            `${c.projectName}${c.spk ? ` (${c.spk})` : ''}`,
            formatRupiah(c.anggaran),
            formatRupiah(c.realisasi),
            formatRupiah(c.variance),
            c.errorCount,
            c.copqFlag
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 }
        });
      } else if (activeModule === 'rca8d') {
        autoTable(doc, {
          startY: 24,
          head: [['Kode', 'Masalah', 'Tahap', 'Status', 'D3 Containment', 'D4 Akar Masalah', 'D5 Perbaikan Permanen']],
          body: executiveWorkspace.eightDReports.map((r) => [
            r.code,
            r.title,
            r.currentDiscipline,
            STATUS_LABELS[r.status],
            r.d3Containment || '-',
            r.d4RootCause || '-',
            r.d5CorrectivePlan || '-'
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 }
        });
      } else if (activeModule === 'sixSigmaSpc') {
        autoTable(doc, {
          startY: 24,
          head: [['Kode', 'Parameter QC', 'Part / Proses', 'Tipe Chart', 'Unit', 'LSL', 'USL', 'Jumlah Sampel']],
          body: executiveWorkspace.spcDatasets.map((d) => [
            d.code,
            d.name,
            d.partOrProcess,
            d.chartType,
            d.unit,
            d.lsl ?? '-',
            d.usl ?? '-',
            d.samples.length
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 }
        });
      } else {
        autoTable(doc, {
          startY: 24,
          head: [['Customer', 'SPK', 'Qty Dwg', 'On-Time %', 'Tunggu Approval', 'Revisi', 'Error', 'Std Part', 'Risiko SLA']],
          body: filteredCustomerRows.map((c) => [
            c.customer,
            c.totalSpk,
            c.totalQtyDrawing,
            c.onTimeRatePercent !== null ? `${c.onTimeRatePercent}%` : '-',
            c.avgApprovalWaitDays !== null ? `${c.avgApprovalWaitDays} hr` : '-',
            c.revisiCount,
            c.errorCount,
            c.standartPartCount,
            c.slaStatus
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 }
        });
      }

      doc.save(`Analisa_Eksekutif_${activeModule}_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('Failed to export Executive PDF:', err);
      showToast('Gagal mengekspor laporan PDF.', 'error');
    }
  };

  const handleExportAllModulesPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const drawHeader = (title: string, subtitle: string) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(15, 23, 42);
        doc.text(title, 14, 13);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(90);
        doc.text(subtitle, 14, 19);
      };

      const metaLine = `Periode: ${periodLabel} | Manager: ${actorLabel} | Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')}`;

      // Page 1: PIC Workload
      drawHeader('1. ANALISA BEBAN KERJA & KAPASITAS PIC ENGINEERING', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['PIC', 'Total SPK', 'Aktif (Prog/Rev)', 'Qty Aktif', 'Overdue', 'Selesai On-Time', 'On-Time %', 'Beban']],
        body: filteredPicRows.map((r) => [
          r.pic,
          r.totalProjects,
          `${r.activeTotal} (${r.activeInProgress}/${r.activeRevisi})`,
          r.activeQtyDrawing,
          r.overdueActive,
          `${r.completedOnTime}/${r.completedTotal}`,
          r.onTimeRatePercent !== null ? `${r.onTimeRatePercent}%` : '-',
          r.loadLevel
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      // Page 2: Lead Time & Bottleneck
      doc.addPage();
      drawHeader('2. ANALISA LEAD TIME & BOTTLENECK SIKLUS KERJA', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['Tahap Checklist', 'Rata-rata Transisi (Hari)', 'Maks (Hari)', 'Sampel', 'SPK Tertahan', 'Selesai']],
        body: leadTimeData.stageMetrics.map((s) => [
          s.stageKey,
          s.avgTransitionDays !== null ? `${s.avgTransitionDays} hr` : '-',
          s.sampleCount > 0 ? `${s.maxTransitionDays} hr` : '-',
          s.sampleCount,
          s.stalledCount,
          s.completedCount
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      // Page 3: FMEA Register
      doc.addPage();
      drawHeader('3. REGISTER FMEA (FAILURE MODE & EFFECTS ANALYSIS — RPN)', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['Kode', 'Domain', 'Proses / Part', 'Mode Kegagalan', 'S', 'O', 'D', 'RPN', 'Tindakan Rekomendasi', 'Status']],
        body: filteredFmeaItems.map((f) => [
          f.code,
          f.domain,
          f.processOrPart,
          f.failureMode,
          f.severity,
          f.occurrence,
          f.detection,
          f.rpn,
          f.recommendedAction || '-',
          STATUS_LABELS[f.status]
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.5 },
        bodyStyles: { fontSize: 7 },
        margin: { left: 14, right: 14 }
      });

      // Page 4: COPQ
      doc.addPage();
      drawHeader('4. BIAYA KUALITAS (COST OF POOR QUALITY: COST VS ERROR)', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['Bulan', 'Customer', 'Project / SPK', 'Anggaran', 'Realisasi', 'Selisih', 'Error', 'Status Kualitas']],
        body: filteredCopqRows.map((c) => [
          c.month,
          c.customer,
          `${c.projectName}${c.spk ? ` (${c.spk})` : ''}`,
          formatRupiah(c.anggaran),
          formatRupiah(c.realisasi),
          formatRupiah(c.variance),
          c.errorCount,
          c.copqFlag
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      // Page 5: Customer SLA
      doc.addPage();
      drawHeader('5. PERFORMA SLA & WAKTU APPROVAL PER CUSTOMER', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['Customer', 'SPK', 'Qty Dwg', 'On-Time %', 'Tunggu Approval', 'Revisi', 'Error', 'Std Part', 'Risiko SLA']],
        body: filteredCustomerRows.map((c) => [
          c.customer,
          c.totalSpk,
          c.totalQtyDrawing,
          c.onTimeRatePercent !== null ? `${c.onTimeRatePercent}%` : '-',
          c.avgApprovalWaitDays !== null ? `${c.avgApprovalWaitDays} hr` : '-',
          c.revisiCount,
          c.errorCount,
          c.standartPartCount,
          c.slaStatus
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      // Page 6: RCA 8D
      doc.addPage();
      drawHeader('6. ANALISA AKAR MASALAH RCA 8D (D1–D8)', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['Kode', 'Masalah', 'Tahap', 'Status', 'D3 Containment', 'D4 Akar Masalah', 'D5 Perbaikan Permanen']],
        body: executiveWorkspace.eightDReports.map((r) => [
          r.code,
          r.title,
          r.currentDiscipline,
          STATUS_LABELS[r.status],
          r.d3Containment || '-',
          r.d4RootCause || '-',
          r.d5CorrectivePlan || '-'
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      // Page 7: Six Sigma SPC
      doc.addPage();
      drawHeader('7. SIX SIGMA SPC (CONTROL CHART & KAPABILITAS PROSES)', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['Kode', 'Parameter QC', 'Part / Proses', 'Tipe Chart', 'Unit', 'LSL', 'USL', 'Jumlah Sampel']],
        body: executiveWorkspace.spcDatasets.map((d) => [
          d.code,
          d.name,
          d.partOrProcess,
          d.chartType,
          d.unit,
          d.lsl ?? '-',
          d.usl ?? '-',
          d.samples.length
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      // Page 8: WLA Lengkap
      const wlaSnap = computeWlaAnalysis({
        projects: scopedProjects,
        staffAccounts,
        delegationTasks,
        activeChecklistKeys,
        config: normalizeWlaConfig(executiveWorkspace.wlaConfig),
        calibration: cal,
        period: 'monthly'
      });
      doc.addPage();
      drawHeader('8. WORKLOAD ANALYSIS (WLA) — KAPASITAS & KEBUTUHAN FTE', metaLine);
      autoTable(doc, {
        startY: 24,
        head: [['Staff', 'Role', 'SPK', 'Qty Dwg', 'Del.', 'Jam SPK', 'Jam Dwg', 'Jam Del.', 'Jam Rutin', 'Total Jam', 'Kapasitas', 'Util.', 'FTE', 'Status']],
        body: wlaSnap.rows.map((r) => [
          r.name,
          r.role,
          r.activeSpkCount,
          r.activeQtyDrawing,
          r.openDelegationCount,
          r.spkLoadHours,
          r.drawingLoadHours,
          r.delegationLoadHours,
          r.routineLoadHours,
          r.totalLoadHours,
          r.availableHours,
          `${r.utilizationPct}%`,
          r.fteRequired.toFixed(2),
          r.status
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.5 },
        bodyStyles: { fontSize: 7 },
        margin: { left: 14, right: 14 }
      });

      doc.save(`Analisa_Eksekutif_Lengkap_8Modul_${new Date().toISOString().slice(0, 10)}.pdf`);
      showToast(
        tr(
          'Paket PDF Lengkap 8 Modul Eksekutif berhasil diunduh.',
          'Complete 8-Module Executive PDF downloaded.',
          '経営分析8モジュール完全版PDFをダウンロードしました。'
        ),
        'success'
      );
    } catch (err) {
      console.error('Failed to export All Modules Executive PDF:', err);
      showToast('Gagal mengekspor paket PDF 8 modul.', 'error');
    }
  };

  if (userRole !== 'Manager') {
    return null;
  }

  const dayUnit = tr('hr', 'd', '日');
  const domainLabel = (d: FmeaDomain) => {
    if (d === 'Desain / Drawing') return tr('Desain / Drawing', 'Design / Drawing', '設計・図面');
    if (d === 'Proses Kerja') return tr('Proses Kerja', 'Work Process', '作業工程');
    if (d === 'Produksi') return tr('Produksi', 'Production', '製造');
    return tr('K3 / Keselamatan', 'HSE / Safety', '安全衛生 (K3)');
  };
  const loadLevelLabel = (lv: string) => {
    if (lv === 'Overload') return tr('Overload', 'Overload', '過負荷');
    if (lv === 'Tinggi') return tr('Tinggi', 'High', '高負荷');
    if (lv === 'Optimal') return tr('Optimal', 'Optimal', '適正');
    return tr('Longgar', 'Available', '余裕あり');
  };
  const copqFlagLabel = (flag: string) => {
    if (flag === 'Overbudget & Error') return tr('Overbudget & Error', 'Overbudget & Error', '予算超過＆エラー');
    if (flag === 'Overbudget') return tr('Overbudget', 'Overbudget', '予算超過');
    if (flag === 'Error / Revisi Tinggi') return tr('Error / Revisi Tinggi', 'High Error / Revision', '高エラー・修正');
    return tr('Efisien', 'Efficient', '効率的');
  };
  const slaLabel = (sla: string) => {
    if (sla === 'Risiko Tinggi') return tr('Risiko Tinggi', 'High Risk', '高リスク');
    if (sla === 'Perlu Perhatian') return tr('Perlu Perhatian', 'Needs Attention', '要注意');
    return tr('Sehat', 'Healthy', '良好');
  };
  const riskLabel = (label: string) => {
    if (label.toLowerCase().includes('kritis')) return tr('Kritis', 'Critical', '重大');
    if (label.toLowerCase().includes('tinggi')) return tr('Tinggi', 'High', '高');
    if (label.toLowerCase().includes('sedang')) return tr('Sedang', 'Medium', '中');
    return tr('Rendah', 'Low', '低');
  };

  return (
    <div className="space-y-5">
      {/* Executive Header & Global Period Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Lock className="w-3.5 h-3.5 text-slate-700 shrink-0" />
              <span>{tr('Akses Terbatas Manager', 'Manager Restricted Access', 'マネージャー限定アクセス')}</span>
              <span aria-hidden="true">·</span>
              <span>{tr('7 Modul Analisa Eksekutif', '7 Executive Analytics Modules', '7つの高度経営分析モジュール')}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{periodLabel}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-1">
              {tr(
                'Analisa Eksekutif Engineering, Kualitas & Kapasitas',
                'Engineering Executive, Quality & Capacity Analytics',
                '技術・品質・稼働キャパシティ 経営分析'
              )}
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              aria-label={tr('Filter Bulan Analisa', 'Analysis Month Filter', '分析対象月フィルター')}
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:ring-2 focus:ring-slate-900 focus:outline-none"
            >
              <option value="ALL">{tr('Semua Bulan', 'All Months', '全月')}</option>
              {FULL_MONTH_NAMES.map((m) => (
                <option key={m} value={m}>
                  {formatMonth(m)}
                </option>
              ))}
            </select>

            <select
              aria-label={tr('Filter Tahun Analisa', 'Analysis Year Filter', '分析対象年フィルター')}
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-slate-800 focus:ring-2 focus:ring-slate-900 focus:outline-none"
            >
              <option value="ALL">{tr('Semua Tahun', 'All Years', '全年')}</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleGenerateAIBrief}
              disabled={isGeneratingAI}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-4 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
            >
              {isGeneratingAI ? (
                <RotateCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              )}
              <span className="truncate">
                {isGeneratingAI
                  ? tr('Menganalisa...', 'Analyzing...', '分析中...')
                  : tr('Ringkasan AI', 'AI Summary', 'AI要約')}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tr('Cetak PDF', 'Print PDF', 'PDF出力')}</span>
            </button>

            <button
              type="button"
              onClick={handleExportAllModulesPDF}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tr('PDF Lengkap (8 Modul)', 'Full PDF (8 Modules)', '全8モジュールPDF')}</span>
            </button>
          </div>
        </div>

        {/* 8-Module Segmented Navigation */}
        <div className="flex sm:flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setActiveModule('picWorkload');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'picWorkload'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>01. {tr('Beban Kerja PIC', 'PIC Workload', '担当者負荷')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModule('leadTime');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'leadTime'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>02. {tr('Lead Time & Bottleneck', 'Lead Time & Bottleneck', 'リードタイム・停滞')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModule('fmea');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'fmea'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>03. FMEA (RPN)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModule('copq');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'copq'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>04. {tr('Biaya Kualitas (COPQ)', 'Cost of Poor Quality', '低品質コスト(COPQ)')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModule('customerSla');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'customerSla'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>05. {tr('Performa Customer', 'Customer SLA', '顧客SLA評価')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModule('rca8d');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'rca8d'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>06. RCA 8D ({executiveWorkspace.eightDReports.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModule('sixSigmaSpc');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'sixSigmaSpc'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>07. Six Sigma SPC ({executiveWorkspace.spcDatasets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModule('wla');
              setSearchQuery('');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeModule === 'wla'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>08. {tr('WLA Lengkap', 'Full WLA', '詳細WLA')}</span>
          </button>
        </div>
      </div>

      {/* Optional AI Executive Brief Panel */}
      {aiBriefText && (
        <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Sparkles className="w-4 h-4" />
              <span>
                {tr('Ringkasan Rekomendasi Eksekutif AI', 'AI Executive Recommendations Brief', 'AI経営提言サマリー')} ({periodLabel})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAiBriefText(null)}
              aria-label={tr('Tutup ringkasan AI', 'Close AI summary', 'AI要約を閉じる')}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
            {aiBriefText}
          </div>
        </div>
      )}

      {/* ==================== MODULE 1: BEBAN KERJA & KAPASITAS PIC ==================== */}
      {activeModule === 'picWorkload' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Total PIC Terdaftar', 'Total Registered PICs', '登録担当者総数')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {picWorkload.summary.totalPics}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Engineer & Drafter aktif', 'Active Engineers & Drafters', '稼働中の設計・作図担当')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('PIC Kondisi Overload', 'Overloaded PICs', '過負荷状態の担当者')}</p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  picWorkload.summary.overloadPics > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {picWorkload.summary.overloadPics}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                ≥2 overdue / ≥{cal.maxActiveSpkPerPic} SPK / ≥{cal.maxActiveQtyPerPic} dwg
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Total SPK Sedang Berjalan', 'Total Active SPKs', '進行中のSPK総数')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {picWorkload.summary.totalActiveSpk}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                {picWorkload.summary.totalActiveQty} {tr('lembar drawing aktif', 'active drawing sheets', '枚の図面進行中')}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Rata-rata On-Time Tim', 'Team On-Time Average', 'チーム平均納期遵守率')}</p>
              <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
                {picWorkload.summary.avgOnTimeRate !== null
                  ? `${picWorkload.summary.avgOnTimeRate}%`
                  : '-'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Proyek selesai tepat target', 'Projects completed on target', '目標通り完了した案件')}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Distribusi Beban Kerja & Ketepatan Waktu per PIC', 'Workload Distribution & On-Time Performance per PIC', '担当者別 負荷配分・納期遵守状況')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr('Klik nama PIC untuk rincian SPK aktif. Ambang Overload dapat dikalibrasi oleh Manager.', 'Click a PIC name for active SPK details. Overload thresholds can be calibrated by Manager.', '担当者名をクリックすると稼働SPKの詳細が表示されます。過負荷基準はマネージャーが調整可能です。')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                  <span className="text-slate-600">{tr('Batas SPK:', 'Max SPK:', 'SPK上限:')}</span>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={calMaxSpk}
                    onChange={(e) => setCalMaxSpk(e.target.value)}
                    className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs"
                  />
                  <span className="text-slate-600">{tr('Qty:', 'Qty:', '枚数:')}</span>
                  <input
                    type="number"
                    min={20}
                    max={1000}
                    value={calMaxQty}
                    onChange={(e) => setCalMaxQty(e.target.value)}
                    className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSavePicCalibration}
                    className="px-2 py-0.5 rounded bg-slate-900 text-white font-semibold flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>{tr('Simpan', 'Save', '保存')}</span>
                  </button>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('Cari nama PIC...', 'Search PIC name...', '担当者名を検索...')}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {filteredPicRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {tr('Tidak ada data PIC pada filter periode yang dipilih.', 'No PIC data found for the selected period filter.', '選択期間に該当する担当者データがありません。')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{tr('PIC Engineer / Drafter', 'Engineer / Drafter PIC', '技術・作図担当者')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('SPK Aktif', 'Active SPK', '稼働SPK')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Qty Aktif', 'Active Qty', '稼働図面数')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Overdue', 'Overdue', '期限超過')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Selesai On-Time', 'On-Time Done', '定時完了')}</th>
                      <th className="py-2.5 px-3 text-right">On-Time %</th>
                      <th className="py-2.5 px-4">{tr('Indikator Beban', 'Workload Level', '負荷レベル')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredPicRows.map((row) => {
                      const isExpanded = expandedPic === row.pic;
                      const barPct = Math.min(100, Math.round((row.activeTotal / 6) * 100));
                      return (
                        <React.Fragment key={row.pic}>
                          <tr
                            onClick={() => setExpandedPic(isExpanded ? null : row.pic)}
                            className="hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-4 font-semibold text-slate-900">
                              <div className="flex items-center gap-2">
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <span>{row.pic}</span>
                                <span className="text-[11px] font-normal text-slate-500">
                                  · {row.totalProjects} {tr('SPK total', 'total SPK', '件計')}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {row.activeTotal}{' '}
                              <span className="text-slate-400">
                                ({row.activeInProgress}P / {row.activeRevisi}R)
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {row.activeQtyDrawing} dwg
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                                row.overdueActive > 0 ? 'text-rose-600' : 'text-slate-500'
                              }`}
                            >
                              {row.overdueActive}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {row.completedOnTime}/{row.completedTotal}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {row.onTimeRatePercent !== null
                                ? `${row.onTimeRatePercent}%`
                                : '-'}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2.5 min-w-[160px]">
                                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      row.loadLevel === 'Overload'
                                        ? 'bg-rose-600'
                                        : row.loadLevel === 'Tinggi'
                                        ? 'bg-amber-500'
                                        : row.loadLevel === 'Optimal'
                                        ? 'bg-emerald-600'
                                        : 'bg-slate-400'
                                    }`}
                                    style={{ width: `${Math.max(8, barPct)}%` }}
                                  />
                                </div>
                                <span
                                  className={`text-[11px] font-semibold whitespace-nowrap ${
                                    row.loadLevel === 'Overload'
                                      ? 'text-rose-700'
                                      : row.loadLevel === 'Tinggi'
                                      ? 'text-amber-700'
                                      : row.loadLevel === 'Optimal'
                                      ? 'text-emerald-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {loadLevelLabel(row.loadLevel)}
                                </span>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={7} className="px-6 py-3">
                                {row.activeSpkList.length === 0 ? (
                                  <p className="text-xs text-slate-500">
                                    {tr('Tidak ada SPK aktif saat ini — kapasitas tersedia untuk tugas baru.', 'No active SPKs currently — capacity available for new assignments.', '現在稼働中のSPKはありません。新規案件を割り当て可能です。')}
                                  </p>
                                ) : (
                                  <div className="space-y-1.5">
                                    <p className="text-[11px] font-semibold text-slate-700">
                                      {tr('SPK Aktif', 'Active SPKs', '稼働中SPK')} ({row.activeSpkList.length}):
                                    </p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                      {row.activeSpkList.map((spkItem) => (
                                        <div
                                          key={spkItem.SPK}
                                          className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                                        >
                                          <div className="min-w-0">
                                            <span className="font-mono font-semibold text-slate-900">
                                              {spkItem.SPK}
                                            </span>
                                            <span className="text-slate-400"> · </span>
                                            <span className="text-slate-700 truncate">
                                              {spkItem['Nama Project']}
                                            </span>
                                          </div>
                                          <div className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                                            {spkItem['Qty Drawing']} dwg · {formatStatus(spkItem.Status)}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODULE 2: LEAD TIME & BOTTLENECK SIKLUS ==================== */}
      {activeModule === 'leadTime' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Rata-rata Target Lead Time', 'Avg Target Lead Time', '平均目標リードタイム')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {leadTimeData.summary.avgPlannedDays !== null
                  ? `${leadTimeData.summary.avgPlannedDays} ${dayUnit}`
                  : '-'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Permintaan → Target Design', 'Request → Design Target', '依頼日 → 設計目標日')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Rata-rata Aktual Lead Time', 'Avg Actual Lead Time', '平均実績リードタイム')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {leadTimeData.summary.avgActualDays !== null
                  ? `${leadTimeData.summary.avgActualDays} ${dayUnit}`
                  : '-'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {tr('Selisih rata-rata:', 'Avg variance:', '平均差異:')}{' '}
                <span className="font-mono font-semibold">
                  {leadTimeData.summary.avgVarianceDays !== null
                    ? `${leadTimeData.summary.avgVarianceDays > 0 ? '+' : ''}${leadTimeData.summary.avgVarianceDays} ${dayUnit}`
                    : '-'}
                </span>
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Tahap Durasi Terlama', 'Longest Duration Stage', '最長所要工程')}</p>
              <p className="text-base font-bold text-amber-700 mt-1 truncate">
                {leadTimeData.summary.topBottleneckStage || tr('Belum cukup sampel', 'Not enough samples', 'サンプル不足')}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Rata-rata jeda antar tanggal tertinggi', 'Highest avg gap between milestones', '工程間の平均待機日数が最大')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Tahap Tertahan Terbanyak', 'Most Stalled Stage', '最多停滞工程')}</p>
              <p className="text-base font-bold text-rose-700 mt-1 truncate">
                {leadTimeData.summary.topStalledStage || tr('Tidak ada yang tertahan', 'None stalled', '停滞なし')}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Antrean SPK aktif berhenti di sini', 'Active SPK queue stops here', '進行中SPKが停止している工程')}</p>
            </div>
          </div>

          {/* Stage-by-Stage Bottleneck Matrix */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                {tr('Peta Durasi & Kemacetan per Tahap Checklist', 'Duration & Bottleneck Map per Checklist Stage', '工程別所要日数・停滞マップ')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr('Mengukur rata-rata hari tunggu menuju masing-masing tahap dan jumlah SPK aktif yang tertahan.', 'Measures average wait days into each stage and number of stalled active SPKs.', '各工程への平均待機日数と停滞中のSPK件数を計測します。')}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{tr('Tahap Checklist', 'Checklist Stage', 'チェック工程')}</th>
                    <th className="py-2.5 px-4">{tr('Visual Rata-rata Durasi', 'Avg Duration Bar', '平均所要日数バー')}</th>
                    <th className="py-2.5 px-3 text-right">{tr('Rata-rata (Hari)', 'Avg (Days)', '平均（日）')}</th>
                    <th className="py-2.5 px-3 text-right">{tr('Maks (Hari)', 'Max (Days)', '最大（日）')}</th>
                    <th className="py-2.5 px-3 text-right">{tr('SPK Tertahan', 'Stalled SPK', '停滞SPK')}</th>
                    <th className="py-2.5 px-4 text-right">{tr('Tahap Selesai', 'Stage Done', '完了数')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {leadTimeData.stageMetrics.map((st) => {
                    const maxAvg = Math.max(
                      1,
                      ...leadTimeData.stageMetrics.map((m) => m.avgTransitionDays || 0)
                    );
                    const widthPct =
                      st.avgTransitionDays !== null
                        ? Math.round((st.avgTransitionDays / maxAvg) * 100)
                        : 0;
                    return (
                      <tr key={st.stageKey} className="hover:bg-slate-50">
                        <td className="py-2 px-4 font-semibold text-slate-800">
                          {st.stageKey}
                        </td>
                        <td className="py-2 px-4 min-w-[180px]">
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                st.stalledCount >= 3
                                  ? 'bg-rose-600'
                                  : (st.avgTransitionDays || 0) >= maxAvg * 0.75
                                  ? 'bg-amber-500'
                                  : 'bg-slate-700'
                              }`}
                              style={{ width: `${Math.max(st.sampleCount > 0 ? 4 : 0, widthPct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          {st.avgTransitionDays !== null ? `${st.avgTransitionDays} ${dayUnit}` : '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                          {st.sampleCount > 0 ? `${st.maxTransitionDays} ${dayUnit}` : '-'}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                            st.stalledCount > 0 ? 'text-rose-600' : 'text-slate-400'
                          }`}
                        >
                          {st.stalledCount}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600">
                          {st.completedCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-SPK Lead Time Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Perbandingan Lead Time Target vs Aktual per SPK', 'Target vs Actual Lead Time Comparison per SPK', 'SPK別 目標 vs 実績リードタイム比較')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr('SPK melebihi Target SLA', 'SPKs exceeding SLA Target', '目標SLA超過のSPK')} ({cal.targetLeadTimeDays} {tr('hari', 'days', '日')}) {tr('ditandai merah.', 'are highlighted in red.', 'は赤色で表示されます。')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                  <span className="text-slate-600">{tr('Target SLA (hari):', 'SLA Target (d):', 'SLA目標（日）:')}</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={calLeadDays}
                    onChange={(e) => setCalLeadDays(e.target.value)}
                    className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSaveLeadTimeTarget}
                    className="px-2 py-0.5 rounded bg-slate-900 text-white font-semibold flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>{tr('Simpan', 'Save', '保存')}</span>
                  </button>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('Cari SPK, Customer, PIC...', 'Search SPK, Customer, PIC...', 'SPK・顧客・担当者を検索...')}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">{tr('SPK & Project', 'SPK & Project', 'SPK・案件')}</th>
                    <th className="py-2.5 px-3">PIC</th>
                    <th className="py-2.5 px-3 text-right">{tr('Target (Hari)', 'Target (Days)', '目標（日）')}</th>
                    <th className="py-2.5 px-3 text-right">{tr('Aktual (Hari)', 'Actual (Days)', '実績（日）')}</th>
                    <th className="py-2.5 px-3 text-right">{tr('Selisih', 'Variance', '差異')}</th>
                    <th className="py-2.5 px-4">{tr('Tahap Tertahan / Terlama', 'Stalled / Longest Stage', '停滞・最長工程')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLeadTimeProjects.slice(0, 40).map((row) => (
                    <tr key={row.spk} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-semibold text-slate-900">{row.spk}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[260px]">
                          {row.customer} · {row.projectName}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{row.pic || '-'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {row.plannedDays !== null ? `${row.plannedDays} ${dayUnit}` : '-'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                          row.actualDays !== null && row.actualDays > cal.targetLeadTimeDays
                            ? 'text-rose-600'
                            : 'text-slate-900'
                        }`}
                      >
                        {row.actualDays !== null ? `${row.actualDays} ${dayUnit}` : '-'}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                          row.varianceDays !== null && row.varianceDays > 0
                            ? 'text-rose-600'
                            : row.varianceDays !== null && row.varianceDays <= 0
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.varianceDays !== null
                          ? `${row.varianceDays > 0 ? '+' : ''}${row.varianceDays} ${dayUnit}`
                          : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {row.stalledStage
                          ? `${tr('Tertahan:', 'Stalled:', '停滞:')} ${row.stalledStage}`
                          : row.longestGapLabel
                          ? `${tr('Terlama:', 'Longest:', '最長:')} ${row.longestGapLabel} (${row.longestGapDays} ${dayUnit})`
                          : `${row.completedRequired}/${row.totalRequired} ${tr('selesai', 'done', '完了')}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODULE 3: FMEA (FAILURE MODE & EFFECTS ANALYSIS) ==================== */}
      {activeModule === 'fmea' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Total Item Risiko FMEA', 'Total FMEA Risk Items', 'FMEAリスク項目総数')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {fmeaSummary.total}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Desain, Proses, Produksi & K3', 'Design, Process, Production & HSE', '設計・工程・製造・安全')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">
                {tr('RPN Melebihi Ambang', 'RPN Above Threshold', 'しきい値超過RPN')} (≥ {fmeaSummary.threshold})
              </p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  fmeaSummary.aboveThreshold > 0 ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {fmeaSummary.aboveThreshold}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Wajib prioritas mitigasi', 'Priority mitigation required', '優先対策が必須')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Skor RPN Tertinggi', 'Highest RPN Score', '最高RPNスコア')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {fmeaSummary.maxRpn || '-'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Skala S×O×D (maks 1000)', 'S×O×D scale (max 1000)', 'S×O×D評価（最大1000）')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Mitigasi Selesai', 'Mitigation Completed', '対策完了')}</p>
              <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
                {fmeaSummary.closedCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Status Closed terverifikasi', 'Verified Closed status', '完了・検証済み')}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Register FMEA (Severity × Occurrence × Detection = RPN)', 'FMEA Register (Severity × Occurrence × Detection = RPN)', 'FMEA リスク登録台帳 (S × O × D = RPN)')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr('Identifikasi potensi kegagalan desain, proses kerja, produksi, & K3 sebelum berdampak ke lapangan.', 'Identify potential design, process, production & HSE failures before field impact.', '設計・作業工程・製造・安全衛生の潜在故障モードを事前特定し対策します。')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                  <span className="text-slate-600">{tr('Ambang RPN:', 'RPN Limit:', 'RPN上限:')}</span>
                  <input
                    type="number"
                    min={20}
                    max={500}
                    value={fmeaThresholdDraft}
                    onChange={(e) => setFmeaThresholdDraft(e.target.value)}
                    className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSaveFmeaThreshold}
                    className="px-2 py-0.5 rounded bg-slate-900 text-white font-semibold flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>{tr('Set', 'Set', '設定')}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleRunFmeaScan}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{tr('Scan Otomatis Data', 'Auto-Scan Data', 'データ自動抽出')}</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateFmeaModal}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{tr('Tambah Item FMEA', 'Add FMEA Item', 'FMEA項目を追加')}</span>
                </button>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('Cari proses, failure mode, penyebab, PIC...', 'Search process, failure mode, cause, PIC...', '工程・故障モード・原因・担当者で検索...')}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-slate-900 focus:outline-none"
                />
              </div>

              <select
                value={fmeaDomainFilter}
                onChange={(e) => setFmeaDomainFilter(e.target.value as FmeaDomain | 'ALL')}
                className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 font-medium"
              >
                <option value="ALL">{tr('Semua Domain', 'All Domains', '全領域')}</option>
                {FMEA_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {domainLabel(d)}
                  </option>
                ))}
              </select>

              <select
                value={fmeaStatusFilter}
                onChange={(e) =>
                  setFmeaStatusFilter(e.target.value as DelayRcaActionStatus | 'ALL')
                }
                className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 font-medium"
              >
                <option value="ALL">{tr('Semua Status', 'All Statuses', '全ステータス')}</option>
                <option value="open">{formatStatus('open')}</option>
                <option value="in_progress">{formatStatus('in_progress')}</option>
                <option value="closed">{formatStatus('closed')}</option>
              </select>
            </div>

            {filteredFmeaItems.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-slate-500">
                  {tr('Belum ada data item FMEA. Gunakan tombol Scan Otomatis Data untuk menarik risiko dari Review Error, Revisi, Keterlambatan, dan K3, atau tambah item FMEA manual.', 'No FMEA items yet. Use Auto-Scan Data to import risks from Errors, Revisions, Delays & HSE, or add manually.', 'FMEA項目がありません。「データ自動抽出」でエラー・修正・遅延・安全リスクを取り込むか、手動追加してください。')}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunFmeaScan}
                    className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                  >
                    {tr('Scan Otomatis Sekarang', 'Auto-Scan Now', '今すぐ自動スキャン')}
                  </button>
                  <button
                    type="button"
                    onClick={openCreateFmeaModal}
                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-semibold"
                  >
                    {tr('Tambah Manual', 'Add Manually', '手動追加')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{tr('Kode & Proses/Part', 'Code & Process/Part', 'コード・工程/部品')}</th>
                      <th className="py-2.5 px-3">{tr('Mode Kegagalan & Efek', 'Failure Mode & Effect', '故障モード・影響')}</th>
                      <th className="py-2.5 px-3 text-center">S · O · D</th>
                      <th className="py-2.5 px-3 text-right">RPN</th>
                      <th className="py-2.5 px-3">{tr('Rekomendasi Pencegahan', 'Recommended Mitigation', '推奨予防措置')}</th>
                      <th className="py-2.5 px-3">{tr('Status', 'Status', '状態')}</th>
                      <th className="py-2.5 px-4 text-right">{tr('Aksi', 'Action', '操作')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs align-top">
                    {filteredFmeaItems.map((it) => {
                      const risk = getFmeaRiskLevel(it.rpn);
                      return (
                        <tr key={it.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 min-w-[180px]">
                            <div className="font-mono font-bold text-slate-900">{it.code}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{domainLabel(it.domain)}</div>
                            <div className="font-medium text-slate-800 mt-1">
                              {it.processOrPart}
                            </div>
                          </td>
                          <td className="py-3 px-3 min-w-[240px]">
                            <div className="font-semibold text-slate-900">{it.failureMode}</div>
                            {it.potentialEffect && (
                              <div className="text-[11px] text-slate-600 mt-1">
                                {tr('Dampak:', 'Effect:', '影響:')} {it.potentialEffect}
                              </div>
                            )}
                            {it.potentialCause && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {tr('Penyebab:', 'Cause:', '原因:')} {it.potentialCause}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums whitespace-nowrap text-slate-700">
                            {it.severity} · {it.occurrence} · {it.detection}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="font-mono tabular-nums font-bold text-sm text-slate-900">
                              {it.rpn}
                            </div>
                            <div className={`text-[11px] font-semibold ${risk.textClass}`}>
                              {riskLabel(risk.label)}
                            </div>
                            {it.revisedRpn !== undefined && (
                              <div className="text-[11px] font-mono text-emerald-700 mt-0.5">
                                → {it.revisedRpn}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 min-w-[220px] text-slate-700">
                            <div>{it.recommendedAction || '-'}</div>
                            <div className="text-[11px] text-slate-500 mt-1">
                              PIC: {it.pic || '-'}
                              {it.dueDate ? ` · ${tr('Target', 'Due', '期限')} ${it.dueDate}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <select
                              aria-label={`Status ${it.code}`}
                              value={it.status}
                              onChange={(e) =>
                                handleInlineFmeaStatus(
                                  it.id,
                                  e.target.value as DelayRcaActionStatus
                                )
                              }
                              className="text-xs bg-white border border-slate-200 rounded-md px-2 py-1 font-medium text-slate-800"
                            >
                              <option value="open">{formatStatus('open')}</option>
                              <option value="in_progress">{formatStatus('in_progress')}</option>
                              <option value="closed">{formatStatus('closed')}</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {onDelegateAction && it.status !== 'closed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const domainMap: Record<FmeaDomain, FourM1EDomain> = {
                                      'Desain / Drawing': 'Kualitas Engineering',
                                      'Proses Kerja': 'Proses Kerja',
                                      Produksi: 'Produksi',
                                      'K3 / Keselamatan': 'K3 / Keselamatan'
                                    };
                                    onDelegateAction({
                                      title: `Mitigasi FMEA ${it.code} (RPN ${it.rpn}): ${it.failureMode}`,
                                      factor: it.domain === 'K3 / Keselamatan' ? 'Environment' : 'Method',
                                      domain: domainMap[it.domain] || 'Kualitas Engineering',
                                      priority:
                                        it.rpn >= fmeaSummary.threshold * 1.5
                                          ? 'Kritis'
                                          : it.rpn >= fmeaSummary.threshold
                                          ? 'Tinggi'
                                          : 'Sedang',
                                      instruction:
                                        it.recommendedAction ||
                                        `Mitigasi risiko FMEA pada ${it.processOrPart}: ${it.potentialCause || it.failureMode}`,
                                      picHint: it.pic || '',
                                      dueDate: it.dueDate || undefined,
                                      sourceCaseCode: it.code
                                    });
                                  }}
                                  title={tr('Delegasikan Mitigasi ke 4M+1E', 'Delegate Mitigation to 4M+1E', '4M+1Eへ緩和策を委任')}
                                  className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditFmeaModal(it)}
                                title={tr('Edit FMEA', 'Edit FMEA', 'FMEA編集')}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                              >
                                <PenSquare className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteFmea(it.id, it.code)}
                                title={tr('Hapus FMEA', 'Delete FMEA', 'FMEA削除')}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODULE 4: BIAYA KUALITAS (COPQ) ==================== */}
      {activeModule === 'copq' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Total Anggaran Review', 'Total Review Budget', 'レビュー総予算')}</p>
              <p className="text-lg sm:text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatRupiah(copqData.summary.totalAnggaran)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {copqData.summary.costRecordsCount} {tr('proyek tercatat', 'recorded projects', '件登録済み')}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Total Pengeluaran Aktual', 'Total Actual Spend', '実績支出合計')}</p>
              <p className="text-lg sm:text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatRupiah(copqData.summary.totalRealisasi)}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Realisasi biaya engineering', 'Engineering cost realization', '技術部門コスト実績')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Total Overbudget (Pembengkakan)', 'Total Overbudget', '予算超過合計')}</p>
              <p
                className={`text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 ${
                  copqData.summary.totalOverbudget > 0 ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {formatRupiah(copqData.summary.totalOverbudget)}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Melebihi anggaran awal', 'Exceeds initial budget', '当初予算を超過')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Belanja Terdampak Error / Revisi', 'Error / Revision Impacted Spend', 'エラー・修正影響額')}</p>
              <p className="text-lg sm:text-xl font-bold text-amber-700 font-mono tabular-nums mt-1">
                {formatRupiah(copqData.summary.errorImpactedSpend)}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                {copqData.summary.totalErrors} {tr('error desain', 'design errors', '件の設計エラー')} · {copqData.summary.revisiSpkCount} {tr('SPK revisi', 'revised SPKs', '件の修正SPK')}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Korelasi Biaya Anggaran vs Error Desain & Revisi per Proyek', 'Budget Cost vs Design Error & Revision Correlation', '案件別 予算コスト vs 設計エラー・修正相関')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr('Menggabungkan data Review Cost, Review Error, Feedback Design, dan status Revisi SPK.', 'Combines Review Cost, Review Error, Design Feedback, and SPK Revision status.', 'コスト審査・エラー審査・設計フィードバック・SPK修正状況を統合分析します。')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setCopqFilter('ALL')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                      copqFilter === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {tr('Semua', 'All', 'すべて')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCopqFilter('ISSUES')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                      copqFilter === 'ISSUES'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    {tr('Overbudget / Error', 'Overbudget / Error', '予算超過・エラー')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCopqFilter('EFFICIENT')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                      copqFilter === 'EFFICIENT'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    {tr('Efisien', 'Efficient', '効率的')}
                  </button>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('Cari project / customer...', 'Search project / customer...', '案件・顧客を検索...')}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {filteredCopqRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {tr('Belum ada catatan Review Cost / Review Error yang cocok pada periode ini.', 'No matching Review Cost / Review Error records in this period.', 'この期間に一致するコスト・エラー記録がありません。')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{tr('Project & Customer', 'Project & Customer', '案件・顧客')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Anggaran', 'Budget', '予算')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Realisasi', 'Actual', '実績')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Selisih', 'Variance', '差異')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Error', 'Errors', 'エラー')}</th>
                      <th className="py-2.5 px-3">{tr('Revisi / Feedback', 'Revision / Feedback', '修正・フィードバック')}</th>
                      <th className="py-2.5 px-3">{tr('Status Kualitas', 'Quality Status', '品質判定')}</th>
                      <th className="py-2.5 px-4">{tr('Catatan Tindak Lanjut Manager', 'Manager Follow-Up Note', 'マネージャー対応メモ')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredCopqRows.map((row) => {
                      const savedNote = executiveWorkspace.copqNotes?.[row.key] || '';
                      const isEditingNote = editingCopqNoteKey === row.key;
                      return (
                        <tr key={row.key} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900">{row.projectName}</div>
                            <div className="text-[11px] text-slate-500">
                              {row.customer} · {formatMonth(row.month)}
                              {row.spk ? ` · ${row.spk}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatRupiah(row.anggaran)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatRupiah(row.realisasi)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                              row.variance > 0 ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {row.variance > 0 ? `+${formatRupiah(row.variance)}` : formatRupiah(row.variance)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                              row.errorCount > 0 ? 'text-rose-600' : 'text-slate-500'
                            }`}
                          >
                            {row.errorCount}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {[
                              row.hasProdRevision ? tr('Revisi Produksi', 'Prod Revision', '製造修正') : '',
                              row.hasCustRevision ? tr('Revisi Kastamer', 'Cust Revision', '顧客修正') : '',
                              row.projectStatus === 'Revisi' ? tr('SPK Revisi', 'SPK Revision', 'SPK修正') : ''
                            ]
                              .filter(Boolean)
                              .join(' · ') || '-'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`text-xs font-semibold ${
                                row.copqFlag === 'Overbudget & Error'
                                  ? 'text-rose-700'
                                  : row.copqFlag === 'Overbudget' || row.copqFlag === 'Error / Revisi Tinggi'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {copqFlagLabel(row.copqFlag)}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 min-w-[200px]">
                            {isEditingNote ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={copqNoteDraft}
                                  onChange={(e) => setCopqNoteDraft(e.target.value)}
                                  placeholder={tr('Tulis keputusan Manager...', 'Write Manager decision...', 'マネージャー指示を入力...')}
                                  className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCopqNote(row.key)}
                                  className="px-2 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold"
                                >
                                  {tr('Simpan', 'Save', '保存')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCopqNoteKey(null)}
                                  className="px-1.5 py-1 rounded border border-slate-200 text-slate-600 text-[11px]"
                                >
                                  {tr('Batal', 'Cancel', '取消')}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCopqNoteKey(row.key);
                                  setCopqNoteDraft(savedNote);
                                }}
                                className="text-left text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1.5"
                              >
                                <PenSquare className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className={savedNote ? 'text-slate-800' : 'text-slate-400'}>
                                  {savedNote || tr('Tambah catatan...', 'Add note...', 'メモを追加...')}
                                </span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODULE 5: PERFORMA & RISIKO CUSTOMER ==================== */}
      {activeModule === 'customerSla' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Total Customer Aktif', 'Total Active Customers', '対象顧客総数')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {customerSlaData.summary.totalCustomers}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Dalam cakupan periode', 'Within selected period', '対象期間内')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Customer Risiko SLA Tinggi', 'High SLA Risk Customers', 'SLA高リスク顧客')}</p>
              <p
                className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                  customerSlaData.summary.highRiskCustomers > 0
                    ? 'text-rose-600'
                    : 'text-emerald-700'
                }`}
              >
                {customerSlaData.summary.highRiskCustomers}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                On-Time &lt;{cal.minCustomerOnTimePct}% / Approval ≥{cal.targetApprovalWaitDays} {tr('hari', 'days', '日')}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Rata-rata Tunggu Approval', 'Avg Approval Wait', '平均承認待機日数')}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {customerSlaData.summary.avgApprovalWaitDays !== null
                  ? `${customerSlaData.summary.avgApprovalWaitDays} ${dayUnit}`
                  : '-'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Konsep 3D/2D → APPROVAL', 'Concept 3D/2D → APPROVAL', '構想3D/2D → 顧客承認')}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500">{tr('Rata-rata On-Time Customer', 'Avg Customer On-Time', '顧客平均納期遵守率')}</p>
              <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
                {customerSlaData.summary.overallOnTimeRate !== null
                  ? `${customerSlaData.summary.overallOnTimeRate}%`
                  : '-'}
              </p>
              <p className="text-xs text-slate-500 mt-1">{tr('Kepatuhan jadwal delivery', 'Delivery schedule compliance', '納期遵守パフォーマンス')}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Evaluasi SLA, Waktu Tunggu Approval & Revisi per Customer', 'SLA, Approval Wait Time & Revision Evaluation per Customer', '顧客別 SLA・承認待ち日数・修正評価')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr('Klik baris customer untuk rincian SPK. Ambang SLA dapat disesuaikan Manager.', 'Click a customer row for SPK details. SLA thresholds can be adjusted by Manager.', '顧客行をクリックするとSPK明細が表示されます。SLAしきい値はマネージャーが調整可能です。')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                  <span className="text-slate-600">{tr('Approval ≥', 'Approval ≥', '承認待機 ≥')}</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={calAppDays}
                    onChange={(e) => setCalAppDays(e.target.value)}
                    className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs"
                  />
                  <span className="text-slate-600">{dayUnit} · OnTime &lt;</span>
                  <input
                    type="number"
                    min={20}
                    max={99}
                    value={calMinOnTime}
                    onChange={(e) => setCalMinOnTime(e.target.value)}
                    className="w-12 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs"
                  />
                  <span className="text-slate-600">%</span>
                  <button
                    type="button"
                    onClick={handleSaveCustomerCalibration}
                    className="px-2 py-0.5 rounded bg-slate-900 text-white font-semibold flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>{tr('Simpan', 'Save', '保存')}</span>
                  </button>
                </div>
                <div className="relative w-full sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('Cari nama customer...', 'Search customer name...', '顧客名を検索...')}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            {filteredCustomerRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {tr('Tidak ada data Customer pada periode yang dipilih.', 'No Customer data found for the selected period.', '選択期間に一致する顧客データがありません。')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{tr('Customer', 'Customer', '顧客名')}</th>
                      <th className="py-2.5 px-3 text-right">SPK</th>
                      <th className="py-2.5 px-3 text-right">{tr('Qty Dwg', 'Dwg Qty', '図面数')}</th>
                      <th className="py-2.5 px-3 text-right">On-Time %</th>
                      <th className="py-2.5 px-3 text-right">{tr('Tunggu Approval', 'Approval Wait', '承認待機')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Telat / Revisi', 'Late / Rev', '遅延・修正')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Error / Std Part', 'Error / Std Part', 'エラー・標準品')}</th>
                      <th className="py-2.5 px-4">{tr('Status SLA', 'SLA Status', 'SLA評価')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredCustomerRows.map((row) => {
                      const isExpanded = expandedCustomer === row.customer;
                      return (
                        <React.Fragment key={row.customer}>
                          <tr
                            onClick={() =>
                              setExpandedCustomer(isExpanded ? null : row.customer)
                            }
                            className="hover:bg-slate-50 cursor-pointer"
                          >
                            <td className="py-2.5 px-4 font-semibold text-slate-900">
                              <div className="flex items-center gap-2">
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <span>{row.customer}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {row.totalSpk}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {row.totalQtyDrawing}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {row.onTimeRatePercent !== null
                                ? `${row.onTimeRatePercent}%`
                                : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {row.avgApprovalWaitDays !== null
                                ? `${row.avgApprovalWaitDays} ${dayUnit} (${row.approvalSampleCount})`
                                : '-'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <span className={row.delayedCount > 0 ? 'text-rose-600 font-semibold' : 'text-slate-500'}>
                                {row.delayedCount} {tr('telat', 'late', '遅延')}
                              </span>
                              <span className="text-slate-300"> / </span>
                              <span className="text-slate-600">{row.revisiCount} {tr('rev', 'rev', '修正')}</span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                              {row.errorCount} err · {row.standartPartCount} BAST
                            </td>
                            <td className="py-2.5 px-4">
                              <span
                                className={`font-semibold ${
                                  row.slaStatus === 'Risiko Tinggi'
                                    ? 'text-rose-700'
                                    : row.slaStatus === 'Perlu Perhatian'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {slaLabel(row.slaStatus)}
                              </span>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={8} className="px-6 py-3">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {row.projects.map((p) => (
                                    <div
                                      key={p.SPK}
                                      className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                                    >
                                      <div className="min-w-0">
                                        {onJumpToSpk ? (
                                          <button
                                            type="button"
                                            onClick={() => onJumpToSpk(p.SPK)}
                                            className="font-mono font-semibold text-indigo-700 hover:underline cursor-pointer"
                                          >
                                            {p.SPK} ↗
                                          </button>
                                        ) : (
                                          <span className="font-mono font-semibold text-slate-900">
                                            {p.SPK}
                                          </span>
                                        )}
                                        <span className="text-slate-400"> · </span>
                                        <span className="text-slate-700 truncate">
                                          {p['Nama Project']}
                                        </span>
                                      </div>
                                      <div className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                                        {formatStatus(p.Status)} · {tr('Target', 'Target', '目標')} {p['Target Design'] || '-'}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODULE 6: RCA 8D (D1-D8) ==================== */}
      {activeModule === 'rca8d' && (
        <RcaEightDView
          userRole={userRole}
          actorLabel={actorLabel}
          reports={executiveWorkspace.eightDReports}
          projects={scopedProjects}
          reviewErrorList={scopedErrorList}
          feedbackList={scopedFeedbackList}
          analysis4m1eCases={analysis4m1eCases}
          onSaveReports={handleSaveEightDReports}
          showToast={showToast}
          onDelegateAction={onDelegateAction}
        />
      )}

      {/* ==================== MODULE 7: SIX SIGMA SPC ==================== */}
      {activeModule === 'sixSigmaSpc' && (
        <SixSigmaSpcView
          userRole={userRole}
          actorLabel={actorLabel}
          projects={scopedProjects}
          reviewErrorList={scopedErrorList}
          feedbackList={scopedFeedbackList}
          calibration={cal}
          spcDatasets={executiveWorkspace.spcDatasets}
          onUpdateCalibration={handleUpdateCalibration}
          onSaveSpcDatasets={handleSaveSpcDatasets}
          showToast={showToast}
        />
      )}

      {/* ==================== MODULE 8: WORKLOAD ANALYSIS (WLA) LENGKAP ==================== */}
      {activeModule === 'wla' && (
        <WlaAnalysisView
          userRole={userRole}
          actorLabel={actorLabel}
          periodLabel={periodLabel}
          projects={scopedProjects}
          staffAccounts={staffAccounts}
          delegationTasks={delegationTasks}
          activeChecklistKeys={activeChecklistKeys}
          calibration={cal}
          wlaConfig={executiveWorkspace.wlaConfig}
          onSaveWlaConfig={(nextWla: WlaConfig, activityMessage?: string) => {
            onSaveExecutiveWorkspace(
              {
                ...executiveWorkspace,
                wlaConfig: nextWla,
                updatedBy: actorLabel,
                updatedAt: new Date().toISOString()
              },
              activityMessage || 'Memperbarui konfigurasi modul WLA.'
            );
          }}
          showToast={showToast}
          onJumpToSpk={onJumpToSpk}
        />
      )}

      {/* ==================== FMEA CREATE / EDIT MODAL ==================== */}
      {isFmeaModalOpen && fmeaDraft && (
        <div
          className="fixed inset-0 bg-slate-950/75 z-[170] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setIsFmeaModalOpen(false)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92dvh] overflow-hidden flex flex-col border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-sm font-bold">
                  {editingFmeaId
                    ? `${tr('Edit Item FMEA', 'Edit FMEA Item', 'FMEA項目を編集')} — ${fmeaDraft.code}`
                    : tr('Tambah Item FMEA Baru', 'Add New FMEA Item', '新規FMEA項目を追加')}
                </h3>
                <p className="text-xs text-slate-300">
                  {tr('Skor RPN dihitung otomatis dari Severity × Occurrence × Detection (1–10).', 'RPN score is automatically calculated as Severity × Occurrence × Detection (1–10).', 'RPNスコアは 重大度(S) × 発生度(O) × 検出度(D)（1〜10）で自動計算されます。')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFmeaModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFmeaDraft} className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('Kode FMEA', 'FMEA Code', 'FMEAコード')}</label>
                  <input
                    type="text"
                    value={fmeaDraft.code}
                    onChange={(e) => setFmeaDraft({ ...fmeaDraft, code: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('Domain', 'Domain', '領域')}</label>
                  <select
                    value={fmeaDraft.domain}
                    onChange={(e) =>
                      setFmeaDraft({ ...fmeaDraft, domain: e.target.value as FmeaDomain })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                  >
                    {FMEA_DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {domainLabel(d)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('SPK Terkait (Opsional)', 'Related SPK (Optional)', '関連SPK（任意）')}</label>
                  <input
                    type="text"
                    value={fmeaDraft.relatedSpk || ''}
                    onChange={(e) => setFmeaDraft({ ...fmeaDraft, relatedSpk: e.target.value })}
                    placeholder="SPK-2026-014"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Proses / Tahap / Part yang Dianalisa *', 'Analyzed Process / Stage / Part *', '分析対象の工程・部品 *')}
                </label>
                <input
                  type="text"
                  required
                  value={fmeaDraft.processOrPart}
                  onChange={(e) => setFmeaDraft({ ...fmeaDraft, processOrPart: e.target.value })}
                  placeholder={tr('Misal: Detailing 2D Bracket Pneumatic / Pekerjaan Grinding Area B', 'e.g., 2D Bracket Pneumatic Detailing / Area B Grinding', '例：空圧ブラケット2D詳細図 / Bエリア研削作業')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Mode Kegagalan Potensial (Failure Mode) *', 'Potential Failure Mode *', '潜在的故障モード *')}
                </label>
                <input
                  type="text"
                  required
                  value={fmeaDraft.failureMode}
                  onChange={(e) => setFmeaDraft({ ...fmeaDraft, failureMode: e.target.value })}
                  placeholder={tr('Apa yang bisa gagal atau salah?', 'What could go wrong or fail?', 'どのような故障・ミスが発生し得るか？')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('Dampak Potensial (Effect)', 'Potential Effect', '潜在的影響')}</label>
                  <textarea
                    rows={2}
                    value={fmeaDraft.potentialEffect}
                    onChange={(e) => setFmeaDraft({ ...fmeaDraft, potentialEffect: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('Penyebab Potensial (Cause)', 'Potential Cause', '潜在的原因')}</label>
                  <textarea
                    rows={2}
                    value={fmeaDraft.potentialCause}
                    onChange={(e) => setFmeaDraft({ ...fmeaDraft, potentialCause: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{tr('Kontrol Saat Ini', 'Current Controls', '現行管理方法')}</label>
                <input
                  type="text"
                  value={fmeaDraft.currentControls}
                  onChange={(e) => setFmeaDraft({ ...fmeaDraft, currentControls: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              {/* S / O / D + RPN Live Box */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{tr('Penilaian Risiko Awal (Skala 1–10)', 'Initial Risk Rating (Scale 1–10)', '初期リスク評価（1〜10段階）')}</span>
                  {(() => {
                    const liveRpn =
                      clampFmeaScore(fmeaDraft.severity, 5) *
                      clampFmeaScore(fmeaDraft.occurrence, 4) *
                      clampFmeaScore(fmeaDraft.detection, 4);
                    const risk = getFmeaRiskLevel(liveRpn);
                    return (
                      <span className={`font-mono font-bold text-sm ${risk.textClass}`}>
                        RPN = {liveRpn} ({riskLabel(risk.label)})
                      </span>
                    );
                  })()}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr('Severity (Dampak 1–10)', 'Severity (1–10)', '重大度 S (1–10)')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={fmeaDraft.severity}
                      onChange={(e) =>
                        setFmeaDraft({
                          ...fmeaDraft,
                          severity: clampFmeaScore(e.target.value, 5)
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr('Occurrence (Frekuensi 1–10)', 'Occurrence (1–10)', '発生度 O (1–10)')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={fmeaDraft.occurrence}
                      onChange={(e) =>
                        setFmeaDraft({
                          ...fmeaDraft,
                          occurrence: clampFmeaScore(e.target.value, 4)
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr('Detection (Deteksi 1–10)', 'Detection (1–10)', '検出度 D (1–10)')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={fmeaDraft.detection}
                      onChange={(e) =>
                        setFmeaDraft({
                          ...fmeaDraft,
                          detection: clampFmeaScore(e.target.value, 4)
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono font-semibold"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Tindakan Pencegahan / Rekomendasi (Action Plan)', 'Recommended Preventive Action Plan', '推奨予防措置・アクションプラン')}
                </label>
                <textarea
                  rows={2}
                  value={fmeaDraft.recommendedAction}
                  onChange={(e) =>
                    setFmeaDraft({ ...fmeaDraft, recommendedAction: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('PIC Mitigasi', 'Mitigation PIC', '対策担当者')}</label>
                  <input
                    type="text"
                    value={fmeaDraft.pic}
                    onChange={(e) => setFmeaDraft({ ...fmeaDraft, pic: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('Target Selesai', 'Target Date', '完了目標日')}</label>
                  <input
                    type="date"
                    value={fmeaDraft.dueDate}
                    onChange={(e) => setFmeaDraft({ ...fmeaDraft, dueDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tr('Status', 'Status', '状態')}</label>
                  <select
                    value={fmeaDraft.status}
                    onChange={(e) =>
                      setFmeaDraft({
                        ...fmeaDraft,
                        status: e.target.value as DelayRcaActionStatus
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                  >
                    <option value="open">{formatStatus('open')}</option>
                    <option value="in_progress">{formatStatus('in_progress')}</option>
                    <option value="closed">{formatStatus('closed')}</option>
                  </select>
                </div>
              </div>

              {/* Optional Post-Mitigation Revised S/O/D */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">
                    {tr('Skor S/O/D Setelah Mitigasi (Opsional)', 'Post-Mitigation S/O/D Scores (Optional)', '対策後の再評価 S/O/D（任意）')}
                  </span>
                  {fmeaDraft.revisedSeverity !== undefined &&
                    fmeaDraft.revisedOccurrence !== undefined &&
                    fmeaDraft.revisedDetection !== undefined && (
                      <span className="font-mono font-bold text-emerald-700">
                        {tr('RPN Baru =', 'Revised RPN =', '対策後RPN =')}{' '}
                        {clampFmeaScore(fmeaDraft.revisedSeverity, 5) *
                          clampFmeaScore(fmeaDraft.revisedOccurrence, 3) *
                          clampFmeaScore(fmeaDraft.revisedDetection, 3)}
                      </span>
                    )}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    placeholder={tr('S Baru', 'New S', '新S')}
                    value={fmeaDraft.revisedSeverity ?? ''}
                    onChange={(e) =>
                      setFmeaDraft({
                        ...fmeaDraft,
                        revisedSeverity: e.target.value
                          ? clampFmeaScore(e.target.value, fmeaDraft.severity)
                          : undefined
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    placeholder={tr('O Baru', 'New O', '新O')}
                    value={fmeaDraft.revisedOccurrence ?? ''}
                    onChange={(e) =>
                      setFmeaDraft({
                        ...fmeaDraft,
                        revisedOccurrence: e.target.value
                          ? clampFmeaScore(e.target.value, fmeaDraft.occurrence)
                          : undefined
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    max={10}
                    placeholder={tr('D Baru', 'New D', '新D')}
                    value={fmeaDraft.revisedDetection ?? ''}
                    onChange={(e) =>
                      setFmeaDraft({
                        ...fmeaDraft,
                        revisedDetection: e.target.value
                          ? clampFmeaScore(e.target.value, fmeaDraft.detection)
                          : undefined
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsFmeaModalOpen(false)}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{tr('Simpan FMEA', 'Save FMEA', 'FMEAを保存')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
