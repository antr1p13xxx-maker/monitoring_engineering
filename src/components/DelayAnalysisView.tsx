import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DelayBranchOverride,
  DelayExecutiveActionItem,
  DelayExecutiveSummary,
  DelayFishboneCategory,
  DelayRcaActionStatus,
  DelaySpkRca,
  EngineeringProject,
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
}

const ACTION_STATUS_LABELS: Record<DelayRcaActionStatus, string> = {
  open: 'Open',
  in_progress: 'Proses',
  closed: 'Selesai'
};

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
  rolePermissions = ALL_PERMISSIONS_ENABLED
}) => {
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
      ? activePeriodLabel
      : selectedMonth === 'ALL' && selectedYear === 'ALL'
      ? 'Semua Periode'
      : [
          selectedMonth !== 'ALL' ? `Bulan ${selectedMonth}` : 'Semua Bulan',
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
    savedScopeSummary.fishboneProblemLabel?.trim() || 'Keterlambatan Drawing / Design';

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
        labels: paretoBuckets.map((b) => b.label),
        datasets: [
          {
            type: 'line',
            label: 'Kumulatif (%)',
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
            label: 'Jumlah Kasus (SPK)',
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
                return `Total Telat: ${bucket.totalDelayDays} hari · Rata-rata: ${bucket.avgDelayDays} hr/SPK`;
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
              text: 'Jumlah SPK',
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
              text: 'Kumulatif (%)',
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
  }, [paretoBuckets, viewMode]);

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
    setProblemLabelDraft('Keterlambatan Drawing / Design');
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
            ACTION_STATUS_LABELS[a.status]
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
          ['PIC & Target Selesai CAPA', `${spkRcaDraft.actionPic || p.PIC || '-'} | Target: ${spkRcaDraft.actionDueDate || '-'} | Status: ${ACTION_STATUS_LABELS[spkRcaDraft.actionStatus || 'open']}`]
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
              Analisa Akar Masalah Keterlambatan (Fishbone 6M + Environment, Pareto &amp; RCA Per SPK)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mengelompokkan SPK terlambat, merangkum kesimpulan &amp; action plan, serta menyediakan analisa 5-Why detail per SPK.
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
              Analisa Keseluruhan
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
              Analisa Per SPK ({analyzedDelays.length})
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
                Semua Periode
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
                Filter Aktif ({activePeriodLabel})
              </button>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1.5 rounded-xl border border-slate-200">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                aria-label="Filter Bulan Analisa Keterlambatan"
                value={scopeMode === 'period' ? 'ALL' : selectedMonth}
                onChange={(e) => {
                  setScopeMode('all');
                  setSelectedMonth(e.target.value);
                }}
                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="ALL">Semua Bulan</option>
                {availableMonths.map((monthName) => {
                  const cnt = monthDelayCounts[monthName] || 0;
                  return (
                    <option key={monthName} value={monthName}>
                      {monthName}
                      {cnt > 0 ? ` (${cnt} SPK)` : ''}
                    </option>
                  );
                })}
              </select>

              {availableYears.length > 1 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <select
                    aria-label="Filter Tahun Analisa Keterlambatan"
                    value={scopeMode === 'period' ? 'ALL' : selectedYear}
                    onChange={(e) => {
                      setScopeMode('all');
                      setSelectedYear(e.target.value);
                    }}
                    className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer tabular-nums"
                  >
                    <option value="ALL">Semua Tahun</option>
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
              <span>{viewMode === 'perSpk' ? 'Cetak RCA SPK Ini (PDF)' : 'Cetak Laporan RCA (PDF)'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Metric Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Total Kasus Terlambat</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {summaryMetrics.total}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            <span className="text-rose-700 font-semibold">{summaryMetrics.overdueCount} Overdue</span>
            <span aria-hidden="true"> · </span>
            <span className="text-amber-700 font-semibold">{summaryMetrics.lateCount} Selesai Telat</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Rata-Rata Keterlambatan</p>
          <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
            {summaryMetrics.avgDays} hr
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            Maksimal: <strong className="text-slate-800">{summaryMetrics.maxDays} hari</strong>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Penyebab Terbanyak (Pareto #1)</p>
          <p className="text-sm sm:text-base font-extrabold text-slate-900 mt-1.5 truncate">
            {summaryMetrics.topCause ? summaryMetrics.topCause.label : '-'}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            {summaryMetrics.topCause
              ? `${summaryMetrics.topCause.count} SPK (${summaryMetrics.topCause.percent}%)`
              : 'Belum ada data keterlambatan'}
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
          <p className="text-xs font-semibold text-slate-500">Keterangan &amp; RCA SPK</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {summaryMetrics.explainedCount} / {summaryMetrics.total}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            <span className="text-emerald-700 font-semibold">{summaryMetrics.rcaCompletedCount} dianalisa 5-Why</span>
            {summaryMetrics.missingReasonCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-amber-700 font-semibold">{summaryMetrics.missingReasonCount} kosong</span>
              </>
            )}
          </p>
        </button>
      </div>

      {analyzedDelays.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Check className="w-8 h-8 text-emerald-600 mx-auto" />
          <h3 className="text-sm font-extrabold text-slate-900">
            Tidak Ada Keterlambatan pada Cakupan Ini
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Semua proyek pada cakupan {scopeLabel} masih on-track atau selesai tepat waktu sebelum Target Design.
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
              Tampilkan Semua Bulan &amp; Periode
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
                <span>Keseluruhan</span>
              </button>

              <select
                value={activeSpkItem.project.SPK}
                onChange={(e) => setSelectedSpk(e.target.value)}
                className="flex-1 min-w-[240px] max-w-xl text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
              >
                {analyzedDelays.map((entry) => (
                  <option key={entry.project.SPK} value={entry.project.SPK}>
                    {entry.project.SPK} · {entry.project['Nama Project']} ({entry.delayType === 'overdue' ? 'Overdue' : 'Telat'} {entry.delayDays}h)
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
                  title="SPK sebelumnya"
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
                  title="SPK berikutnya"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isReadOnly && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleRegenerateSpkDraft}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Isi Draft Otomatis</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEditProject(activeSpkItem.project)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <PenSquare className="w-3.5 h-3.5 text-amber-600" />
                  <span>Edit Form Proyek</span>
                </button>
                <button
                  type="button"
                  onClick={handleSavePerSpkRca}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{spkDraftDirty ? 'Simpan Analisa SPK*' : 'Simpan Analisa SPK'}</span>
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
                  <span>{activeSpkItem.project.Bulan}</span>
                  <span aria-hidden="true">·</span>
                  <span>Customer: <strong className="text-slate-800">{activeSpkItem.project.Customer}</strong></span>
                  <span aria-hidden="true">·</span>
                  <span>PIC: <strong className="text-slate-800">{activeSpkItem.project.PIC}</strong></span>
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
                  {activeSpkItem.delayType === 'overdue' ? 'Overdue Aktif' : 'Selesai Terlambat'}: {activeSpkItem.delayDays} hari
                </div>
                <div className="text-slate-600">
                  Target: <strong className="font-mono text-slate-900">{activeSpkItem.targetDate}</strong>
                  <span aria-hidden="true"> · </span>
                  Aktual: <strong className="font-mono text-slate-900">{activeSpkItem.actualOrRefDate}</strong>
                </div>
              </div>
            </div>

            {/* Bottleneck KPI Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">Progres Checklist Wajib</span>
                <span className="text-sm font-extrabold text-slate-900 mt-1 block tabular-nums">
                  {activeSpkBottleneck.completedRequired} / {activeSpkBottleneck.totalRequired} item
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">Tahap Tertahan Pertama</span>
                <span className="text-sm font-extrabold text-amber-800 mt-1 block truncate">
                  {activeSpkBottleneck.stalledStage || 'Semua checklist wajib selesai'}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">Transisi Terlama</span>
                <span className="text-sm font-extrabold text-slate-900 mt-1 block truncate tabular-nums">
                  {activeSpkBottleneck.longestGapLabel
                    ? `${activeSpkBottleneck.longestGapLabel} (${activeSpkBottleneck.longestGapDays}h)`
                    : 'Belum tercatat'}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-slate-500 font-semibold block">Catatan Pending Terbuka</span>
                <span className="text-sm font-extrabold text-rose-700 mt-1 block tabular-nums">
                  {activeSpkBottleneck.openPendingCount} item pending
                </span>
              </div>
            </div>

            {/* Chronological Stage Timeline */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">
                Jejak Progres Tahapan &amp; Titik Hambat SPK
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
                      <p className="font-bold truncate text-[11px]" title={stage.label}>
                        {stage.label}
                      </p>
                      <p className="font-mono text-[11px] mt-1 tabular-nums">
                        {stage.dateStr || 'Belum selesai'}
                      </p>
                      <p className="text-[10px] mt-0.5 tabular-nums opacity-80">
                        {stage.gapDaysFromPrev !== null
                          ? `+${stage.gapDaysFromPrev} hr dari tahap sblm`
                          : stage.isDone
                          ? 'Titik awal'
                          : isFirstStalled
                          ? 'Tertahan di tahap ini'
                          : 'Menunggu'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {activeSpkOpenNotes.length > 0 && (
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 text-xs space-y-1">
                <p className="font-bold text-amber-950">
                  Catatan Pending Terbuka Terkait SPK Ini ({activeSpkOpenNotes.length}):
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
                  Peta Fishbone SPK {activeSpkItem.project.SPK}
                </h3>
                <p className="text-xs text-slate-500">
                  Pilih 1 penyebab utama dan tandai faktor pendukung lain bila keterlambatan terjadi karena kombinasi beberapa kendala.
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
                  Reset Penyebab Utama ke Otomatis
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
                          {branch.sixMLabel}
                        </span>
                        {isPrimary && (
                          <span className="text-[10px] font-bold text-emerald-300">
                            Penyebab Utama
                          </span>
                        )}
                        {!isPrimary && isSecondary && (
                          <span className="text-[10px] font-bold text-amber-800">
                            Faktor Pendukung
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs sm:text-sm font-extrabold mt-0.5">{branch.title}</h4>
                      <p className={`text-[11px] mt-1 leading-relaxed ${isPrimary ? 'text-slate-300' : 'text-slate-500'}`}>
                        {branch.description}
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
                          {isPrimary ? 'Utama Terpilih' : 'Jadikan Utama'}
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
                            {isSecondary ? 'Pendukung ✓' : '+ Pendukung'}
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
                    Analisa 5-Why, Kesimpulan &amp; Rencana Perbaikan (CAPA) — {activeSpkItem.project.SPK}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Semua kolom di bawah dapat diedit sesuai kondisi riil di lapangan, lalu disimpan langsung ke database SPK.
                  </p>
                </div>
              </div>
              {activeSpkItem.project.delayRca?.updatedAt && (
                <span className="text-[11px] text-slate-500 font-mono">
                  Diperbarui: {activeSpkItem.project.delayRca.updatedBy || '-'} · {activeSpkItem.project.delayRca.updatedAt}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {/* Left Column: Keterangan + 5-Why Chain + Root Cause */}
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Keterangan / Kronologi Proyek (Sinkron dengan Tabel Monitoring)
                  </label>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={spkKeteranganDraft}
                    onChange={(e) => {
                      setSpkKeteranganDraft(e.target.value);
                      setSpkDraftDirty(true);
                    }}
                    placeholder="Contoh: Menunggu konfirmasi ukuran jig dari kastamer / ada komponen linear guide indent..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Why 1 — Gejala &amp; Tahap yang Tertahan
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
                    Why 2 — Penyebab Lanjutan (Teknis / Eksternal)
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
                    Why 3 — Faktor Sistemik / Pendukung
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
                      Why 4 — Pendalaman Proses (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      disabled={isReadOnly}
                      value={spkRcaDraft.why4 || ''}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({ ...prev, why4: e.target.value }));
                        setSpkDraftDirty(true);
                      }}
                      placeholder="Mengapa sistem/proses belum mencegah hal di Why 3?"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">
                      Why 5 — Pendalaman Akar (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      disabled={isReadOnly}
                      value={spkRcaDraft.why5 || ''}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({ ...prev, why5: e.target.value }));
                        setSpkDraftDirty(true);
                      }}
                      placeholder="Temuan terdalam sebelum Root Cause..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-amber-900 mb-1">
                    Akar Masalah Utama (Root Cause)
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
                    Kesimpulan Analisa SPK Ini
                  </label>
                  <textarea
                    rows={3}
                    disabled={isReadOnly}
                    value={spkRcaDraft.conclusion || ''}
                    onChange={(e) => {
                      setSpkRcaDraft((prev) => ({ ...prev, conclusion: e.target.value }));
                      setSpkDraftDirty(true);
                    }}
                    placeholder="Ringkasan kesimpulan penyebab dan keputusan untuk SPK ini..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block font-bold text-emerald-900 mb-1">
                    Tindakan Koreksi Cepat (Containment — Agar SPK Ini Segera Tuntas)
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
                    Tindakan Pencegahan (Preventive — Agar Tidak Terulang di SPK Berikutnya)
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
                    <label className="block font-bold text-slate-700 mb-1">PIC Tindak Lanjut</label>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={spkRcaDraft.actionPic || ''}
                      onChange={(e) => {
                        setSpkRcaDraft((prev) => ({ ...prev, actionPic: e.target.value }));
                        setSpkDraftDirty(true);
                      }}
                      placeholder={activeSpkItem.project.PIC || 'Nama PIC'}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Target Selesai CAPA</label>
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
                    <label className="block font-bold text-slate-700 mb-1">Status Tindak Lanjut</label>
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
                      <option value="open">Open (Belum Dijalankan)</option>
                      <option value="in_progress">Dalam Proses</option>
                      <option value="closed">Selesai / Closed</option>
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
                      <span>Simpan Analisa, Kesimpulan &amp; CAPA SPK</span>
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
                  Diagram Fishbone (Ishikawa 6M + Environment)
                </h3>
                <p className="text-xs text-slate-500">
                  Klik salah satu tulang penyebab untuk memfilter daftar SPK dan melihat/mengedit analisis 5-Why di bawah.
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
                    <span>{isEditingProblemLabel ? 'Tutup Editor Judul' : 'Edit Judul Masalah'}</span>
                  </button>
                )}
                {selectedBranch !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setSelectedBranch('ALL')}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
                  >
                    Tampilkan Semua Cabang
                  </button>
                )}
              </div>
            </div>

            {isEditingProblemLabel && !isReadOnly && onSaveDelaySummary && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
                <span className="font-bold text-slate-700 shrink-0">
                  Judul Masalah Utama (Kepala Ikan):
                </span>
                <input
                  type="text"
                  value={problemLabelDraft}
                  onChange={(e) => setProblemLabelDraft(e.target.value)}
                  placeholder="Keterlambatan Drawing / Design"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-900 font-semibold focus:ring-2 focus:ring-slate-900 focus:outline-none"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  {savedScopeSummary.fishboneProblemLabel?.trim() && (
                    <button
                      type="button"
                      onClick={handleResetProblemLabel}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold"
                    >
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveProblemLabel}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan</span>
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
                      Ada <strong className="tabular-nums text-slate-900">{unclassifiedItems.length}</strong> proyek terlambat yang belum masuk kategori spesifik karena keterangan kosong/umum.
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
                      ? 'Tampilkan Semua'
                      : `Tinjau & Tag (${unclassifiedItems.length})`}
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
                      Diagram Pareto Penyebab Keterlambatan (80/20)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Urutan penyebab terbanyak hingga persentase kumulatif untuk prioritas perbaikan.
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
                      <th className="py-1.5 pr-2 font-semibold">Kategori</th>
                      <th className="py-1.5 px-2 text-right font-semibold">Kasus</th>
                      <th className="py-1.5 px-2 text-right font-semibold">Total Telat</th>
                      <th className="py-1.5 px-2 text-right font-semibold">Porsi</th>
                      <th className="py-1.5 pl-2 text-right font-semibold">Kumulatif</th>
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
                        <td className="py-1.5 pr-2 text-slate-800">{b.label}</td>
                        <td className="py-1.5 px-2 text-right tabular-nums text-slate-900 font-semibold">
                          {b.count}
                        </td>
                        <td className="py-1.5 px-2 text-right tabular-nums text-slate-600">
                          {b.totalDelayDays} hr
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
                        Analisa 5-Why &amp; Rencana Perbaikan Cabang
                      </h3>
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span>
                          Fokus: <strong className="text-slate-800">{effectiveActiveFiveWhy.title}</strong> ({activeFiveWhyItems.length} kasus)
                        </span>
                        {effectiveActiveFiveWhy.isCustomized && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Diedit manual
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      aria-label="Pilih cabang 5-Why untuk dilihat atau diedit"
                      value={activeFiveWhyBranch.key}
                      onChange={(e) => setSelectedBranch(e.target.value as DelayFishboneCategory)}
                      className="text-[11px] font-bold bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      {FISHBONE_BRANCHES.map((b) => (
                        <option key={b.key} value={b.key}>
                          {savedScopeSummary.branchOverrides?.[b.key]?.title?.trim() || b.shortTitle}
                        </option>
                      ))}
                    </select>

                    {!isReadOnly && onSaveDelaySummary && (
                      <>
                        {effectiveActiveFiveWhy.isCustomized && (
                          <button
                            type="button"
                            onClick={handleResetBranchFiveWhy}
                            title="Kembalikan analisa cabang ini ke template standar"
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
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
                          <span>{isEditingBranchFiveWhy ? 'Tutup' : 'Edit Cabang'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isEditingBranchFiveWhy && !isReadOnly && onSaveDelaySummary ? (
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Nama / Fokus Cabang Fishbone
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
                        1. Gejala &amp; Dampak (Why 1)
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
                        2. Penyebab Lanjutan (Why 2)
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
                          3. Pendalaman (Why 3 — Opsional)
                        </label>
                        <textarea
                          rows={2}
                          value={branchDraft.why3}
                          onChange={(e) => setBranchDraft((p) => ({ ...p, why3: e.target.value }))}
                          placeholder="Tambahkan Why 3 jika perlu..."
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">
                          4. Pendalaman (Why 4 — Opsional)
                        </label>
                        <textarea
                          rows={2}
                          value={branchDraft.why4}
                          onChange={(e) => setBranchDraft((p) => ({ ...p, why4: e.target.value }))}
                          placeholder="Tambahkan Why 4 jika perlu..."
                          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        5. Faktor Terdalam (Why 5 — Opsional)
                      </label>
                      <textarea
                        rows={2}
                        value={branchDraft.why5}
                        onChange={(e) => setBranchDraft((p) => ({ ...p, why5: e.target.value }))}
                        placeholder="Pendalaman ke-5 sebelum kesimpulan Root Cause..."
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-amber-900 mb-1">
                        Akar Masalah Utama (Root Cause)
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
                        Tindakan Koreksi &amp; Pencegahan (CAPA)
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
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveBranchFiveWhy}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Simpan Cabang</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-bold text-slate-900 block mb-0.5">1. Gejala &amp; Dampak (Why 1)</span>
                      <p className="text-slate-700 leading-relaxed">{effectiveActiveFiveWhy.why1}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-bold text-slate-900 block mb-0.5">2. Penyebab Lanjutan (Why 2)</span>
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
                      <span className="font-bold text-amber-950 block mb-0.5">Akar Masalah (Root Cause)</span>
                      <p className="text-amber-900 leading-relaxed">{effectiveActiveFiveWhy.rootCause}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                      <div>
                        <span className="font-bold text-emerald-950 block mb-0.5">Tindakan Koreksi &amp; Pencegahan (CAPA)</span>
                        <p className="text-emerald-900 leading-relaxed">{effectiveActiveFiveWhy.correctiveAction}</p>
                      </div>
                      {!isReadOnly && onSaveDelaySummary && (
                        <button
                          type="button"
                          onClick={handleAddBranchCapaToActionPlan}
                          className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 underline flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Masukkan CAPA ke Action Plan Departemen</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {activeFiveWhyItems.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                  <p className="font-bold text-slate-700">
                    SPK di Cabang Ini (Klik untuk buka Analisa Per SPK):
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
                    Kesimpulan Analisa &amp; Langkah Tindak Lanjut ({scopeLabel})
                  </h3>
                  <p className="text-xs text-slate-500">
                    {effectiveHeadline}
                    {(savedScopeSummary.customConclusion?.trim() || savedScopeSummary.customHeadline?.trim()) && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-slate-700 font-semibold">Kesimpulan sudah disesuaikan manual</span>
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
                      <span>Reset Otomatis</span>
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
                    <span>{isEditingConclusion ? 'Tutup Editor' : 'Edit Kesimpulan & Keputusan'}</span>
                  </button>
                </div>
              )}
            </div>

            {isEditingConclusion ? (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Judul / Sorotan Utama Kesimpulan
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
                    Narasi Kesimpulan &amp; Prioritas Perbaikan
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
                    Keputusan Rapat / Arahan Manager &amp; Supervisor (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={decisionDraft}
                    onChange={(e) => setDecisionDraft(e.target.value)}
                    placeholder="Contoh: Setiap SPK > 10 drawing wajib review konsep H+2 dan konfirmasi vendor part standar di minggu pertama..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingConclusion(false)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveExecutiveConclusion}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Simpan Kesimpulan</span>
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
                        Keputusan Rapat &amp; Fokus Eksekusi
                      </span>
                      <p className={`leading-relaxed ${savedScopeSummary.followUpDecision?.trim() ? 'text-amber-900' : 'text-amber-800/75 italic'}`}>
                        {savedScopeSummary.followUpDecision?.trim() ||
                          'Belum ada catatan keputusan rapat. Klik "Edit Kesimpulan & Keputusan" untuk menambahkan arahan resmi.'}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-amber-200/70 text-[11px] text-amber-900 tabular-nums">
                      Progress RCA Per SPK: <strong>{summaryMetrics.rcaCompletedCount}/{summaryMetrics.total}</strong> dianalisa ·{' '}
                      <strong>{summaryMetrics.rcaClosedCount}</strong> tindak lanjut selesai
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
                    Daftar Action Plan Perbaikan Departemen ({(savedScopeSummary.actionItems || []).length})
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Catat langkah perbaikan lintas SPK beserta PIC, target tanggal, dan status penyelesaiannya.
                  </p>
                </div>
                {!isReadOnly && onSaveDelaySummary && paretoBuckets.some((b) => b.key !== 'Unclassified') && (
                  <button
                    type="button"
                    onClick={handleImportParetoActions}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>+ Tambah dari Rekomendasi Pareto</span>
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
                    <option value="General">Umum / SOP</option>
                    {FISHBONE_BRANCHES.map((b) => (
                      <option key={b.key} value={b.key}>{b.shortTitle}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newActionText}
                    onChange={(e) => setNewActionText(e.target.value)}
                    placeholder="Tulis tindakan perbaikan konkret..."
                    className="md:col-span-5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newActionPic}
                    onChange={(e) => setNewActionPic(e.target.value)}
                    placeholder="PIC (mis: Lead / Purchasing)"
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
                    <span className="md:hidden">Tambah</span>
                  </button>
                </form>
              )}

              {(savedScopeSummary.actionItems || []).length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">
                  Belum ada action plan yang ditambahkan untuk cakupan ini. Klik &quot;+ Tambah dari Rekomendasi Pareto&quot; atau input manual di atas.
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="p-2.5 text-left font-bold">Cabang</th>
                        <th className="p-2.5 text-left font-bold">Rencana Tindak Lanjut</th>
                        <th className="p-2.5 text-left font-bold">PIC</th>
                        <th className="p-2.5 text-center font-bold">Target</th>
                        <th className="p-2.5 text-center font-bold">Status</th>
                        {!isReadOnly && <th className="p-2.5 text-center font-bold">Aksi</th>}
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
                                  <option value="General">Umum</option>
                                  {FISHBONE_BRANCHES.map((b) => (
                                    <option key={b.key} value={b.key}>{b.shortTitle}</option>
                                  ))}
                                </select>
                              ) : act.branch === 'General' ? (
                                'Umum / SOP'
                              ) : (
                                FISHBONE_BRANCH_MAP[act.branch]?.shortTitle || act.branch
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
                                title="Klik untuk ganti status"
                              >
                                {ACTION_STATUS_LABELS[act.status]}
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
                                      title="Simpan"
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
                                      title="Batal"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingExecActionId(act.id);
                                        setEditingExecActionDraft({ ...act });
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                                      title="Edit"
                                    >
                                      <PenSquare className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExecutiveAction(act.id)}
                                      className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                                      title="Hapus"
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
                  Daftar Detail Keterlambatan &amp; Analisa Per SPK ({visibleItems.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Ubah kategori Fishbone/keterangan langsung atau klik &quot;Analisa SPK&quot; untuk 5-Why, kesimpulan, dan CAPA per SPK.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari SPK, PIC, keterangan..."
                    className="text-xs bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-2 w-48 focus:ring-2 focus:ring-slate-900 focus:outline-none"
                  />
                </div>
                <select
                  value={delayTypeFilter}
                  onChange={(e) => setDelayTypeFilter(e.target.value as any)}
                  className="text-xs bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 focus:ring-2 focus:ring-slate-900 focus:outline-none font-semibold text-slate-700"
                >
                  <option value="all">Semua Jenis Telat</option>
                  <option value="overdue">Overdue Aktif</option>
                  <option value="late">Selesai Terlambat</option>
                  <option value="missing_reason">Belum Ada Keterangan</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-3 text-left font-bold">SPK &amp; Bulan</th>
                    <th className="p-3 text-left font-bold">Project &amp; Customer</th>
                    <th className="p-3 text-left font-bold">PIC</th>
                    <th className="p-3 text-center font-bold">Jenis &amp; Durasi</th>
                    <th className="p-3 text-left font-bold">Kategori Fishbone (6M)</th>
                    <th className="p-3 text-left font-bold">Keterangan &amp; Status RCA</th>
                    <th className="p-3 text-center font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        Tidak ada data keterlambatan yang sesuai filter.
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
                            <span className="text-[11px] text-slate-500">{item.project.Bulan}</span>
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
                                {item.delayType === 'overdue' ? 'Overdue' : 'Telat'} {item.delayDays}h
                              </span>
                            </span>
                            <span className="block text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                              Target: {item.targetDate}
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
                                  Otomatis ({item.classification === 'Unclassified' ? 'Belum Terklasifikasi' : FISHBONE_BRANCH_MAP[item.classification].shortTitle})
                                </option>
                                {FISHBONE_BRANCHES.map((b) => (
                                  <option key={b.key} value={b.key}>
                                    {b.title}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-semibold text-slate-800">
                                {item.classification === 'Unclassified'
                                  ? 'Belum Dikategorikan'
                                  : FISHBONE_BRANCH_MAP[item.classification].title}
                              </span>
                            )}
                            <span className="block text-[10px] text-slate-500 mt-0.5">
                              {item.matchedReasonHint}
                              {(item.project.delayRca?.secondaryCategories?.length || 0) > 0 && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span>
                                    +{item.project.delayRca!.secondaryCategories!.length} faktor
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
                                  placeholder="Tulis alasan keterlambatan..."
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
                                  title="Simpan keterangan"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteSpk(null)}
                                  className="p-1.5 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300"
                                  title="Batal"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <p className={`break-words ${item.explanationText ? 'text-slate-800' : 'text-slate-400 italic'}`}>
                                  {item.explanationText || 'Belum ada keterangan penyebab'}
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
                                      {item.project.keterangan ? 'Ubah keterangan' : '+ Isi keterangan'}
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
                                      title="Ubah status tindak lanjut RCA SPK ini"
                                    >
                                      <option value="open">RCA: Open</option>
                                      <option value="in_progress">RCA: Proses</option>
                                      <option value="closed">RCA: Selesai</option>
                                    </select>
                                  ) : (
                                    hasSpkRca && (
                                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                                        <span>
                                          RCA: {ACTION_STATUS_LABELS[spkActionStatus || 'open']}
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
                                title="Buka Analisa Fishbone & 5-Why Per SPK"
                              >
                                Analisa SPK
                              </button>
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => onEditProject(item.project)}
                                  className="p-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white transition"
                                  title="Buka Form Edit Proyek"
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
