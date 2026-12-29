import {
  ChecklistKey,
  ChecklistScheduleItem,
  ChecklistScheduleMap,
  EngineeringProject,
} from '../types/engineering';
import { getProjectRequiredChecklists } from '../data/initialData';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type ScheduleRowStatus =
  | 'done_ontime'
  | 'done_late'
  | 'overdue'
  | 'due_soon'
  | 'in_progress'
  | 'planned'
  | 'unscheduled';

export type ProjectScheduleHealth =
  | 'done_ontime'
  | 'done_late'
  | 'overdue'
  | 'due_soon'
  | 'on_track'
  | 'unscheduled'
  | 'no_checklist';

export interface ProjectScheduleRow {
  key: ChecklistKey;
  label: string;
  orderIndex: number;
  planStart: string;
  planEnd: string;
  actualDate: string;
  pic: string;
  note: string;
  status: ScheduleRowStatus;
  /** Positive = days late, negative = days ahead/remaining, null = not applicable */
  daysDelta: number | null;
}

export interface ProjectScheduleSummary {
  total: number;
  scheduled: number;
  done: number;
  doneOnTime: number;
  doneLate: number;
  overdue: number;
  dueSoon: number;
  unscheduled: number;
  progressPct: number;
  health: ProjectScheduleHealth;
  spanStart: string;
  spanEnd: string;
}

/**
 * Parse YYYY-MM-DD, DD/MM/YYYY, or ISO strings into UTC epoch midnight ms.
 */
export function parseScheduleDateMs(raw?: string | null): number | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;

  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return Date.UTC(y, m - 1, d);
    }
  }

  const dmyMatch = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return Date.UTC(y, m - 1, d);
    }
  }

  return null;
}

export function msToIsoDate(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayUtcMs(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

export function diffDays(aMs: number, bMs: number): number {
  return Math.round((aMs - bMs) / MS_PER_DAY);
}

export function formatScheduleShortDate(raw?: string | null): string {
  const ms = parseScheduleDateMs(raw);
  if (ms === null) return '-';
  const dt = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${dt.getUTCDate()} ${months[dt.getUTCMonth()]}`;
}

export function formatScheduleFullDate(raw?: string | null): string {
  const ms = parseScheduleDateMs(raw);
  if (ms === null) return '-';
  const dt = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${String(dt.getUTCDate()).padStart(2, '0')} ${months[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

/**
 * Determine clean YYYY-MM-DD start and end boundaries for a project's schedule.
 */
export function getProjectScheduleBounds(project: EngineeringProject): {
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
  endSource: 'target' | 'delivery' | 'fallback';
} {
  const reqMs = parseScheduleDateMs(project['Permintaan Drawing/Design']);
  const targetMs = parseScheduleDateMs(project['Target Design']);
  const deliveryMs = parseScheduleDateMs(project['Delivery Time']);
  const todayMs = getTodayUtcMs();

  let startMs = reqMs ?? (targetMs ? targetMs - 7 * MS_PER_DAY : deliveryMs ? deliveryMs - 14 * MS_PER_DAY : todayMs);
  let endMs: number;
  let endSource: 'target' | 'delivery' | 'fallback';

  if (targetMs !== null && targetMs >= startMs) {
    endMs = targetMs;
    endSource = 'target';
  } else if (deliveryMs !== null && deliveryMs >= startMs) {
    endMs = deliveryMs;
    endSource = 'delivery';
  } else if (targetMs !== null) {
    endMs = targetMs;
    startMs = Math.min(startMs, endMs);
    endSource = 'target';
  } else if (deliveryMs !== null) {
    endMs = deliveryMs;
    startMs = Math.min(startMs, endMs);
    endSource = 'delivery';
  } else {
    endMs = startMs + 7 * MS_PER_DAY;
    endSource = 'fallback';
  }

  return {
    startMs,
    endMs,
    startIso: msToIsoDate(startMs),
    endIso: msToIsoDate(endMs),
    endSource,
  };
}

/**
 * Evenly distribute Plan Start / Plan End across the checked checklist keys
 * from Permintaan Drawing/Design to Target Design (or Delivery Time).
 */
export function autoDistributeChecklistSchedule(
  project: EngineeringProject,
  requiredKeys: ChecklistKey[],
  existing?: ChecklistScheduleMap
): ChecklistScheduleMap {
  const result: ChecklistScheduleMap = {};
  const count = requiredKeys.length;
  if (count === 0) return result;

  const { startMs, endMs } = getProjectScheduleBounds(project);
  const totalSpanDays = Math.max(0, diffDays(endMs, startMs));

  requiredKeys.forEach((key, idx) => {
    const prevNote = existing?.[key]?.note;
    const prevPic = existing?.[key]?.pic;
    if (totalSpanDays === 0) {
      const iso = msToIsoDate(startMs);
      const item: ChecklistScheduleItem = { planStart: iso, planEnd: iso };
      if (prevPic) item.pic = prevPic;
      if (prevNote) item.note = prevNote;
      result[key] = item;
      return;
    }

    const totalSlots = totalSpanDays + 1;
    const startOffset = Math.floor((idx * totalSlots) / count);
    const nextOffset = Math.floor(((idx + 1) * totalSlots) / count);
    const endOffset = Math.max(startOffset, nextOffset - 1);

    const pStart = msToIsoDate(startMs + Math.min(startOffset, totalSpanDays) * MS_PER_DAY);
    const pEnd = msToIsoDate(startMs + Math.min(endOffset, totalSpanDays) * MS_PER_DAY);

    const item: ChecklistScheduleItem = { planStart: pStart, planEnd: pEnd };
    if (prevPic) item.pic = prevPic;
    if (prevNote) item.note = prevNote;
    result[key] = item;
  });

  return result;
}

export function normalizeChecklistSchedule(
  raw?: ChecklistScheduleMap | null,
  allowedKeys?: readonly string[]
): ChecklistScheduleMap {
  const out: ChecklistScheduleMap = {};
  if (!raw || typeof raw !== 'object') return out;

  const allowedSet = allowedKeys ? new Set(allowedKeys) : null;
  Object.entries(raw).forEach(([k, val]) => {
    if (allowedSet && !allowedSet.has(k)) return;
    if (!val || typeof val !== 'object') return;
    const startMs = parseScheduleDateMs(val.planStart);
    const endMs = parseScheduleDateMs(val.planEnd);
    const cleanStart = startMs !== null ? msToIsoDate(startMs) : '';
    const cleanEnd = endMs !== null ? msToIsoDate(endMs) : '';
    const pic = typeof val.pic === 'string' ? val.pic.trim().slice(0, 80) : '';
    const note = typeof val.note === 'string' ? val.note.trim().slice(0, 240) : '';
    if (!cleanStart && !cleanEnd && !pic && !note) return;

    const finalStart = cleanStart || cleanEnd;
    const finalEnd = cleanEnd || cleanStart;
    const entry: ChecklistScheduleItem =
      finalStart && finalEnd && finalEnd < finalStart
        ? { planStart: finalEnd, planEnd: finalStart }
        : { planStart: finalStart, planEnd: finalEnd };
    if (pic) entry.pic = pic;
    if (note) entry.note = note;
    out[k as ChecklistKey] = entry;
  });

  return out;
}

export function computeScheduleRowStatus(
  planStart: string,
  planEnd: string,
  actualDate: string,
  todayMs: number = getTodayUtcMs()
): { status: ScheduleRowStatus; daysDelta: number | null } {
  const startMs = parseScheduleDateMs(planStart);
  const endMs = parseScheduleDateMs(planEnd);
  const actualMs = parseScheduleDateMs(actualDate);

  if (actualMs !== null) {
    if (endMs !== null) {
      const delta = diffDays(actualMs, endMs);
      return {
        status: delta > 0 ? 'done_late' : 'done_ontime',
        daysDelta: delta,
      };
    }
    return { status: 'done_ontime', daysDelta: null };
  }

  if (endMs === null && startMs === null) {
    return { status: 'unscheduled', daysDelta: null };
  }

  const effectiveEnd = endMs ?? startMs!;
  const effectiveStart = startMs ?? effectiveEnd;
  const daysToEnd = diffDays(todayMs, effectiveEnd); // positive => overdue

  if (daysToEnd > 0) {
    return { status: 'overdue', daysDelta: daysToEnd };
  }
  if (daysToEnd >= -2) {
    return { status: 'due_soon', daysDelta: daysToEnd };
  }
  if (todayMs >= effectiveStart) {
    return { status: 'in_progress', daysDelta: daysToEnd };
  }
  return { status: 'planned', daysDelta: daysToEnd };
}

export function buildProjectScheduleRows(
  project: EngineeringProject,
  activeChecklistKeys: readonly string[],
  scheduleOverride?: ChecklistScheduleMap,
  labelResolver?: (key: string) => string,
  todayMs: number = getTodayUtcMs()
): ProjectScheduleRow[] {
  const requiredKeys = getProjectRequiredChecklists(project, activeChecklistKeys);
  const scheduleMap = scheduleOverride ?? project.checklistSchedule ?? {};

  return requiredKeys.map((key, idx) => {
    const entry = scheduleMap[key];
    const planStart = entry?.planStart || '';
    const planEnd = entry?.planEnd || '';
    const pic = entry?.pic || '';
    const note = entry?.note || '';
    const rawActual = project[key];
    const actualDate =
      typeof rawActual === 'string' && rawActual.trim() !== ''
        ? rawActual.trim()
        : '';
    const { status, daysDelta } = computeScheduleRowStatus(planStart, planEnd, actualDate, todayMs);

    return {
      key,
      label: labelResolver ? labelResolver(key) : key,
      orderIndex: idx,
      planStart,
      planEnd,
      actualDate,
      pic,
      note,
      status,
      daysDelta,
    };
  });
}

export function summarizeProjectSchedule(
  project: EngineeringProject,
  rows: ProjectScheduleRow[]
): ProjectScheduleSummary {
  const total = rows.length;
  let scheduled = 0;
  let done = 0;
  let doneOnTime = 0;
  let doneLate = 0;
  let overdue = 0;
  let dueSoon = 0;
  let unscheduled = 0;

  let minMs: number | null = null;
  let maxMs: number | null = null;
  const expand = (val?: string) => {
    const ms = parseScheduleDateMs(val);
    if (ms === null) return;
    if (minMs === null || ms < minMs) minMs = ms;
    if (maxMs === null || ms > maxMs) maxMs = ms;
  };

  rows.forEach((r) => {
    if (r.planStart || r.planEnd) scheduled += 1;
    else unscheduled += 1;
    if (r.actualDate) done += 1;
    if (r.status === 'done_ontime') doneOnTime += 1;
    if (r.status === 'done_late') doneLate += 1;
    if (r.status === 'overdue') overdue += 1;
    if (r.status === 'due_soon') dueSoon += 1;
    expand(r.planStart);
    expand(r.planEnd);
    expand(r.actualDate);
  });

  if (minMs === null || maxMs === null) {
    const bounds = getProjectScheduleBounds(project);
    minMs = bounds.startMs;
    maxMs = bounds.endMs;
  } else {
    const bounds = getProjectScheduleBounds(project);
    expand(bounds.startIso);
    expand(bounds.endIso);
  }

  const progressPct = total > 0 ? Math.round((done / total) * 100) : 0;

  let health: ProjectScheduleHealth;
  if (total === 0) {
    health = 'no_checklist';
  } else if (done === total) {
    health = doneLate > 0 ? 'done_late' : 'done_ontime';
  } else if (overdue > 0) {
    health = 'overdue';
  } else if (dueSoon > 0) {
    health = 'due_soon';
  } else if (scheduled === 0) {
    health = 'unscheduled';
  } else {
    health = 'on_track';
  }

  return {
    total,
    scheduled,
    done,
    doneOnTime,
    doneLate,
    overdue,
    dueSoon,
    unscheduled,
    progressPct,
    health,
    spanStart: msToIsoDate(minMs!),
    spanEnd: msToIsoDate(maxMs!),
  };
}

export function extractProjectYear(project: EngineeringProject): string {
  const candidates = [
    project['Permintaan Drawing/Design'],
    project['Target Design'],
    project['Delivery Time'],
    project['Tanggal Penyelesaian'],
    project['Aktual Engineering'],
  ];
  for (const c of candidates) {
    const match = String(c || '').match(/\b(20\d{2})\b/);
    if (match) return match[1];
  }
  return '';
}

export const SCHEDULE_STATUS_META: Record<
  ScheduleRowStatus,
  { label: string; badgeClass: string; barClass: string; dotClass: string }
> = {
  done_ontime: {
    label: 'Selesai Tepat Waktu',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
  },
  done_late: {
    label: 'Selesai Terlambat',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    barClass: 'bg-orange-500',
    dotClass: 'bg-orange-500',
  },
  overdue: {
    label: 'Terlambat',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    barClass: 'bg-rose-500',
    dotClass: 'bg-rose-500',
  },
  due_soon: {
    label: 'Mendekati Target',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
  },
  in_progress: {
    label: 'Sedang Berjalan',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    barClass: 'bg-sky-500',
    dotClass: 'bg-sky-500',
  },
  planned: {
    label: 'Terjadwal',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    barClass: 'bg-indigo-400',
    dotClass: 'bg-indigo-400',
  },
  unscheduled: {
    label: 'Belum Dijadwalkan',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    barClass: 'bg-slate-300',
    dotClass: 'bg-slate-300',
  },
};

export const PROJECT_HEALTH_META: Record<
  ProjectScheduleHealth,
  { label: string; badgeClass: string; dotClass: string }
> = {
  done_ontime: {
    label: 'Selesai Tepat',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  done_late: {
    label: 'Selesai Telat',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    dotClass: 'bg-orange-500',
  },
  overdue: {
    label: 'Terlambat',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  due_soon: {
    label: 'Mendekati Target',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  on_track: {
    label: 'On Track',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  unscheduled: {
    label: 'Belum Diatur',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
  no_checklist: {
    label: 'Tanpa Checklist',
    badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
    dotClass: 'bg-slate-300',
  },
};

/**
 * Determine whether an SPK is opted in to appear in the Schedule SPK tab and table badge.
 * Legacy documents without an explicit `scheduleEnabled` flag fall back to having saved dates.
 */
export function isProjectScheduleEnabled(
  project?: Pick<EngineeringProject, 'scheduleEnabled' | 'checklistSchedule'> | null
): boolean {
  if (!project) return false;
  if (typeof project.scheduleEnabled === 'boolean') return project.scheduleEnabled;
  return Boolean(project.checklistSchedule && Object.keys(project.checklistSchedule).length > 0);
}

/**
 * Compute status-colored badge metadata for an SPK's schedule indicator in tables/cards.
 */
export function getProjectScheduleBadgeInfo(
  project: EngineeringProject,
  activeChecklistKeys: readonly string[],
  todayMs: number = getTodayUtcMs()
): {
  enabled: boolean;
  health: ProjectScheduleHealth;
  label: string;
  badgeClass: string;
  dotClass: string;
  done: number;
  total: number;
} {
  const enabled = isProjectScheduleEnabled(project);
  const rows = buildProjectScheduleRows(project, activeChecklistKeys, undefined, undefined, todayMs);
  const summary = summarizeProjectSchedule(project, rows);
  const meta = PROJECT_HEALTH_META[summary.health];
  return {
    enabled,
    health: summary.health,
    label: meta.label,
    badgeClass: meta.badgeClass,
    dotClass: meta.dotClass,
    done: summary.done,
    total: summary.total,
  };
}

