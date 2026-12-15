import {
  Analysis4M1ECase,
  ChecklistKey,
  DelayRcaActionStatus,
  DesignFeedbackItem,
  EngineeringProject,
  ExecutiveCalibration,
  FmeaDomain,
  FmeaItem,
  FmeaWorkspace,
  ReviewCostItem,
  ReviewErrorItem,
  SerahTerimaStandartPartItem
} from '../types/engineering';
import { analyzeSpkBottleneck, getDelayedProjectInfo } from './delayAnalysis';
import { calculateProjectMilestoneOverdue, parseMilestoneLocalDate } from './milestoneOverdue';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

// ==================== 1. BEBAN KERJA & KAPASITAS PIC ====================

export type PicLoadLevel = 'Overload' | 'Tinggi' | 'Optimal' | 'Longgar';

export interface PicWorkloadRow {
  pic: string;
  totalProjects: number;
  activeInProgress: number;
  activeRevisi: number;
  activeTotal: number;
  completedTotal: number;
  completedOnTime: number;
  completedLate: number;
  overdueActive: number;
  dueSoonActive: number;
  totalQtyDrawing: number;
  activeQtyDrawing: number;
  onTimeRatePercent: number | null;
  loadLevel: PicLoadLevel;
  activeSpkList: EngineeringProject[];
}

export function computePicWorkloadMetrics(
  projects: EngineeringProject[],
  referenceDate: Date = new Date(),
  calibration?: Partial<ExecutiveCalibration>
): {
  rows: PicWorkloadRow[];
  summary: {
    totalPics: number;
    overloadPics: number;
    totalActiveSpk: number;
    totalActiveQty: number;
    avgOnTimeRate: number | null;
  };
} {
  const map = new Map<string, EngineeringProject[]>();

  projects.forEach((p) => {
    if (p.Status === 'Batal') return;
    const rawPic = String(p.PIC || '').trim() || 'Belum Ditugaskan';
    const arr = map.get(rawPic) || [];
    arr.push(p);
    map.set(rawPic, arr);
  });

  const rows: PicWorkloadRow[] = Array.from(map.entries()).map(([pic, list]) => {
    let activeInProgress = 0;
    let activeRevisi = 0;
    let completedTotal = 0;
    let completedOnTime = 0;
    let completedLate = 0;
    let overdueActive = 0;
    let dueSoonActive = 0;
    let totalQtyDrawing = 0;
    let activeQtyDrawing = 0;
    const activeSpkList: EngineeringProject[] = [];

    list.forEach((p) => {
      const qty = Number(p['Qty Drawing'] || 0);
      totalQtyDrawing += qty;
      const delayInfo = getDelayedProjectInfo(p, referenceDate);

      if (p.Status === 'Selesai') {
        completedTotal += 1;
        if (delayInfo.isDelayed && delayInfo.delayType === 'late') {
          completedLate += 1;
        } else {
          completedOnTime += 1;
        }
      } else {
        activeSpkList.push(p);
        activeQtyDrawing += qty;
        if (p.Status === 'Revisi') activeRevisi += 1;
        else activeInProgress += 1;

        const milestone = calculateProjectMilestoneOverdue(p['Target Design'], p.Status, referenceDate);
        if (milestone.isOverdue) overdueActive += 1;
        else if (milestone.isDueSoon) dueSoonActive += 1;
      }
    });

    const activeTotal = activeInProgress + activeRevisi;
    const totalEvaluated = completedTotal + overdueActive;
    const onTimeRatePercent =
      totalEvaluated > 0 ? Math.round((completedOnTime / totalEvaluated) * 100) : null;

    const maxSpk = Math.max(2, Number(calibration?.maxActiveSpkPerPic || 5));
    const maxQty = Math.max(20, Number(calibration?.maxActiveQtyPerPic || 120));
    const highSpk = Math.max(1, Math.ceil(maxSpk * 0.6));
    const highQty = Math.max(10, Math.ceil(maxQty * 0.5));

    let loadLevel: PicLoadLevel = 'Longgar';
    if (overdueActive >= 2 || activeTotal >= maxSpk || activeQtyDrawing >= maxQty) {
      loadLevel = 'Overload';
    } else if (overdueActive === 1 || activeTotal >= highSpk || activeQtyDrawing >= highQty) {
      loadLevel = 'Tinggi';
    } else if (activeTotal >= 1) {
      loadLevel = 'Optimal';
    }

    return {
      pic,
      totalProjects: list.length,
      activeInProgress,
      activeRevisi,
      activeTotal,
      completedTotal,
      completedOnTime,
      completedLate,
      overdueActive,
      dueSoonActive,
      totalQtyDrawing,
      activeQtyDrawing,
      onTimeRatePercent,
      loadLevel,
      activeSpkList
    };
  });

  rows.sort((a, b) => {
    if (b.overdueActive !== a.overdueActive) return b.overdueActive - a.overdueActive;
    if (b.activeTotal !== a.activeTotal) return b.activeTotal - a.activeTotal;
    return b.activeQtyDrawing - a.activeQtyDrawing;
  });

  const overloadPics = rows.filter((r) => r.loadLevel === 'Overload').length;
  const totalActiveSpk = rows.reduce((s, r) => s + r.activeTotal, 0);
  const totalActiveQty = rows.reduce((s, r) => s + r.activeQtyDrawing, 0);
  const ratedRows = rows.filter((r) => r.onTimeRatePercent !== null);
  const avgOnTimeRate =
    ratedRows.length > 0
      ? Math.round(
          ratedRows.reduce((s, r) => s + (r.onTimeRatePercent || 0), 0) / ratedRows.length
        )
      : null;

  return {
    rows,
    summary: {
      totalPics: rows.length,
      overloadPics,
      totalActiveSpk,
      totalActiveQty,
      avgOnTimeRate
    }
  };
}

// ==================== 2. ANALISA LEAD TIME & BOTTLENECK SIKLUS ====================

export interface StageBottleneckMetric {
  stageKey: string;
  avgTransitionDays: number | null;
  maxTransitionDays: number;
  sampleCount: number;
  stalledCount: number;
  completedCount: number;
}

export interface LeadTimeProjectMetric {
  spk: string;
  projectName: string;
  customer: string;
  pic: string;
  status: EngineeringProject['Status'];
  requestDate: string;
  targetDate: string;
  actualDate: string;
  plannedDays: number | null;
  actualDays: number | null;
  varianceDays: number | null;
  completedRequired: number;
  totalRequired: number;
  stalledStage: string | null;
  longestGapLabel: string | null;
  longestGapDays: number;
}

export function computeLeadTimeAndBottlenecks(
  projects: EngineeringProject[],
  activeChecklistKeys: ChecklistKey[],
  referenceDate: Date = new Date()
): {
  stageMetrics: StageBottleneckMetric[];
  projectRows: LeadTimeProjectMetric[];
  summary: {
    evaluatedCount: number;
    avgPlannedDays: number | null;
    avgActualDays: number | null;
    avgVarianceDays: number | null;
    topBottleneckStage: string | null;
    topStalledStage: string | null;
  };
} {
  const stageStats = new Map<
    string,
    { gaps: number[]; stalledCount: number; completedCount: number }
  >();
  activeChecklistKeys.forEach((k) => {
    stageStats.set(k, { gaps: [], stalledCount: 0, completedCount: 0 });
  });

  const projectRows: LeadTimeProjectMetric[] = [];
  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  projects.forEach((p) => {
    if (p.Status === 'Batal') return;
    const reqStr = String(p['Permintaan Drawing/Design'] || '').trim();
    const tgtStr = String(p['Target Design'] || '').trim();
    const actStr = String(p['Tanggal Penyelesaian'] || p['Aktual Engineering'] || '').trim();

    const reqDate = parseMilestoneLocalDate(reqStr);
    const tgtDate = parseMilestoneLocalDate(tgtStr);
    const actDate = parseMilestoneLocalDate(actStr);

    const plannedDays =
      reqDate && tgtDate
        ? Math.max(0, Math.round((tgtDate.getTime() - reqDate.getTime()) / MS_PER_DAY))
        : null;

    let actualDays: number | null = null;
    if (reqDate && actDate) {
      actualDays = Math.max(0, Math.round((actDate.getTime() - reqDate.getTime()) / MS_PER_DAY));
    } else if (reqDate && p.Status !== 'Selesai') {
      actualDays = Math.max(
        0,
        Math.round((todayMidnight.getTime() - reqDate.getTime()) / MS_PER_DAY)
      );
    }

    const varianceDays =
      plannedDays !== null && actualDays !== null ? actualDays - plannedDays : null;

    const bottleneck = analyzeSpkBottleneck(p, activeChecklistKeys);
    bottleneck.stages.forEach((st) => {
      if (st.key === '__request__') return;
      const bucket = stageStats.get(st.key) || {
        gaps: [],
        stalledCount: 0,
        completedCount: 0
      };
      if (st.isDone) {
        bucket.completedCount += 1;
        if (st.gapDaysFromPrev !== null) {
          bucket.gaps.push(st.gapDaysFromPrev);
        }
      }
      stageStats.set(st.key, bucket);
    });

    if (p.Status !== 'Selesai' && bottleneck.stalledStage) {
      const bucket = stageStats.get(bottleneck.stalledStage);
      if (bucket) {
        bucket.stalledCount += 1;
      }
    }

    projectRows.push({
      spk: p.SPK,
      projectName: p['Nama Project'],
      customer: p.Customer,
      pic: p.PIC,
      status: p.Status,
      requestDate: reqStr,
      targetDate: tgtStr,
      actualDate: actStr || (p.Status === 'Selesai' ? '-' : 'Berjalan'),
      plannedDays,
      actualDays,
      varianceDays,
      completedRequired: bottleneck.completedRequired,
      totalRequired: bottleneck.totalRequired,
      stalledStage: bottleneck.stalledStage,
      longestGapLabel: bottleneck.longestGapLabel,
      longestGapDays: bottleneck.longestGapDays
    });
  });

  const stageMetrics: StageBottleneckMetric[] = activeChecklistKeys.map((key) => {
    const bucket = stageStats.get(key) || {
      gaps: [],
      stalledCount: 0,
      completedCount: 0
    };
    const sampleCount = bucket.gaps.length;
    const avgTransitionDays =
      sampleCount > 0
        ? Number((bucket.gaps.reduce((s, d) => s + d, 0) / sampleCount).toFixed(1))
        : null;
    const maxTransitionDays = sampleCount > 0 ? Math.max(...bucket.gaps) : 0;
    return {
      stageKey: key,
      avgTransitionDays,
      maxTransitionDays,
      sampleCount,
      stalledCount: bucket.stalledCount,
      completedCount: bucket.completedCount
    };
  });

  const plannedSamples = projectRows
    .map((r) => r.plannedDays)
    .filter((v): v is number => v !== null);
  const actualSamples = projectRows
    .map((r) => r.actualDays)
    .filter((v): v is number => v !== null);
  const varianceSamples = projectRows
    .map((r) => r.varianceDays)
    .filter((v): v is number => v !== null);

  const avgPlannedDays =
    plannedSamples.length > 0
      ? Number(
          (plannedSamples.reduce((s, v) => s + v, 0) / plannedSamples.length).toFixed(1)
        )
      : null;
  const avgActualDays =
    actualSamples.length > 0
      ? Number(
          (actualSamples.reduce((s, v) => s + v, 0) / actualSamples.length).toFixed(1)
        )
      : null;
  const avgVarianceDays =
    varianceSamples.length > 0
      ? Number(
          (varianceSamples.reduce((s, v) => s + v, 0) / varianceSamples.length).toFixed(1)
        )
      : null;

  const topByAvg = [...stageMetrics]
    .filter((s) => s.avgTransitionDays !== null && s.avgTransitionDays > 0)
    .sort((a, b) => (b.avgTransitionDays || 0) - (a.avgTransitionDays || 0))[0];
  const topByStalled = [...stageMetrics]
    .filter((s) => s.stalledCount > 0)
    .sort((a, b) => b.stalledCount - a.stalledCount)[0];

  projectRows.sort((a, b) => (b.varianceDays ?? -999) - (a.varianceDays ?? -999));

  return {
    stageMetrics,
    projectRows,
    summary: {
      evaluatedCount: projectRows.length,
      avgPlannedDays,
      avgActualDays,
      avgVarianceDays,
      topBottleneckStage: topByAvg ? topByAvg.stageKey : null,
      topStalledStage: topByStalled ? topByStalled.stageKey : null
    }
  };
}

// ==================== 3. ANALISA BIAYA KUALITAS (COPQ: COST vs ERROR & REVISI) ====================

export type CopqFlag = 'Overbudget & Error' | 'Error / Revisi Tinggi' | 'Overbudget' | 'Efisien';

export interface CopqProjectRow {
  key: string;
  month: string;
  customer: string;
  projectName: string;
  spk?: string;
  pic?: string;
  anggaran: number;
  realisasi: number;
  variance: number; // realisasi - anggaran (>0 overbudget)
  errorCount: number;
  errorSamples: string[];
  hasProdRevision: boolean;
  hasCustRevision: boolean;
  projectStatus?: EngineeringProject['Status'];
  copqFlag: CopqFlag;
}

function normKeyPart(val?: string): string {
  return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function computeCopqMetrics(
  projects: EngineeringProject[],
  reviewCostList: ReviewCostItem[],
  reviewErrorList: ReviewErrorItem[],
  feedbackList: DesignFeedbackItem[]
): {
  rows: CopqProjectRow[];
  summary: {
    totalAnggaran: number;
    totalRealisasi: number;
    totalOverbudget: number;
    totalErrors: number;
    revisiSpkCount: number;
    errorImpactedSpend: number;
    costRecordsCount: number;
  };
} {
  const bucketMap = new Map<string, CopqProjectRow>();

  const getOrCreate = (customer: string, projectName: string, month: string): CopqProjectRow => {
    const key = `${normKeyPart(customer)}||${normKeyPart(projectName)}`;
    const existing = bucketMap.get(key);
    if (existing) return existing;
    const created: CopqProjectRow = {
      key,
      month: month || '-',
      customer: customer || 'Unknown',
      projectName: projectName || '-',
      anggaran: 0,
      realisasi: 0,
      variance: 0,
      errorCount: 0,
      errorSamples: [],
      hasProdRevision: false,
      hasCustRevision: false,
      copqFlag: 'Efisien'
    };
    bucketMap.set(key, created);
    return created;
  };

  reviewCostList.forEach((c) => {
    const row = getOrCreate(c.customer, c.projectName, c.month);
    row.anggaran += Number(c.anggaran || 0);
    const spend = (c.pengeluaran || []).reduce((s, e) => s + Number(e.amount || 0), 0);
    row.realisasi += spend;
    if (row.month === '-' && c.month) row.month = c.month;
  });

  reviewErrorList.forEach((e) => {
    const row = getOrCreate(e.customer, e.projectName, e.month);
    const errs = e.errors || [];
    row.errorCount += errs.length;
    errs.forEach((item) => {
      const txt = [item.partName, item.feedback].filter(Boolean).join(': ');
      if (txt && row.errorSamples.length < 4) row.errorSamples.push(txt);
    });
    if (row.month === '-' && e.month) row.month = e.month;
  });

  feedbackList.forEach((f) => {
    const row = getOrCreate(f.customer, f.projectName, f.month);
    if (!f.isNoRevision) {
      if (String(f.fbProduksi || '').trim()) row.hasProdRevision = true;
      if (String(f.fbKastamer || '').trim()) row.hasCustRevision = true;
    }
    if (row.month === '-' && f.month) row.month = f.month;
  });

  projects.forEach((p) => {
    const key = `${normKeyPart(p.Customer)}||${normKeyPart(p['Nama Project'])}`;
    const existing = bucketMap.get(key);
    if (existing) {
      existing.spk = existing.spk ? `${existing.spk}, ${p.SPK}` : p.SPK;
      existing.pic = existing.pic || p.PIC;
      existing.projectStatus = p.Status;
    } else if (p.Status === 'Revisi') {
      const row = getOrCreate(p.Customer, p['Nama Project'], p.Bulan);
      row.spk = p.SPK;
      row.pic = p.PIC;
      row.projectStatus = p.Status;
    }
  });

  const rows = Array.from(bucketMap.values()).map((r) => {
    const variance = r.realisasi - r.anggaran;
    const isOver = r.anggaran > 0 && variance > 0;
    const hasQualityIssue =
      r.errorCount > 0 || r.hasProdRevision || r.hasCustRevision || r.projectStatus === 'Revisi';

    let copqFlag: CopqFlag = 'Efisien';
    if (isOver && hasQualityIssue) copqFlag = 'Overbudget & Error';
    else if (isOver) copqFlag = 'Overbudget';
    else if (hasQualityIssue) copqFlag = 'Error / Revisi Tinggi';

    return {
      ...r,
      variance,
      copqFlag
    };
  });

  rows.sort((a, b) => {
    const scoreA = (a.variance > 0 ? a.variance : 0) + a.errorCount * 500000;
    const scoreB = (b.variance > 0 ? b.variance : 0) + b.errorCount * 500000;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.realisasi - a.realisasi;
  });

  const totalAnggaran = rows.reduce((s, r) => s + r.anggaran, 0);
  const totalRealisasi = rows.reduce((s, r) => s + r.realisasi, 0);
  const totalOverbudget = rows.reduce((s, r) => s + (r.variance > 0 ? r.variance : 0), 0);
  const totalErrors = rows.reduce((s, r) => s + r.errorCount, 0);
  const revisiSpkCount = projects.filter((p) => p.Status === 'Revisi').length;
  const errorImpactedSpend = rows
    .filter((r) => r.errorCount > 0 || r.hasProdRevision || r.hasCustRevision)
    .reduce((s, r) => s + r.realisasi, 0);

  return {
    rows,
    summary: {
      totalAnggaran,
      totalRealisasi,
      totalOverbudget,
      totalErrors,
      revisiSpkCount,
      errorImpactedSpend,
      costRecordsCount: reviewCostList.length
    }
  };
}

// ==================== 4. PERFORMA & RISIKO CUSTOMER (SLA & APPROVAL) ====================

export type CustomerSlaRisk = 'Sehat' | 'Perlu Perhatian' | 'Risiko Tinggi';

export interface CustomerSlaRow {
  customer: string;
  totalSpk: number;
  activeSpk: number;
  completedSpk: number;
  onTimeCount: number;
  delayedCount: number;
  revisiCount: number;
  totalQtyDrawing: number;
  onTimeRatePercent: number | null;
  avgApprovalWaitDays: number | null;
  approvalSampleCount: number;
  standartPartCount: number;
  errorCount: number;
  custFeedbackRevisionCount: number;
  slaStatus: CustomerSlaRisk;
  projects: EngineeringProject[];
}

export function computeCustomerSlaMetrics(
  projects: EngineeringProject[],
  standartPartList: SerahTerimaStandartPartItem[],
  feedbackList: DesignFeedbackItem[],
  reviewErrorList: ReviewErrorItem[],
  referenceDate: Date = new Date(),
  calibration?: Partial<ExecutiveCalibration>
): {
  rows: CustomerSlaRow[];
  summary: {
    totalCustomers: number;
    highRiskCustomers: number;
    avgApprovalWaitDays: number | null;
    overallOnTimeRate: number | null;
  };
} {
  const projByCust = new Map<string, { label: string; list: EngineeringProject[] }>();

  projects.forEach((p) => {
    if (p.Status === 'Batal') return;
    const label = String(p.Customer || '').trim() || 'Unknown';
    const key = normKeyPart(label);
    const entry = projByCust.get(key) || { label, list: [] };
    entry.list.push(p);
    projByCust.set(key, entry);
  });

  const rows: CustomerSlaRow[] = Array.from(projByCust.entries()).map(([key, { label, list }]) => {
    let activeSpk = 0;
    let completedSpk = 0;
    let onTimeCount = 0;
    let delayedCount = 0;
    let revisiCount = 0;
    let totalQtyDrawing = 0;
    const approvalWaits: number[] = [];

    list.forEach((p) => {
      totalQtyDrawing += Number(p['Qty Drawing'] || 0);
      const delayInfo = getDelayedProjectInfo(p, referenceDate);

      if (p.Status === 'Selesai') {
        completedSpk += 1;
        if (delayInfo.isDelayed) delayedCount += 1;
        else onTimeCount += 1;
      } else {
        activeSpk += 1;
        if (p.Status === 'Revisi') revisiCount += 1;
        if (delayInfo.isDelayed) delayedCount += 1;
      }

      const konsepDate = parseMilestoneLocalDate(p['Konsep 3D/2D']);
      const appDate = parseMilestoneLocalDate(p.APPROVAL);
      if (konsepDate && appDate) {
        const diff = Math.max(
          0,
          Math.round((appDate.getTime() - konsepDate.getTime()) / MS_PER_DAY)
        );
        approvalWaits.push(diff);
      }
    });

    const standartPartCount = standartPartList.filter(
      (s) => normKeyPart(s.customer) === key
    ).length;
    const errorCount = reviewErrorList
      .filter((e) => normKeyPart(e.customer) === key)
      .reduce((s, e) => s + (e.errors?.length || 0), 0);
    const custFeedbackRevisionCount = feedbackList.filter(
      (f) => normKeyPart(f.customer) === key && !f.isNoRevision && Boolean(f.fbKastamer?.trim())
    ).length;

    const evaluated = completedSpk + list.filter((p) => p.Status !== 'Selesai' && getDelayedProjectInfo(p, referenceDate).isDelayed).length;
    const onTimeRatePercent =
      evaluated > 0 ? Math.round((onTimeCount / evaluated) * 100) : null;

    const avgApprovalWaitDays =
      approvalWaits.length > 0
        ? Number(
            (approvalWaits.reduce((s, d) => s + d, 0) / approvalWaits.length).toFixed(1)
          )
        : null;

    const maxAppWait = Math.max(1, Number(calibration?.targetApprovalWaitDays || 7));
    const warnAppWait = Math.max(1, Math.ceil(maxAppWait * 0.6));
    const minOnTime = Math.min(99, Math.max(20, Number(calibration?.minCustomerOnTimePct || 70)));

    let slaStatus: CustomerSlaRisk = 'Sehat';
    if (
      (onTimeRatePercent !== null && onTimeRatePercent < minOnTime) ||
      delayedCount >= 2 ||
      (avgApprovalWaitDays !== null && avgApprovalWaitDays >= maxAppWait) ||
      custFeedbackRevisionCount >= 2
    ) {
      slaStatus = 'Risiko Tinggi';
    } else if (
      delayedCount === 1 ||
      revisiCount >= 1 ||
      errorCount >= 2 ||
      (avgApprovalWaitDays !== null && avgApprovalWaitDays >= warnAppWait)
    ) {
      slaStatus = 'Perlu Perhatian';
    }

    return {
      customer: label,
      totalSpk: list.length,
      activeSpk,
      completedSpk,
      onTimeCount,
      delayedCount,
      revisiCount,
      totalQtyDrawing,
      onTimeRatePercent,
      avgApprovalWaitDays,
      approvalSampleCount: approvalWaits.length,
      standartPartCount,
      errorCount,
      custFeedbackRevisionCount,
      slaStatus,
      projects: list
    };
  });

  rows.sort((a, b) => {
    if (b.delayedCount !== a.delayedCount) return b.delayedCount - a.delayedCount;
    return b.totalSpk - a.totalSpk;
  });

  const highRiskCustomers = rows.filter((r) => r.slaStatus === 'Risiko Tinggi').length;
  const appSamples = rows.filter((r) => r.avgApprovalWaitDays !== null);
  const avgApprovalWaitDays =
    appSamples.length > 0
      ? Number(
          (
            appSamples.reduce((s, r) => s + (r.avgApprovalWaitDays || 0), 0) /
            appSamples.length
          ).toFixed(1)
        )
      : null;

  const rateSamples = rows.filter((r) => r.onTimeRatePercent !== null);
  const overallOnTimeRate =
    rateSamples.length > 0
      ? Math.round(
          rateSamples.reduce((s, r) => s + (r.onTimeRatePercent || 0), 0) /
            rateSamples.length
        )
      : null;

  return {
    rows,
    summary: {
      totalCustomers: rows.length,
      highRiskCustomers,
      avgApprovalWaitDays,
      overallOnTimeRate
    }
  };
}

// ==================== 5. FMEA (FAILURE MODE & EFFECTS ANALYSIS — RPN) ====================

export function clampFmeaScore(val: unknown, fallback = 5): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(10, Math.max(1, Math.round(num)));
}

export function getFmeaRiskLevel(rpn: number): {
  label: 'Kritis' | 'Tinggi' | 'Sedang' | 'Rendah';
  textClass: string;
  bgClass: string;
  borderClass: string;
} {
  if (rpn >= 200) {
    return {
      label: 'Kritis',
      textClass: 'text-rose-800',
      bgClass: 'bg-rose-50',
      borderClass: 'border-rose-300'
    };
  }
  if (rpn >= 120) {
    return {
      label: 'Tinggi',
      textClass: 'text-orange-800',
      bgClass: 'bg-orange-50',
      borderClass: 'border-orange-300'
    };
  }
  if (rpn >= 60) {
    return {
      label: 'Sedang',
      textClass: 'text-amber-800',
      bgClass: 'bg-amber-50',
      borderClass: 'border-amber-200'
    };
  }
  return {
    label: 'Rendah',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200'
  };
}

export function normalizeFmeaItem(raw: Partial<FmeaItem>, idx = 0): FmeaItem {
  const s = clampFmeaScore(raw.severity, 5);
  const o = clampFmeaScore(raw.occurrence, 4);
  const d = clampFmeaScore(raw.detection, 4);
  const rpn = s * o * d;

  const rs =
    raw.revisedSeverity !== undefined ? clampFmeaScore(raw.revisedSeverity, s) : undefined;
  const ro =
    raw.revisedOccurrence !== undefined ? clampFmeaScore(raw.revisedOccurrence, o) : undefined;
  const rd =
    raw.revisedDetection !== undefined ? clampFmeaScore(raw.revisedDetection, d) : undefined;
  const revisedRpn =
    rs !== undefined && ro !== undefined && rd !== undefined ? rs * ro * rd : undefined;

  const domain: FmeaDomain =
    raw.domain === 'Proses Kerja' ||
    raw.domain === 'Produksi' ||
    raw.domain === 'K3 / Keselamatan'
      ? raw.domain
      : 'Desain / Drawing';

  const status: DelayRcaActionStatus =
    raw.status === 'in_progress' || raw.status === 'closed' ? raw.status : 'open';

  return {
    id: String(raw.id || `fmea_${Date.now()}_${idx}`),
    code: String(raw.code || `FMEA-${String(idx + 1).padStart(3, '0')}`).trim(),
    domain,
    processOrPart: String(raw.processOrPart || '').trim(),
    failureMode: String(raw.failureMode || '').trim(),
    potentialEffect: String(raw.potentialEffect || '').trim(),
    potentialCause: String(raw.potentialCause || '').trim(),
    currentControls: String(raw.currentControls || '').trim(),
    severity: s,
    occurrence: o,
    detection: d,
    rpn,
    recommendedAction: String(raw.recommendedAction || '').trim(),
    pic: String(raw.pic || 'PIC Engineering').trim(),
    dueDate: String(raw.dueDate || '').trim(),
    actionTaken: raw.actionTaken ? String(raw.actionTaken).trim() : '',
    revisedSeverity: rs,
    revisedOccurrence: ro,
    revisedDetection: rd,
    revisedRpn,
    status,
    relatedSpk: raw.relatedSpk ? String(raw.relatedSpk).trim() : '',
    isAutoGenerated: Boolean(raw.isAutoGenerated),
    autoSourceKey: raw.autoSourceKey ? String(raw.autoSourceKey) : undefined,
    createdBy: raw.createdBy,
    createdAt: raw.createdAt,
    updatedBy: raw.updatedBy,
    updatedAt: raw.updatedAt
  };
}

export const DEFAULT_FMEA_WORKSPACE: FmeaWorkspace = {
  rpnThreshold: 120,
  items: []
};

export function normalizeFmeaWorkspace(raw?: unknown): FmeaWorkspace {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_FMEA_WORKSPACE };
  }
  const obj = raw as Partial<FmeaWorkspace>;
  const thresholdNum = Number(obj.rpnThreshold);
  const rpnThreshold =
    Number.isFinite(thresholdNum) && thresholdNum >= 20 && thresholdNum <= 500
      ? Math.round(thresholdNum)
      : 120;
  const items = Array.isArray(obj.items)
    ? (obj.items as unknown[])
        .filter((it): it is Partial<FmeaItem> => Boolean(it && typeof it === 'object'))
        .map((it, idx) => normalizeFmeaItem(it, idx))
    : [];

  items.sort((a, b) => b.rpn - a.rpn);

  return {
    rpnThreshold,
    items,
    updatedBy: obj.updatedBy,
    updatedAt: obj.updatedAt
  };
}

export function scanOperationalDataToFmea(params: {
  projects: EngineeringProject[];
  reviewErrorList: ReviewErrorItem[];
  feedbackList: DesignFeedbackItem[];
  analysis4m1eCases: Analysis4M1ECase[];
  existingItems: FmeaItem[];
  actorLabel: string;
}): {
  mergedItems: FmeaItem[];
  addedCount: number;
  updatedAutoCount: number;
} {
  const {
    projects,
    reviewErrorList,
    feedbackList,
    analysis4m1eCases,
    existingItems,
    actorLabel
  } = params;
  const nowIso = new Date().toISOString();
  const candidates: Array<Omit<FmeaItem, 'id' | 'code'>> = [];

  // 1. Scan Review Errors -> Desain / Drawing FMEA
  const allErrRecords = reviewErrorList.filter((r) => (r.errors?.length || 0) > 0);
  if (allErrRecords.length > 0) {
    const totalErr = allErrRecords.reduce((s, r) => s + r.errors.length, 0);
    const sampleParts = allErrRecords
      .flatMap((r) => r.errors.map((e) => `${r.projectName} (${e.partName})`))
      .slice(0, 3)
      .join(', ');
    const occ = totalErr >= 8 ? 8 : totalErr >= 4 ? 6 : 4;
    candidates.push({
      domain: 'Desain / Drawing',
      processOrPart: 'Detailing 2D/3D & Toleransi Assembly',
      failureMode: `Kesalahan dimensi, toleransi, atau spesifikasi part pada gambar rilis (${totalErr} temuan error)`,
      potentialEffect: 'Rework fabrikasi/machining di workshop, keterlambatan assembly, dan pembengkakan biaya produksi.',
      potentialCause: `Validasi ukuran kritis dan interferensi part belum konsisten sebelum rilis (${sampleParts || 'data Review Error'}).`,
      currentControls: 'Pengecekan mandiri oleh Drafter/Designer sebelum serah terima.',
      severity: 8,
      occurrence: occ,
      detection: 5,
      rpn: 8 * occ * 5,
      recommendedAction:
        'Terapkan checklist verifikasi toleransi GD&T & clash check 3D wajib ditandatangani Lead sebelum status Selesai.',
      pic: 'Lead Engineer & Drafter',
      dueDate: '',
      status: 'open',
      isAutoGenerated: true,
      autoSourceKey: 'auto_fmea_review_errors',
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  }

  // 2. Scan Production & Customer Revisions -> Proses Kerja / Desain
  const prodRevCount = feedbackList.filter(
    (f) => !f.isNoRevision && Boolean(f.fbProduksi?.trim())
  ).length;
  const custRevCount = feedbackList.filter(
    (f) => !f.isNoRevision && Boolean(f.fbKastamer?.trim())
  ).length;

  if (prodRevCount > 0 || custRevCount > 0) {
    const occ = prodRevCount + custRevCount >= 5 ? 7 : 5;
    candidates.push({
      domain: 'Proses Kerja',
      processOrPart: 'Konsep 3D/2D & Approval Kastamer / Produksi',
      failureMode: `Revisi desain setelah rilis konsep (${custRevCount} feedback kastamer, ${prodRevCount} feedback produksi)`,
      potentialEffect: 'Pengulangan jam kerja engineering, penundaan jadwal pengiriman, dan perubahan BOM mendadak.',
      potentialCause: 'Design freeze dan review manufacturability dengan produksi/kastamer belum terkunci di awal.',
      currentControls: 'Review konsep ad-hoc saat pelanggan atau produksi memberi catatan.',
      severity: 7,
      occurrence: occ,
      detection: 5,
      rpn: 7 * occ * 5,
      recommendedAction:
        'Wajibkan berita acara freeze konsep 3D dan mini-DFM review bersama tim Produksi sebelum tahap 2D detail.',
      pic: 'Designer & Marketing/Produksi',
      dueDate: '',
      status: 'open',
      isAutoGenerated: true,
      autoSourceKey: 'auto_fmea_design_revisions',
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  }

  // 3. Scan Delayed / Overdue SPKs -> Proses Kerja
  const delayedSpks = projects.filter((p) => getDelayedProjectInfo(p).isDelayed);
  if (delayedSpks.length > 0) {
    const overdueActive = delayedSpks.filter((p) => p.Status !== 'Selesai');
    const occ = overdueActive.length >= 4 ? 7 : 5;
    candidates.push({
      domain: 'Proses Kerja',
      processOrPart: 'Penjadwalan Kapasitas SPK & Tracking Milestone',
      failureMode: `Keterlambatan penyelesaian SPK melewati Target Design (${delayedSpks.length} SPK terdampak)`,
      potentialEffect: 'Keterlambatan rilis ke workshop, antrean fabrikasi menumpuk, dan risiko denda/komplain delivery.',
      potentialCause: 'Penumpukan beban Qty Drawing pada PIC tertentu dan ketergantungan approval eksternal tanpa eskalasi H-3.',
      currentControls: 'Pemantauan tanggal Target Design secara manual di tabel Monitoring.',
      severity: 7,
      occurrence: occ,
      detection: 4,
      rpn: 7 * occ * 4,
      recommendedAction:
        'Gunakan dashboard Beban Kerja PIC untuk leveling mingguan dan aktifkan eskalasi wajib untuk proyek H-3/Overdue.',
      pic: 'Manager & Supervisor Engineering',
      dueDate: '',
      status: overdueActive.length === 0 ? 'closed' : 'in_progress',
      relatedSpk: overdueActive[0]?.SPK || delayedSpks[0]?.SPK,
      isAutoGenerated: true,
      autoSourceKey: 'auto_fmea_schedule_delay',
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  }

  // 4. Scan K3 / Safety & High-Risk 4M+1E Cases -> K3 / Keselamatan & Produksi
  const k3Cases = analysis4m1eCases.filter(
    (c) => c.domain === 'K3 / Keselamatan' || c.severity === 'Kritis' || c.severity === 'Tinggi'
  );
  if (k3Cases.length > 0) {
    k3Cases.slice(0, 3).forEach((c) => {
      const sev = c.severity === 'Kritis' ? 9 : c.severity === 'Tinggi' ? 8 : 6;
      const occ = c.status === 'closed' ? 3 : 5;
      const det = c.domain === 'K3 / Keselamatan' ? 5 : 4;
      candidates.push({
        domain: c.domain === 'K3 / Keselamatan' ? 'K3 / Keselamatan' : 'Produksi',
        processOrPart: `${c.location} · ${c.title}`,
        failureMode: c.description || c.title,
        potentialEffect:
          c.domain === 'K3 / Keselamatan'
            ? 'Potensi kecelakaan kerja, cedera operator/engineer, atau penghentian area kerja.'
            : 'Gangguan kelancaran produksi / proses kerja dan penurunan kualitas hasil.',
        potentialCause: c.rootCause || c.why1 || 'Pengendalian standar 4M+1E belum konsisten.',
        currentControls: 'Inspeksi rutin 5R/K3 dan koordinasi pengawas lapangan.',
        severity: sev,
        occurrence: occ,
        detection: det,
        rpn: sev * occ * det,
        recommendedAction: c.preventiveAction || c.correctiveAction || 'Perketat SOP & APD area kerja.',
        pic: c.pic || 'Tim HSE & Engineering',
        dueDate: c.dueDate || '',
        status: c.status,
        relatedSpk: c.relatedSpk,
        isAutoGenerated: true,
        autoSourceKey: `auto_fmea_from_4m1e_${c.id}`,
        createdBy: 'Analisa Otomatis',
        createdAt: nowIso
      });
    });
  } else {
    // Baseline K3 preventive entry if no K3 issue exists yet
    candidates.push({
      domain: 'K3 / Keselamatan',
      processOrPart: 'Ergonomi Workstation CAD & Area Review Workshop',
      failureMode: 'Kelelahan ergonomi / gangguan keselamatan saat inspeksi lapangan workshop',
      potentialEffect: 'Penurunan konsentrasi drafter atau risiko insiden K3 ringan saat cek unit produksi.',
      potentialCause: 'Durasi kerja depan monitor tanpa jeda serta kepatuhan APD saat kunjungan workshop belum diaudit berkala.',
      currentControls: 'Himbauan safety induction dan penggunaan APD standar workshop.',
      severity: 7,
      occurrence: 3,
      detection: 4,
      rpn: 84,
      recommendedAction: 'Audit ergonomi workstation dan kelengkapan APD tim Engineering setiap bulan.',
      pic: 'Manager & Tim HSE',
      dueDate: '',
      status: 'open',
      isAutoGenerated: true,
      autoSourceKey: 'auto_fmea_k3_baseline',
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  }

  const byAutoKey = new Map<string, FmeaItem>();
  existingItems.forEach((it) => {
    if (it.autoSourceKey) byAutoKey.set(it.autoSourceKey, it);
  });

  let addedCount = 0;
  let updatedAutoCount = 0;
  const nextList = [...existingItems];
  let nextNum = existingItems.length + 1;

  candidates.forEach((cand) => {
    const existing = cand.autoSourceKey ? byAutoKey.get(cand.autoSourceKey) : undefined;
    if (!existing) {
      nextList.unshift({
        ...cand,
        id: `fmea_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: `FMEA-${String(nextNum).padStart(3, '0')}`,
        updatedBy: actorLabel,
        updatedAt: nowIso
      });
      nextNum += 1;
      addedCount += 1;
    } else if (!existing.updatedBy || existing.updatedBy === 'Analisa Otomatis') {
      const idx = nextList.findIndex((x) => x.id === existing.id);
      if (idx >= 0) {
        nextList[idx] = {
          ...existing,
          ...cand,
          id: existing.id,
          code: existing.code,
          updatedBy: 'Analisa Otomatis',
          updatedAt: nowIso
        };
        updatedAutoCount += 1;
      }
    }
  });

  nextList.sort((a, b) => b.rpn - a.rpn);
  return { mergedItems: nextList, addedCount, updatedAutoCount };
}
