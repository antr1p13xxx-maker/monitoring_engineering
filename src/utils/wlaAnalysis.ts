import {
  ChecklistKey,
  EngineeringProject,
  ExecutiveCalibration,
  FourM1EDelegationTask,
  StaffAccount,
  WlaConfig,
  WlaLoadStatus,
  WlaNormSettings,
  WlaPeriodMode,
  WlaRoutineCategory,
  WlaRoutineFrequency,
  WlaRoutineTask,
} from '../types/engineering';
import { getProjectChecklistProgress } from '../data/initialData';

export const WLA_ROUTINE_CATEGORIES: WlaRoutineCategory[] = [
  'Meeting',
  'Administrasi',
  'Kaizen / 5R',
  'Support Produksi',
  'Survey / Gemba',
  'Training / Coaching',
  'Lainnya',
];

export const WLA_ROUTINE_FREQUENCIES: WlaRoutineFrequency[] = [
  'harian',
  'mingguan',
  'bulanan',
  'kuartalan',
];

export const DEFAULT_WLA_NORMS: WlaNormSettings = {
  workingDaysPerMonth: 22,
  hoursPerDay: 8,
  allowancePct: 15,
  hoursPerActiveSpk: 4,
  hoursPerRevisionSpk: 3,
  hoursPerDrawingSheet: 1.2,
  hoursPerDelegationTask: 3,
  useRemainingChecklistWeight: true,
  includeManagers: false,
};

export const DEFAULT_WLA_ROUTINE_TASKS: WlaRoutineTask[] = [
  {
    id: 'wla_rt_daily_brief',
    title: 'Daily Briefing & Koordinasi Tim',
    category: 'Meeting',
    assigneeName: 'ALL',
    hoursPerOccurrence: 0.5,
    frequency: 'harian',
    isActive: true,
    notes: 'Standup harian & sinkronisasi jadwal SPK',
  },
  {
    id: 'wla_rt_5r_kaizen',
    title: '5R Area Kerja & Kaizen Engineering',
    category: 'Kaizen / 5R',
    assigneeName: 'ALL',
    hoursPerOccurrence: 1.5,
    frequency: 'mingguan',
    isActive: true,
    notes: 'Kerapian file CAD, standardisasi library & improvement',
  },
  {
    id: 'wla_rt_admin_doc',
    title: 'Administrasi Drawing, Arsip & Serah Terima',
    category: 'Administrasi',
    assigneeName: 'ALL',
    hoursPerOccurrence: 4,
    frequency: 'bulanan',
    isActive: true,
    notes: 'Pengarsipan dokumen, update tracker & checklist',
  },
];

export const DEFAULT_WLA_CONFIG: WlaConfig = {
  norms: { ...DEFAULT_WLA_NORMS },
  routineTasks: DEFAULT_WLA_ROUTINE_TASKS.map((t) => ({ ...t })),
};

function clampNum(v: unknown, def: number, min: number, max: number, decimals = 0): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  const clamped = Math.min(max, Math.max(min, n));
  if (decimals <= 0) return Math.round(clamped);
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function normalizeWlaNorms(raw?: unknown): WlaNormSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WLA_NORMS };
  }
  const obj = raw as Partial<WlaNormSettings>;
  return {
    workingDaysPerMonth: clampNum(obj.workingDaysPerMonth, DEFAULT_WLA_NORMS.workingDaysPerMonth, 1, 31, 0),
    hoursPerDay: clampNum(obj.hoursPerDay, DEFAULT_WLA_NORMS.hoursPerDay, 1, 16, 1),
    allowancePct: clampNum(obj.allowancePct, DEFAULT_WLA_NORMS.allowancePct, 0, 50, 0),
    hoursPerActiveSpk: clampNum(obj.hoursPerActiveSpk, DEFAULT_WLA_NORMS.hoursPerActiveSpk, 0, 80, 1),
    hoursPerRevisionSpk: clampNum(obj.hoursPerRevisionSpk, DEFAULT_WLA_NORMS.hoursPerRevisionSpk, 0, 80, 1),
    hoursPerDrawingSheet: clampNum(obj.hoursPerDrawingSheet, DEFAULT_WLA_NORMS.hoursPerDrawingSheet, 0, 20, 2),
    hoursPerDelegationTask: clampNum(obj.hoursPerDelegationTask, DEFAULT_WLA_NORMS.hoursPerDelegationTask, 0, 40, 1),
    useRemainingChecklistWeight:
      typeof obj.useRemainingChecklistWeight === 'boolean'
        ? obj.useRemainingChecklistWeight
        : DEFAULT_WLA_NORMS.useRemainingChecklistWeight,
    includeManagers:
      typeof obj.includeManagers === 'boolean'
        ? obj.includeManagers
        : DEFAULT_WLA_NORMS.includeManagers,
  };
}

export function normalizeWlaRoutineTask(raw: Partial<WlaRoutineTask>, idx = 0): WlaRoutineTask {
  const category: WlaRoutineCategory = WLA_ROUTINE_CATEGORIES.includes(
    raw.category as WlaRoutineCategory
  )
    ? (raw.category as WlaRoutineCategory)
    : 'Lainnya';
  const frequency: WlaRoutineFrequency = WLA_ROUTINE_FREQUENCIES.includes(
    raw.frequency as WlaRoutineFrequency
  )
    ? (raw.frequency as WlaRoutineFrequency)
    : 'bulanan';

  return {
    id: String(raw.id || `wla_rt_${Date.now()}_${idx}`),
    title: String(raw.title || 'Aktivitas Rutin').trim(),
    category,
    assigneeName: String(raw.assigneeName || 'ALL').trim() || 'ALL',
    hoursPerOccurrence: clampNum(raw.hoursPerOccurrence, 1, 0.1, 200, 2),
    frequency,
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : true,
    notes: raw.notes ? String(raw.notes).trim() : '',
  };
}

export function normalizeWlaConfig(raw?: unknown): WlaConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      norms: { ...DEFAULT_WLA_NORMS },
      routineTasks: DEFAULT_WLA_ROUTINE_TASKS.map((t) => ({ ...t })),
    };
  }
  const obj = raw as Partial<WlaConfig>;
  const routineTasks = Array.isArray(obj.routineTasks)
    ? (obj.routineTasks as unknown[])
        .filter((it): it is Partial<WlaRoutineTask> => Boolean(it && typeof it === 'object'))
        .map((it, idx) => normalizeWlaRoutineTask(it, idx))
    : DEFAULT_WLA_ROUTINE_TASKS.map((t) => ({ ...t }));

  return {
    norms: normalizeWlaNorms(obj.norms),
    routineTasks,
    updatedBy: obj.updatedBy,
    updatedAt: obj.updatedAt,
  };
}

export function getPeriodFactor(period: WlaPeriodMode): number {
  switch (period) {
    case 'weekly':
      return 1 / 4.3333;
    case 'quarterly':
      return 3;
    case 'yearly':
      return 12;
    case 'monthly':
    default:
      return 1;
  }
}

export function getEffectiveMonthlyHoursPerPerson(norms: WlaNormSettings): number {
  const gross = norms.workingDaysPerMonth * norms.hoursPerDay;
  const eff = gross * (1 - norms.allowancePct / 100);
  return Math.round(eff * 10) / 10;
}

export function getRoutineTaskHoursForPeriod(
  task: WlaRoutineTask,
  norms: WlaNormSettings,
  period: WlaPeriodMode
): number {
  if (!task.isActive) return 0;
  let monthlyHours = 0;
  switch (task.frequency) {
    case 'harian':
      monthlyHours = task.hoursPerOccurrence * norms.workingDaysPerMonth;
      break;
    case 'mingguan':
      monthlyHours = task.hoursPerOccurrence * 4.3333;
      break;
    case 'kuartalan':
      monthlyHours = task.hoursPerOccurrence / 3;
      break;
    case 'bulanan':
    default:
      monthlyHours = task.hoursPerOccurrence;
      break;
  }
  return Math.round(monthlyHours * getPeriodFactor(period) * 10) / 10;
}

export interface WlaProjectContribution {
  project: EngineeringProject;
  spk: string;
  projectName: string;
  customer: string;
  status: string;
  qtyDrawing: number;
  progressPct: number;
  remainingFactor: number;
  splitCount: number;
  spkHours: number;
  drawingHours: number;
  totalHours: number;
  isOverdue: boolean;
}

export interface WlaDelegationContribution {
  task: FourM1EDelegationTask;
  hours: number;
  isOverdue: boolean;
}

export interface WlaRoutineContribution {
  task: WlaRoutineTask;
  hours: number;
}

export interface WlaStaffRow {
  key: string;
  staffId?: string;
  name: string;
  role: string;
  isRegisteredAccount: boolean;
  // Counts
  activeSpkCount: number;
  inProgressCount: number;
  revisiCount: number;
  overdueSpkCount: number;
  completedSpkCount: number;
  activeQtyDrawing: number;
  openDelegationCount: number;
  routineTaskCount: number;
  // Hours breakdown
  spkLoadHours: number;
  drawingLoadHours: number;
  delegationLoadHours: number;
  routineLoadHours: number;
  totalLoadHours: number;
  availableHours: number;
  gapHours: number; // positive = excess load (deficit capacity), negative = spare hours
  // Formal WLA KPIs
  utilizationPct: number;
  fteRequired: number;
  status: WlaLoadStatus;
  isCalibratedOverload: boolean;
  // Drill-down
  projectContributions: WlaProjectContribution[];
  delegationContributions: WlaDelegationContribution[];
  routineContributions: WlaRoutineContribution[];
}

export interface WlaRebalanceSuggestion {
  id: string;
  fromStaff: string;
  fromUtilPct: number;
  fromNewUtilPct: number;
  toStaff: string;
  toUtilPct: number;
  toNewUtilPct: number;
  spk: string;
  projectName: string;
  qtyDrawing: number;
  estimatedHours: number;
}

export interface WlaTeamSummary {
  totalStaff: number;
  totalAvailableHours: number;
  totalLoadHours: number;
  totalSpkHours: number;
  totalDrawingHours: number;
  totalDelegationHours: number;
  totalRoutineHours: number;
  avgUtilizationPct: number;
  totalFteRequired: number;
  fteGap: number; // positive = need extra FTE, negative = spare FTE
  hoursGap: number;
  underloadCount: number;
  optimalCount: number;
  highCount: number;
  overloadCount: number;
  calibratedOverloadCount: number;
  recommendation: 'need_hiring_or_ot' | 'rebalance' | 'optimal' | 'excess_capacity';
}

export interface WlaAnalysisResult {
  period: WlaPeriodMode;
  effectiveMonthlyHours: number;
  effectivePeriodHours: number;
  rows: WlaStaffRow[];
  summary: WlaTeamSummary;
  rebalanceSuggestions: WlaRebalanceSuggestion[];
}

function normalizeName(v?: string): string {
  return String(v || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function splitPicField(raw?: string): string[] {
  const s = String(raw || '').trim();
  if (!s || s === '-') return [];
  return s
    .split(/[,/&+]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== '-');
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function isProjectOverdue(targetDesign: string | undefined, status: string, todayIso: string): boolean {
  if (status === 'Selesai' || status === 'Batal') return false;
  const raw = String(targetDesign || '').trim();
  if (!raw || !/^\d{4}-\d{2}-\d{2}/.test(raw)) return false;
  return raw.slice(0, 10) < todayIso;
}

function getLocalTodayIso(d = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function classifyWlaStatus(utilizationPct: number): WlaLoadStatus {
  if (utilizationPct > 100) return 'Overload';
  if (utilizationPct > 85) return 'Tinggi';
  if (utilizationPct >= 60) return 'Optimal';
  return 'Underload';
}

export function computeWlaAnalysis(params: {
  projects: EngineeringProject[];
  staffAccounts: StaffAccount[];
  delegationTasks: FourM1EDelegationTask[];
  activeChecklistKeys: ChecklistKey[];
  config: WlaConfig;
  calibration: ExecutiveCalibration;
  period: WlaPeriodMode;
  referenceDate?: Date;
}): WlaAnalysisResult {
  const {
    projects,
    staffAccounts,
    delegationTasks,
    activeChecklistKeys,
    config,
    calibration,
    period,
  } = params;
  const norms = normalizeWlaNorms(config.norms);
  const routineTasks = config.routineTasks || [];
  const todayIso = getLocalTodayIso(params.referenceDate);
  const periodFactor = getPeriodFactor(period);
  const effectiveMonthlyHours = getEffectiveMonthlyHoursPerPerson(norms);
  const effectivePeriodHours = Math.max(1, round1(effectiveMonthlyHours * periodFactor));

  interface RosterEntry {
    key: string;
    staffId?: string;
    name: string;
    role: string;
    isRegisteredAccount: boolean;
    projectContributions: WlaProjectContribution[];
    delegationContributions: WlaDelegationContribution[];
    routineContributions: WlaRoutineContribution[];
    completedSpkCount: number;
  }

  // Build roster of registered active staff accounts
  const rosterMap = new Map<string, RosterEntry>();

  const eligibleAccounts = staffAccounts.filter((acc) => {
    if (!acc.isActive) return false;
    if (acc.role === 'Tamu') return false;
    if (!norms.includeManagers && acc.role === 'Manager') return false;
    return true;
  });

  eligibleAccounts.forEach((acc) => {
    const k = normalizeName(acc.name);
    if (!k || rosterMap.has(k)) return;
    rosterMap.set(k, {
      key: k,
      staffId: acc.id,
      name: acc.name.trim(),
      role: acc.role,
      isRegisteredAccount: true,
      projectContributions: [],
      delegationContributions: [],
      routineContributions: [],
      completedSpkCount: 0,
    });
  });

  const excludedManagerNames = new Set(
    staffAccounts
      .filter((a) => a.isActive && (a.role === 'Manager' || a.role === 'Tamu'))
      .map((a) => normalizeName(a.name))
  );

  const ensureRosterEntry = (displayName: string): RosterEntry | null => {
    const k = normalizeName(displayName);
    if (!k) return null;
    if (!norms.includeManagers && excludedManagerNames.has(k)) return null;
    const existing = rosterMap.get(k);
    if (existing) return existing;
    const created = {
      key: k,
      name: displayName.trim(),
      role: 'PIC',
      isRegisteredAccount: false,
      projectContributions: [],
      delegationContributions: [],
      routineContributions: [],
      completedSpkCount: 0,
    };
    rosterMap.set(k, created);
    return created;
  };

  // Match projects to PIC(s) — split load evenly if multiple PICs are listed
  projects.forEach((proj) => {
    if (proj.Status === 'Batal') return;
    const parts = splitPicField(proj.PIC);
    const picNames = parts.length > 0 ? parts : ['Belum Ditugaskan'];

    if (proj.Status === 'Selesai') {
      picNames.forEach((picName) => {
        const entry = rosterMap.get(normalizeName(picName));
        if (entry) entry.completedSpkCount += 1;
      });
      return;
    }

    const targets = picNames
      .map((name) => ensureRosterEntry(name))
      .filter((e): e is RosterEntry => e !== null);

    if (targets.length === 0) return;

    const splitCount = targets.length;
    const baseSpkHours =
      proj.Status === 'Revisi' ? norms.hoursPerRevisionSpk : norms.hoursPerActiveSpk;
    const qty = Math.max(0, Number(proj['Qty Drawing'] || 0));
    const prog = getProjectChecklistProgress(proj, activeChecklistKeys);
    const remainingFactor = norms.useRemainingChecklistWeight
      ? Math.max(0.2, (100 - prog.percent) / 100)
      : 1;
    const fullDrawingHours = qty * norms.hoursPerDrawingSheet * remainingFactor;

    const spkHours = round1(baseSpkHours / splitCount);
    const drawingHours = round1(fullDrawingHours / splitCount);
    const totalHours = round1(spkHours + drawingHours);
    const overdue = isProjectOverdue(proj['Target Design'], proj.Status, todayIso);

    targets.forEach((target) => {
      target.projectContributions.push({
        project: proj,
        spk: proj.SPK || '-',
        projectName: proj['Nama Project'] || '-',
        customer: proj.Kastamer || '-',
        status: proj.Status,
        qtyDrawing: qty,
        progressPct: prog.percent,
        remainingFactor: Math.round(remainingFactor * 100) / 100,
        splitCount,
        spkHours,
        drawingHours,
        totalHours,
        isOverdue: overdue,
      });
    });
  });

  // Match open 4M+1E delegation tasks
  delegationTasks.forEach((task) => {
    if (task.status === 'closed') return;
    let matched = Array.from(rosterMap.values()).find(
      (r) =>
        (task.assigneeStaffId && r.staffId === task.assigneeStaffId) ||
        normalizeName(task.assigneeName) === r.key
    );
    if (!matched && task.assigneeName) {
      matched = ensureRosterEntry(task.assigneeName) || undefined;
    }
    if (!matched) return;
    const overdue = Boolean(task.dueDate && task.dueDate.slice(0, 10) < todayIso);
    matched.delegationContributions.push({
      task,
      hours: round1(norms.hoursPerDelegationTask),
      isOverdue: overdue,
    });
  });

  // Match active routine / non-SPK tasks
  rosterMap.forEach((entry) => {
    routineTasks.forEach((rt) => {
      if (!rt.isActive) return;
      const isAll = !rt.assigneeName || rt.assigneeName === 'ALL';
      if (!isAll && normalizeName(rt.assigneeName) !== entry.key) return;
      const hrs = getRoutineTaskHoursForPeriod(rt, norms, period);
      if (hrs > 0) {
        entry.routineContributions.push({ task: rt, hours: hrs });
      }
    });
  });

  // Convert roster map into sorted WLA rows
  const roleRank: Record<string, number> = {
    Manager: 0,
    Supervisor: 1,
    Lead: 2,
    Designer: 3,
    Drafter: 4,
    PIC: 5,
  };

  const rows: WlaStaffRow[] = Array.from(rosterMap.values())
    .map((entry) => {
      const spkLoadHours = round1(
        entry.projectContributions.reduce((acc, c) => acc + c.spkHours, 0)
      );
      const drawingLoadHours = round1(
        entry.projectContributions.reduce((acc, c) => acc + c.drawingHours, 0)
      );
      const delegationLoadHours = round1(
        entry.delegationContributions.reduce((acc, c) => acc + c.hours, 0)
      );
      const routineLoadHours = round1(
        entry.routineContributions.reduce((acc, c) => acc + c.hours, 0)
      );
      const totalLoadHours = round1(
        spkLoadHours + drawingLoadHours + delegationLoadHours + routineLoadHours
      );
      const availableHours = effectivePeriodHours;
      const gapHours = round1(totalLoadHours - availableHours);
      const utilizationPct =
        availableHours > 0 ? Math.round((totalLoadHours / availableHours) * 100) : 0;
      const fteRequired =
        availableHours > 0 ? Math.round((totalLoadHours / availableHours) * 100) / 100 : 0;

      const activeSpkCount = entry.projectContributions.length;
      const inProgressCount = entry.projectContributions.filter(
        (c) => c.status !== 'Revisi'
      ).length;
      const revisiCount = entry.projectContributions.filter(
        (c) => c.status === 'Revisi'
      ).length;
      const overdueSpkCount = entry.projectContributions.filter((c) => c.isOverdue).length;
      const activeQtyDrawing = entry.projectContributions.reduce(
        (acc, c) => acc + Math.round(c.qtyDrawing / c.splitCount),
        0
      );

      const isCalibratedOverload =
        overdueSpkCount >= 2 ||
        activeSpkCount >= calibration.maxActiveSpkPerPic ||
        activeQtyDrawing >= calibration.maxActiveQtyPerPic;

      return {
        key: entry.key,
        staffId: entry.staffId,
        name: entry.name,
        role: entry.role,
        isRegisteredAccount: entry.isRegisteredAccount,
        activeSpkCount,
        inProgressCount,
        revisiCount,
        overdueSpkCount,
        completedSpkCount: entry.completedSpkCount,
        activeQtyDrawing,
        openDelegationCount: entry.delegationContributions.length,
        routineTaskCount: entry.routineContributions.length,
        spkLoadHours,
        drawingLoadHours,
        delegationLoadHours,
        routineLoadHours,
        totalLoadHours,
        availableHours,
        gapHours,
        utilizationPct,
        fteRequired,
        status: classifyWlaStatus(utilizationPct),
        isCalibratedOverload,
        projectContributions: [...entry.projectContributions].sort(
          (a, b) => b.totalHours - a.totalHours
        ),
        delegationContributions: entry.delegationContributions,
        routineContributions: entry.routineContributions,
      };
    })
    .sort((a, b) => {
      if (b.utilizationPct !== a.utilizationPct) return b.utilizationPct - a.utilizationPct;
      const ra = roleRank[a.role] ?? 9;
      const rb = roleRank[b.role] ?? 9;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

  // Compute team summary (exclude synthetic 'Belum Ditugaskan' from available staff FTE denominator)
  const countableStaff = rows.filter((r) => r.key !== 'belum ditugaskan');
  const totalStaff = countableStaff.length;
  const totalAvailableHours = round1(totalStaff * effectivePeriodHours);
  const totalSpkHours = round1(rows.reduce((acc, r) => acc + r.spkLoadHours, 0));
  const totalDrawingHours = round1(rows.reduce((acc, r) => acc + r.drawingLoadHours, 0));
  const totalDelegationHours = round1(rows.reduce((acc, r) => acc + r.delegationLoadHours, 0));
  const totalRoutineHours = round1(rows.reduce((acc, r) => acc + r.routineLoadHours, 0));
  const totalLoadHours = round1(
    totalSpkHours + totalDrawingHours + totalDelegationHours + totalRoutineHours
  );
  const avgUtilizationPct =
    totalAvailableHours > 0 ? Math.round((totalLoadHours / totalAvailableHours) * 100) : 0;
  const totalFteRequired =
    effectivePeriodHours > 0
      ? Math.round((totalLoadHours / effectivePeriodHours) * 100) / 100
      : 0;
  const fteGap = Math.round((totalFteRequired - totalStaff) * 100) / 100;
  const hoursGap = round1(totalLoadHours - totalAvailableHours);

  const underloadCount = countableStaff.filter((r) => r.status === 'Underload').length;
  const optimalCount = countableStaff.filter((r) => r.status === 'Optimal').length;
  const highCount = countableStaff.filter((r) => r.status === 'Tinggi').length;
  const overloadCount = countableStaff.filter((r) => r.status === 'Overload').length;
  const calibratedOverloadCount = countableStaff.filter((r) => r.isCalibratedOverload).length;

  let recommendation: WlaTeamSummary['recommendation'] = 'optimal';
  if (avgUtilizationPct > 100 || fteGap >= 0.5) {
    recommendation = 'need_hiring_or_ot';
  } else if (overloadCount > 0 && (underloadCount > 0 || optimalCount > 0)) {
    recommendation = 'rebalance';
  } else if (avgUtilizationPct < 60 && totalStaff > 0) {
    recommendation = 'excess_capacity';
  }

  // Generate smart rebalancing suggestions (from overloaded/unassigned to staff with spare headroom)
  const rebalanceSuggestions: WlaRebalanceSuggestion[] = [];
  const simulatedHours = new Map<string, number>();
  rows.forEach((r) => simulatedHours.set(r.key, r.totalLoadHours));

  const overloaded = rows
    .filter((r) => r.utilizationPct > 100 || r.key === 'belum ditugaskan')
    .sort((a, b) => b.utilizationPct - a.utilizationPct);
  const receivers = countableStaff
    .filter((r) => r.utilizationPct < 80)
    .sort((a, b) => a.utilizationPct - b.utilizationPct);

  for (const donor of overloaded) {
    if (receivers.length === 0) break;
    // Prefer single-PIC SPKs with lower progress so handover cost is lower
    const candidates = donor.projectContributions
      .filter((c) => c.splitCount === 1 && c.totalHours > 0)
      .sort((a, b) => a.progressPct - b.progressPct);

    for (const cand of candidates) {
      if (rebalanceSuggestions.length >= 6) break;
      const donorCur = simulatedHours.get(donor.key) || 0;
      const donorUtil =
        effectivePeriodHours > 0 ? Math.round((donorCur / effectivePeriodHours) * 100) : 0;
      if (donor.key !== 'belum ditugaskan' && donorUtil <= 95) break;

      const bestReceiver = receivers
        .map((r) => ({
          row: r,
          curHrs: simulatedHours.get(r.key) || 0,
        }))
        .filter((x) => {
          const afterUtil = ((x.curHrs + cand.totalHours) / effectivePeriodHours) * 100;
          return afterUtil <= 95;
        })
        .sort((a, b) => a.curHrs - b.curHrs)[0];

      if (!bestReceiver) continue;

      const donorAfter = round1(donorCur - cand.totalHours);
      const recvAfter = round1(bestReceiver.curHrs + cand.totalHours);
      rebalanceSuggestions.push({
        id: `rb_${donor.key}_${bestReceiver.row.key}_${cand.spk}`,
        fromStaff: donor.name,
        fromUtilPct: donorUtil,
        fromNewUtilPct: Math.round((donorAfter / effectivePeriodHours) * 100),
        toStaff: bestReceiver.row.name,
        toUtilPct: Math.round((bestReceiver.curHrs / effectivePeriodHours) * 100),
        toNewUtilPct: Math.round((recvAfter / effectivePeriodHours) * 100),
        spk: cand.spk,
        projectName: cand.projectName,
        qtyDrawing: cand.qtyDrawing,
        estimatedHours: cand.totalHours,
      });
      simulatedHours.set(donor.key, donorAfter);
      simulatedHours.set(bestReceiver.row.key, recvAfter);
    }
  }

  return {
    period,
    effectiveMonthlyHours,
    effectivePeriodHours,
    rows,
    summary: {
      totalStaff,
      totalAvailableHours,
      totalLoadHours,
      totalSpkHours,
      totalDrawingHours,
      totalDelegationHours,
      totalRoutineHours,
      avgUtilizationPct,
      totalFteRequired,
      fteGap,
      hoursGap,
      underloadCount,
      optimalCount,
      highCount,
      overloadCount,
      calibratedOverloadCount,
      recommendation,
    },
    rebalanceSuggestions,
  };
}
