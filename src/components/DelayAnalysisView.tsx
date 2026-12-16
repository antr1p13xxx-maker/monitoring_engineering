import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CrossModuleDelegationInput,
  DelayBranchOverride,
  DelayExecutiveActionItem,
  DelayExecutiveSummary,
  DelayFishboneCategory,
  DelayRcaActionStatus,
  DelaySpkRca,
  EngineeringProject,
  FourM1ECategory,
  RoleViewPermissions,
  UserRole
} from '../types/engineering';
import { ALL_PERMISSIONS_ENABLED, isReadOnlyRole } from '../utils/roleAccess';
import { FULL_MONTH_NAMES, MONTH_FULL_NAMES } from '../data/initialData';
import {
  AnalyzedDelayItem,
  FISHBONE_BRANCHES,
  FISHBONE_BRANCH_MAP,
  FishboneClassificationKey,
  analyzeSpkBottleneck,
  buildAutoExecutiveConclusion,
  buildAutoSpkRcaDraft,
  buildParetoSummary,
  buildRecommendedExecutiveActions,
  classifyDelayedProject,
  getEffectiveBranchAnalysis,
  hasCustomSpkRca,
  normalizeDelaySpkRca
} from '../utils/delayAnalysis';
import { FishboneDiagram } from './FishboneDiagram';
import { getOpenPendingNotes } from '../utils/pendingNotes';
import { useI18n } from '../utils/i18n';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  BarController,
  LineController,
  Tooltip,
  Legend
} from 'chart.js';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileDown,
  FileText,
  GitBranch,
  HelpCircle,
  Lightbulb,
  PenSquare,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  BarController,
  LineController,
  Tooltip,
  Legend
);

interface DelayAnalysisViewProps {
  allProjects: EngineeringProject[];
  periodProjects: EngineeringProject[];
  activePeriodLabel: string;
  activeChecklistKeys?: string[];
  userRole: UserRole;
  onEditProject: (project: EngineeringProject) => void;
  onUpdateDelayCause?: (
    spk: string,
    delayCategory: DelayFishboneCategory | '',
    keterangan?: string,
    delayRca?: DelaySpkRca
  ) => void;
  delaySummaries?: Record<string, DelayExecutiveSummary>;
  onSaveDelaySummary?: (scopeKey: string, summary: DelayExecutiveSummary) => void;
  rolePermissions?: RoleViewPermissions;
  onDelegateAction?: (input: CrossModuleDelegationInput) => void;
}

export const DelayAnalysisView: React.FC<DelayAnalysisViewProps> = ({
  allProjects,
  periodProjects,
  activePeriodLabel,
  activeChecklistKeys,
  userRole,
  onEditProject,
  onUpdateDelayCause,
  delaySummaries = {},
  onSaveDelaySummary,
  rolePermissions = ALL_PERMISSIONS_ENABLED,
  onDelegateAction
}) => {
  const { lang, tr, tx, formatMonth } = useI18n();
  const actionStatusLabels: Record<DelayRcaActionStatus, string> = {
    open: tr('Open', 'Open', '未着手'),
    in_progress: tr('Proses', 'In Progress', '対応中'),
    closed: tr('Selesai', 'Closed', '完了')
  };
  const isReadOnly = isReadOnlyRole(userRole);
  const [scopeMode, setScopeMode] = useState<'all' | 'period'>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'overview' | 'perSpk'>('overview');
  const [selectedSpk, setSelectedSpk] = useState<string>('');
  const [delayTypeFilter, setDelayTypeFilter] = useState<
    'all' | 'overdue' | 'late' | 'missing_reason'
  >('all');
  const [selectedBranch, setSelectedBranch] = useState<FishboneClassificationKey | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingNoteSpk, setEditingNoteSpk] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState<string>('');

  // Editable Executive Conclusion, Fishbone Problem Head & Branch 5-Why state
  const [isEditingProblemLabel, setIsEditingProblemLabel] = useState<boolean>(false);
  const [problemLabelDraft, setProblemLabelDraft] = useState<string>('');
  const [isEditingBranchFiveWhy, setIsEditingBranchFiveWhy] = useState<boolean>(false);
  const [branchDraft, setBranchDraft] = useState<{
    title: string;
    why1: string;
    why2: string;
    why3: string;
    why4: string;
    why5: string;
    rootCause: string;
    correctiveAction: string;
  }>({
    title: '',
    why1: '',
    why2: '',
    why3: '',
    why4: '',
    why5: '',
    rootCause: '',
    correctiveAction: ''
  });
  const [isEditingConclusion, setIsEditingConclusion] = useState<boolean>(false);
  const [headlineDraft, setHeadlineDraft] = useState<string>('');
  const [conclusionDraft, setConclusionDraft] = useState<string>('');
  const [decisionDraft, setDecisionDraft] = useState<string>('');
  const [newActionBranch, setNewActionBranch] = useState<DelayFishboneCategory | 'General'>('General');
  const [newActionText, setNewActionText] = useState<string>('');
  const [newActionPic, setNewActionPic] = useState<string>('');
  const [newActionDue, setNewActionDue] = useState<string>('');
  const [editingExecActionId, setEditingExecActionId] = useState<string | null>(null);
  const [editingExecActionDraft, setEditingExecActionDraft] = useState<DelayExecutiveActionItem | null>(null);

  // Per-SPK Editable RCA form state
  const [spkCategoryDraft, setSpkCategoryDraft] = useState<DelayFishboneCategory | ''>('');
  const [spkKeteranganDraft, setSpkKeteranganDraft] = useState<string>('');
  const [spkRcaDraft, setSpkRcaDraft] = useState<DelaySpkRca>(() => normalizeDelaySpkRca(null));
  const [spkDraftDirty, setSpkDraftDirty] = useState<boolean>(false);

  const paretoCanvasRef = useRef<HTMLCanvasElement>(null);
  const paretoChartRef = useRef<ChartJS | null>(null);

  const resolveProjectMonth = (p: EngineeringProject): string => {
    const raw = String(p.Bulan || '').trim();
    if (!raw) return '';
    if (MONTH_FULL_NAMES[raw]) return MONTH_FULL_NAMES[raw];
    const matchedFull = FULL_MONTH_NAMES.find(
      (m) => m.toLowerCase() === raw.toLowerCase()
    );
    return matchedFull || raw;
  };

  const resolveProjectYear = (p: EngineeringProject): string => {
    const dateCandidates = [
      p['Delivery Time'],
      p['Target Design'],
      p['Permintaan Drawing/Design'],
      p['Tanggal Penyelesaian']
    ];
    for (const ds of dateCandidates) {
      const m = /^(\d{4})/.exec(String(ds || '').trim());
      if (m) return m[1];
    }
    const spkMatch = /(20\d{2})/.exec(String(p.SPK || ''));
    return spkMatch ? spkMatch[1] : '';
  };

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    allProjects.forEach((p) => {
      const y = resolveProjectYear(p);
      if (y) set.add(y);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allProjects]);

  const monthDelayCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allProjects.forEach((p) => {
      if (selectedYear !== 'ALL' && resolveProjectYear(p) !== selectedYear) return;
      const info = classifyDelayedProject(p);
      if (!info) return;
      const monthName = resolveProjectMonth(p);
      if (monthName) {
        counts[monthName] = (counts[monthName] || 0) + 1;
      }
    });
    return counts;
  }, [allProjects, selectedYear]);

  const availableMonths = useMemo(() => {
    const known = new Set<string>(FULL_MONTH_NAMES);
    const extras: string[] = [];
    allProjects.forEach((p) => {
      const m = resolveProjectMonth(p);
      if (m && !known.has(m) && !extras.includes(m)) {
        extras.push(m);
      }
    });
    return [...FULL_MONTH_NAMES, ...extras];
  }, [allProjects]);

  const sourceProjects = useMemo(() => {
    if (scopeMode === 'period') return periodProjects;
    return allProjects.filter((p) => {
      if (selectedMonth !== 'ALL' && resolveProjectMonth(p) !== selectedMonth) return false;
      if (selectedYear !== 'ALL' && resolveProjectYear(p) !== selectedYear) return false;
      return true;
    });
  }, [scopeMode, periodProjects, allProjects, selectedMonth, selectedYear]);

  const scopeKey =
    scopeMode === 'period'
      ? `period:${activePeriodLabel}`
      : selectedMonth === 'ALL' && selectedYear === 'ALL'
      ? 'all'
      : `custom:${selectedMonth}:${selectedYear}`;

  const scopeLabel =
    scopeMode === 'period'
      ? tx(activePeriodLabel)
      : selectedMonth === 'ALL' && selectedYear === 'ALL'
      ? tr('Semua Periode', 'All Periods', '全期間')
      : [
          selectedMonth !== 'ALL'
            ? tr(`Bulan ${selectedMonth}`, `Month: ${formatMonth(selectedMonth)}`, `${formatMonth(selectedMonth)}`)
            : tr('Semua Bulan', 'All Months', '全月'),
          selectedYear !== 'ALL' ? selectedYear : ''
        ]
          .filter(Boolean)
          .join(' ');

  const analyzedDelays = useMemo<AnalyzedDelayItem[]>(() => {
    const list: AnalyzedDelayItem[] = [];
    sourceProjects.forEach((p) => {
      const result = classifyDelayedProject(p);
      if (result) list.push(result);
    });
    return list.sort((a, b) => b.delayDays - a.delayDays);
  }, [sourceProjects]);

  const paretoBuckets = useMemo(
    () => buildParetoSummary(analyzedDelays),
    [analyzedDelays]
  );

  const summaryMetrics = useMemo(() => {
    const total = analyzedDelays.length;
    const overdueCount = analyzedDelays.filter((i) => i.delayType === 'overdue').length;
    const lateCount = analyzedDelays.filter((i) => i.delayType === 'late').length;
    const totalDays = analyzedDelays.reduce((sum, i) => sum + i.delayDays, 0);
    const avgDays = total > 0 ? Number((totalDays / total).toFixed(1)) : 0;
    const maxDays = total > 0 ? Math.max(...analyzedDelays.map((i) => i.delayDays)) : 0;
    const explainedCount = analyzedDelays.filter((i) => i.hasExplanation).length;
    const missingReasonCount = total - explainedCount;
    const rcaCompletedCount = analyzedDelays.filter((i) => hasCustomSpkRca(i.project)).length;
    const rcaClosedCount = analyzedDelays.filter(
      (i) => i.project.delayRca?.actionStatus === 'closed'
    ).length;
    const topCause = paretoBuckets[0] || null;

    return {
      total,
      overdueCount,
      lateCount,
      avgDays,
      maxDays,
      explainedCount,
      missingReasonCount,
      rcaCompletedCount,
      rcaClosedCount,
      topCause
    };
  }, [analyzedDelays, paretoBuckets]);

  const branchBuckets = useMemo(() => {
    const map = new Map<FishboneClassificationKey, AnalyzedDelayItem[]>();
    FISHBONE_BRANCHES.forEach((b) => map.set(b.key, []));
    map.set('Unclassified', []);
    analyzedDelays.forEach((item) => {
      const arr = map.get(item.classification) || [];
      arr.push(item);
      map.set(item.classification, arr);
    });
    return map;
  }, [analyzedDelays]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analyzedDelays.filter((item) => {
      if (selectedBranch !== 'ALL' && item.classification !== selectedBranch) return false;
      if (delayTypeFilter === 'overdue' && item.delayType !== 'overdue') return false;
      if (delayTypeFilter === 'late' && item.delayType !== 'late') return false;
      if (delayTypeFilter === 'missing_reason' && item.hasExplanation) return false;
      if (q) {
        const hay = [
          item.project.SPK,
          item.project.Customer,
          item.project['Nama Project'],
          item.project.PIC,
          item.explanationText,
          item.matchedReasonHint
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [analyzedDelays, selectedBranch, delayTypeFilter, searchQuery]);

  // Active 5-Why Branch (selected branch if specific, else top classified Pareto branch)
  const activeFiveWhyBranch = useMemo(() => {
    if (selectedBranch !== 'ALL' && selectedBranch !== 'Unclassified') {
      return FISHBONE_BRANCH_MAP[selectedBranch];
    }
    const firstClassified = paretoBuckets.find((b) => b.key !== 'Unclassified');
    if (firstClassified && firstClassified.key !== 'Unclassified') {
      return FISHBONE_BRANCH_MAP[firstClassified.key];
    }
    return FISHBONE_BRANCHES[0];
  }, [selectedBranch, paretoBuckets]);

  const activeFiveWhyItems = useMemo(
    () => branchBuckets.get(activeFiveWhyBranch.key) || [],
    [branchBuckets, activeFiveWhyBranch]
  );

  const savedScopeSummary: DelayExecutiveSummary = useMemo(
    () =>
      delaySummaries[scopeKey] || {
        customHeadline: '',
        fishboneProblemLabel: '',
        customConclusion: '',
        followUpDecision: '',
        actionItems: [],
        branchOverrides: {}
      },
    [delaySummaries, scopeKey]
  );

  const effectiveActiveFiveWhy = useMemo(
    () =>
      getEffectiveBranchAnalysis(
        activeFiveWhyBranch.key,
        savedScopeSummary.branchOverrides
      ),
    [activeFiveWhyBranch.key, savedScopeSummary.branchOverrides]
  );

  const effectiveProblemLabel =
    savedScopeSummary.fishboneProblemLabel?.trim() ||
    tr('Keterlambatan Drawing / Design', 'Drawing / Design Delay', '図面・設計の遅延');

  // Executive Conclusion (auto + saved customization)
  const autoExecutive = useMemo(
    () =>
      buildAutoExecutiveConclusion(
        scopeLabel,
        analyzedDelays,
        paretoBuckets,
        savedScopeSummary.branchOverrides
      ),
    [scopeLabel, analyzedDelays, paretoBuckets, savedScopeSummary.branchOverrides]
  );

  const effectiveHeadline =
    savedScopeSummary.customHeadline?.trim() || autoExecutive.headline;

  const effectiveConclusionText =
    savedScopeSummary.customConclusion?.trim() ||
    `${autoExecutive.summaryParagraph}\n\nLangkah Prioritas:\n${autoExecutive.nextSteps
      .map((s, idx) => `${idx + 1}. ${s}`)
      .join('\n')}`;

  useEffect(() => {
    setIsEditingProblemLabel(false);
    setProblemLabelDraft(effectiveProblemLabel);
  }, [scopeKey, effectiveProblemLabel]);

  useEffect(() => {
    setIsEditingBranchFiveWhy(false);
    setBranchDraft({
      title: effectiveActiveFiveWhy.title,
      why1: effectiveActiveFiveWhy.why1,
      why2: effectiveActiveFiveWhy.why2,
      why3: effectiveActiveFiveWhy.why3,
      why4: effectiveActiveFiveWhy.why4,
      why5: effectiveActiveFiveWhy.why5,
      rootCause: effectiveActiveFiveWhy.rootCause,
      correctiveAction: effectiveActiveFiveWhy.correctiveAction
    });
  }, [scopeKey, effectiveActiveFiveWhy]);

  useEffect(() => {
    setIsEditingConclusion(false);
    setHeadlineDraft(effectiveHeadline);
    setConclusionDraft(effectiveConclusionText);
    setDecisionDraft(savedScopeSummary.followUpDecision || '');
  }, [
    scopeKey,
    savedScopeSummary.customHeadline,
    savedScopeSummary.customConclusion,
    savedScopeSummary.followUpDecision,
    effectiveHeadline,
    effectiveConclusionText
  ]);

  // Keep selectedSpk valid when list changes
  const activeSpkItem = useMemo(() => {
    if (analyzedDelays.length === 0) return null;
    if (selectedSpk) {
      const found = analyzedDelays.find((i) => i.project.SPK === selectedSpk);
      if (found) return found;
    }
    return analyzedDelays[0];
  }, [analyzedDelays, selectedSpk]);

  const activeSpkBottleneck = useMemo(
    () =>
      activeSpkItem
        ? analyzeSpkBottleneck(activeSpkItem.project, activeChecklistKeys)
        : null,
    [activeSpkItem, activeChecklistKeys]
  );

  const activeSpkOpenNotes = useMemo(
    () => (activeSpkItem ? getOpenPendingNotes(activeSpkItem.project) : []),
    [activeSpkItem]
  );

  // Sync Per-SPK editor drafts whenever active SPK changes
  useEffect(() => {
    if (!activeSpkItem) return;
    const p = activeSpkItem.project;
    setSpkCategoryDraft(p.delayCategory || '');
    setSpkKeteranganDraft(p.keterangan || '');

    if (hasCustomSpkRca(p)) {
      setSpkRcaDraft(normalizeDelaySpkRca(p.delayRca));
    } else if (activeSpkBottleneck) {
      setSpkRcaDraft(buildAutoSpkRcaDraft(activeSpkItem, activeSpkBottleneck));
    } else {
      setSpkRcaDraft(normalizeDelaySpkRca(p.delayRca));
    }
    setSpkDraftDirty(false);
  }, [activeSpkItem?.project.SPK, activeSpkItem?.project.lastModifiedAt]);

  // Pareto Bar + Cumulative % Line Chart
  useEffect(() => {
    if (viewMode !== 'overview') return;
    if (!paretoCanvasRef.current) return;
    if (paretoChartRef.current) {
      paretoChartRef.current.destroy();
      paretoChartRef.current = null;
    }
    if (paretoBuckets.length === 0) return;

    const ctx = paretoCanvasRef.current.getContext('2d');
    if (!ctx) return;

    paretoChartRef.current = new ChartJS(ctx, {
      type: 'bar',
      data: {
        labels: paretoBuckets.map((b) => tx(b.label)),
        datasets: [
          {
            type: 'line',
            label: tr('Kumulatif (%)', 'Cumulative (%)', '累積割合 (%)'),
            data: paretoBuckets.map((b) => b.cumulativePercent),
            borderColor: '#0F172A',
            backgroundColor: '#0F172A',
            borderWidth: 2,
            pointRadius: 4,
            pointBackgroundColor: '#FFFFFF',
            pointBorderColor: '#0F172A',
            pointBorderWidth: 2,
            tension: 0.2,
            yAxisID: 'y1',
            order: 1
          },
          {
            type: 'bar',
            label: tr('Jumlah Kasus (SPK)', 'Case Count (SPK)', '件数 (SPK)'),
            data: paretoBuckets.map((b) => b.count),
            backgroundColor: paretoBuckets.map((b) => b.barColor),
            borderRadius: 6,
            barPercentage: 0.58,
            yAxisID: 'y',
            order: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false
        },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              boxWidth: 12,
              font: { size: 11, weight: 600 }
            }
          },
          tooltip: {
            callbacks: {
              afterBody: (items) => {
                const idx = items[0]?.dataIndex ?? 0;
                const bucket = paretoBuckets[idx];
                if (!bucket) return '';
                return tr(
                  `Total Telat: ${bucket.totalDelayDays} hari · Rata-rata: ${bucket.avgDelayDays} hr/SPK`,
                  `Total Delay: ${bucket.totalDelayDays} days · Avg: ${bucket.avgDelayDays} d/SPK`,
                  `合計遅延: ${bucket.totalDelayDays}日 · 平均: ${bucket.avgDelayDays}日/SPK`
                );
              }
            }
          }
        },
        scales: {
          x: {
            ticks: {
              font: { size: 10, weight: 600 },
              color: '#334155'
            },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: {
              precision: 0,
              font: { size: 10 },
              color: '#475569'
            },
            title: {
              display: true,
              text: tr('Jumlah SPK', 'SPK Count', 'SPK件数'),
              font: { size: 10, weight: 600 },
              color: '#475569'
            }
          },
          y1: {
            beginAtZero: true,
            max: 100,
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: {
              callback: (v) => `${v}%`,
              font: { size: 10 },
              color: '#0F172A'
            },
            title: {
              display: true,
              text: tr('Kumulatif (%)', 'Cumulative (%)', '累積割合 (%)'),
              font: { size: 10, weight: 600 },
              color: '#0F172A'
            }
          }
        }
      }
    });

    return () => {
      if (paretoChartRef.current) {
        paretoChartRef.current.destroy();
        paretoChartRef.current = null;
      }
    };
  }, [paretoBuckets, viewMode, lang]);

  const handleSaveProblemLabel = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      fishboneProblemLabel: problemLabelDraft.trim()
    });
    setIsEditingProblemLabel(false);
  };

  const handleResetProblemLabel = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      fishboneProblemLabel: ''
    });
    setProblemLabelDraft(tr('Keterlambatan Drawing / Design', 'Drawing / Design Delay', '図面・設計の遅延'));
    setIsEditingProblemLabel(false);
  };

  const handleSaveBranchFiveWhy = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    const branchKey = activeFiveWhyBranch.key;
    const override: DelayBranchOverride = {
      title: branchDraft.title.trim(),
      why1: branchDraft.why1.trim(),
      why2: branchDraft.why2.trim(),
      why3: branchDraft.why3.trim(),
      why4: branchDraft.why4.trim(),
      why5: branchDraft.why5.trim(),
      rootCause: branchDraft.rootCause.trim(),
      correctiveAction: branchDraft.correctiveAction.trim(),
      updatedBy: userRole,
      updatedAt: new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    };
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      branchOverrides: {
        ...(savedScopeSummary.branchOverrides || {}),
        [branchKey]: override
      }
    });
    setIsEditingBranchFiveWhy(false);
  };

  const handleResetBranchFiveWhy = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    const branchKey = activeFiveWhyBranch.key;
    const nextOverrides = { ...(savedScopeSummary.branchOverrides || {}) };
    delete nextOverrides[branchKey];
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      branchOverrides: nextOverrides
    });
    setIsEditingBranchFiveWhy(false);
  };

  const handleAddBranchCapaToActionPlan = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    const capaText = effectiveActiveFiveWhy.correctiveAction.trim();
    if (!capaText) return;
    const exists = (savedScopeSummary.actionItems || []).some(
      (a) => a.action.trim().toLowerCase() === capaText.toLowerCase()
    );
    if (exists) return;
    const item: DelayExecutiveActionItem = {
      id: `branch_act_${activeFiveWhyBranch.key}_${Date.now()}`,
      branch: activeFiveWhyBranch.key,
      action: capaText,
      pic:
        activeFiveWhyBranch.key === 'Man' || activeFiveWhyBranch.key === 'Schedule'
          ? 'Manager / Lead'
          : 'PIC Engineering',
      dueDate: '',
      status: 'open'
    };
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      actionItems: [item, ...(savedScopeSummary.actionItems || [])]
    });
  };

  const handleSaveExecutiveConclusion = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      customHeadline: headlineDraft.trim(),
      customConclusion: conclusionDraft.trim(),
      followUpDecision: decisionDraft.trim()
    });
    setIsEditingConclusion(false);
  };

  const handleResetConclusionToAuto = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    const autoText = `${autoExecutive.summaryParagraph}\n\nLangkah Prioritas:\n${autoExecutive.nextSteps
      .map((s, idx) => `${idx + 1}. ${s}`)
      .join('\n')}`;
    setHeadlineDraft(autoExecutive.headline);
    setConclusionDraft(autoText);
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      customHeadline: '',
      customConclusion: ''
    });
    setIsEditingConclusion(false);
  };

  const handleAddExecutiveAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !onSaveDelaySummary || !newActionText.trim()) return;
    const item: DelayExecutiveActionItem = {
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      branch: newActionBranch,
      action: newActionText.trim(),
      pic: newActionPic.trim() || 'PIC Engineering',
      dueDate: newActionDue.trim(),
      status: 'open'
    };
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      actionItems: [item, ...(savedScopeSummary.actionItems || [])]
    });
    setNewActionText('');
    setNewActionPic('');
    setNewActionDue('');
  };

  const handleImportParetoActions = () => {
    if (isReadOnly || !onSaveDelaySummary) return;
    const recs = buildRecommendedExecutiveActions(
      paretoBuckets,
      savedScopeSummary.branchOverrides
    );
    const existingTexts = new Set(
      (savedScopeSummary.actionItems || []).map((a) => a.action.trim().toLowerCase())
    );
    const filtered = recs.filter((r) => !existingTexts.has(r.action.trim().toLowerCase()));
    if (filtered.length === 0) return;
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      actionItems: [...(savedScopeSummary.actionItems || []), ...filtered]
    });
  };

  const handleToggleExecutiveActionStatus = (actionId: string) => {
    if (isReadOnly || !onSaveDelaySummary) return;
    const nextOrder: Record<DelayRcaActionStatus, DelayRcaActionStatus> = {
      open: 'in_progress',
      in_progress: 'closed',
      closed: 'open'
    };
    const updated = (savedScopeSummary.actionItems || []).map((item) =>
      item.id === actionId
        ? { ...item, status: nextOrder[item.status] }
        : item
    );
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      actionItems: updated
    });
  };

  const handleSaveEditedExecutiveAction = () => {
    if (isReadOnly || !onSaveDelaySummary || !editingExecActionDraft) return;
    const updated = (savedScopeSummary.actionItems || []).map((item) =>
      item.id === editingExecActionDraft.id ? editingExecActionDraft : item
    );
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      actionItems: updated
    });
    setEditingExecActionId(null);
    setEditingExecActionDraft(null);
  };

  const handleDeleteExecutiveAction = (actionId: string) => {
    if (isReadOnly || !onSaveDelaySummary) return;
    onSaveDelaySummary(scopeKey, {
      ...savedScopeSummary,
      actionItems: (savedScopeSummary.actionItems || []).filter((item) => item.id !== actionId)
    });
  };

  const handleOpenPerSpk = (spk: string) => {
    setSelectedSpk(spk);
    setViewMode('perSpk');
  };

  const handleToggleSecondaryCategory = (cat: DelayFishboneCategory) => {
    if (isReadOnly) return;
    setSpkRcaDraft((prev) => {
      const current = prev.secondaryCategories || [];
      const exists = current.includes(cat);
      const next = exists ? current.filter((c) => c !== cat) : [...current, cat];
      return { ...prev, secondaryCategories: next };
    });
    setSpkDraftDirty(true);
  };

  const handleRegenerateSpkDraft = () => {
    if (!activeSpkItem || !activeSpkBottleneck) return;
    const simulatedItem: AnalyzedDelayItem = spkCategoryDraft
      ? {
          ...activeSpkItem,
          classification: spkCategoryDraft,
          explanationText: spkKeteranganDraft.trim() || activeSpkItem.explanationText
        }
      : {
          ...activeSpkItem,
          explanationText: spkKeteranganDraft.trim() || activeSpkItem.explanationText
        };
    const fresh = buildAutoSpkRcaDraft(simulatedItem, activeSpkBottleneck);
    setSpkRcaDraft((prev) => ({
      ...fresh,
      secondaryCategories: prev.secondaryCategories || []
    }));
    setSpkDraftDirty(true);
  };

  const handleSavePerSpkRca = () => {
    if (isReadOnly || !onUpdateDelayCause || !activeSpkItem) return;
    const cleanedRca = normalizeDelaySpkRca(spkRcaDraft);
    onUpdateDelayCause(
      activeSpkItem.project.SPK,
      spkCategoryDraft,
      spkKeteranganDraft.trim(),
      cleanedRca
    );
    setSpkDraftDirty(false);
  };

  const handleExportRCAPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('LAPORAN ANALISA KETERLAMBATAN (FISHBONE 6M, PARETO, KESIMPULAN & CAPA)', 14, 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `Cakupan: ${scopeLabel} | Total Kasus: ${summaryMetrics.total} (${summaryMetrics.overdueCount} Overdue, ${summaryMetrics.lateCount} Selesai Telat) | Rata-rata Telat: ${summaryMetrics.avgDays} hari | Dicetak: ${new Date().toLocaleDateString('id-ID')}`,
        14,
        19
      );

      // Executive Conclusion Box
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(`Kesimpulan Eksekutif: ${effectiveHeadline}`, 14, 25);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const conclusionWrapped = doc.splitTextToSize(effectiveConclusionText, 268);
      doc.text(conclusionWrapped.slice(0, 6), 14, 30);

      let nextY = 30 + Math.min(conclusionWrapped.length, 6) * 3.8 + 3;
      if (savedScopeSummary.followUpDecision?.trim()) {
        doc.setFont('helvetica', 'bold');
        doc.text('Keputusan Rapat:', 14, nextY);
        doc.setFont('helvetica', 'normal');
        const decWrapped = doc.splitTextToSize(savedScopeSummary.followUpDecision.trim(), 238);
        doc.text(decWrapped.slice(0, 3), 45, nextY);
        nextY += Math.min(decWrapped.length, 3) * 3.8 + 4;
      }

      // Table 1: Pareto Ranking
      autoTable(doc, {
        startY: nextY,
        head: [['Peringkat Pareto', 'Cabang Fishbone (6M)', 'Jumlah SPK', 'Total Hari Telat', 'Rata-rata (hr)', 'Porsi (%)', 'Kumulatif (%)']],
        body: paretoBuckets.map((b, i) => [
          `#${i + 1}`,
          b.key !== 'Unclassified' && savedScopeSummary.branchOverrides?.[b.key]?.title?.trim()
            ? savedScopeSummary.branchOverrides[b.key]!.title!.trim()
            : b.label,
          b.count,
          b.totalDelayDays,
          b.avgDelayDays,
          `${b.percent}%`,
          `${b.cumulativePercent}%`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      const afterParetoY = ((doc as any).lastAutoTable?.finalY || 80) + 6;

      // Table 1b: 5-Why & CAPA Cabang Fishbone
      const activeBranchRows = FISHBONE_BRANCHES.filter((b) => {
        const hasCases = (branchBuckets.get(b.key) || []).length > 0;
        const eff = getEffectiveBranchAnalysis(b.key, savedScopeSummary.branchOverrides);
        return hasCases || eff.isCustomized;
      }).map((b) => {
        const eff = getEffectiveBranchAnalysis(b.key, savedScopeSummary.branchOverrides);
        const whySummary = [
          `Why 1: ${eff.why1}`,
          `Why 2: ${eff.why2}`,
          eff.why3 ? `Why 3: ${eff.why3}` : '',
          eff.why4 ? `Why 4: ${eff.why4}` : '',
          eff.why5 ? `Why 5: ${eff.why5}` : ''
        ]
          .filter(Boolean)
          .join(' | ');
        return [eff.title, whySummary, eff.rootCause, eff.correctiveAction];
      });

      if (activeBranchRows.length > 0) {
        autoTable(doc, {
          startY: afterParetoY,
          head: [['Cabang Fishbone', 'Analisa 5-Why Cabang', 'Akar Masalah (Root Cause)', 'Rencana Perbaikan (CAPA)']],
          body: activeBranchRows,
          theme: 'grid',
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.5 },
          bodyStyles: { fontSize: 7 },
          margin: { left: 14, right: 14 }
        });
      }

      const afterBranchY = ((doc as any).lastAutoTable?.finalY || afterParetoY) + 6;

      // Action Plan Departemen if any
      if ((savedScopeSummary.actionItems || []).length > 0) {
        autoTable(doc, {
          startY: afterBranchY,
          head: [['Cabang', 'Rencana Aksi Departemen (CAPA)', 'PIC', 'Target Selesai', 'Status']],
          body: (savedScopeSummary.actionItems || []).map((a) => [
            a.branch,
            a.action,
            a.pic || '-',
            a.dueDate || '-',
            actionStatusLabels[a.status]
          ]),
          theme: 'grid',
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.5 },
          bodyStyles: { fontSize: 7 },
          margin: { left: 14, right: 14 }
        });
      }

      const afterActionY = ((doc as any).lastAutoTable?.finalY || afterBranchY) + 6;

      // Table 3: Itemized Delayed SPKs with Per-SPK RCA summary
      autoTable(doc, {
        startY: afterActionY,
        head: [['SPK', 'Bulan', 'Customer', 'Nama Project', 'PIC', 'Jenis', 'Telat (hr)', 'Kategori Fishbone', 'Kesimpulan / Keterangan & CAPA']],
        body: visibleItems.map((item) => {
          const rcaNote = item.project.delayRca?.conclusion || item.project.delayRca?.correctiveAction;
          return [
            item.project.SPK,
            item.project.Bulan,
            item.project.Customer,
            item.project['Nama Project'],
            item.project.PIC,
            item.delayType === 'overdue' ? 'Overdue' : 'Selesai Telat',
            item.delayDays,
            item.classification === 'Unclassified'
              ? 'Belum Dikategorikan'
              : FISHBONE_BRANCH_MAP[item.classification].shortTitle,
            [item.explanationText, rcaNote ? `CAPA: ${rcaNote}` : ''].filter(Boolean).join(' | ') || '-'
          ];
        }),
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.5 },
        bodyStyles: { fontSize: 7 },
        margin: { left: 14, right: 14 }
      });

      doc.save(`Analisa_Keterlambatan_Fishbone_Pareto_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('Failed to export RCA PDF:', err);
    }
  };

  const handleExportSingleSpkPdf = () => {
    if (!activeSpkItem || !activeSpkBottleneck) return;
    try {
      const p = activeSpkItem.project;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(`LAPORAN ROOT CAUSE ANALYSIS (RCA) PER SPK: ${p.SPK}`, 14, 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Project: ${p['Nama Project']} | Customer: ${p.Customer} | PIC: ${p.PIC}`, 14, 22);
      doc.text(
        `Status Delay: ${activeSpkItem.delayType === 'overdue' ? 'Overdue Aktif' : 'Selesai Terlambat'} (${activeSpkItem.delayDays} hari) | Target Design: ${activeSpkItem.targetDate} | Aktual: ${activeSpkItem.actualOrRefDate}`,
        14,
        27
      );

      const primaryLabel = spkCategoryDraft
        ? FISHBONE_BRANCH_MAP[spkCategoryDraft].title
        : activeSpkItem.classification === 'Unclassified'
        ? 'Belum Dikategorikan'
        : FISHBONE_BRANCH_MAP[activeSpkItem.classification].title;
      const secondaryLabels = (spkRcaDraft.secondaryCategories || [])
        .map((c) => FISHBONE_BRANCH_MAP[c].shortTitle)
        .join(', ');

      autoTable(doc, {
        startY: 33,
        head: [['Komponen Analisa RCA & 5-Why', 'Isi / Keterangan']],
        body: [
          ['Penyebab Utama (Fishbone 6M + Env)', primaryLabel],
          ['Faktor Pendukung Tambahan', secondaryLabels || '-'],
          ['Keterangan / Kronologi', spkKeteranganDraft || '-'],
          ['Tahap Tertahan / Progres', `${activeSpkBottleneck.completedRequired}/${activeSpkBottleneck.totalRequired} checklist (${activeSpkBottleneck.stalledStage ? `Tertahan di: ${activeSpkBottleneck.stalledStage}` : 'Semua checklist wajib selesai'})`],
          ['Why 1 (Gejala)', spkRcaDraft.why1 || '-'],
          ['Why 2 (Penyebab Lanjutan)', spkRcaDraft.why2 || '-'],
          ['Why 3 (Faktor Sistemik)', spkRcaDraft.why3 || '-'],
          ...(spkRcaDraft.why4?.trim() ? [['Why 4 (Pendalaman Sistem)', spkRcaDraft.why4.trim()]] : []),
          ...(spkRcaDraft.why5?.trim() ? [['Why 5 (Pendalaman Akar)', spkRcaDraft.why5.trim()]] : []),
          ['Akar Masalah (Root Cause)', spkRcaDraft.rootCause || '-'],
          ['Kesimpulan Analisa SPK', spkRcaDraft.conclusion || '-'],
          ['Tindakan Koreksi (Containment)', spkRcaDraft.correctiveAction || '-'],
          ['Tindakan Pencegahan (Preventive)', spkRcaDraft.preventiveAction || '-'],
          ['PIC & Target Selesai CAPA', `${spkRcaDraft.actionPic || p.PIC || '-'} | Target: ${spkRcaDraft.actionDueDate || '-'} | Status: ${actionStatusLabels[spkRcaDraft.actionStatus || 'open']}`]
        ],
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
        bodyStyles: { fontSize: 8 },
        columnStyles: { 0: { cellWidth: 58, fontStyle: 'bold' }, 1: { cellWidth: 124 } },
        margin: { left: 14, right: 14 }
      });

      const afterRcaY = ((doc as any).lastAutoTable?.finalY || 140) + 6;
      autoTable(doc, {
        startY: afterRcaY,
        head: [['Tahap Milestone / Checklist', 'Tanggal Selesai', 'Status', 'Jarak dari Tahap Sebelumnya']],
        body: activeSpkBottleneck.stages.map((s) => [
          s.label,
          s.dateStr || '-',
          s.isDone ? 'Selesai' : 'Tertahan / Belum',
          s.gapDaysFromPrev !== null ? `${s.gapDaysFromPrev} hari` : '-'
        ]),
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      doc.save(`RCA_SPK_${p.SPK.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
    } catch (err) {
      console.error('Failed to export SPK RCA PDF:', err);
    }
  };

  const unclassifiedItems = branchBuckets.get('Unclassified') || [];
  const activeSpkIndex = activeSpkItem
    ? analyzedDelays.findIndex((i) => i.project.SPK === activeSpkItem.project.SPK)
    : -1;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Control Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-slate-900 text-white shrink-0">
            <GitBranch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              {tr(
                'Analisa Akar Masalah Keterlambatan (Fishbone 6M + Environment, Pareto & RCA Per SPK)',
                'Delay Root Cause Analysis (Fishbone 6M + Environment, Pareto & Per-SPK RCA)',
                '遅延根本原因分析（特性要因図 6M+環境・パレート図・SPK別RCA）'
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                'Mengelompokkan SPK terlambat, merangkum kesimpulan & action plan, serta menyediakan analisa 5-Why detail per SPK.',
                'Groups delayed SPKs, summarizes conclusions & action plans, and provides detailed per-SPK 5-Why analysis.',
                '遅延SPKを分類し、総括と改善計画を取りまとめ、SPK別の詳細ななぜなぜ5回分析を提供します。'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Segmented Switcher */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                viewMode === 'overview'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tr('Analisa Keseluruhan', 'Overview Analysis', '全体分析')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!selectedSpk && analyzedDelays.length > 0) {
                  setSelectedSpk(analyzedDelays[0].project.SPK);
                }
                setViewMode('perSpk');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                viewMode === 'perSpk'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tr(
                `Analisa Per SPK (${analyzedDelays.length})`,
                `Per-SPK Analysis (${analyzedDelays.length})`,
                `SPK別分析 (${analyzedDelays.length})`
              )}
            </button>
          </div>

          {/* Month & Scope Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setScopeMode('all');
                  setSelectedMonth('ALL');
                  setSelectedYear('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  scopeMode === 'all' && selectedMonth === 'ALL' && selectedYear === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Semua Periode', 'All Periods', '全期間')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeMode('period');
                  setSelectedMonth('ALL');
                  setSelectedYear('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  scopeMode === 'period'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Filter Aktif', 'Active Filter', '現在の条件')} ({tx(activePeriodLabel)})
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1.5 rounded-xl border border-slate-200">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                aria-label={tr('Filter Bulan Analisa Keterlambatan', 'Delay Analysis Month Filter', '遅延分析の月フィルター')}
                value={scopeMode === 'period' ? 'ALL' : selectedMonth}
                onChange={(e) => {
                  setScopeMode('all');
                  setSelectedMonth(e.target.value);
                }}
                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="ALL">{tr('Semua Bulan', 'All Months', '全月')}</option>
                {availableMonths.map((monthName) => {
                  const cnt = monthDelayCounts[monthName] || 0;
                  return (
                    <option key={monthName} value={monthName}>
                      {formatMonth(monthName)}
                      {cnt > 0 ? ` (${cnt} SPK)` : ''}
                    </option>
                  );
                })}
              </select>

              {availableYears.length > 1 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <select
                    aria-label={tr('Filter Tahun Analisa Keterlambatan', 'Delay Analysis Year Filter', '遅延分析の年フィルター')}
                    value={scopeMode === 'period' ? 'ALL' : selectedYear}
                    onChange={(e) => {
                      setScopeMode('all');
                      setSelectedYear(e.target.value);
                    }}
                    className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer tabular-nums"
                  >
                    <option value="ALL">{tr('Semua Tahun', 'All Years', '全年')}</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          </div>

          {rolePermissions.exportData && (
            <button
              type="button"
              onClick={viewMode === 'perSpk' ? handleExportSingleSpkPdf : handleExportRCAPdf}
              disabled={analyzedDelays.length === 0}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>
                {viewMode === 'perSpk'
                  ? tr('Cetak RCA SPK Ini (PDF)', 'Print This SPK RCA (PDF)', 'このSPKのRCAをPDF出力')
                  : tr('Cetak Laporan RCA (PDF)', 'Print RCA Report (PDF)', 'RCAレポートをPDF出力')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Metric Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {tr('Total Kasus Terlambat', 'Total Delayed Cases', '遅延総件数')}
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {summaryMetrics.total}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            <span className="text-rose-700 font-semibold">
              {summaryMetrics.overdueCount} {tr('Overdue', 'Overdue', '期限超過')}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="text-amber-700 font-semibold">
              {summaryMetrics.lateCount} {tr('Selesai Telat', 'Finished Late', '遅延完了')}
            </span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {tr('Rata-Rata Keterlambatan', 'Average Delay Duration', '平均遅延日数')}
          </p>
          <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
            {summaryMetrics.avgDays} {tr('hr', 'd', '日')}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            {tr('Maksimal:', 'Maximum:', '最大:')}{' '}
            <strong className="text-slate-800">{summaryMetrics.maxDays} {tr('hari', 'days', '日')}</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {tr('Penyebab Terbanyak (Pareto #1)', 'Top Delay Cause (Pareto #1)', '最多要因 (パレート1位)')}
          </p>
          <p className="text-sm sm:text-base font-extrabold text-slate-900 mt-1.5 truncate">
            {summaryMetrics.topCause ? tx(summaryMetrics.topCause.label) : '-'}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            {summaryMetrics.topCause
              ? `${summaryMetrics.topCause.count} SPK (${summaryMetrics.topCause.percent}%)`
              : tr('Belum ada data keterlambatan', 'No delay data available', '遅延データはありません')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setViewMode('overview');
            setDelayTypeFilter((prev) =>
              prev === 'missing_reason' ? 'all' : 'missing_reason'
            );
          }}
          className={`text-left bg-white rounded-2xl border p-4 transition ${
            delayTypeFilter === 'missing_reason'
              ? 'border-amber-500 ring-2 ring-amber-200'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-semibold text-slate-500">
            {tr('Keterangan & RCA SPK', 'Notes & SPK RCA', '説明・SPK RCA状況')}
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {summaryMetrics.explainedCount} / {summaryMetrics.total}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            <span className="text-emerald-700 font-semibold">
              {summaryMetrics.rcaCompletedCount} {tr('dianalisa 5-Why', '5-Why analyzed', '5-Why分析済')}
            </span>
            {summaryMetrics.missingReasonCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-amber-700 font-semibold">
                  {summaryMetrics.missingReasonCount} {tr('kosong', 'missing', '未記入')}
                </span>
              </>
            )}
          </p>
        </button>
      </div>

      {analyzedDelays.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Check className="w-8 h-8 text-emerald-600 mx-auto" />
          <h3 className="text-sm font-extrabold text-slate-900">
            {tr(
              'Tidak Ada Keterlambatan pada Cakupan Ini',
              'No Delays in This Scope',
              'この期間・条件に遅延案件はありません'
            )}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {tr(
              `Semua proyek pada cakupan ${scopeLabel} masih on-track atau selesai tepat waktu sebelum Target Design.`,
              `All projects in ${scopeLabel} are on-track or completed on time before Target Design.`,
              `${scopeLabel}のすべての案件は予定通り進行中、または設計目標日前に完了しています。`
            )}
          </p>
          {(scopeMode === 'period' || selectedMonth !== 'ALL' || selectedYear !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setScopeMode('all');
                setSelectedMonth('ALL');
                setSelectedYear('ALL');
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
            >
              {tr('Tampilkan Semua Bulan & Periode', 'Show All Months & Periods', '全月・全期間を表示')}
            </button>
          )}
        </div>
      ) : viewMode === 'perSpk' && activeSpkItem && activeSpkBottleneck ? (
        /* ==================== PER-SPK DETAILED RCA VIEW ==================== */
        <div className="space-y-4">
          {/* SPK Selector & Navigation Strip */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setViewMode('overview')}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{tr('Keseluruhan', 'Overview', '全体一覧')}</span>
              </button>

              <select
                value={activeSpkItem.project.SPK}
                onChange={(e) => setSelectedSpk(e.target.value)}
                className="flex-1 min-w-[240px] max-w-xl text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
              >
                {analyzedDelays.map((entry) => (
                  <option key={entry.project.SPK} value={entry.project.SPK}>
                    {entry.project.SPK} · {entry.project['Nama Project']} ({entry.delayType === 'overdue' ? tr('Overdue', 'Overdue', '期限超過') : tr('Telat', 'Late', '遅延')} {entry.delayDays}{tr('h', 'd', '日')})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeSpkIndex <= 0}
                  onClick={() => {
                    if (activeSpkIndex > 0) {
                      setSelectedSpk(analyzedDelays[activeSpkIndex - 1].project.SPK);
                    }
                  }}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700"
                  title={tr('SPK sebelumnya', 'Previous SPK', '前のSPK')}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono text-slate-500 px-1.5 tabular-nums">
                  {activeSpkIndex + 1}/{analyzedDelays.length}
                </span>
                <button
                  type="button"
                  disabled={activeSpkIndex >= analyzedDelays.length - 1}
                  onClick={() => {
                    if (activeSpkIndex < analyzedDelays.length - 1) {
                      setSelectedSpk(analyzedDelays[activeSpkIndex + 1].project.SPK);
                    }
                  }}
                  className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700"
                  title={tr('SPK berikutnya', 'Next SPK', '次のSPK')}
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isReadOnly && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {userRole === 'Manager' && onDelegateAction && (
                  <button
                    type="button"
                    onClick={() => {
                      const rawCat = String(spkCategoryDraft || activeSpkItem.classification || activeSpkItem.project.delayCategory || '');
                      const mappedFactor: FourM1ECategory =
                        rawCat === 'Man'
                          ? 'Man'
                          : rawCat === 'Tools' || rawCat === 'Machine'
                          ? 'Machine'
                          : rawCat === 'Material'
                          ? 'Material'
                          : rawCat === 'Environment'
                          ? 'Environment'
                          : 'Method';
                      onDelegateAction({
                        title: `Atasi Keterlambatan ${activeSpkItem.project.SPK}: ${activeSpkItem.project['Nama Project']}`,
                        factor: mappedFactor,
                        domain: 'Proses Kerja',
                        priority: activeSpkItem.delayDays >= 7 ? 'Kritis' : 'Tinggi',
                        relatedSpk: activeSpkItem.project.SPK,
                        instruction:
                          [spkRcaDraft.correctiveAction, spkRcaDraft.preventiveAction, spkRcaDraft.rootCause]
                            .filter(Boolean)
                            .join(' | ') ||
                          `Tindak lanjuti keterlambatan (${activeSpkItem.delayDays} hari) pada ${activeSpkBottleneck.stalledStage || 'tahap aktif'}.`,
                        picHint: spkRcaDraft.actionPic || activeSpkItem.project.PIC,
                        dueDate: spkRcaDraft.actionDueDate || undefined
                      });
                    }}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{tr('Delegasikan 4M+1E', 'Delegate 4M+1E', '4M+1E委任')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRegenerateSpkDraft}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tr('Isi Draft Otomatis', 'Auto-Fill Draft', '自動下書き作成')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditProject(activeSpkItem.project)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <PenSquare className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tr('Edit Form Proyek', 'Edit Project Form', '案件フォーム編集')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSavePerSpkRca}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {spkDraftDirty
                      ? tr('Simpan Analisa SPK*', 'Save SPK Analysis*', 'SPK分析を保存*')
                      : tr('Simpan Analisa SPK', 'Save SPK Analysis', 'SPK分析を保存')}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* SPK Profile & Bottleneck Snapshot */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-bold text-blue-700">{activeSpkItem.project.SPK}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatMonth(activeSpkItem.project.Bulan)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{tr('Customer:', 'Customer:', '顧客:')} <strong className="text-slate-800">{activeSpkItem.project.Customer}</strong></span>
                  <span aria-hidden="true">·</span>
                  <span>{tr('PIC:', 'PIC:', '担当者:')} <strong className="text-slate-800">{activeSpkItem.project.PIC}</strong></span>
                </div>
                <h3 className="text-base font-extrabold text-slate-900 mt-1">
                  {activeSpkItem.project['Nama Project']}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums shrink-0">
                <div className={`px-3 py-1.5 rounded-xl font-bold ${
                  activeSpkItem.delayType === 'overdue'
                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}>
                  {activeSpkItem.delayType === 'overdue'
                    ? tr('Overdue Aktif', 'Active Overdue', '現在期限超過')
                    : tr('Selesai Terlambat', 'Completed Late', '遅延完了')}: {activeSpkItem.delayDays} {tr('hari', 'days', '日')}
                </div>
                <div className="text-slate-600">
                  {tr('Target:', 'Target:', '目標:')} <strong className="font-mono text-slate-900">{activeSpkItem.targetDate}</strong>
                  <span aria-hidden="true"> · </span>
                  {tr('Aktual:', 'Actual:', '実績:')} <strong className="font-mono text-slate-900">{activeSpkItem.actualOrRefDate}</strong>
                </div>
              </div>
            </div>

            {/* Bottleneck KPI Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">
                  {tr('Progres Checklist Wajib', 'Required Checklist Progress', '必須チェックリスト進捗')}
                </span>
                <span className="text-sm font-extrabold text-slate-900 mt-1 block tabular-nums">
                  {activeSpkBottleneck.completedRequired} / {activeSpkBottleneck.totalRequired} {tr('item', 'items', '項目')}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">
                  {tr('Tahap Tertahan Pertama', 'First Stalled Stage', '最初の滞留工程')}
                </span>
                <span className="text-sm font-extrabold text-amber-800 mt-1 block truncate">
                  {activeSpkBottleneck.stalledStage
                    ? tx(activeSpkBottleneck.stalledStage)
                    : tr('Semua checklist wajib selesai', 'All required checklists done', '全必須項目完了')}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">
                  {tr('Transisi Terlama', 'Longest Stage Transition', '最長工程間リードタイム')}
                </span>
                <span className="text-sm font-extrabold text-slate-900 mt-1 block truncate tabular-nums">
                  {activeSpkBottleneck.longestGapLabel
                    ? `${activeSpkBottleneck.longestGapLabel} (${activeSpkBottleneck.longestGapDays}${tr('h', 'd', '日')})`
                    : tr('Belum tercatat', 'Not recorded yet', '未記録')}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">
                  {tr('Catatan Pending Terbuka', 'Open Pending Notes', '未解決保留メモ')}
                </span>
                <span className="text-sm font-extrabold text-rose-700 mt-1 block tabular-nums">
                  {activeSpkBottleneck.openPendingCount} {tr('item pending', 'pending items', '件保留')}
                </span>
              </div>
            </div>

            {/* Chronological Stage Timeline */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">
                {tr('Jejak Progres Tahapan & Titik Hambat SPK', 'Stage Progress Trail & SPK Bottlenecks', '工程進捗履歴・SPK滞留ポイント')}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2">
                {activeSpkBottleneck.stages.map((stage) => {
                  const isFirstStalled = stage.label === activeSpkBottleneck.stalledStage;
                  return (
                    <div
                      key={stage.key}
                      className={`rounded-xl border p-2.5 text-xs ${
                        stage.isDone
                          ? 'bg-emerald-50/60 border-emerald-200 text-slate-900'
                          : isFirstStalled
                          ? 'bg-rose-50/70 border-rose-300 text-rose-950'
                          : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}
                    >
                      <p className="font-bold truncate text-[11px]" title={tx(stage.label)}>
                        {tx(stage.label)}
                      </p>
                      <p className="font-mono text-[11px] mt-1 tabular-nums">
                        {stage.dateStr || tr('Belum selesai', 'Incomplete', '未完了')}
                      </p>
                      <p className="text-[10px] mt-0.5 tabular-nums opacity-80">
                        {stage.gapDaysFromPrev !== null
                          ? `+${stage.gapDaysFromPrev} ${tr('hr dari tahap sblm', 'd from prev stage', '日(前工程比)')}`
                          : stage.isDone
                          ? tr('Titik awal', 'Starting point', '開始地点')
                          : isFirstStalled
                          ? tr('Tertahan di tahap ini', 'Stalled at this stage', 'この工程で滞留中')
                          : tr('Menunggu', 'Waiting', '待機中')}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeSpkOpenNotes.length > 0 && (
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 text-xs space-y-1">
                <p className="font-bold text-amber-950">
                  {tr(
                    `Catatan Pending Terbuka Terkait SPK Ini (${activeSpkOpenNotes.length}):`,
                    `Open Pending Notes for This SPK (${activeSpkOpenNotes.length}):`,
                    `このSPKの未解決保留メモ (${activeSpkOpenNotes.length}):`
                  )}
                </p>
                {activeSpkOpenNotes.map((note) => (
                  <p key={note.id} className="text-amber-900">
                    <span className="font-semibold">{note.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{note.note}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Per-SPK Fishbone Cause Picker (Primary + Secondary) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {tr('Peta Fishbone SPK', 'SPK Fishbone Map', 'SPK特性要因マップ')} {activeSpkItem.project.SPK}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Pilih 1 penyebab utama dan tandai faktor pendukung lain bila keterlambatan terjadi karena kombinasi beberapa kendala.',
                    'Select 1 primary cause and tag additional contributing factors if multiple issues combined to cause the delay.',
                    '主要因を1つ選択し、複合要因で遅延した場合は関連要因も追加タグ付けしてください。'
                  )}
                </p>
              </div>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setSpkCategoryDraft('');
                    setSpkDraftDirty(true);
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
                >
                  {tr('Reset Penyebab Utama ke Otomatis', 'Reset Primary Cause to Auto', '主要因を自動判定に戻す')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {FISHBONE_BRANCHES.map((branch) => {
                const effectivePrimary =
                  spkCategoryDraft ||
                  (activeSpkItem.classification !== 'Unclassified'
                    ? activeSpkItem.classification
                    : '');
                const isPrimary = effectivePrimary === branch.key;
                const isSecondary = (spkRcaDraft.secondaryCategories || []).includes(branch.key);

                return (
                  <div
                    key={branch.key}
                    className={`rounded-xl border p-3 transition flex flex-col justify-between gap-2.5 ${
                      isPrimary
                        ? 'bg-slate-900 text-white border-slate-900'
                        : isSecondary
                        ? 'bg-amber-50/70 border-amber-300 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[11px] font-semibold ${isPrimary ? 'text-slate-300' : 'text-slate-500'}`}>
                          {tx(branch.sixMLabel)}
                        </span>
                        {isPrimary && (
                          <span className="text-[10px] font-bold text-emerald-300">
                            {tr('Penyebab Utama', 'Primary Cause', '主要因')}
                          </span>
                        )}
                        {!isPrimary && isSecondary && (
                          <span className="text-[10px] font-bold text-amber-800">
                            {tr('Faktor Pendukung', 'Contributing Factor', '関連要因')}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs sm:text-sm font-extrabold mt-0.5">{tx(branch.title)}</h4>
                      <p className={`text-[11px] mt-1 leading-relaxed ${isPrimary ? 'text-slate-300' : 'text-slate-500'}`}>
                        {tx(branch.description)}
                      </p>
                    </div>

                    {!isReadOnly && (
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-200/20">
                        <button
                          type="button"
                          onClick={() => {
                            setSpkCategoryDraft(branch.key);
                            setSpkRcaDraft((prev) => ({
                              ...prev,
                              secondaryCategories: (prev.secondaryCategories || []).filter(
                                (c) => c !== branch.key
                              )
                            }));
                            setSpkDraftDirty(true);
                          }}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition ${
                            isPrimary
                              ? 'bg-white text-slate-900'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                          }`}
                        >
                          {isPrimary ? tr('Utama Terpilih', 'Primary Selected', '主要因に設定中') : tr('Jadikan Utama', 'Set as Primary', '主要因にする')}
                        </button>
                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleToggleSecondaryCategory(branch.key)}
                            className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold border transition ${
                              isSecondary
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                            }`}
                          >
                            {isSecondary ? tr('Pendukung ✓', 'Secondary ✓', '関連要因 ✓') : tr('+ Pendukung', '+ Secondary', '+ 関連要因')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Editable Per-SPK 5-Why, Conclusion & CAPA Form */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-start gap-2">
                <ClipboardCheck className="w-4 h-4 text-slate-800 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {tr('Analisa 5-Why, Kesimpulan & Rencana Perbaikan (CAPA)', '5-Why Analysis, Conclusion & Corrective Action Plan (CAPA)', 'なぜなぜ5回分析・結論・是正予防処置 (CAPA)')} — {activeSpkItem.project.SPK}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {tr(
                      'Semua kolom di bawah dapat diedit sesuai kondisi riil di lapangan, lalu disimpan langsung ke database SPK.',
                      'All fields below can be edited to match actual conditions and saved directly to the SPK database.',
                      '以下の全項目は現場の実態に合わせて編集でき、SPKデータベースへ直接保存されます。'
                    )}
                  </p>
                </div>
              </div>
              {activeSpkItem.project.delayRca?.updatedAt && (
                <span className="text-[11px] text-slate-500 font-mono">
                  {tr('Diperbarui:', 'Updated:', '更新:')} {activeSpkItem.project.delayRca.updatedBy || '-'} · {activeSpkItem.project.delayRca.updatedAt}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {/* Left Column: Keterangan + 5-Why Chain + Root Cause */}
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr(
                      'Keterangan / Kronologi Proyek (Sinkron dengan Tabel Monitoring)',
                      'Notes / Project Chronology (Synced with Monitoring Table)',
                      '備考・案件経緯（監視テーブルと同期）'
                    )}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkKeteranganDraft}
                    onChange={(e) => {
                      setSpkKeteranganDraft(e.target.value);
                      setSpkDraftDirty(true);
                    }}
                    placeholder={tr(
                      'Contoh: Menunggu konfirmasi ukuran jig dari kastamer / ada komponen linear guide indent...',
                      'Example: Waiting for jig dimension confirmation from customer / linear guide component backordered...',
                      '例: 顧客からの治具寸法確認待ち / リニアガイド部品の納期遅延...'
                    )}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Why 1 — Gejala & Tahap yang Tertahan', 'Why 1 — Symptom & Stalled Stage', 'Why 1 — 発生事象と滞留工程')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkRcaDraft.why1 || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, why1: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Why 2 — Penyebab Lanjutan (Teknis / Eksternal)', 'Why 2 — Intermediate Cause (Technical / External)', 'Why 2 — 二次要因（技術・外部要因）')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkRcaDraft.why2 || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, why2: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Why 3 — Faktor Sistemik / Pendukung', 'Why 3 — Systemic / Contributing Factor', 'Why 3 — 仕組み・背景要因')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkRcaDraft.why3 || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, why3: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      {tr('Why 4 — Pendalaman Proses (Opsional)', 'Why 4 — Process Deep-Dive (Optional)', 'Why 4 — プロセス深掘り（任意）')}
                    </label>
                    <textarea
                      rows={2}
                      disabled={isReadOnly}
                      value={spkRcaDraft.why4 || ''}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({ ...prev, why4: e.target.value }));
                        setSpkDraftDirty(true);
                      }}
                      placeholder={tr('Mengapa sistem/proses belum mencegah hal di Why 3?', 'Why did the system/process fail to prevent Why 3?', 'なぜWhy 3を仕組みで防げなかったか？')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      {tr('Why 5 — Pendalaman Akar (Opsional)', 'Why 5 — Deepest Root (Optional)', 'Why 5 — 真因の深掘り（任意）')}
                    </label>
                    <textarea
                      rows={2}
                      disabled={isReadOnly}
                      value={spkRcaDraft.why5 || ''}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({ ...prev, why5: e.target.value }));
                        setSpkDraftDirty(true);
                      }}
                      placeholder={tr('Temuan terdalam sebelum Root Cause...', 'Deepest finding before Root Cause...', '根本原因特定前の最終深掘り...')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-amber-900 mb-1">
                    {tr('Akar Masalah Utama (Root Cause)', 'Primary Root Cause', '根本原因 (Root Cause)')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkRcaDraft.rootCause || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, rootCause: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-600 focus:outline-none disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Right Column: Conclusion + CAPA + PIC & Status */}
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-900 mb-1">
                    {tr('Kesimpulan Analisa SPK Ini', 'Analysis Conclusion for This SPK', 'このSPKの分析結論')}
                  </label>
                  <textarea
                    rows={3}
                    disabled={isReadOnly}
                    value={spkRcaDraft.conclusion || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, conclusion: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    placeholder={tr('Ringkasan kesimpulan penyebab dan keputusan untuk SPK ini...', 'Summary conclusion of causes and decisions for this SPK...', 'このSPKの原因総括と判断内容...')}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-emerald-900 mb-1">
                    {tr('Tindakan Koreksi Cepat (Containment — Agar SPK Ini Segera Tuntas)', 'Immediate Containment Action (To Close This SPK Fast)', '暫定是正措置（当SPKの早期完了対策）')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkRcaDraft.correctiveAction || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, correctiveAction: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Tindakan Pencegahan (Preventive — Agar Tidak Terulang di SPK Berikutnya)', 'Preventive Action (To Prevent Recurrence in Future SPKs)', '再発防止策（今後のSPK向け恒久対策）')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkRcaDraft.preventiveAction || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, preventiveAction: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{tr('PIC Tindak Lanjut', 'Follow-Up PIC', '対策担当者')}</label>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={spkRcaDraft.actionPic || ''}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({ ...prev, actionPic: e.target.value }));
                        setSpkDraftDirty(true);
                      }}
                      placeholder={activeSpkItem.project.PIC || tr('Nama PIC', 'PIC Name', '担当者名')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{tr('Target Selesai CAPA', 'CAPA Due Date', 'CAPA完了目標日')}</label>
                    <input
                      type="date"
                      disabled={isReadOnly}
                      value={spkRcaDraft.actionDueDate || ''}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({ ...prev, actionDueDate: e.target.value }));
                        setSpkDraftDirty(true);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{tr('Status Tindak Lanjut', 'Action Status', '対策ステータス')}</label>
                    <select
                      disabled={isReadOnly}
                      value={spkRcaDraft.actionStatus || 'open'}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({
                          ...prev,
                          actionStatus: e.target.value as DelayRcaActionStatus
                        }));
                        setSpkDraftDirty(true);
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    >
                      <option value="open">{tr('Open (Belum Dijalankan)', 'Open (Not Started)', '未着手 (Open)')}</option>
                      <option value="in_progress">{tr('Dalam Proses', 'In Progress', '対応中')}</option>
                      <option value="closed">{tr('Selesai / Closed', 'Completed / Closed', '完了 (Closed)')}</option>
                    </select>
                  </div>
                </div>

                {!isReadOnly && (
                  <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleSavePerSpkRca}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 transition"
                    >
                      <Save className="w-4 h-4" />
                      <span>{tr('Simpan Analisa, Kesimpulan & CAPA SPK', 'Save SPK Analysis, Conclusion & CAPA', 'SPK分析・結論・CAPAを保存')}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== OVERVIEW MODE (FISHBONE + PARETO + KESIMPULAN + TABLE) ==================== */
        <>
          {/* Interactive Fishbone 6M Diagram */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {tr('Diagram Fishbone (Ishikawa 6M + Environment)', 'Fishbone Diagram (Ishikawa 6M + Environment)', '特性要因図（石川ダイアグラム 6M + 環境）')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Klik salah satu tulang penyebab untuk memfilter daftar SPK dan melihat/mengedit analisis 5-Why di bawah.',
                    'Click any cause branch to filter the SPK list and view/edit its 5-Why analysis below.',
                    '要因の枝をクリックすると下のSPK一覧を絞り込み、なぜなぜ5回分析を表示・編集できます。'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!isReadOnly && onSaveDelaySummary && (
                  <button
                    type="button"
                    onClick={() => setIsEditingProblemLabel((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition ${
                      isEditingProblemLabel
                        ? 'bg-slate-200 border-slate-300 text-slate-800'
                        : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'
                    }`}
                  >
                    <PenSquare className="w-3.5 h-3.5" />
                    <span>
                      {isEditingProblemLabel
                        ? tr('Tutup Editor Judul', 'Close Title Editor', 'タイトル編集を閉じる')
                        : tr('Edit Judul Masalah', 'Edit Problem Title', '課題タイトル編集')}
                    </span>
                  </button>
                )}
                {selectedBranch !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedBranch('ALL')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
                  >
                    {tr('Tampilkan Semua Cabang', 'Show All Branches', 'すべての枝を表示')}
                  </button>
                )}
              </div>
            </div>

            {isEditingProblemLabel && !isReadOnly && onSaveDelaySummary && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                <span className="font-bold text-slate-700 shrink-0">
                  {tr('Judul Masalah Utama (Kepala Ikan):', 'Main Problem Title (Fish Head):', '主要課題タイトル（魚の頭）:')}
                </span>
                <input
                  type="text"
                  value={problemLabelDraft}
                  onChange={(e) => setProblemLabelDraft(e.target.value)}
                  placeholder={tr('Keterlambatan Drawing / Design', 'Drawing / Design Delay', '図面・設計の遅延')}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-900 font-semibold focus:ring-2 focus:ring-slate-900 focus:outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  {savedScopeSummary.fishboneProblemLabel?.trim() && (
                    <button
                      type="button"
                      onClick={handleResetProblemLabel}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold"
                    >
                      {tr('Reset', 'Reset', 'リセット')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveProblemLabel}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{tr('Simpan', 'Save', '保存')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Visual Fishbone SVG Diagram */}
            <div className="space-y-3">
              <FishboneDiagram
                branchBuckets={branchBuckets}
                totalDelayed={summaryMetrics.total}
                selectedBranch={selectedBranch}
                onSelectBranch={setSelectedBranch}
                onOpenPerSpk={handleOpenPerSpk}
                problemLabel={effectiveProblemLabel}
                branchOverrides={savedScopeSummary.branchOverrides}
              />

              {unclassifiedItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    <HelpCircle className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      {tr(
                        `Ada ${unclassifiedItems.length} proyek terlambat yang belum masuk kategori spesifik karena keterangan kosong/umum.`,
                        `${unclassifiedItems.length} delayed projects are not yet categorized because their notes are empty or generic.`,
                        `備考が空または一般的なため、特定カテゴリに未分類の遅延案件が ${unclassifiedItems.length} 件あります。`
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedBranch((prev) =>
                        prev === 'Unclassified' ? 'ALL' : 'Unclassified'
                      )
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                      selectedBranch === 'Unclassified'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {selectedBranch === 'Unclassified'
                      ? tr('Tampilkan Semua', 'Show All', 'すべて表示')
                      : tr(`Tinjau & Tag (${unclassifiedItems.length})`, `Review & Tag (${unclassifiedItems.length})`, `確認・分類 (${unclassifiedItems.length})`)}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Pareto 80/20 Chart + 5-Why Root Cause Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Pareto Chart & Ranking */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart2 className="w-4 h-4 text-slate-700 shrink-0" />
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {tr('Diagram Pareto Penyebab Keterlambatan (80/20)', 'Delay Cause Pareto Chart (80/20)', '遅延要因パレート図 (80/20法則)')}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Urutan penyebab terbanyak hingga persentase kumulatif untuk prioritas perbaikan.',
                        'Ranked by highest delay frequency and cumulative percentage to prioritize corrective action.',
                        '改善優先度を決めるため、発生件数順と累積比率を表示します。'
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="h-64 w-full">
                <canvas ref={paretoCanvasRef} />
              </div>

              <div className="overflow-x-auto border-t border-slate-100 pt-3">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-1.5 pr-2 font-semibold">{tr('Kategori', 'Category', 'カテゴリ')}</th>
                      <th className="py-1.5 px-2 text-right font-semibold">{tr('Kasus', 'Cases', '件数')}</th>
                      <th className="py-1.5 px-2 text-right font-semibold">{tr('Total Telat', 'Total Delay', '合計遅延')}</th>
                      <th className="py-1.5 px-2 text-right font-semibold">{tr('Porsi', 'Share', '構成比')}</th>
                      <th className="py-1.5 pl-2 text-right font-semibold">{tr('Kumulatif', 'Cumulative', '累積比')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paretoBuckets.map((b) => (
                      <tr
                        key={b.key}
                        onClick={() =>
                          setSelectedBranch((prev) => (prev === b.key ? 'ALL' : b.key))
                        }
                        className={`cursor-pointer transition ${
                          selectedBranch === b.key ? 'bg-slate-100 font-bold' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-1.5 pr-2 text-slate-800">{tx(b.label)}</td>
                        <td className="py-1.5 px-2 text-right tabular-nums text-slate-900 font-semibold">
                          {b.count}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular-nums text-slate-600">
                          {b.totalDelayDays} {tr('hr', 'd', '日')}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular-nums text-slate-600">
                          {b.percent}%
                        </td>
                        <td className="py-1.5 pl-2 text-right tabular-nums font-semibold text-slate-900">
                          {b.cumulativePercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 5-Why & CAPA Panel (Editable per Branch) */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-start gap-2 min-w-0">
                    <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        {tr('Analisa 5-Why & Rencana Perbaikan Cabang', 'Branch 5-Why Analysis & Improvement Plan', '枝別なぜなぜ5回分析・改善計画')}
                      </h3>
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span>
                          {tr('Fokus:', 'Focus:', '対象:')}{' '}
                          <strong className="text-slate-800">{tx(effectiveActiveFiveWhy.title)}</strong> ({activeFiveWhyItems.length} {tr('kasus', 'cases', '件')})
                        </span>
                        {effectiveActiveFiveWhy.isCustomized && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {tr('Diedit manual', 'Manually edited', '手動編集済')}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      aria-label={tr('Pilih cabang 5-Why untuk dilihat atau diedit', 'Select 5-Why branch to view or edit', '表示・編集する5-Whyの枝を選択')}
                      value={activeFiveWhyBranch.key}
                      onChange={(e) => setSelectedBranch(e.target.value as DelayFishboneCategory)}
                      className="text-[11px] font-bold bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      {FISHBONE_BRANCHES.map((b) => (
                        <option key={b.key} value={b.key}>
                          {savedScopeSummary.branchOverrides?.[b.key]?.title?.trim() || tx(b.shortTitle)}
                        </option>
                      ))}
                    </select>

                    {!isReadOnly && onSaveDelaySummary && (
                      <>
                        {effectiveActiveFiveWhy.isCustomized && (
                          <button
                            type="button"
                            onClick={handleResetBranchFiveWhy}
                            title={tr('Kembalikan analisa cabang ini ke template standar', 'Restore this branch analysis to default template', 'この枝の分析を標準テンプレートに戻す')}
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{tr('Reset', 'Reset', 'リセット')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsEditingBranchFiveWhy((prev) => !prev)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                            isEditingBranchFiveWhy
                              ? 'bg-slate-200 text-slate-800'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          <PenSquare className="w-3 h-3" />
                          <span>{isEditingBranchFiveWhy ? tr('Tutup', 'Close', '閉じる') : tr('Edit Cabang', 'Edit Branch', '枝を編集')}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isEditingBranchFiveWhy && !isReadOnly && onSaveDelaySummary ? (
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {tr('Nama / Fokus Cabang Fishbone', 'Fishbone Branch Name / Focus', '特性要因図の枝名称・焦点')}
                      </label>
                      <input
                        type="text"
                        value={branchDraft.title}
                        onChange={(e) => setBranchDraft((p) => ({ ...p, title: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-slate-900 font-semibold focus:ring-2 focus:ring-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {tr('1. Gejala & Dampak (Why 1)', '1. Symptom & Impact (Why 1)', '1. 事象と影響 (Why 1)')}
                      </label>
                      <textarea
                        rows={2}
                        value={branchDraft.why1}
                        onChange={(e) => setBranchDraft((p) => ({ ...p, why1: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {tr('2. Penyebab Lanjutan (Why 2)', '2. Intermediate Cause (Why 2)', '2. 二次要因 (Why 2)')}
                      </label>
                      <textarea
                        rows={2}
                        value={branchDraft.why2}
                        onChange={(e) => setBranchDraft((p) => ({ ...p, why2: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">
                          {tr('3. Pendalaman (Why 3 — Opsional)', '3. Deep-Dive (Why 3 — Optional)', '3. 深掘り (Why 3 — 任意)')}
                        </label>
                        <textarea
                          rows={2}
                          value={branchDraft.why3}
                          onChange={(e) => setBranchDraft((p) => ({ ...p, why3: e.target.value }))}
                          placeholder={tr('Tambahkan Why 3 jika perlu...', 'Add Why 3 if needed...', '必要に応じてWhy 3を入力...')}
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">
                          {tr('4. Pendalaman (Why 4 — Opsional)', '4. Deep-Dive (Why 4 — Optional)', '4. 深掘り (Why 4 — 任意)')}
                        </label>
                        <textarea
                          rows={2}
                          value={branchDraft.why4}
                          onChange={(e) => setBranchDraft((p) => ({ ...p, why4: e.target.value }))}
                          placeholder={tr('Tambahkan Why 4 jika perlu...', 'Add Why 4 if needed...', '必要に応じてWhy 4を入力...')}
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        {tr('5. Faktor Terdalam (Why 5 — Opsional)', '5. Deepest Factor (Why 5 — Optional)', '5. 最深部要因 (Why 5 — 任意)')}
                      </label>
                      <textarea
                        rows={2}
                        value={branchDraft.why5}
                        onChange={(e) => setBranchDraft((p) => ({ ...p, why5: e.target.value }))}
                        placeholder={tr('Pendalaman ke-5 sebelum kesimpulan Root Cause...', '5th depth before Root Cause conclusion...', '根本原因前の第5深掘り...')}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-amber-900 mb-1">
                        {tr('Akar Masalah Utama (Root Cause)', 'Primary Root Cause', '根本原因 (Root Cause)')}
                      </label>
                      <textarea
                        rows={2}
                        value={branchDraft.rootCause}
                        onChange={(e) => setBranchDraft((p) => ({ ...p, rootCause: e.target.value }))}
                        className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-amber-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-emerald-900 mb-1">
                        {tr('Tindakan Koreksi & Pencegahan (CAPA)', 'Corrective & Preventive Action (CAPA)', '是正・予防処置 (CAPA)')}
                      </label>
                      <textarea
                        rows={2}
                        value={branchDraft.correctiveAction}
                        onChange={(e) => setBranchDraft((p) => ({ ...p, correctiveAction: e.target.value }))}
                        className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEditingBranchFiveWhy(false)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                      >
                        {tr('Batal', 'Cancel', 'キャンセル')}
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveBranchFiveWhy}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{tr('Simpan Cabang', 'Save Branch', '枝を保存')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-bold text-slate-900 block mb-0.5">{tr('1. Gejala & Dampak (Why 1)', '1. Symptom & Impact (Why 1)', '1. 事象と影響 (Why 1)')}</span>
                      <p className="text-slate-700 leading-relaxed">{effectiveActiveFiveWhy.why1}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-bold text-slate-900 block mb-0.5">{tr('2. Penyebab Lanjutan (Why 2)', '2. Intermediate Cause (Why 2)', '2. 二次要因 (Why 2)')}</span>
                      <p className="text-slate-700 leading-relaxed">{effectiveActiveFiveWhy.why2}</p>
                    </div>
                    {(effectiveActiveFiveWhy.why3 || effectiveActiveFiveWhy.why4 || effectiveActiveFiveWhy.why5) && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        {effectiveActiveFiveWhy.why3 && (
                          <div>
                            <span className="font-bold text-slate-900">Why 3: </span>
                            <span className="text-slate-700">{effectiveActiveFiveWhy.why3}</span>
                          </div>
                        )}
                        {effectiveActiveFiveWhy.why4 && (
                          <div>
                            <span className="font-bold text-slate-900">Why 4: </span>
                            <span className="text-slate-700">{effectiveActiveFiveWhy.why4}</span>
                          </div>
                        )}
                        {effectiveActiveFiveWhy.why5 && (
                          <div>
                            <span className="font-bold text-slate-900">Why 5: </span>
                            <span className="text-slate-700">{effectiveActiveFiveWhy.why5}</span>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                      <span className="font-bold text-amber-950 block mb-0.5">{tr('Akar Masalah (Root Cause)', 'Root Cause', '根本原因 (Root Cause)')}</span>
                      <p className="text-amber-900 leading-relaxed">{effectiveActiveFiveWhy.rootCause}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                      <div>
                        <span className="font-bold text-emerald-950 block mb-0.5">{tr('Tindakan Koreksi & Pencegahan (CAPA)', 'Corrective & Preventive Action (CAPA)', '是正・予防処置 (CAPA)')}</span>
                        <p className="text-emerald-900 leading-relaxed">{effectiveActiveFiveWhy.correctiveAction}</p>
                      </div>
                      {!isReadOnly && onSaveDelaySummary && (
                        <button
                          type="button"
                          onClick={handleAddBranchCapaToActionPlan}
                          className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{tr('Masukkan CAPA ke Action Plan Departemen', 'Add CAPA to Department Action Plan', 'CAPAを部門アクションプランへ追加')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {activeFiveWhyItems.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                  <p className="font-bold text-slate-700">
                    {tr('SPK di Cabang Ini (Klik untuk buka Analisa Per SPK):', 'SPKs in This Branch (Click to open Per-SPK RCA):', 'この枝のSPK（クリックでSPK別分析を開く）:')}
                  </p>
                  {activeFiveWhyItems.slice(0, 3).map((item) => (
                    <button
                      key={item.project.SPK}
                      type="button"
                      onClick={() => handleOpenPerSpk(item.project.SPK)}
                      className="w-full text-left text-[11px] text-slate-600 hover:text-blue-700 truncate block py-0.5"
                    >
                      <span className="font-mono font-bold text-blue-700">{item.project.SPK}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{item.explanationText || item.matchedReasonHint}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ==================== KESIMPULAN EKSEKUTIF & ACTION PLAN (EDITABLE) ==================== */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-slate-800 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {tr('Kesimpulan Analisa & Langkah Tindak Lanjut', 'Analysis Conclusion & Follow-Up Plan', '分析総括・フォローアップ方針')} ({scopeLabel})
                  </h3>
                  <p className="text-xs text-slate-500">
                    {effectiveHeadline}
                    {(savedScopeSummary.customConclusion?.trim() || savedScopeSummary.customHeadline?.trim()) && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-slate-700 font-semibold">
                          {tr('Kesimpulan sudah disesuaikan manual', 'Conclusion manually customized', '結論は手動編集済み')}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {!isReadOnly && onSaveDelaySummary && (
                <div className="flex flex-wrap items-center gap-2">
                  {(savedScopeSummary.customConclusion?.trim() || savedScopeSummary.customHeadline?.trim()) && (
                    <button
                      type="button"
                      onClick={handleResetConclusionToAuto}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{tr('Reset Otomatis', 'Reset to Auto', '自動生成に戻す')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsEditingConclusion((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      isEditingConclusion
                        ? 'bg-slate-200 text-slate-800'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <PenSquare className="w-3.5 h-3.5" />
                    <span>
                      {isEditingConclusion
                        ? tr('Tutup Editor', 'Close Editor', '編集を閉じる')
                        : tr('Edit Kesimpulan & Keputusan', 'Edit Conclusion & Decision', '結論・決定事項を編集')}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {isEditingConclusion ? (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Judul / Sorotan Utama Kesimpulan', 'Conclusion Headline / Highlight', '結論見出し・ハイライト')}
                  </label>
                  <input
                    type="text"
                    value={headlineDraft}
                    onChange={(e) => setHeadlineDraft(e.target.value)}
                    placeholder={autoExecutive.headline}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 font-semibold focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Narasi Kesimpulan & Prioritas Perbaikan', 'Conclusion Narrative & Improvement Priorities', '総括内容・改善優先事項')}
                  </label>
                  <textarea
                    rows={5}
                    value={conclusionDraft}
                    onChange={(e) => setConclusionDraft(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 leading-relaxed focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Keputusan Rapat / Arahan Manager & Supervisor (Opsional)', 'Meeting Decision / Manager & Supervisor Directive (Optional)', '会議決定事項・上長指示（任意）')}
                  </label>
                  <textarea
                    rows={2}
                    value={decisionDraft}
                    onChange={(e) => setDecisionDraft(e.target.value)}
                    placeholder={tr(
                      'Contoh: Setiap SPK > 10 drawing wajib review konsep H+2 dan konfirmasi vendor part standar di minggu pertama...',
                      'Example: Every SPK > 10 drawings requires H+2 concept review and standard part vendor confirmation in week 1...',
                      '例: 10枚以上のSPKはH+2に構想レビューを行い、第1週に標準部品の納期確認を必須とする...'
                    )}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingConclusion(false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                  >
                    {tr('Batal', 'Cancel', 'キャンセル')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveExecutiveConclusion}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{tr('Simpan Kesimpulan', 'Save Conclusion', '結論を保存')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                <div className="lg:col-span-7 space-y-2">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 whitespace-pre-line text-slate-800 leading-relaxed">
                    {effectiveConclusionText}
                  </div>
                </div>
                <div className="lg:col-span-5 space-y-2">
                  <div className="rounded-xl bg-amber-50/60 border border-amber-200 p-3.5 h-full flex flex-col justify-between gap-2">
                    <div>
                      <span className="font-bold text-amber-950 block mb-1">
                        {tr('Keputusan Rapat & Fokus Eksekusi', 'Meeting Decisions & Execution Focus', '会議決定事項・実行方針')}
                      </span>
                      <p className={`leading-relaxed ${savedScopeSummary.followUpDecision?.trim() ? 'text-amber-900' : 'text-amber-800/75 italic'}`}>
                        {savedScopeSummary.followUpDecision?.trim() ||
                          tr(
                            'Belum ada catatan keputusan rapat. Klik "Edit Kesimpulan & Keputusan" untuk menambahkan arahan resmi.',
                            'No meeting decision notes yet. Click "Edit Conclusion & Decision" to add official directives.',
                            '会議決定事項はまだありません。「結論・決定事項を編集」をクリックして指示を追加してください。'
                          )}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-amber-200/70 text-[11px] text-amber-900 tabular-nums">
                      {tr('Progress RCA Per SPK:', 'Per-SPK RCA Progress:', 'SPK別RCA進捗:')}{' '}
                      <strong>{summaryMetrics.rcaCompletedCount}/{summaryMetrics.total}</strong> {tr('dianalisa', 'analyzed', '分析済')} ·{' '}
                      <strong>{summaryMetrics.rcaClosedCount}</strong> {tr('tindak lanjut selesai', 'actions closed', '対策完了')}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Departmental Action Plan Tracker */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                    {tr('Daftar Action Plan Perbaikan Departemen', 'Department Improvement Action Plan List', '部門別改善アクションプラン一覧')} ({(savedScopeSummary.actionItems || []).length})
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {tr(
                      'Catat langkah perbaikan lintas SPK beserta PIC, target tanggal, dan status penyelesaiannya.',
                      'Track cross-SPK improvement actions along with PIC, target dates, and completion status.',
                      '複数SPKにまたがる改善施策と担当者・目標日・完了状況を記録します。'
                    )}
                  </p>
                </div>
                {!isReadOnly && onSaveDelaySummary && paretoBuckets.some((b) => b.key !== 'Unclassified') && (
                  <button
                    type="button"
                    onClick={handleImportParetoActions}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>{tr('+ Tambah dari Rekomendasi Pareto', '+ Add from Pareto Recommendations', '+ パレート推奨対策から追加')}</span>
                  </button>
                )}
              </div>

              {!isReadOnly && onSaveDelaySummary && (
                <form onSubmit={handleAddExecutiveAction} className="grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
                  <select
                    value={newActionBranch}
                    onChange={(e) => setNewActionBranch(e.target.value as DelayFishboneCategory | 'General')}
                    className="md:col-span-2 rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 font-semibold text-slate-800"
                  >
                    <option value="General">{tr('Umum / SOP', 'General / SOP', '全般・SOP')}</option>
                    {FISHBONE_BRANCHES.map((b) => (
                      <option key={b.key} value={b.key}>{tx(b.shortTitle)}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newActionText}
                    onChange={(e) => setNewActionText(e.target.value)}
                    placeholder={tr('Tulis tindakan perbaikan konkret...', 'Write concrete improvement action...', '具体的な改善アクションを入力...')}
                    className="md:col-span-5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newActionPic}
                    onChange={(e) => setNewActionPic(e.target.value)}
                    placeholder={tr('PIC (mis: Lead / Purchasing)', 'PIC (e.g., Lead / Purchasing)', '担当者（例: リード・購買）')}
                    className="md:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                  <input
                    type="date"
                    value={newActionDue}
                    onChange={(e) => setNewActionDue(e.target.value)}
                    className="md:col-span-2 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono text-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={!newActionText.trim()}
                    className="md:col-span-1 min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold flex items-center justify-center gap-1"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="md:hidden">{tr('Tambah', 'Add', '追加')}</span>
                  </button>
                </form>
              )}

              {(savedScopeSummary.actionItems || []).length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">
                  {tr(
                    'Belum ada action plan yang ditambahkan untuk cakupan ini. Klik "+ Tambah dari Rekomendasi Pareto" atau input manual di atas.',
                    'No action plans added for this scope yet. Click "+ Add from Pareto Recommendations" or add one above.',
                    'この範囲の改善アクションはまだ登録されていません。「+ パレート推奨対策から追加」をクリックするか、上から手動入力してください。'
                  )}
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2.5 text-left font-bold">{tr('Cabang', 'Branch', '枝・要因')}</th>
                        <th className="p-2.5 text-left font-bold">{tr('Rencana Tindak Lanjut', 'Follow-Up Action Plan', '改善アクション計画')}</th>
                        <th className="p-2.5 text-left font-bold">{tr('PIC', 'PIC', '担当者')}</th>
                        <th className="p-2.5 text-center font-bold">{tr('Target', 'Target', '目標日')}</th>
                        <th className="p-2.5 text-center font-bold">{tr('Status', 'Status', 'ステータス')}</th>
                        {!isReadOnly && <th className="p-2.5 text-center font-bold">{tr('Aksi', 'Action', '操作')}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(savedScopeSummary.actionItems || []).map((act) => {
                        const isRowEditing = editingExecActionId === act.id && editingExecActionDraft;
                        return (
                          <tr key={act.id} className="hover:bg-slate-50/70">
                            <td className="p-2.5 align-top font-semibold text-slate-700 whitespace-nowrap">
                              {isRowEditing ? (
                                <select
                                  value={editingExecActionDraft.branch}
                                  onChange={(e) =>
                                    setEditingExecActionDraft({
                                      ...editingExecActionDraft,
                                      branch: e.target.value as DelayFishboneCategory | 'General'
                                    })
                                  }
                                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                >
                                  <option value="General">{tr('Umum', 'General', '全般')}</option>
                                  {FISHBONE_BRANCHES.map((b) => (
                                    <option key={b.key} value={b.key}>{tx(b.shortTitle)}</option>
                                  ))}
                                </select>
                              ) : act.branch === 'General' ? (
                                tr('Umum / SOP', 'General / SOP', '全般・SOP')
                              ) : (
                                tx(FISHBONE_BRANCH_MAP[act.branch]?.shortTitle || act.branch)
                              )}
                            </td>
                            <td className="p-2.5 align-top text-slate-900">
                              {isRowEditing ? (
                                <input
                                  type="text"
                                  value={editingExecActionDraft.action}
                                  onChange={(e) =>
                                    setEditingExecActionDraft({
                                      ...editingExecActionDraft,
                                      action: e.target.value
                                    })
                                  }
                                  className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                />
                              ) : (
                                act.action
                              )}
                            </td>
                            <td className="p-2.5 align-top text-slate-700 whitespace-nowrap">
                              {isRowEditing ? (
                                <input
                                  type="text"
                                  value={editingExecActionDraft.pic}
                                  onChange={(e) =>
                                    setEditingExecActionDraft({
                                      ...editingExecActionDraft,
                                      pic: e.target.value
                                    })
                                  }
                                  className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                />
                              ) : (
                                act.pic || '-'
                              )}
                            </td>
                            <td className="p-2.5 align-top text-center font-mono text-slate-600 whitespace-nowrap tabular-nums">
                              {isRowEditing ? (
                                <input
                                  type="date"
                                  value={editingExecActionDraft.dueDate}
                                  onChange={(e) =>
                                    setEditingExecActionDraft({
                                      ...editingExecActionDraft,
                                      dueDate: e.target.value
                                    })
                                  }
                                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                />
                              ) : (
                                act.dueDate || '-'
                              )}
                            </td>
                            <td className="p-2.5 align-top text-center whitespace-nowrap">
                              <button
                                type="button"
                                disabled={isReadOnly}
                                onClick={() => handleToggleExecutiveActionStatus(act.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                  act.status === 'closed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : act.status === 'in_progress'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                                title={tr('Klik untuk ganti status', 'Click to cycle status', 'クリックしてステータス切替')}
                              >
                                {actionStatusLabels[act.status]}
                              </button>
                            </td>
                            {!isReadOnly && (
                              <td className="p-2.5 align-top text-center whitespace-nowrap">
                                {isRowEditing ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={handleSaveEditedExecutiveAction}
                                      className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                                      title={tr('Simpan', 'Save', '保存')}
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingExecActionId(null);
                                        setEditingExecActionDraft(null);
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300"
                                      title={tr('Batal', 'Cancel', 'キャンセル')}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    {userRole === 'Manager' && onDelegateAction && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const branchVal = String(act.branch || '');
                                          const factor: FourM1ECategory =
                                            branchVal === 'Man'
                                              ? 'Man'
                                              : branchVal === 'Tools' || branchVal === 'Machine'
                                              ? 'Machine'
                                              : branchVal === 'Material'
                                              ? 'Material'
                                              : branchVal === 'Environment'
                                              ? 'Environment'
                                              : 'Method';
                                          onDelegateAction({
                                            title: `Action Plan Delay (${act.branch}): ${act.action.slice(0, 60)}`,
                                            factor,
                                            domain: 'Proses Kerja',
                                            priority: 'Tinggi',
                                            instruction: act.action,
                                            picHint: act.pic,
                                            dueDate: act.dueDate || undefined
                                          });
                                        }}
                                        className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                                        title={tr('Delegasikan ke 4M+1E', 'Delegate to 4M+1E', '4M+1Eへ委任')}
                                      >
                                        <UserCheck className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingExecActionId(act.id);
                                        setEditingExecActionDraft({ ...act });
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                                      title={tr('Edit', 'Edit', '編集')}
                                    >
                                      <PenSquare className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExecutiveAction(act.id)}
                                      className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                                      title={tr('Hapus', 'Delete', '削除')}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Itemized Delayed Projects Table with Inline Fishbone Tagging & Per-SPK Drilldown */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {tr('Daftar Detail Keterlambatan & Analisa Per SPK', 'Detailed Delay List & Per-SPK Analysis', '遅延詳細一覧・SPK別RCA')} ({visibleItems.length})
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Ubah kategori Fishbone/keterangan langsung atau klik "Analisa SPK" untuk 5-Why, kesimpulan, dan CAPA per SPK.',
                    'Change Fishbone category/notes directly or click "Analyze SPK" for per-SPK 5-Why, conclusion, and CAPA.',
                    '特性要因カテゴリや備考を直接変更するか、「SPK分析」をクリックして詳細な5-WhyとCAPAを開きます。'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('Cari SPK, PIC, keterangan...', 'Search SPK, PIC, notes...', 'SPK・担当者・備考で検索...')}
                    className="text-xs bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-2 w-48 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
                <select
                  value={delayTypeFilter}
                  onChange={(e) => setDelayTypeFilter(e.target.value as any)}
                  className="text-xs bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 focus:ring-2 focus:ring-slate-900 focus:outline-none font-semibold text-slate-700"
                >
                  <option value="all">{tr('Semua Jenis Telat', 'All Delay Types', '全遅延タイプ')}</option>
                  <option value="overdue">{tr('Overdue Aktif', 'Active Overdue', '現在期限超過')}</option>
                  <option value="late">{tr('Selesai Terlambat', 'Completed Late', '遅延完了')}</option>
                  <option value="missing_reason">{tr('Belum Ada Keterangan', 'Missing Explanation', '理由未記入')}</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-3 text-left font-bold">{tr('SPK & Bulan', 'SPK & Month', 'SPK・月')}</th>
                    <th className="p-3 text-left font-bold">{tr('Project & Customer', 'Project & Customer', '案件・顧客')}</th>
                    <th className="p-3 text-left font-bold">{tr('PIC', 'PIC', '担当者')}</th>
                    <th className="p-3 text-center font-bold">{tr('Jenis & Durasi', 'Type & Duration', '種別・遅延日数')}</th>
                    <th className="p-3 text-left font-bold">{tr('Kategori Fishbone (6M)', 'Fishbone Category (6M)', '特性要因カテゴリ (6M)')}</th>
                    <th className="p-3 text-left font-bold">{tr('Keterangan & Status RCA', 'Notes & RCA Status', '備考・RCAステータス')}</th>
                    <th className="p-3 text-center font-bold">{tr('Aksi', 'Action', '操作')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        {tr('Tidak ada data keterlambatan yang sesuai filter.', 'No delay records match the selected filters.', 'フィルター条件に一致する遅延データがありません。')}
                      </td>
                    </tr>
                  ) : (
                    visibleItems.map((item) => {
                      const isEditingNote = editingNoteSpk === item.project.SPK;
                      const activeCatValue = item.project.delayCategory || '';
                      const hasSpkRca = hasCustomSpkRca(item.project);
                      const spkActionStatus = item.project.delayRca?.actionStatus;

                      return (
                        <tr key={item.project.SPK} className="hover:bg-slate-50/70">
                          <td className="p-3 align-top whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenPerSpk(item.project.SPK)}
                              className="font-mono font-bold text-blue-700 hover:underline block text-left"
                            >
                              {item.project.SPK}
                            </button>
                            <span className="text-[11px] text-slate-500">{formatMonth(item.project.Bulan)}</span>
                          </td>
                          <td className="p-3 align-top max-w-[220px]">
                            <p className="font-bold text-slate-900 truncate" title={item.project['Nama Project']}>
                              {item.project['Nama Project']}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{item.project.Customer}</p>
                          </td>
                          <td className="p-3 align-top whitespace-nowrap font-medium text-slate-700">
                            {item.project.PIC}
                          </td>
                          <td className="p-3 align-top text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                                item.delayType === 'overdue'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {item.delayType === 'overdue' ? (
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                              ) : (
                                <Clock3 className="w-3 h-3 shrink-0" />
                              )}
                              <span>
                                {item.delayType === 'overdue' ? tr('Overdue', 'Overdue', '超過') : tr('Telat', 'Late', '遅延')} {item.delayDays}{tr('h', 'd', '日')}
                              </span>
                            </span>
                            <span className="block text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                              {tr('Target:', 'Target:', '目標:')} {item.targetDate}
                            </span>
                          </td>
                          <td className="p-3 align-top min-w-[190px]">
                            {!isReadOnly && onUpdateDelayCause ? (
                              <select
                                value={activeCatValue}
                                onChange={(e) =>
                                  onUpdateDelayCause(
                                    item.project.SPK,
                                    e.target.value as DelayFishboneCategory | ''
                                  )
                                }
                                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-semibold text-slate-800 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                              >
                                <option value="">
                                  {tr('Otomatis', 'Auto', '自動')} ({item.classification === 'Unclassified' ? tr('Belum Terklasifikasi', 'Unclassified', '未分類') : tx(FISHBONE_BRANCH_MAP[item.classification].shortTitle)})
                                </option>
                                {FISHBONE_BRANCHES.map((b) => (
                                  <option key={b.key} value={b.key}>
                                    {tx(b.title)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-semibold text-slate-800">
                                {item.classification === 'Unclassified'
                                  ? tr('Belum Dikategorikan', 'Uncategorized', '未分類')
                                  : tx(FISHBONE_BRANCH_MAP[item.classification].title)}
                              </span>
                            )}
                            <span className="block text-[10px] text-slate-500 mt-0.5">
                              {tx(item.matchedReasonHint)}
                              {(item.project.delayRca?.secondaryCategories?.length || 0) > 0 && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span>
                                    +{item.project.delayRca!.secondaryCategories!.length} {tr('faktor', 'factors', '要因')}
                                  </span>
                                </>
                              )}
                            </span>
                          </td>
                          <td className="p-3 align-top max-w-[290px]">
                            {isEditingNote ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingNoteText}
                                  onChange={(e) => setEditingNoteText(e.target.value)}
                                  placeholder={tr('Tulis alasan keterlambatan...', 'Write delay reason...', '遅延理由を入力...')}
                                  className="flex-1 text-xs bg-white border border-slate-400 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-slate-900"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && onUpdateDelayCause) {
                                      onUpdateDelayCause(
                                        item.project.SPK,
                                        activeCatValue,
                                        editingNoteText.trim()
                                      );
                                      setEditingNoteSpk(null);
                                    } else if (e.key === 'Escape') {
                                      setEditingNoteSpk(null);
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onUpdateDelayCause) {
                                      onUpdateDelayCause(
                                        item.project.SPK,
                                        activeCatValue,
                                        editingNoteText.trim()
                                      );
                                    }
                                    setEditingNoteSpk(null);
                                  }}
                                  className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                                  title={tr('Simpan keterangan', 'Save note', '備考を保存')}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteSpk(null)}
                                  className="p-1.5 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300"
                                  title={tr('Batal', 'Cancel', 'キャンセル')}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <p className={`break-words ${item.explanationText ? 'text-slate-800' : 'text-slate-400 italic'}`}>
                                  {item.explanationText || tr('Belum ada keterangan penyebab', 'No cause explanation yet', '遅延理由の説明なし')}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  {!isReadOnly && onUpdateDelayCause && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingNoteSpk(item.project.SPK);
                                        setEditingNoteText(item.project.keterangan || '');
                                      }}
                                      className="font-semibold text-blue-700 hover:underline"
                                    >
                                      {item.project.keterangan ? tr('Ubah keterangan', 'Edit note', '備考を編集') : tr('+ Isi keterangan', '+ Add note', '+ 備考を追加')}
                                    </button>
                                  )}
                                  {!isReadOnly && onUpdateDelayCause ? (
                                    <select
                                      aria-label={`Status RCA ${item.project.SPK}`}
                                      value={spkActionStatus || 'open'}
                                      onChange={(e) => {
                                        const nextStatus = e.target.value as DelayRcaActionStatus;
                                        const mergedRca = {
                                          ...normalizeDelaySpkRca(item.project.delayRca),
                                          actionStatus: nextStatus
                                        };
                                        onUpdateDelayCause(
                                          item.project.SPK,
                                          activeCatValue,
                                          item.project.keterangan || '',
                                          mergedRca
                                        );
                                      }}
                                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold focus:outline-none cursor-pointer ${
                                        spkActionStatus === 'closed'
                                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                          : spkActionStatus === 'in_progress'
                                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                                          : 'bg-slate-50 border-slate-200 text-slate-700'
                                      }`}
                                      title={tr('Ubah status tindak lanjut RCA SPK ini', 'Change RCA action status for this SPK', 'このSPKのRCA対応状況を変更')}
                                    >
                                      <option value="open">RCA: {actionStatusLabels.open}</option>
                                      <option value="in_progress">RCA: {actionStatusLabels.in_progress}</option>
                                      <option value="closed">RCA: {actionStatusLabels.closed}</option>
                                    </select>
                                  ) : (
                                    hasSpkRca && (
                                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                                        <span>
                                          RCA: {actionStatusLabels[spkActionStatus || 'open']}
                                        </span>
                                      </span>
                                    )
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="p-3 align-top text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenPerSpk(item.project.SPK)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition whitespace-nowrap"
                                title={tr('Buka Analisa Fishbone & 5-Why Per SPK', 'Open Per-SPK Fishbone & 5-Why Analysis', 'SPK別の特性要因図・5-Why分析を開く')}
                              >
                                {tr('Analisa SPK', 'Analyze SPK', 'SPK分析')}
                              </button>
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => onEditProject(item.project)}
                                  className="p-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white transition"
                                  title={tr('Buka Form Edit Proyek', 'Open Edit Project Form', '案件編集フォームを開く')}
                                >
                                  <PenSquare className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
