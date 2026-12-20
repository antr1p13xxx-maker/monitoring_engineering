import {
  Analysis4M1EWorkspace,
  DelayExecutiveSummary,
  DelayFishboneCategory,
  Delegation4M1EWorkspace,
  DesignFeedbackItem,
  DfmaWorkspace,
  EngineeringProject,
  ExecutiveAnalyticsWorkspace,
  FmeaWorkspace,
  KPIItem,
  MeetingBriefActionItem,
  MeetingBriefProblemItem,
  MeetingBriefRecord,
  MeetingBriefSectionKey,
  MeetingBriefWorkspace,
  ReviewCostItem,
  ReviewErrorItem,
  SerahTerimaStandartPartItem,
  StaffAccount,
  StaffDailyFocusWorkspace
} from '../types/engineering';
import {
  FULL_MONTH_NAMES,
  MONTH_NAMES,
  getCurrentIndonesianMonthName,
  getCurrentYearString,
  getProjectChecklistProgress
} from '../data/initialData';
import { classifyDelayedProject } from './delayAnalysis';
import { calculateProjectMilestoneOverdue } from './milestoneOverdue';
import { getOpenPendingNotes } from './pendingNotes';

export interface MeetingBriefSectionDef {
  key: MeetingBriefSectionKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const MEETING_BRIEF_SECTION_DEFS: MeetingBriefSectionDef[] = [
  {
    key: 'monitoring',
    label: 'Monitoring Drawing SPK',
    shortLabel: 'Monitoring SPK',
    description: 'Status proyek, overdue, carry-over, catatan pending & checklist belum 100%'
  },
  {
    key: 'delayDiagram',
    label: 'Analisa Keterlambatan & Diagram',
    shortLabel: 'Fishbone & Pareto',
    description: 'Distribusi Fishbone (6M), Pareto 80/20 & kesimpulan RCA keterlambatan'
  },
  {
    key: 'standartPart',
    label: 'Serah Terima Standart Part',
    shortLabel: 'Standart Part',
    description: 'Rekap BAST, item belum lengkap & status distribusi standar part'
  },
  {
    key: 'kpi',
    label: 'Dashboard KPI CDR',
    shortLabel: 'KPI CDR',
    description: 'Capaian aktual vs target setiap indikator KPI departemen'
  },
  {
    key: 'costAndError',
    label: 'Review Cost & Error Desain',
    shortLabel: 'Cost & Error',
    description: 'Deviasi anggaran vs realisasi biaya (Rp) & temuan error/revisi desain'
  },
  {
    key: 'dfma',
    label: 'DFMA & Guide Desain',
    shortLabel: 'DFMA',
    description: 'Skor rata-rata DFMA & proyek yang perlu optimasi manufaktur/perakitan'
  },
  {
    key: 'analysis4m1e',
    label: 'Analisa 4M+1E & Delegasi',
    shortLabel: '4M+1E & Delegasi',
    description: 'Isu aktif dari diagram 4M+1E dan progres penyelesaian tugas delegasi'
  },
  {
    key: 'executiveAnalytics',
    label: 'Analisa Eksekutif (FMEA/8D/SPC)',
    shortLabel: 'FMEA / 8D / SPC',
    description: 'Risiko RPN tinggi, kasus 8D terbuka & peringatan stabilitas proses'
  },
  {
    key: 'staffWorkload',
    label: 'Beban Kerja & Fokus Staff',
    shortLabel: 'Beban Staff',
    description: 'Distribusi SPK aktif, delegasi & catatan fokus harian (opsional internal)'
  }
];

export const DEFAULT_MEETING_SECTIONS: Record<MeetingBriefSectionKey, boolean> = {
  monitoring: true,
  delayDiagram: true,
  standartPart: true,
  kpi: true,
  costAndError: true,
  dfma: true,
  analysis4m1e: true,
  executiveAnalytics: true,
  staffWorkload: false
};

export function getMeetingSectionLabel(key: MeetingBriefSectionKey | 'lainnya'): string {
  if (key === 'lainnya') return 'Lainnya / Manual';
  return MEETING_BRIEF_SECTION_DEFS.find((d) => d.key === key)?.shortLabel || key;
}

const MONTH_SHORT_TO_FULL: Record<string, string> = MONTH_NAMES.reduce((acc, short, idx) => {
  acc[short.toLowerCase()] = FULL_MONTH_NAMES[idx];
  return acc;
}, {} as Record<string, string>);

export function getAllowedMonthsForPeriod(periodMonth: string): string[] | null {
  if (!periodMonth || periodMonth === 'ALL') return null;
  if (periodMonth === 'Q1') return ['Januari', 'Februari', 'Maret'];
  if (periodMonth === 'Q2') return ['April', 'Mei', 'Juni'];
  if (periodMonth === 'Q3') return ['Juli', 'Agustus', 'September'];
  if (periodMonth === 'Q4') return ['Oktober', 'November', 'Desember'];
  return [periodMonth];
}

function normalizeMonthName(raw?: string): string {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (MONTH_SHORT_TO_FULL[s]) return MONTH_SHORT_TO_FULL[s];
  const exactFull = FULL_MONTH_NAMES.find((m) => m.toLowerCase() === s);
  if (exactFull) return exactFull;
  const startsWith = FULL_MONTH_NAMES.find((m) => m.toLowerCase().startsWith(s.slice(0, 3)));
  return startsWith || String(raw || '').trim();
}

function getMonthShortKey(fullMonth: string): string {
  const idx = FULL_MONTH_NAMES.findIndex((m) => m.toLowerCase() === fullMonth.toLowerCase());
  return idx >= 0 ? MONTH_NAMES[idx] : fullMonth.slice(0, 3);
}

function matchesProjectPeriod(p: EngineeringProject, allowedMonths: string[] | null, periodYear: string): boolean {
  if (allowedMonths) {
    const pm = normalizeMonthName(p.Bulan);
    if (!allowedMonths.includes(pm)) return false;
  }
  if (periodYear) {
    const dateStr = p['Delivery Time'] || p['Target Design'] || p['Permintaan Drawing/Design'] || '';
    const ok = (dateStr && dateStr.startsWith(periodYear)) || (p.SPK && p.SPK.includes(periodYear));
    if (!ok) return false;
  }
  return true;
}

export interface MeetingDataSnapshot {
  periodLabel: string;
  monitoring: {
    totalProjects: number;
    done: number;
    inProgress: number;
    revisi: number;
    batal: number;
    overdueCount: number;
    dueSoonCount: number;
    pendingNotesProjectCount: number;
    openPendingItemsCount: number;
    incompleteChecklistCount: number;
    totalQtyDrawing: number;
    topOverdue: Array<{ spk: string; projectName: string; customer: string; pic: string; daysOverdue: number }>;
    incompleteList: Array<{ spk: string; projectName: string; month: string; completed: number; total: number; percent: number }>;
  };
  delayDiagram: {
    totalDelayed: number;
    topCategory: string;
    paretoBreakdown: Array<{ category: string; count: number; pct: number; cumulativePct: number }>;
    summaryHeadline: string;
    summaryConclusion: string;
  };
  standartPart: {
    totalHandovers: number;
    completedHandovers: number;
    pendingHandovers: number;
    pendingSamples: Array<{ spk: string; projectName: string; customer: string; month: string }>;
  };
  kpi: {
    totalMetrics: number;
    achievedCount: number;
    missedCount: number;
    noDataCount: number;
    rows: Array<{
      id: number;
      no: string;
      kpi: string;
      target: string;
      actualLabel: string;
      unit: string;
      bobot: number;
      status: 'ok' | 'miss' | 'nodata';
    }>;
  };
  costAndError: {
    totalBudget: number;
    totalActualCost: number;
    variance: number;
    overBudgetProjects: Array<{ projectName: string; customer: string; month: string; budget: number; actual: number; diff: number }>;
    totalErrors: number;
    topErrors: Array<{ projectName: string; customer: string; month: string; errorCount: number; sample: string }>;
    revisionFeedbackCount: number;
  };
  dfma: {
    totalAssessments: number;
    avgScore: number;
    lowScoreCount: number;
    lowScoreItems: Array<{ code: string; title: string; spk: string; score: number; status: string }>;
  };
  analysis4m1e: {
    totalCases: number;
    openCases: number;
    factorBreakdown: Array<{ factor: string; count: number; pct: number }>;
    openDelegations: number;
    overdueDelegations: number;
    closedDelegations: number;
  };
  executiveAnalytics: {
    totalFmea: number;
    rpnThreshold: number;
    highRiskFmea: Array<{ code: string; failureMode: string; rpn: number; pic: string; status: string; spk: string }>;
    openEightD: Array<{ code: string; title: string; severity: string; discipline: string; spk: string }>;
    spcDatasetsCount: number;
  };
  staffWorkload: {
    activeStaffCount: number;
    rows: Array<{
      name: string;
      role: string;
      activeSpk: number;
      openDelegations: number;
      focusToday: string;
      hasBlocker: boolean;
      blockerNote: string;
    }>;
  };
}

export interface ComputeMeetingSnapshotInput {
  periodMonth: string;
  periodYear: string;
  projects: EngineeringProject[];
  activeChecklistKeys: string[];
  standartPartList: SerahTerimaStandartPartItem[];
  kpiItems: KPIItem[];
  reviewCostList: ReviewCostItem[];
  reviewErrorList: ReviewErrorItem[];
  feedbackList: DesignFeedbackItem[];
  delaySummaries?: Record<string, DelayExecutiveSummary>;
  dfmaWorkspace?: DfmaWorkspace;
  analysis4m1eWorkspace?: Analysis4M1EWorkspace;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  fmeaWorkspace?: FmeaWorkspace;
  executiveWorkspace?: ExecutiveAnalyticsWorkspace;
  staffAccounts: StaffAccount[];
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
}

export function formatPeriodLabel(periodMonth: string, periodYear: string): string {
  const mLabel =
    periodMonth === 'ALL'
      ? 'Semua Bulan'
      : periodMonth === 'Q1' || periodMonth === 'Q2' || periodMonth === 'Q3' || periodMonth === 'Q4'
      ? `Kuartal ${periodMonth}`
      : periodMonth;
  return periodYear ? `${mLabel} ${periodYear}` : mLabel;
}

export function formatRupiahShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2)} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)} Jt`;
  return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
}

export function computeMeetingSnapshot(input: ComputeMeetingSnapshotInput): MeetingDataSnapshot {
  const {
    periodMonth,
    periodYear,
    projects,
    activeChecklistKeys,
    standartPartList,
    kpiItems,
    reviewCostList,
    reviewErrorList,
    feedbackList,
    delaySummaries = {},
    dfmaWorkspace,
    analysis4m1eWorkspace,
    delegation4m1eWorkspace,
    fmeaWorkspace,
    executiveWorkspace,
    staffAccounts,
    staffDailyFocusWorkspace
  } = input;

  const allowedMonths = getAllowedMonthsForPeriod(periodMonth);
  const periodProjects = projects.filter((p) => matchesProjectPeriod(p, allowedMonths, periodYear));
  const todayIso = new Date().toISOString().slice(0, 10);

  // 1. Monitoring
  const done = periodProjects.filter((p) => p.Status === 'Selesai').length;
  const inProgress = periodProjects.filter((p) => p.Status === 'In Progress').length;
  const revisi = periodProjects.filter((p) => p.Status === 'Revisi').length;
  const batal = periodProjects.filter((p) => p.Status === 'Batal').length;
  const totalQtyDrawing = periodProjects.reduce((s, p) => s + Number(p['Qty Drawing'] || 0), 0);

  const overdueEntries = periodProjects
    .map((p) => ({ p, m: calculateProjectMilestoneOverdue(p['Target Design'], p.Status) }))
    .filter((x) => x.m.isOverdue)
    .sort((a, b) => b.m.daysOverdue - a.m.daysOverdue);

  const dueSoonCount = periodProjects.filter(
    (p) => calculateProjectMilestoneOverdue(p['Target Design'], p.Status).isDueSoon
  ).length;

  const pendingNoteProjects = periodProjects.filter((p) => getOpenPendingNotes(p).length > 0);
  const openPendingItemsCount = pendingNoteProjects.reduce(
    (sum, p) => sum + getOpenPendingNotes(p).length,
    0
  );

  const incompleteList = periodProjects
    .filter((p) => p.Status !== 'Batal')
    .map((p) => {
      const prog = getProjectChecklistProgress(p, activeChecklistKeys);
      return {
        spk: p.SPK,
        projectName: p['Nama Project'],
        month: normalizeMonthName(p.Bulan),
        completed: prog.completedCount,
        total: prog.totalRequired,
        percent: prog.percent
      };
    })
    .filter((x) => x.total > 0 && x.completed < x.total)
    .sort((a, b) => a.percent - b.percent);

  // 2. Delay & Diagram (Fishbone / Pareto)
  const delayMap = new Map<string, number>();
  let totalDelayed = 0;
  periodProjects.forEach((p) => {
    const info = classifyDelayedProject(p);
    if (!info) return;
    totalDelayed += 1;
    const cat: string = (p.delayCategory as DelayFishboneCategory) || info.classification || 'Method';
    delayMap.set(cat, (delayMap.get(cat) || 0) + 1);
  });

  const sortedDelay = Array.from(delayMap.entries()).sort((a, b) => b[1] - a[1]);
  let running = 0;
  const paretoBreakdown = sortedDelay.map(([category, count]) => {
    const pct = totalDelayed > 0 ? Math.round((count / totalDelayed) * 100) : 0;
    running += pct;
    return {
      category,
      count,
      pct,
      cumulativePct: Math.min(100, running)
    };
  });
  const matchingSummary =
    delaySummaries[`${periodMonth}_${periodYear || 'ALL'}`] ||
    delaySummaries[periodMonth] ||
    Object.values(delaySummaries)[0];

  // 3. Standart Part
  const periodParts = standartPartList.filter((item) => {
    if (!allowedMonths) return true;
    return allowedMonths.includes(normalizeMonthName(item.month));
  });
  const completedHandovers = periodParts.filter(
    (item) => Boolean(item.distributionDate && item.distributionDate.trim() !== '')
  ).length;
  const pendingPartItems = periodParts.filter(
    (item) => !item.distributionDate || item.distributionDate.trim() === ''
  );

  // 4. KPI CDR
  const activeMonthShorts = allowedMonths
    ? allowedMonths.map((m) => getMonthShortKey(m))
    : MONTH_NAMES;
  const kpiRows = kpiItems.map((item) => {
    const vals = activeMonthShorts
      .map((mk) => item.months?.[mk])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    if (vals.length === 0) {
      return {
        id: item.id,
        no: item.no,
        kpi: item.kpi,
        target: item.target,
        actualLabel: '-',
        unit: item.unit,
        bobot: item.bobot,
        status: 'nodata' as const
      };
    }
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const rounded = Math.round(avg * 100) / 100;
    let ok = true;
    if (item.ruleType === 'lte' || item.ruleType === 'eq_zero_accident') {
      ok = rounded <= item.targetVal;
    } else {
      ok = rounded >= item.targetVal;
    }
    return {
      id: item.id,
      no: item.no,
      kpi: item.kpi,
      target: item.target,
      actualLabel: `${rounded}${item.unit === '%' ? '%' : ` ${item.unit}`}`,
      unit: item.unit,
      bobot: item.bobot,
      status: ok ? ('ok' as const) : ('miss' as const)
    };
  });

  // 5. Cost & Error
  const periodCosts = reviewCostList.filter((item) => {
    if (!allowedMonths) return true;
    return allowedMonths.includes(normalizeMonthName(item.month));
  });
  let totalBudget = 0;
  let totalActualCost = 0;
  const overBudgetProjects: MeetingDataSnapshot['costAndError']['overBudgetProjects'] = [];
  periodCosts.forEach((c) => {
    const budget = Number(c.anggaran || 0);
    const actual = (c.pengeluaran || []).reduce((s, e) => s + Number(e.amount || 0), 0);
    totalBudget += budget;
    totalActualCost += actual;
    if (actual > budget && budget >= 0) {
      overBudgetProjects.push({
        projectName: c.projectName,
        customer: c.customer,
        month: normalizeMonthName(c.month),
        budget,
        actual,
        diff: actual - budget
      });
    }
  });
  overBudgetProjects.sort((a, b) => b.diff - a.diff);

  const periodErrors = reviewErrorList.filter((item) => {
    if (!allowedMonths) return true;
    return allowedMonths.includes(normalizeMonthName(item.month));
  });
  let totalErrors = 0;
  const topErrors = periodErrors
    .map((e) => {
      const count = (e.errors || []).length;
      totalErrors += count;
      return {
        projectName: e.projectName,
        customer: e.customer,
        month: normalizeMonthName(e.month),
        errorCount: count,
        sample: e.errors?.[0] ? `${e.errors[0].partName}: ${e.errors[0].feedback}` : ''
      };
    })
    .filter((x) => x.errorCount > 0)
    .sort((a, b) => b.errorCount - a.errorCount);

  const revisionFeedbackCount = feedbackList.filter((fb) => {
    if (allowedMonths && !allowedMonths.includes(normalizeMonthName(fb.month))) return false;
    return !fb.isNoRevision;
  }).length;

  // 6. DFMA
  const assessments = dfmaWorkspace?.assessments || [];
  const avgScore =
    assessments.length > 0
      ? Math.round(assessments.reduce((s, a) => s + Number(a.overallDfmaScore || 0), 0) / assessments.length)
      : 0;
  const lowScoreItems = assessments
    .filter((a) => a.overallDfmaScore < 80 || a.status === 'revision_needed')
    .sort((a, b) => a.overallDfmaScore - b.overallDfmaScore)
    .map((a) => ({
      code: a.code,
      title: a.title,
      spk: a.relatedSpk || '-',
      score: a.overallDfmaScore,
      status: a.status
    }));

  // 7. 4M+1E & Delegation
  const cases = analysis4m1eWorkspace?.cases || [];
  const openCases = cases.filter((c) => c.status !== 'closed').length;
  const factorCount = new Map<string, number>();
  cases.forEach((c) => {
    factorCount.set(c.primaryFactor, (factorCount.get(c.primaryFactor) || 0) + 1);
  });
  const factorBreakdown = Array.from(factorCount.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([factor, count]) => ({
      factor,
      count,
      pct: cases.length > 0 ? Math.round((count / cases.length) * 100) : 0
    }));

  const delegations = delegation4m1eWorkspace?.tasks || [];
  const openDelegations = delegations.filter((t) => t.status !== 'closed').length;
  const overdueDelegations = delegations.filter(
    (t) => t.status !== 'closed' && t.dueDate && t.dueDate < todayIso
  ).length;
  const closedDelegations = delegations.filter((t) => t.status === 'closed').length;

  // 8. Executive Analytics (FMEA / 8D / SPC)
  const rpnThreshold = fmeaWorkspace?.rpnThreshold ?? 100;
  const fmeaItems = fmeaWorkspace?.items || [];
  const highRiskFmea = fmeaItems
    .filter((it) => {
      const effectiveRpn = it.revisedRpn ?? it.rpn;
      return effectiveRpn >= rpnThreshold && it.status !== 'closed';
    })
    .sort((a, b) => (b.revisedRpn ?? b.rpn) - (a.revisedRpn ?? a.rpn))
    .map((it) => ({
      code: it.code,
      failureMode: it.failureMode,
      rpn: it.revisedRpn ?? it.rpn,
      pic: it.pic,
      status: it.status,
      spk: it.relatedSpk || ''
    }));

  const openEightD = (executiveWorkspace?.eightDReports || [])
    .filter((r) => r.status !== 'closed')
    .map((r) => ({
      code: r.code,
      title: r.title,
      severity: r.severity,
      discipline: r.currentDiscipline,
      spk: r.relatedSpk || ''
    }));

  // 9. Staff Workload & Daily Focus
  const activeStaff = staffAccounts.filter((s) => s.isActive && s.role !== 'Tamu');
  const todayNotes = (staffDailyFocusWorkspace?.notes || []).filter((n) => n.date === todayIso);
  const staffRows = activeStaff.map((s) => {
    const nameLower = s.name.toLowerCase();
    const activeSpk = periodProjects.filter(
      (p) =>
        (p.Status === 'In Progress' || p.Status === 'Revisi') &&
        String(p.PIC || '').toLowerCase().includes(nameLower)
    ).length;
    const staffDel = delegations.filter(
      (t) => t.status !== 'closed' && (t.assigneeStaffId === s.id || t.assigneeName.toLowerCase() === nameLower)
    ).length;
    const note = todayNotes.find((n) => n.staffId === s.id || n.staffName.toLowerCase() === nameLower);
    return {
      name: s.name,
      role: s.role,
      activeSpk,
      openDelegations: staffDel,
      focusToday: note?.focusTitle || '-',
      hasBlocker: Boolean(note?.status === 'kendala' || (note?.blockerNote && note.blockerNote.trim())),
      blockerNote: note?.blockerNote || ''
    };
  });

  return {
    periodLabel: formatPeriodLabel(periodMonth, periodYear),
    monitoring: {
      totalProjects: periodProjects.length,
      done,
      inProgress,
      revisi,
      batal,
      overdueCount: overdueEntries.length,
      dueSoonCount,
      pendingNotesProjectCount: pendingNoteProjects.length,
      openPendingItemsCount,
      incompleteChecklistCount: incompleteList.length,
      totalQtyDrawing,
      topOverdue: overdueEntries.slice(0, 6).map(({ p, m }) => ({
        spk: p.SPK,
        projectName: p['Nama Project'],
        customer: p.Customer,
        pic: p.PIC,
        daysOverdue: m.daysOverdue
      })),
      incompleteList: incompleteList.slice(0, 6)
    },
    delayDiagram: {
      totalDelayed,
      topCategory: paretoBreakdown[0]?.category || '-',
      paretoBreakdown,
      summaryHeadline: matchingSummary?.customHeadline || '',
      summaryConclusion: matchingSummary?.customConclusion || ''
    },
    standartPart: {
      totalHandovers: periodParts.length,
      completedHandovers,
      pendingHandovers: pendingPartItems.length,
      pendingSamples: pendingPartItems.slice(0, 5).map((item) => ({
        spk: item.spk || '-',
        projectName: item.projectName,
        customer: item.customer,
        month: normalizeMonthName(item.month)
      }))
    },
    kpi: {
      totalMetrics: kpiRows.length,
      achievedCount: kpiRows.filter((r) => r.status === 'ok').length,
      missedCount: kpiRows.filter((r) => r.status === 'miss').length,
      noDataCount: kpiRows.filter((r) => r.status === 'nodata').length,
      rows: kpiRows
    },
    costAndError: {
      totalBudget,
      totalActualCost,
      variance: totalBudget - totalActualCost,
      overBudgetProjects: overBudgetProjects.slice(0, 5),
      totalErrors,
      topErrors: topErrors.slice(0, 5),
      revisionFeedbackCount
    },
    dfma: {
      totalAssessments: assessments.length,
      avgScore,
      lowScoreCount: lowScoreItems.length,
      lowScoreItems: lowScoreItems.slice(0, 5)
    },
    analysis4m1e: {
      totalCases: cases.length,
      openCases,
      factorBreakdown,
      openDelegations,
      overdueDelegations,
      closedDelegations
    },
    executiveAnalytics: {
      totalFmea: fmeaItems.length,
      rpnThreshold,
      highRiskFmea: highRiskFmea.slice(0, 5),
      openEightD: openEightD.slice(0, 5),
      spcDatasetsCount: executiveWorkspace?.spcDatasets?.length || 0
    },
    staffWorkload: {
      activeStaffCount: activeStaff.length,
      rows: staffRows
    }
  };
}

export function generateDraftProblemsFromSnapshot(
  snapshot: MeetingDataSnapshot,
  selectedSections: Record<MeetingBriefSectionKey, boolean>
): MeetingBriefProblemItem[] {
  const list: MeetingBriefProblemItem[] = [];
  const makeId = (idx: number) => `mb_prob_${Date.now()}_${idx}`;
  let seq = 1;

  if (selectedSections.monitoring) {
    if (snapshot.monitoring.overdueCount > 0) {
      const top = snapshot.monitoring.topOverdue[0];
      list.push({
        id: makeId(seq++),
        source: 'monitoring',
        priority: snapshot.monitoring.overdueCount >= 3 ? 'Kritis' : 'Tinggi',
        relatedSpk: top?.spk,
        problem: `${snapshot.monitoring.overdueCount} proyek melewati Target Design (terlama: ${top?.spk || '-'} terlambat ${top?.daysOverdue || 0} hari).`,
        rootCause: `Beban pekerjaan & revisi desain pada periode ${snapshot.periodLabel}.`,
        diagramInsight: `Total ${snapshot.monitoring.totalProjects} SPK: ${snapshot.monitoring.done} Selesai, ${snapshot.monitoring.inProgress} In Progress, ${snapshot.monitoring.revisi} Revisi.`,
        status: 'open'
      });
    }
    if (snapshot.monitoring.incompleteChecklistCount > 0) {
      const sample = snapshot.monitoring.incompleteList
        .slice(0, 2)
        .map((x) => `${x.spk} (${x.percent}%)`)
        .join(', ');
      list.push({
        id: makeId(seq++),
        source: 'monitoring',
        priority: 'Sedang',
        relatedSpk: snapshot.monitoring.incompleteList[0]?.spk,
        problem: `${snapshot.monitoring.incompleteChecklistCount} SPK memiliki Progress Checklist wajib belum 100% (${sample}).`,
        rootCause: 'Item dokumen/gambar pendukung belum di-checklist tuntas.',
        diagramInsight: `${snapshot.monitoring.openPendingItemsCount} item Catatan Pending masih terbuka di ${snapshot.monitoring.pendingNotesProjectCount} SPK.`,
        status: 'open'
      });
    }
  }

  if (selectedSections.delayDiagram && snapshot.delayDiagram.totalDelayed > 0) {
    const top = snapshot.delayDiagram.paretoBreakdown[0];
    const second = snapshot.delayDiagram.paretoBreakdown[1];
    list.push({
      id: makeId(seq++),
      source: 'delayDiagram',
      priority: 'Tinggi',
      problem: `Keterlambatan proyek didominasi faktor "${top?.category || '-'}" (${top?.count || 0} kasus / ${top?.pct || 0}%).`,
      rootCause: second
        ? `Penyebab dominan ke-2: "${second.category}" (${second.count} kasus / ${second.pct}%).`
        : 'Perlu pendalaman RCA pada kategori utama diagram Fishbone.',
      diagramInsight:
        snapshot.delayDiagram.summaryConclusion ||
        `Total ${snapshot.delayDiagram.totalDelayed} proyek terlambat pada analisa Pareto 80/20.`,
      status: 'open'
    });
  }

  if (selectedSections.kpi && snapshot.kpi.missedCount > 0) {
    const missedNames = snapshot.kpi.rows
      .filter((r) => r.status === 'miss')
      .slice(0, 3)
      .map((r) => `${r.kpi} (${r.actualLabel} vs ${r.target})`)
      .join('; ');
    list.push({
      id: makeId(seq++),
      source: 'kpi',
      priority: snapshot.kpi.missedCount >= 2 ? 'Tinggi' : 'Sedang',
      problem: `${snapshot.kpi.missedCount} dari ${snapshot.kpi.totalMetrics} indikator KPI belum mencapai target.`,
      rootCause: missedNames,
      diagramInsight: `${snapshot.kpi.achievedCount} KPI tercapai, ${snapshot.kpi.noDataCount} belum ada data.`,
      status: 'open'
    });
  }

  if (selectedSections.standartPart && snapshot.standartPart.pendingHandovers > 0) {
    list.push({
      id: makeId(seq++),
      source: 'standartPart',
      priority: 'Sedang',
      relatedSpk: snapshot.standartPart.pendingSamples[0]?.spk !== '-' ? snapshot.standartPart.pendingSamples[0]?.spk : undefined,
      problem: `${snapshot.standartPart.pendingHandovers} BAST Serah Terima Standart Part belum memiliki tanggal distribusi.`,
      rootCause: 'Menunggu kelengkapan part atau konfirmasi serah terima lapangan.',
      diagramInsight: `${snapshot.standartPart.completedHandovers}/${snapshot.standartPart.totalHandovers} BAST sudah terdistribusi.`,
      status: 'open'
    });
  }

  if (selectedSections.costAndError) {
    if (snapshot.costAndError.overBudgetProjects.length > 0) {
      const top = snapshot.costAndError.overBudgetProjects[0];
      list.push({
        id: makeId(seq++),
        source: 'costAndError',
        priority: 'Tinggi',
        problem: `${snapshot.costAndError.overBudgetProjects.length} proyek melewati anggaran (terbesar: ${top.projectName} lebih ${formatRupiahShort(top.diff)}).`,
        rootCause: 'Realisasi pengeluaran komponen/revisi melampaui estimasi awal.',
        diagramInsight: `Total anggaran ${formatRupiahShort(snapshot.costAndError.totalBudget)} vs realisasi ${formatRupiahShort(snapshot.costAndError.totalActualCost)}.`,
        status: 'open'
      });
    }
    if (snapshot.costAndError.totalErrors > 0) {
      const topErr = snapshot.costAndError.topErrors[0];
      list.push({
        id: makeId(seq++),
        source: 'costAndError',
        priority: snapshot.costAndError.totalErrors >= 5 ? 'Tinggi' : 'Sedang',
        problem: `Tercatat ${snapshot.costAndError.totalErrors} temuan error desain (${snapshot.costAndError.revisionFeedbackCount} feedback revisi).`,
        rootCause: topErr ? `Temuan terbanyak pada ${topErr.projectName}: ${topErr.sample}` : 'Perlu penguatan Design Check sebelum rilis.',
        diagramInsight: `Total ${snapshot.costAndError.topErrors.length} proyek memiliki catatan error.`,
        status: 'open'
      });
    }
  }

  if (selectedSections.dfma && snapshot.dfma.lowScoreCount > 0) {
    const low = snapshot.dfma.lowScoreItems[0];
    list.push({
      id: makeId(seq++),
      source: 'dfma',
      priority: low.score < 60 ? 'Tinggi' : 'Sedang',
      relatedSpk: low.spk !== '-' ? low.spk : undefined,
      problem: `${snapshot.dfma.lowScoreCount} proyek memiliki skor DFMA di bawah target (<80%), terendah ${low.code} (${low.score}%).`,
      rootCause: 'Jumlah part, waktu perakitan, atau standar toleransi belum optimal.',
      diagramInsight: `Rata-rata skor DFMA departemen: ${snapshot.dfma.avgScore}%.`,
      status: 'open'
    });
  }

  if (selectedSections.analysis4m1e && (snapshot.analysis4m1e.openCases > 0 || snapshot.analysis4m1e.overdueDelegations > 0)) {
    const topFactor = snapshot.analysis4m1e.factorBreakdown[0];
    list.push({
      id: makeId(seq++),
      source: 'analysis4m1e',
      priority: snapshot.analysis4m1e.overdueDelegations > 0 ? 'Tinggi' : 'Sedang',
      problem: `${snapshot.analysis4m1e.openCases} kasus 4M+1E aktif & ${snapshot.analysis4m1e.overdueDelegations} tugas delegasi melewati tenggat.`,
      rootCause: topFactor
        ? `Dominasi diagram 4M+1E berada pada faktor ${topFactor.factor} (${topFactor.count} kasus / ${topFactor.pct}%).`
        : 'Perlu tindak lanjut delegasi tim.',
      diagramInsight: `Delegasi aktif: ${snapshot.analysis4m1e.openDelegations} open, ${snapshot.analysis4m1e.closedDelegations} selesai.`,
      status: 'open'
    });
  }

  if (selectedSections.executiveAnalytics && (snapshot.executiveAnalytics.highRiskFmea.length > 0 || snapshot.executiveAnalytics.openEightD.length > 0)) {
    const topFmea = snapshot.executiveAnalytics.highRiskFmea[0];
    list.push({
      id: makeId(seq++),
      source: 'executiveAnalytics',
      priority: 'Kritis',
      relatedSpk: topFmea?.spk || snapshot.executiveAnalytics.openEightD[0]?.spk || undefined,
      problem: `${snapshot.executiveAnalytics.highRiskFmea.length} risiko FMEA melewati ambang RPN (≥${snapshot.executiveAnalytics.rpnThreshold}) & ${snapshot.executiveAnalytics.openEightD.length} laporan 8D belum ditutup.`,
      rootCause: topFmea ? `Risiko tertinggi: ${topFmea.code} (${topFmea.failureMode}, RPN ${topFmea.rpn}).` : 'Perlu percepatan verifikasi D5-D8.',
      diagramInsight: `${snapshot.executiveAnalytics.spcDatasetsCount} dataset SPC dipantau.`,
      status: 'open'
    });
  }

  if (selectedSections.staffWorkload) {
    const blockers = snapshot.staffWorkload.rows.filter((r) => r.hasBlocker);
    if (blockers.length > 0) {
      list.push({
        id: makeId(seq++),
        source: 'staffWorkload',
        priority: 'Sedang',
        problem: `${blockers.length} staff melaporkan kendala kerja hari ini (${blockers.map((b) => b.name).join(', ')}).`,
        rootCause: blockers.map((b) => `${b.name}: ${b.blockerNote || b.focusToday}`).join(' | '),
        diagramInsight: `${snapshot.staffWorkload.activeStaffCount} staff aktif dipantau.`,
        status: 'open'
      });
    }
  }

  return list;
}

export function generateDraftActionsFromProblems(
  problems: MeetingBriefProblemItem[],
  defaultDueDays = 7
): MeetingBriefActionItem[] {
  const dueDate = new Date(Date.now() + defaultDueDays * 86400000).toISOString().slice(0, 10);
  return problems.slice(0, 8).map((p, idx) => ({
    id: `mb_act_${Date.now()}_${idx + 1}`,
    action: `Tindak lanjut ${getMeetingSectionLabel(p.source)}: ${p.problem.slice(0, 90)}${p.problem.length > 90 ? '...' : ''}`,
    pic: 'Supervisor / PIC Terkait',
    dueDate,
    priority: p.priority,
    relatedSpk: p.relatedSpk,
    status: 'open'
  }));
}

export function generateExecutiveSummaryNarrative(
  snapshot: MeetingDataSnapshot,
  selectedSections: Record<MeetingBriefSectionKey, boolean>
): string {
  const parts: string[] = [];
  parts.push(`Ringkasan kondisi Engineering periode ${snapshot.periodLabel}:`);

  if (selectedSections.monitoring) {
    parts.push(
      `Monitoring mencatat ${snapshot.monitoring.totalProjects} SPK (${snapshot.monitoring.done} selesai, ${snapshot.monitoring.inProgress} in progress, ${snapshot.monitoring.revisi} revisi, ${snapshot.monitoring.overdueCount} overdue, ${snapshot.monitoring.incompleteChecklistCount} checklist belum 100%).`
    );
  }
  if (selectedSections.delayDiagram && snapshot.delayDiagram.totalDelayed > 0) {
    parts.push(
      `Berdasarkan diagram Fishbone/Pareto, terdapat ${snapshot.delayDiagram.totalDelayed} proyek terlambat dengan faktor terbesar "${snapshot.delayDiagram.topCategory}".`
    );
  }
  if (selectedSections.kpi) {
    parts.push(
      `Capaian KPI: ${snapshot.kpi.achievedCount} indikator tercapai dan ${snapshot.kpi.missedCount} indikator memerlukan perbaikan.`
    );
  }
  if (selectedSections.costAndError) {
    parts.push(
      `Biaya engineering: realisasi ${formatRupiahShort(snapshot.costAndError.totalActualCost)} dari anggaran ${formatRupiahShort(snapshot.costAndError.totalBudget)}, dengan ${snapshot.costAndError.totalErrors} temuan error desain.`
    );
  }
  if (selectedSections.dfma && snapshot.dfma.totalAssessments > 0) {
    parts.push(
      `Rata-rata skor DFMA berada di ${snapshot.dfma.avgScore}% (${snapshot.dfma.lowScoreCount} proyek perlu optimasi).`
    );
  }
  if (selectedSections.analysis4m1e) {
    parts.push(
      `Analisa 4M+1E mencatat ${snapshot.analysis4m1e.openCases} kasus terbuka dan ${snapshot.analysis4m1e.openDelegations} delegasi aktif (${snapshot.analysis4m1e.overdueDelegations} melewati tenggat).`
    );
  }
  if (selectedSections.executiveAnalytics && (snapshot.executiveAnalytics.highRiskFmea.length > 0 || snapshot.executiveAnalytics.openEightD.length > 0)) {
    parts.push(
      `Terdapat ${snapshot.executiveAnalytics.highRiskFmea.length} risiko FMEA tinggi dan ${snapshot.executiveAnalytics.openEightD.length} laporan 8D yang masih berjalan.`
    );
  }
  return parts.join(' ');
}

export function createEmptyMeetingBriefRecord(actorLabel = 'Manager'): MeetingBriefRecord {
  const nowIso = new Date().toISOString();
  const month = getCurrentIndonesianMonthName();
  const year = getCurrentYearString();
  return {
    id: `mb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: `Meeting Evaluasi Engineering - ${month} ${year}`,
    meetingDate: nowIso.slice(0, 10),
    periodMonth: month,
    periodYear: year,
    chairperson: actorLabel,
    participants: 'Manager, Supervisor, Lead Engineer',
    location: 'Ruang Meeting Engineering',
    status: 'draft',
    confidentialBadge: true,
    includeAttendanceSheet: true,
    pdfOrientation: 'portrait',
    selectedSections: { ...DEFAULT_MEETING_SECTIONS },
    executiveSummary: '',
    meetingDecision: '',
    problems: [],
    actionItems: [],
    createdBy: actorLabel,
    createdAt: nowIso,
    updatedBy: actorLabel,
    updatedAt: nowIso
  };
}

export function normalizeMeetingBriefRecord(raw: unknown): MeetingBriefRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<MeetingBriefRecord>;
  const nowIso = new Date().toISOString();
  const rawSections = (r.selectedSections || {}) as Partial<Record<MeetingBriefSectionKey, boolean>>;
  const selectedSections: Record<MeetingBriefSectionKey, boolean> = {
    monitoring: typeof rawSections.monitoring === 'boolean' ? rawSections.monitoring : DEFAULT_MEETING_SECTIONS.monitoring,
    delayDiagram: typeof rawSections.delayDiagram === 'boolean' ? rawSections.delayDiagram : DEFAULT_MEETING_SECTIONS.delayDiagram,
    standartPart: typeof rawSections.standartPart === 'boolean' ? rawSections.standartPart : DEFAULT_MEETING_SECTIONS.standartPart,
    kpi: typeof rawSections.kpi === 'boolean' ? rawSections.kpi : DEFAULT_MEETING_SECTIONS.kpi,
    costAndError: typeof rawSections.costAndError === 'boolean' ? rawSections.costAndError : DEFAULT_MEETING_SECTIONS.costAndError,
    dfma: typeof rawSections.dfma === 'boolean' ? rawSections.dfma : DEFAULT_MEETING_SECTIONS.dfma,
    analysis4m1e: typeof rawSections.analysis4m1e === 'boolean' ? rawSections.analysis4m1e : DEFAULT_MEETING_SECTIONS.analysis4m1e,
    executiveAnalytics: typeof rawSections.executiveAnalytics === 'boolean' ? rawSections.executiveAnalytics : DEFAULT_MEETING_SECTIONS.executiveAnalytics,
    staffWorkload: typeof rawSections.staffWorkload === 'boolean' ? rawSections.staffWorkload : DEFAULT_MEETING_SECTIONS.staffWorkload
  };
  return {
    id: String(r.id || `mb_${Date.now()}`),
    title: String(r.title || 'Meeting Evaluasi Engineering'),
    meetingDate: String(r.meetingDate || nowIso.slice(0, 10)),
    periodMonth: String(r.periodMonth || getCurrentIndonesianMonthName()),
    periodYear: typeof r.periodYear === 'string' ? r.periodYear : getCurrentYearString(),
    chairperson: String(r.chairperson || 'Manager'),
    participants: String(r.participants || ''),
    location: String(r.location || ''),
    status: r.status === 'final' ? 'final' : 'draft',
    confidentialBadge: typeof r.confidentialBadge === 'boolean' ? r.confidentialBadge : true,
    includeAttendanceSheet: typeof r.includeAttendanceSheet === 'boolean' ? r.includeAttendanceSheet : true,
    pdfOrientation: r.pdfOrientation === 'landscape' ? 'landscape' : 'portrait',
    selectedSections,
    executiveSummary: String(r.executiveSummary || ''),
    meetingDecision: String(r.meetingDecision || ''),
    problems: Array.isArray(r.problems) ? r.problems : [],
    actionItems: Array.isArray(r.actionItems) ? r.actionItems : [],
    lastAutoGeneratedAt: r.lastAutoGeneratedAt,
    createdBy: r.createdBy,
    createdAt: String(r.createdAt || nowIso),
    updatedBy: r.updatedBy,
    updatedAt: String(r.updatedAt || nowIso)
  };
}

export function normalizeMeetingBriefWorkspace(raw: unknown): MeetingBriefWorkspace {
  if (!raw || typeof raw !== 'object') {
    return { records: [] };
  }
  const obj = raw as Partial<MeetingBriefWorkspace>;
  const records = Array.isArray(obj.records)
    ? obj.records
        .map((it) => normalizeMeetingBriefRecord(it))
        .filter((it): it is MeetingBriefRecord => Boolean(it))
    : [];
  return {
    records,
    updatedBy: obj.updatedBy,
    updatedAt: obj.updatedAt
  };
}
