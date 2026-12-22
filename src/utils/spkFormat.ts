import {
  Analysis4M1EWorkspace,
  AuditLog,
  Delegation4M1EWorkspace,
  DfmaWorkspace,
  EngineeringProject,
  ExecutiveAnalyticsWorkspace,
  FmeaWorkspace,
  KPIApprovalRequest,
  MeetingBriefWorkspace,
  SerahTerimaStandartPartItem,
  StaffDailyFocusWorkspace,
  TeamChatMessage
} from '../types/engineering';
import { FULL_MONTH_NAMES, normalizeIndonesianMonthName } from '../data/initialData';

export const CANONICAL_SPK_REGEX =
  /^SPK-(20\d{2})-(0[1-9]|1[0-2])-(\d{3,})((?:-[A-Za-z0-9]+)*)$/i;

export interface ParsedCanonicalSpk {
  year: number;
  month: number; // 1..12
  seq: number;
  suffix: string;
}

export interface SpkPeriodResolution {
  year: number;
  month: number; // 1..12
  yearSource: 'date' | 'spk' | 'delivery' | 'fallback';
  monthSource: 'bulan' | 'date' | 'spk' | 'fallback';
}

export type SpkMigrationStatus = 'ready' | 'already_canonical' | 'adjusted' | 'empty';

export interface SpkMigrationPreviewRow {
  oldSpk: string;
  newSpk: string;
  projectName: string;
  customer: string;
  bulan: string;
  resolvedYear: number;
  resolvedMonth: number;
  status: SpkMigrationStatus;
  selected: boolean;
  reason: string;
  refCount: number;
}

export interface SpkReferenceCounts {
  standartPart: number;
  analysis4m1e: number;
  delegation: number;
  fmea: number;
  eightD: number;
  dfma: number;
  dailyFocus: number;
  meetingBrief: number;
  approvals: number;
  chatMessages: number;
  auditLogs: number;
  total: number;
}

export interface SpkMigrationSources {
  standartPartList: SerahTerimaStandartPartItem[];
  analysis4m1eWorkspace?: Analysis4M1EWorkspace;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  fmeaWorkspace?: FmeaWorkspace;
  executiveWorkspace?: ExecutiveAnalyticsWorkspace;
  dfmaWorkspace?: DfmaWorkspace;
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
  meetingBriefWorkspace?: MeetingBriefWorkspace;
  approvalRequests?: KPIApprovalRequest[];
  chatMessages?: TeamChatMessage[];
  auditLogs?: AuditLog[];
}

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function padSeq(n: number): string {
  return String(Math.max(1, Math.floor(n))).padStart(3, '0');
}

export function formatCanonicalSpk(year: number, month: number, seq: number, suffix = ''): string {
  const safeYear = year >= 2000 && year <= 2100 ? year : new Date().getFullYear();
  const safeMonth = month >= 1 && month <= 12 ? month : 1;
  return `SPK-${safeYear}-${pad2(safeMonth)}-${padSeq(seq)}${suffix}`;
}

export function isCanonicalSpk(spk?: string | null): boolean {
  const s = String(spk || '').trim();
  return CANONICAL_SPK_REGEX.test(s);
}

export function parseCanonicalSpk(spk?: string | null): ParsedCanonicalSpk | null {
  const s = String(spk || '').trim();
  const match = CANONICAL_SPK_REGEX.exec(s);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    seq: Number(match[3]),
    suffix: match[4] || ''
  };
}

export function parseDateYearMonth(raw?: string | null): { year: number; month: number } | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const iso = /^(\d{4})-(\d{1,2})/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    if (y >= 2000 && y <= 2100) {
      return { year: y, month: m >= 1 && m <= 12 ? m : 0 };
    }
  }
  const yOnly = /^(\d{4})/.exec(s);
  if (yOnly) {
    const y = Number(yOnly[1]);
    if (y >= 2000 && y <= 2100) return { year: y, month: 0 };
  }
  return null;
}

export function getMonthNumberFromIndonesianName(monthName?: string | null): number | null {
  const normalized = normalizeIndonesianMonthName(monthName);
  if (!normalized) return null;
  const idx = FULL_MONTH_NAMES.findIndex((m) => m.toLowerCase() === normalized.toLowerCase());
  return idx >= 0 ? idx + 1 : null;
}

export function resolveProjectYearAndMonth(
  project: Partial<EngineeringProject>,
  fallbackYear?: number
): SpkPeriodResolution {
  const now = new Date();
  const safeFallbackYear =
    fallbackYear && fallbackYear >= 2000 && fallbackYear <= 2100 ? fallbackYear : now.getFullYear();

  // 1. Resolve month (1..12)
  let month: number | null = getMonthNumberFromIndonesianName(project.Bulan);
  let monthSource: SpkPeriodResolution['monthSource'] = 'bulan';

  if (!month) {
    const dateCandidates = [
      project['Permintaan Drawing/Design'],
      project['Target Design'],
      project['Tanggal Penyelesaian'],
      project['Delivery Time']
    ];
    for (const ds of dateCandidates) {
      const parsed = parseDateYearMonth(ds);
      if (parsed && parsed.month >= 1 && parsed.month <= 12) {
        month = parsed.month;
        monthSource = 'date';
        break;
      }
    }
  }

  if (!month) {
    const spkMonthMatch = /^SPK-(?:20\d{2}-)?(0[1-9]|1[0-2])-/i.exec(String(project.SPK || '').trim());
    if (spkMonthMatch) {
      month = Number(spkMonthMatch[1]);
      monthSource = 'spk';
    }
  }

  if (!month) {
    month = now.getMonth() + 1;
    monthSource = 'fallback';
  }

  // 2. Resolve year (prioritize creation/target/completion dates before Delivery Time)
  const primaryDates = [
    project['Permintaan Drawing/Design'],
    project['Target Design'],
    project['Tanggal Penyelesaian']
  ];
  let year: number | null = null;
  let yearSource: SpkPeriodResolution['yearSource'] = 'fallback';

  for (const ds of primaryDates) {
    const parsed = parseDateYearMonth(ds);
    if (parsed) {
      year = parsed.year;
      yearSource = 'date';
      break;
    }
  }

  if (year === null) {
    const spkYearMatch = /(20\d{2})/.exec(String(project.SPK || ''));
    if (spkYearMatch) {
      year = Number(spkYearMatch[1]);
      yearSource = 'spk';
    }
  }

  if (year === null) {
    const deliveryParsed = parseDateYearMonth(project['Delivery Time']);
    if (deliveryParsed) {
      // Cross-year delivery adjustment: e.g. Bulan = November (11) with Delivery = 2027-01 (1) -> project year 2026
      if (deliveryParsed.month >= 1 && deliveryParsed.month < month) {
        year = deliveryParsed.year - 1;
      } else {
        year = deliveryParsed.year;
      }
      yearSource = 'delivery';
    }
  }

  if (year === null) {
    year = safeFallbackYear;
    yearSource = 'fallback';
  }

  return { year, month, yearSource, monthSource };
}

/**
 * Generates the next unused sequential SPK number in format SPK-YYYY-MM-NNN.
 */
export function generateNextSequentialSpk(
  existingProjects: Array<Pick<EngineeringProject, 'SPK'>>,
  year: number,
  month: number,
  extraReserved?: Iterable<string>
): string {
  const safeYear = year >= 2000 && year <= 2100 ? year : new Date().getFullYear();
  const safeMonth = month >= 1 && month <= 12 ? month : new Date().getMonth() + 1;
  const prefix = `SPK-${safeYear}-${pad2(safeMonth)}-`;
  const prefixRegex = new RegExp(`^SPK-${safeYear}-${pad2(safeMonth)}-(\\d+)(?:-[A-Za-z0-9]+)*$`, 'i');

  const takenLower = new Set<string>();
  let maxSeq = 0;

  const inspect = (raw?: string | null) => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return;
    takenLower.add(trimmed.toLowerCase());
    const match = prefixRegex.exec(trimmed);
    if (match) {
      const seqNum = Number(match[1]);
      if (Number.isFinite(seqNum) && seqNum > maxSeq) {
        maxSeq = seqNum;
      }
    }
  };

  existingProjects.forEach((p) => inspect(p.SPK));
  if (extraReserved) {
    for (const s of extraReserved) inspect(s);
  }

  let nextSeq = maxSeq + 1;
  while (takenLower.has(`${prefix}${padSeq(nextSeq)}`.toLowerCase())) {
    nextSeq += 1;
  }
  return `${prefix}${padSeq(nextSeq)}`;
}

/**
 * Builds a lowercase-keyed map of oldSpk -> newSpk (excluding no-op renames).
 */
export function buildSpkRenameMap(
  pairs: Array<{ oldSpk: string; newSpk: string }>
): Map<string, string> {
  const map = new Map<string, string>();
  pairs.forEach(({ oldSpk, newSpk }) => {
    const oldClean = String(oldSpk || '').trim();
    const newClean = String(newSpk || '').trim();
    if (!oldClean || !newClean) return;
    if (oldClean === newClean) return;
    map.set(oldClean.toLowerCase(), newClean);
  });
  return map;
}

export function applySpkRenameToString(
  raw: string | undefined,
  renameMap: Map<string, string>
): string | undefined {
  if (!raw) return raw;
  const key = raw.trim().toLowerCase();
  const replacement = renameMap.get(key);
  return replacement !== undefined ? replacement : raw;
}

export function countSpkReferences(
  spkOrMap: string | Map<string, string>,
  sources: SpkMigrationSources
): SpkReferenceCounts {
  const match = (val?: string | null): boolean => {
    const key = String(val || '').trim().toLowerCase();
    if (!key) return false;
    if (typeof spkOrMap === 'string') {
      return key === spkOrMap.trim().toLowerCase();
    }
    return spkOrMap.has(key);
  };

  const standartPart = sources.standartPartList.filter((it) => match(it.spk)).length;
  const analysis4m1e = (sources.analysis4m1eWorkspace?.cases || []).filter((c) => match(c.relatedSpk)).length;
  const delegation = (sources.delegation4m1eWorkspace?.tasks || []).filter((t) => match(t.relatedSpk)).length;
  const fmea = (sources.fmeaWorkspace?.items || []).filter((it) => match(it.relatedSpk)).length;
  const eightD = (sources.executiveWorkspace?.eightDReports || []).filter((r) => match(r.relatedSpk)).length;
  const dfma = (sources.dfmaWorkspace?.assessments || []).filter((a) => match(a.relatedSpk)).length;
  const dailyFocus = (sources.staffDailyFocusWorkspace?.notes || []).filter((n) => match(n.relatedSpk)).length;

  let meetingBrief = 0;
  (sources.meetingBriefWorkspace?.records || []).forEach((rec) => {
    rec.problems?.forEach((p) => {
      if (match(p.relatedSpk)) meetingBrief += 1;
    });
    rec.actionItems?.forEach((a) => {
      if (match(a.relatedSpk)) meetingBrief += 1;
    });
  });

  const approvals = (sources.approvalRequests || []).filter((r) => match(r.payload?.projectSpk)).length;

  const lookupMap =
    typeof spkOrMap === 'string'
      ? new Map([[spkOrMap.trim().toLowerCase(), spkOrMap.trim()]])
      : spkOrMap;

  const chatMessages = (sources.chatMessages || []).filter((msg) => {
    if (match(msg.relatedSpk)) return true;
    if (textContainsAnySpkKey(msg.text, lookupMap)) return true;
    if (textContainsAnySpkKey(msg.replyToPreview, lookupMap)) return true;
    return false;
  }).length;

  const auditLogs = (sources.auditLogs || []).filter((log) => {
    return (
      textContainsAnySpkKey(log.target, lookupMap) ||
      textContainsAnySpkKey(log.activity, lookupMap) ||
      textContainsAnySpkKey(log.oldValue, lookupMap) ||
      textContainsAnySpkKey(log.newValue, lookupMap)
    );
  }).length;

  const total =
    standartPart +
    analysis4m1e +
    delegation +
    fmea +
    eightD +
    dfma +
    dailyFocus +
    meetingBrief +
    approvals +
    chatMessages +
    auditLogs;

  return {
    standartPart,
    analysis4m1e,
    delegation,
    fmea,
    eightD,
    dfma,
    dailyFocus,
    meetingBrief,
    approvals,
    chatMessages,
    auditLogs,
    total
  };
}

/**
 * Generates a dry-run migration plan converting legacy SPK formats to SPK-YYYY-MM-NNN.
 */
export function buildSpkMigrationPlan(
  projects: EngineeringProject[],
  fallbackYear: number,
  sources: SpkMigrationSources
): SpkMigrationPreviewRow[] {
  const reservedLower = new Set<string>();
  const alreadyCanonicalCountMap = new Map<string, number>();

  // Reserve all SPKs that are already canonical so newly converted legacy SPKs never collide with them
  projects.forEach((p) => {
    const trimmed = String(p.SPK || '').trim();
    if (!trimmed) return;
    if (isCanonicalSpk(trimmed)) {
      reservedLower.add(trimmed.toLowerCase());
      alreadyCanonicalCountMap.set(trimmed.toLowerCase(), (alreadyCanonicalCountMap.get(trimmed.toLowerCase()) || 0) + 1);
    }
  });

  // Track next free sequence per (year, month) bucket
  const allReservedForSeq = (): Set<string> => reservedLower;

  const allocateFreeSeq = (year: number, month: number, suffix = ''): string => {
    const prefix = `SPK-${year}-${pad2(month)}-`;
    const prefixRegex = new RegExp(`^SPK-${year}-${pad2(month)}-(\\d+)(?:-[A-Za-z0-9]+)*$`, 'i');
    let maxSeq = 0;
    for (const key of allReservedForSeq()) {
      const m = prefixRegex.exec(key);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    }
    let next = maxSeq + 1;
    let candidate = `${prefix}${padSeq(next)}${suffix}`;
    while (reservedLower.has(candidate.toLowerCase())) {
      next += 1;
      candidate = `${prefix}${padSeq(next)}${suffix}`;
    }
    return candidate;
  };

  // Helper to normalize trailing suffix (preserve -1B, -R1, etc. cleanly)
  const cleanSuffix = (rawSuffix?: string): string => {
    if (!rawSuffix) return '';
    return rawSuffix
      .trim()
      .replace(/[\/\\#\s]+/g, '-')
      .replace(/-+/g, '-')
      .toUpperCase();
  };

  return projects.map((project) => {
    const oldSpk = String(project.SPK || '').trim();
    const projectName = String(project['Nama Project'] || '-');
    const customer = String(project.Customer || '-');
    const bulan = String(project.Bulan || '-');
    const refCount = oldSpk ? countSpkReferences(oldSpk, sources).total : 0;

    if (!oldSpk) {
      return {
        oldSpk: '',
        newSpk: '',
        projectName,
        customer,
        bulan,
        resolvedYear: fallbackYear,
        resolvedMonth: 1,
        status: 'empty',
        selected: false,
        reason: 'SPK kosong',
        refCount: 0
      };
    }

    const period = resolveProjectYearAndMonth(project, fallbackYear);

    if (isCanonicalSpk(oldSpk)) {
      const parsed = parseCanonicalSpk(oldSpk)!;
      return {
        oldSpk,
        newSpk: oldSpk,
        projectName,
        customer,
        bulan,
        resolvedYear: parsed.year,
        resolvedMonth: parsed.month,
        status: 'already_canonical',
        selected: false,
        reason: 'Sudah sesuai format SPK-YYYY-MM-NNN',
        refCount
      };
    }

    let candidate = '';
    let resolvedYear = period.year;
    let resolvedMonth = period.month;
    let baseReason = '';

    // Pattern 1: SPK-MM-NNN(-suffix)? e.g. SPK-01-001, SPK-11-044-1B
    const mmSeqMatch = /^SPK-(0[1-9]|1[0-2])-(\d+)((?:[-/][A-Za-z0-9]+)*)$/i.exec(oldSpk);
    // Pattern 2: SPK-YYYY-NNN(-suffix)? e.g. SPK-2026-021, SPK-2026-021-R1
    const yyyySeqMatch = /^SPK-(20\d{2})-(\d+)((?:[-/][A-Za-z0-9]+)*)$/i.exec(oldSpk);
    // Pattern 3: SPK/YYYY/MM/NNN(-suffix)? or SPK/YYYY/NNN(-suffix)?
    const slashFullMatch = /^SPK\/(20\d{2})\/(0?[1-9]|1[0-2])\/(\d+)((?:[-/][A-Za-z0-9]+)*)$/i.exec(oldSpk);
    const slashYearMatch = /^SPK\/(20\d{2})\/(\d+)((?:[-/][A-Za-z0-9]+)*)$/i.exec(oldSpk);

    if (mmSeqMatch) {
      resolvedMonth = Number(mmSeqMatch[1]);
      const seq = Number(mmSeqMatch[2]);
      const suffix = cleanSuffix(mmSeqMatch[3]);
      candidate = formatCanonicalSpk(resolvedYear, resolvedMonth, seq, suffix);
      baseReason =
        resolvedMonth !== period.month
          ? `Sisip tahun ${resolvedYear} (bulan SPK ${pad2(resolvedMonth)} ≠ kolom Bulan ${pad2(period.month)})`
          : `Sisip tahun ${resolvedYear} (${period.yearSource === 'date' ? 'dari tanggal proyek' : period.yearSource === 'delivery' ? 'dari Delivery Time' : 'tahun default'})`;
    } else if (yyyySeqMatch) {
      resolvedYear = Number(yyyySeqMatch[1]);
      const seq = Number(yyyySeqMatch[2]);
      const suffix = cleanSuffix(yyyySeqMatch[3]);
      candidate = formatCanonicalSpk(resolvedYear, resolvedMonth, seq, suffix);
      baseReason = `Sisip bulan ${pad2(resolvedMonth)} (${period.monthSource === 'bulan' ? 'dari kolom Bulan' : 'dari tanggal proyek'})`;
    } else if (slashFullMatch) {
      resolvedYear = Number(slashFullMatch[1]);
      resolvedMonth = Number(slashFullMatch[2]);
      const seq = Number(slashFullMatch[3]);
      const suffix = cleanSuffix(slashFullMatch[4]);
      candidate = formatCanonicalSpk(resolvedYear, resolvedMonth, seq, suffix);
      baseReason = 'Konversi dari format garis miring (SPK/YYYY/MM/NNN)';
    } else if (slashYearMatch) {
      resolvedYear = Number(slashYearMatch[1]);
      const seq = Number(slashYearMatch[2]);
      const suffix = cleanSuffix(slashYearMatch[3]);
      candidate = formatCanonicalSpk(resolvedYear, resolvedMonth, seq, suffix);
      baseReason = `Konversi garis miring + sisip bulan ${pad2(resolvedMonth)}`;
    } else {
      candidate = allocateFreeSeq(resolvedYear, resolvedMonth);
      baseReason = `Format khusus → nomor urut baru ${resolvedYear}-${pad2(resolvedMonth)}`;
    }

    let status: SpkMigrationStatus = 'ready';
    let reason = baseReason;

    if (reservedLower.has(candidate.toLowerCase())) {
      const parsed = parseCanonicalSpk(candidate);
      const bumped = allocateFreeSeq(
        parsed?.year ?? resolvedYear,
        parsed?.month ?? resolvedMonth,
        parsed?.suffix ?? ''
      );
      reason = `Menghindari bentrok (${candidate}) → digeser ke ${bumped}`;
      candidate = bumped;
      status = 'adjusted';
    }

    reservedLower.add(candidate.toLowerCase());

    return {
      oldSpk,
      newSpk: candidate,
      projectName,
      customer,
      bulan,
      resolvedYear,
      resolvedMonth,
      status,
      selected: true,
      reason,
      refCount
    };
  });
}

export function remapStandartPartList(
  items: SerahTerimaStandartPartItem[],
  renameMap: Map<string, string>
): { next: SerahTerimaStandartPartItem[]; changedItems: SerahTerimaStandartPartItem[] } {
  const changedItems: SerahTerimaStandartPartItem[] = [];
  const next = items.map((item) => {
    const mapped = applySpkRenameToString(item.spk, renameMap);
    if (mapped !== item.spk) {
      const updated = { ...item, spk: mapped };
      changedItems.push(updated);
      return updated;
    }
    return item;
  });
  return { next, changedItems };
}

export function remapAnalysis4M1EWorkspace(
  workspace: Analysis4M1EWorkspace,
  renameMap: Map<string, string>
): { next: Analysis4M1EWorkspace; changedCount: number } {
  let changedCount = 0;
  const cases = (workspace.cases || []).map((c) => {
    const mapped = applySpkRenameToString(c.relatedSpk, renameMap);
    if (mapped !== c.relatedSpk) {
      changedCount += 1;
      return { ...c, relatedSpk: mapped };
    }
    return c;
  });
  return {
    next: changedCount > 0 ? { ...workspace, cases } : workspace,
    changedCount
  };
}

export function remapDelegation4M1EWorkspace(
  workspace: Delegation4M1EWorkspace,
  renameMap: Map<string, string>
): { next: Delegation4M1EWorkspace; changedCount: number } {
  let changedCount = 0;
  const tasks = (workspace.tasks || []).map((t) => {
    const mapped = applySpkRenameToString(t.relatedSpk, renameMap);
    if (mapped !== t.relatedSpk) {
      changedCount += 1;
      return { ...t, relatedSpk: mapped };
    }
    return t;
  });
  return {
    next: changedCount > 0 ? { ...workspace, tasks } : workspace,
    changedCount
  };
}

export function remapFmeaWorkspace(
  workspace: FmeaWorkspace,
  renameMap: Map<string, string>
): { next: FmeaWorkspace; changedCount: number } {
  let changedCount = 0;
  const items = (workspace.items || []).map((it) => {
    const mapped = applySpkRenameToString(it.relatedSpk, renameMap);
    if (mapped !== it.relatedSpk) {
      changedCount += 1;
      return { ...it, relatedSpk: mapped };
    }
    return it;
  });
  return {
    next: changedCount > 0 ? { ...workspace, items } : workspace,
    changedCount
  };
}

export function remapExecutiveWorkspace(
  workspace: ExecutiveAnalyticsWorkspace,
  renameMap: Map<string, string>
): { next: ExecutiveAnalyticsWorkspace; changedCount: number } {
  let changedCount = 0;
  const eightDReports = (workspace.eightDReports || []).map((r) => {
    const mapped = applySpkRenameToString(r.relatedSpk, renameMap);
    if (mapped !== r.relatedSpk) {
      changedCount += 1;
      return { ...r, relatedSpk: mapped };
    }
    return r;
  });
  return {
    next: changedCount > 0 ? { ...workspace, eightDReports } : workspace,
    changedCount
  };
}

export function remapDfmaWorkspace(
  workspace: DfmaWorkspace,
  renameMap: Map<string, string>
): { next: DfmaWorkspace; changedCount: number } {
  let changedCount = 0;
  const assessments = (workspace.assessments || []).map((a) => {
    const mapped = applySpkRenameToString(a.relatedSpk, renameMap);
    if (mapped !== a.relatedSpk) {
      changedCount += 1;
      return { ...a, relatedSpk: mapped };
    }
    return a;
  });
  return {
    next: changedCount > 0 ? { ...workspace, assessments } : workspace,
    changedCount
  };
}

export function remapStaffDailyFocusWorkspace(
  workspace: StaffDailyFocusWorkspace,
  renameMap: Map<string, string>
): { next: StaffDailyFocusWorkspace; changedCount: number } {
  let changedCount = 0;
  const notes = (workspace.notes || []).map((n) => {
    const mapped = applySpkRenameToString(n.relatedSpk, renameMap);
    if (mapped !== n.relatedSpk) {
      changedCount += 1;
      return { ...n, relatedSpk: mapped };
    }
    return n;
  });
  return {
    next: changedCount > 0 ? { ...workspace, notes } : workspace,
    changedCount
  };
}

export function remapMeetingBriefWorkspace(
  workspace: MeetingBriefWorkspace,
  renameMap: Map<string, string>
): { next: MeetingBriefWorkspace; changedCount: number } {
  let changedCount = 0;
  const records = (workspace.records || []).map((rec) => {
    let recChanged = false;
    const problems = (rec.problems || []).map((p) => {
      const mapped = applySpkRenameToString(p.relatedSpk, renameMap);
      if (mapped !== p.relatedSpk) {
        changedCount += 1;
        recChanged = true;
        return { ...p, relatedSpk: mapped };
      }
      return p;
    });
    const actionItems = (rec.actionItems || []).map((a) => {
      const mapped = applySpkRenameToString(a.relatedSpk, renameMap);
      if (mapped !== a.relatedSpk) {
        changedCount += 1;
        recChanged = true;
        return { ...a, relatedSpk: mapped };
      }
      return a;
    });
    return recChanged ? { ...rec, problems, actionItems } : rec;
  });
  return {
    next: changedCount > 0 ? { ...workspace, records } : workspace,
    changedCount
  };
}

export function remapApprovalRequests(
  requests: KPIApprovalRequest[],
  renameMap: Map<string, string>
): { next: KPIApprovalRequest[]; changedItems: KPIApprovalRequest[] } {
  const changedItems: KPIApprovalRequest[] = [];
  const next = requests.map((req) => {
    const mappedSpk = applySpkRenameToString(req.payload?.projectSpk, renameMap);
    if (mappedSpk !== req.payload?.projectSpk) {
      const updated: KPIApprovalRequest = {
        ...req,
        payload: {
          ...req.payload,
          projectSpk: mappedSpk
        }
      };
      changedItems.push(updated);
      return updated;
    }
    return req;
  });
  return { next, changedItems };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildTokenRegex(keys: string[]): RegExp | null {
  const valid = keys.filter(Boolean).sort((a, b) => b.length - a.length);
  if (valid.length === 0) return null;
  const alternation = valid.map(escapeRegExp).join('|');
  return new RegExp(`(?<![A-Za-z0-9_-])(${alternation})(?![A-Za-z0-9_-])`, 'gi');
}

export function textContainsAnySpkKey(
  raw: string | undefined | null,
  renameMap: Map<string, string>
): boolean {
  if (!raw || renameMap.size === 0) return false;
  const regex = buildTokenRegex(Array.from(renameMap.keys()));
  if (!regex) return false;
  return regex.test(String(raw));
}

export function replaceSpkTokensInText(
  raw: string | undefined,
  renameMap: Map<string, string>
): { text: string | undefined; matchedKeys: string[] } {
  if (!raw || renameMap.size === 0) return { text: raw, matchedKeys: [] };
  const regex = buildTokenRegex(Array.from(renameMap.keys()));
  if (!regex) return { text: raw, matchedKeys: [] };
  const matchedSet = new Set<string>();
  const text = raw.replace(regex, (found) => {
    const replacement = renameMap.get(found.toLowerCase());
    if (replacement && replacement !== found) {
      matchedSet.add(found);
      return replacement;
    }
    return found;
  });
  return { text, matchedKeys: Array.from(matchedSet) };
}

export function buildMergedLegacySpks(
  existingLegacy: string[] | undefined,
  oldSpk: string,
  newSpk: string
): string[] {
  const newLower = String(newSpk || '').trim().toLowerCase();
  const seen = new Set<string>();
  const result: string[] = [];
  const push = (val?: string) => {
    const clean = String(val || '').trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    if (lower === newLower || seen.has(lower)) return;
    seen.add(lower);
    result.push(clean);
  };
  (existingLegacy || []).forEach(push);
  push(oldSpk);
  return result;
}

export function matchesProjectSpkOrLegacy(
  project: Pick<EngineeringProject, 'SPK' | 'legacySpks'>,
  rawQuery?: string | null
): boolean {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return false;
  if (String(project.SPK || '').trim().toLowerCase() === q) return true;
  if (Array.isArray(project.legacySpks)) {
    return project.legacySpks.some((old) => String(old || '').trim().toLowerCase() === q);
  }
  return false;
}

export function remapTeamChatMessages(
  messages: TeamChatMessage[],
  renameMap: Map<string, string>
): {
  next: TeamChatMessage[];
  changedPairs: Array<{ oldId: string; message: TeamChatMessage }>;
} {
  const changedPairs: Array<{ oldId: string; message: TeamChatMessage }> = [];
  const stamp = Date.now().toString(36).slice(-5);

  const next = messages.map((msg, idx) => {
    const nextRelated = applySpkRenameToString(msg.relatedSpk, renameMap);
    const textRes = replaceSpkTokensInText(msg.text, renameMap);
    const replyRes = replaceSpkTokensInText(msg.replyToPreview, renameMap);

    const changed =
      nextRelated !== msg.relatedSpk ||
      textRes.text !== msg.text ||
      replyRes.text !== msg.replyToPreview;

    if (!changed) return msg;

    const baseId = String(msg.id || `msg_${idx}`)
      .replace(/_m[a-z0-9]+$/i, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 100);
    const newId = `${baseId}_m${stamp}${idx.toString(36)}`.slice(0, 120);

    const updated: TeamChatMessage = {
      ...msg,
      id: newId,
      text: String(textRes.text || '').slice(0, 2000),
      ...(nextRelated !== undefined ? { relatedSpk: String(nextRelated).slice(0, 120) } : {}),
      ...(replyRes.text !== undefined ? { replyToPreview: String(replyRes.text).slice(0, 240) } : {})
    };
    changedPairs.push({ oldId: msg.id, message: updated });
    return updated;
  });

  return { next, changedPairs };
}

export function remapAuditLogs(
  logs: AuditLog[],
  renameMap: Map<string, string>
): {
  next: AuditLog[];
  changedItems: AuditLog[];
} {
  const changedItems: AuditLog[] = [];

  const next = logs.map((log) => {
    const targetRes = replaceSpkTokensInText(log.target, renameMap);
    const activityRes = replaceSpkTokensInText(log.activity, renameMap);
    const oldValRes = replaceSpkTokensInText(log.oldValue, renameMap);
    const newValRes = replaceSpkTokensInText(log.newValue, renameMap);

    const allMatched = Array.from(
      new Set([
        ...targetRes.matchedKeys,
        ...activityRes.matchedKeys,
        ...oldValRes.matchedKeys,
        ...newValRes.matchedKeys
      ])
    );

    const changed =
      targetRes.text !== log.target ||
      activityRes.text !== log.activity ||
      oldValRes.text !== log.oldValue ||
      newValRes.text !== log.newValue;

    if (!changed) return log;

    const mergedFrom = Array.from(
      new Set([
        ...(log.migratedFromSpk ? log.migratedFromSpk.split(',').map((s) => s.trim()).filter(Boolean) : []),
        ...allMatched
      ])
    ).join(', ');

    const updated: AuditLog = {
      ...log,
      ...(targetRes.text !== undefined ? { target: targetRes.text } : {}),
      activity: activityRes.text ?? log.activity,
      ...(oldValRes.text !== undefined ? { oldValue: oldValRes.text } : {}),
      newValue: newValRes.text ?? log.newValue,
      ...(mergedFrom ? { migratedFromSpk: mergedFrom } : {})
    };
    changedItems.push(updated);
    return updated;
  });

  return { next, changedItems };
}

