import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  StaffAccount,
  StaffDailyFocusNote,
  StaffDailyFocusStatus,
  UserRole,
} from '../types/engineering';

export type FocusDateRangeMode = 'day' | 'month' | 'week' | 'custom';

export interface DailyFocusFilterParams {
  notes: StaffDailyFocusNote[];
  rangeMode: FocusDateRangeMode;
  month: number; // 1..12
  year: number;
  selectedDate?: string; // YYYY-MM-DD (used for day)
  startDate?: string; // YYYY-MM-DD (used for week/custom)
  endDate?: string; // YYYY-MM-DD (used for week/custom)
  status?: 'ALL' | StaffDailyFocusStatus;
  staffKey?: 'ALL' | string; // staffId or lowercase staffName
  role?: 'ALL' | UserRole;
  search?: string;
  spkPicMap?: Record<string, string>;
}

export interface DailyFocusSummaryMetrics {
  totalNotes: number;
  fokusCount: number;
  kendalaCount: number;
  kendalaOpenCount: number;
  kendalaResolvedCount: number;
  selesaiCount: number;
  completionRatePct: number;
  repliedCount: number;
  workingDaysInPeriod: number;
  uniqueFilledDays: number;
  expectedEntries: number;
  compliancePct: number;
}

export interface FocusCalendarDay {
  iso: string;
  day: number;
  weekday: number; // 0 Sun .. 6 Sat
  isWeekend: boolean;
  isFuture: boolean;
  isToday: boolean;
}

export const ID_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatIsoDateLocal(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentWeekBounds(ref: Date = new Date()): { start: string; end: string } {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const day = d.getDay(); // 0 Sun .. 6 Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(d);
  mon.setDate(d.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return {
    start: formatIsoDateLocal(mon),
    end: formatIsoDateLocal(sun),
  };
}

export function getMonthBounds(year: number, month: number): { start: string; end: string } {
  const startDt = new Date(year, month - 1, 1);
  const endDt = new Date(year, month, 0);
  return {
    start: formatIsoDateLocal(startDt),
    end: formatIsoDateLocal(endDt),
  };
}

export const ID_WEEKDAY_NAMES = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function parseIsoDateLocal(iso: string): Date {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function shiftIsoDate(iso: string, deltaDays: number): string {
  const dt = parseIsoDateLocal(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return formatIsoDateLocal(dt);
}

export function getIsoWeekNumber(iso: string): { week: number; weekYear: number } {
  const dt = parseIsoDateLocal(iso);
  const utc = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { week, weekYear: utc.getUTCFullYear() };
}

export function getWeekBoundsForDate(iso: string): { start: string; end: string } {
  return getCurrentWeekBounds(parseIsoDateLocal(iso));
}

export function shiftWeekBounds(startIso: string, deltaWeeks: number): { start: string; end: string } {
  const nextStart = shiftIsoDate(startIso, deltaWeeks * 7);
  return getWeekBoundsForDate(nextStart);
}

export function formatIndonesianDateLabel(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
  const dt = parseIsoDateLocal(iso);
  const dayName = ID_WEEKDAY_NAMES[dt.getDay()] || '';
  const mName = ID_MONTH_NAMES[dt.getMonth()] || '';
  return `${dayName}, ${dt.getDate()} ${mName} ${dt.getFullYear()}`;
}

export function formatShortDateId(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
  const dt = parseIsoDateLocal(iso);
  const mShort = (ID_MONTH_NAMES[dt.getMonth()] || '').slice(0, 3);
  return `${dt.getDate()} ${mShort} ${dt.getFullYear()}`;
}

export function formatTimestampTime(raw?: string): string {
  if (!raw) return '-';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '-';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatTimestampDateTime(raw?: string): string {
  if (!raw) return '-';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '-';
  const iso = formatIsoDateLocal(dt);
  return `${iso} ${formatTimestampTime(raw)}`;
}

export function resolveEffectiveBounds(
  params: Pick<DailyFocusFilterParams, 'rangeMode' | 'month' | 'year' | 'selectedDate' | 'startDate' | 'endDate'>
): {
  start: string;
  end: string;
  label: string;
} {
  if (params.rangeMode === 'day') {
    const d = params.selectedDate || formatIsoDateLocal(new Date());
    return { start: d, end: d, label: formatIndonesianDateLabel(d) };
  }
  if (params.rangeMode === 'month') {
    const { start, end } = getMonthBounds(params.year, params.month);
    const mName = ID_MONTH_NAMES[params.month - 1] || `${params.month}`;
    return { start, end, label: `${mName} ${params.year}` };
  }
  if (params.rangeMode === 'week') {
    const wb = params.startDate && params.endDate
      ? { start: params.startDate, end: params.endDate }
      : getCurrentWeekBounds();
    const { week, weekYear } = getIsoWeekNumber(wb.start);
    return {
      start: wb.start,
      end: wb.end,
      label: `Minggu ke-${week} ${weekYear} (${formatShortDateId(wb.start)} – ${formatShortDateId(wb.end)})`,
    };
  }
  const start = params.startDate || getMonthBounds(params.year, params.month).start;
  const end = params.endDate || getMonthBounds(params.year, params.month).end;
  const lo = start <= end ? start : end;
  const hi = start <= end ? end : start;
  return { start: lo, end: hi, label: `${lo} s/d ${hi}` };
}

export function buildMonthCalendarDays(year: number, month: number): FocusCalendarDay[] {
  const todayIso = formatIsoDateLocal(new Date());
  const daysInMonth = new Date(year, month, 0).getDate();
  const out: FocusCalendarDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month - 1, d);
    const iso = formatIsoDateLocal(dt);
    const weekday = dt.getDay();
    out.push({
      iso,
      day: d,
      weekday,
      isWeekend: weekday === 0 || weekday === 6,
      isFuture: iso > todayIso,
      isToday: iso === todayIso,
    });
  }
  return out;
}

export function countWorkingDaysUpToToday(startIso: string, endIso: string): number {
  const todayIso = formatIsoDateLocal(new Date());
  const effectiveEnd = endIso > todayIso ? todayIso : endIso;
  if (!startIso || !effectiveEnd || startIso > effectiveEnd) return 0;

  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const endDt = new Date(ey, em - 1, ed);
  let count = 0;
  let guard = 0;
  while (cursor <= endDt && guard < 400) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return count;
}

export function matchesNoteToStaff(note: StaffDailyFocusNote, staff: Pick<StaffAccount, 'id' | 'name'>): boolean {
  const normTarget = staff.name.trim().toLowerCase();
  if (staff.id && note.staffId && note.staffId === staff.id) return true;
  if (note.staffName.trim().toLowerCase() === normTarget) return true;
  if (Array.isArray(note.collaborators)) {
    return note.collaborators.some(
      (c) =>
        (staff.id && c.staffId && c.staffId === staff.id) ||
        c.staffName.trim().toLowerCase() === normTarget
    );
  }
  return false;
}

export function formatFocusCollaborators(note: Pick<StaffDailyFocusNote, 'collaborators'>): string {
  if (!Array.isArray(note.collaborators) || note.collaborators.length === 0) return '';
  return note.collaborators
    .map((c) => (c.staffRole ? `${c.staffName} (${c.staffRole})` : c.staffName))
    .join(', ');
}

export function getFocusStatusLabel(note: Pick<StaffDailyFocusNote, 'status' | 'blockerResolved'>): string {
  if (note.status === 'kendala') {
    return note.blockerResolved ? 'Kendala Selesai' : 'Ada Kendala';
  }
  if (note.status === 'selesai') return 'Target Tercapai';
  return 'Sedang Fokus';
}

export function getAvailableFocusYears(notes: StaffDailyFocusNote[]): number[] {
  const years = new Set<number>([new Date().getFullYear()]);
  notes.forEach((n) => {
    const y = Number(String(n.date || '').slice(0, 4));
    if (y >= 2020 && y <= 2100) years.add(y);
  });
  return Array.from(years).sort((a, b) => b - a);
}

export function filterDailyFocusNotes(params: DailyFocusFilterParams): StaffDailyFocusNote[] {
  const { start, end } = resolveEffectiveBounds(params);
  const q = (params.search || '').trim().toLowerCase();
  const normStaff = (params.staffKey || 'ALL').trim().toLowerCase();

  return params.notes
    .filter((n) => {
      if (n.date < start || n.date > end) return false;
      if (params.status && params.status !== 'ALL' && n.status !== params.status) return false;
      if (params.role && params.role !== 'ALL') {
        const matchPrimaryRole = n.staffRole === params.role;
        const matchCollabRole = Array.isArray(n.collaborators) && n.collaborators.some((c) => c.staffRole === params.role);
        if (!matchPrimaryRole && !matchCollabRole) return false;
      }
      if (normStaff !== 'all') {
        const matchId = n.staffId && n.staffId.toLowerCase() === normStaff;
        const matchName = n.staffName.trim().toLowerCase() === normStaff;
        const matchCollab =
          Array.isArray(n.collaborators) &&
          n.collaborators.some(
            (c) =>
              (c.staffId && c.staffId.toLowerCase() === normStaff) ||
              c.staffName.trim().toLowerCase() === normStaff
          );
        if (!matchId && !matchName && !matchCollab) return false;
      }
      if (q) {
        const spkPic = n.relatedSpk && params.spkPicMap ? params.spkPicMap[n.relatedSpk.trim()] || '' : '';
        const collabNames = Array.isArray(n.collaborators) ? n.collaborators.map((c) => c.staffName).join(' ') : '';
        const hay = `${n.staffName} ${n.staffRole} ${collabNames} ${n.relatedSpk || ''} ${spkPic} ${n.focusTitle} ${n.targetToday || ''} ${n.blockerNote || ''} ${n.supervisorReply || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function computeDailyFocusSummary(
  filteredNotes: StaffDailyFocusNote[],
  startIso: string,
  endIso: string,
  staffCount = 1
): DailyFocusSummaryMetrics {
  const workingDaysInPeriod = countWorkingDaysUpToToday(startIso, endIso);
  let fokusCount = 0;
  let kendalaCount = 0;
  let kendalaOpenCount = 0;
  let kendalaResolvedCount = 0;
  let selesaiCount = 0;
  let repliedCount = 0;
  const uniqueDays = new Set<string>();
  const uniqueStaffDays = new Set<string>();

  filteredNotes.forEach((n) => {
    uniqueDays.add(n.date);
    uniqueStaffDays.add(`${n.staffId || n.staffName.toLowerCase()}__${n.date}`);
    if (n.status === 'selesai') selesaiCount += 1;
    else if (n.status === 'kendala') {
      kendalaCount += 1;
      if (n.blockerResolved) kendalaResolvedCount += 1;
      else kendalaOpenCount += 1;
    } else {
      fokusCount += 1;
    }
    if (n.supervisorReply && n.supervisorReply.trim()) repliedCount += 1;
  });

  const totalNotes = filteredNotes.length;
  const completionRatePct = totalNotes > 0 ? Math.round((selesaiCount / totalNotes) * 100) : 0;
  const expectedEntries = Math.max(0, workingDaysInPeriod * Math.max(1, staffCount));
  const compliancePct =
    expectedEntries > 0 ? Math.min(100, Math.round((uniqueStaffDays.size / expectedEntries) * 100)) : 0;

  return {
    totalNotes,
    fokusCount,
    kendalaCount,
    kendalaOpenCount,
    kendalaResolvedCount,
    selesaiCount,
    completionRatePct,
    repliedCount,
    workingDaysInPeriod,
    uniqueFilledDays: uniqueDays.size,
    expectedEntries,
    compliancePct,
  };
}

export function computeFocusInsights(filteredNotes: StaffDailyFocusNote[]): {
  topSpks: Array<{ spk: string; count: number; kendalaCount: number }>;
  topBlockers: Array<{ text: string; count: number; openCount: number }>;
} {
  const spkMap = new Map<string, { spk: string; count: number; kendalaCount: number }>();
  const blockerMap = new Map<string, { text: string; count: number; openCount: number }>();

  filteredNotes.forEach((n) => {
    const spk = String(n.relatedSpk || '').trim();
    if (spk) {
      const prev = spkMap.get(spk) || { spk, count: 0, kendalaCount: 0 };
      prev.count += 1;
      if (n.status === 'kendala') prev.kendalaCount += 1;
      spkMap.set(spk, prev);
    }
    const blk = String(n.blockerNote || '').trim();
    if (blk) {
      const norm = blk.toLowerCase();
      const prev = blockerMap.get(norm) || { text: blk, count: 0, openCount: 0 };
      prev.count += 1;
      if (n.status === 'kendala' && !n.blockerResolved) prev.openCount += 1;
      blockerMap.set(norm, prev);
    }
  });

  const topSpks = Array.from(spkMap.values())
    .sort((a, b) => b.count - a.count || b.kendalaCount - a.kendalaCount)
    .slice(0, 6);

  const topBlockers = Array.from(blockerMap.values())
    .sort((a, b) => b.openCount - a.openCount || b.count - a.count)
    .slice(0, 6);

  return { topSpks, topBlockers };
}

export interface DailyFocusArchiveEntry {
  key: string;
  kind: 'week' | 'month';
  label: string;
  shortLabel: string;
  start: string;
  end: string;
  weekNumber?: number;
  weekYear?: number;
  year: number;
  month?: number;
  notes: StaffDailyFocusNote[];
  summary: DailyFocusSummaryMetrics;
  filledStaffCount: number;
}

export function computeMissingStaffForDate(
  notes: StaffDailyFocusNote[],
  staffAccounts: StaffAccount[],
  isoDate: string
): { filled: StaffAccount[]; missing: StaffAccount[] } {
  const active = staffAccounts
    .filter((s) => s.isActive)
    .sort((a, b) => a.name.localeCompare(b.name));
  const dayNotes = notes.filter((n) => n.date === isoDate);
  const filled: StaffAccount[] = [];
  const missing: StaffAccount[] = [];
  active.forEach((s) => {
    if (dayNotes.some((n) => matchesNoteToStaff(n, s))) filled.push(s);
    else missing.push(s);
  });
  return { filled, missing };
}

export function buildWeeklyArchiveEntries(
  notes: StaffDailyFocusNote[],
  staffCount = 1
): DailyFocusArchiveEntry[] {
  const groups = new Map<string, { start: string; end: string; week: number; weekYear: number; notes: StaffDailyFocusNote[] }>();
  notes.forEach((n) => {
    if (!n.date || !/^\d{4}-\d{2}-\d{2}$/.test(n.date)) return;
    const wb = getWeekBoundsForDate(n.date);
    const { week, weekYear } = getIsoWeekNumber(wb.start);
    const key = `${weekYear}-W${String(week).padStart(2, '0')}`;
    const existing = groups.get(key) || { start: wb.start, end: wb.end, week, weekYear, notes: [] };
    existing.notes.push(n);
    groups.set(key, existing);
  });

  return Array.from(groups.entries())
    .map(([key, g]) => {
      const uniqueStaff = new Set(g.notes.map((n) => (n.staffId || n.staffName).toLowerCase()));
      return {
        key,
        kind: 'week' as const,
        label: `Minggu ke-${g.week} ${g.weekYear} (${formatShortDateId(g.start)} – ${formatShortDateId(g.end)})`,
        shortLabel: `Mgg ${g.week} · ${g.weekYear}`,
        start: g.start,
        end: g.end,
        weekNumber: g.week,
        weekYear: g.weekYear,
        year: g.weekYear,
        notes: g.notes,
        summary: computeDailyFocusSummary(g.notes, g.start, g.end, staffCount),
        filledStaffCount: uniqueStaff.size,
      };
    })
    .sort((a, b) => b.start.localeCompare(a.start));
}

export function buildMonthlyArchiveEntries(
  notes: StaffDailyFocusNote[],
  staffCount = 1
): DailyFocusArchiveEntry[] {
  const groups = new Map<string, { year: number; month: number; notes: StaffDailyFocusNote[] }>();
  notes.forEach((n) => {
    if (!n.date || !/^\d{4}-\d{2}-\d{2}$/.test(n.date)) return;
    const year = Number(n.date.slice(0, 4));
    const month = Number(n.date.slice(5, 7));
    if (!year || !month) return;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const existing = groups.get(key) || { year, month, notes: [] };
    existing.notes.push(n);
    groups.set(key, existing);
  });

  return Array.from(groups.entries())
    .map(([key, g]) => {
      const { start, end } = getMonthBounds(g.year, g.month);
      const mName = ID_MONTH_NAMES[g.month - 1] || `${g.month}`;
      const uniqueStaff = new Set(g.notes.map((n) => (n.staffId || n.staffName).toLowerCase()));
      return {
        key,
        kind: 'month' as const,
        label: `${mName} ${g.year}`,
        shortLabel: `${mName.slice(0, 3)} ${g.year}`,
        start,
        end,
        year: g.year,
        month: g.month,
        notes: g.notes,
        summary: computeDailyFocusSummary(g.notes, start, end, staffCount),
        filledStaffCount: uniqueStaff.size,
      };
    })
    .sort((a, b) => b.key.localeCompare(a.key));
}

export interface ExportDailyFocusReportOptions {
  notes: StaffDailyFocusNote[];
  periodLabel: string;
  startIso: string;
  endIso: string;
  scopeTitle: string; // e.g. "Budi (Designer)" or "Seluruh Tim Engineering"
  staffCount: number;
  includeStaffColumn: boolean;
  preparedBy?: string;
  spkPicMap?: Record<string, string>;
  mode?: FocusDateRangeMode;
  staffAccounts?: StaffAccount[];
  isTeamMode?: boolean;
  attendanceNotes?: StaffDailyFocusNote[];
}

function drawPdfHeaderAndKpis(
  doc: jsPDF,
  title: string,
  subtitle: string,
  periodLabel: string,
  scopeTitle: string,
  summary: DailyFocusSummaryMetrics
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const printedAt = formatTimestampDateTime(new Date().toISOString());

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 14, 10.5);
  doc.setFontSize(8.2);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(subtitle, 14, 16.5);
  doc.text(`Dicetak: ${printedAt}`, pageWidth - 14, 10.5, { align: 'right' });
  doc.text(`Periode: ${periodLabel}`, pageWidth - 14, 16.5, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.2);
  doc.setFont('helvetica', 'bold');
  doc.text(`Cakupan: ${scopeTitle}`, 14, 31);

  const kpiCards = [
    { label: 'Total Catatan', value: `${summary.totalNotes}`, sub: `${summary.uniqueFilledDays} hari aktif`, color: [79, 70, 229] as [number, number, number] },
    { label: 'Kepatuhan Isi', value: `${summary.compliancePct}%`, sub: `${summary.workingDaysInPeriod} hari kerja`, color: [15, 118, 110] as [number, number, number] },
    { label: 'Target Tercapai', value: `${summary.selesaiCount}`, sub: `${summary.completionRatePct}% dari catatan`, color: [5, 150, 105] as [number, number, number] },
    { label: 'Sedang Fokus', value: `${summary.fokusCount}`, sub: 'Berjalan normal', color: [37, 99, 235] as [number, number, number] },
    { label: 'Ada Kendala', value: `${summary.kendalaCount}`, sub: `${summary.kendalaOpenCount} belum selesai`, color: [225, 29, 72] as [number, number, number] },
    { label: 'Ditanggapi Atasan', value: `${summary.repliedCount}`, sub: 'Feedback tersimpan', color: [180, 83, 9] as [number, number, number] },
  ];
  const cardGap = 3.5;
  const cardW = (pageWidth - 28 - cardGap * (kpiCards.length - 1)) / kpiCards.length;
  const cardY = 35;
  kpiCards.forEach((c, idx) => {
    const x = 14 + idx * (cardW + cardGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, cardY, cardW, 17, 2, 2, 'FD');
    doc.setFillColor(c.color[0], c.color[1], c.color[2]);
    doc.rect(x, cardY, 1.8, 17, 'F');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6.8);
    doc.setFont('helvetica', 'bold');
    doc.text(c.label.toUpperCase(), x + 4.5, cardY + 5);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text(c.value, x + 4.5, cardY + 11.2);
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.text(c.sub, x + 4.5, cardY + 15.2);
  });

  return cardY + 21;
}

function drawPdfSignatureBlock(doc: jsPDF, startY: number, preparedBy?: string): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  let cursorY = startY;
  if (cursorY > doc.internal.pageSize.getHeight() - 36) {
    doc.addPage();
    cursorY = 18;
  }
  cursorY += 4;
  const sigLabels = [
    { role: 'Dibuat Oleh,', sub: preparedBy || 'Staff / Admin Engineering' },
    { role: 'Diperiksa Oleh,', sub: 'Supervisor Engineering' },
    { role: 'Diketahui Oleh,', sub: 'Manager Engineering' },
  ];
  const colW = (pageWidth - 28) / 3;
  sigLabels.forEach((s, i) => {
    const cx = 14 + colW * i + colW / 2;
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(s.role, cx, cursorY, { align: 'center' });
    doc.setDrawColor(148, 163, 184);
    doc.line(cx - 28, cursorY + 20, cx + 28, cursorY + 20);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(s.sub, cx, cursorY + 25, { align: 'center' });
  });
}

function drawMonthlyAttendanceMatrixPdf(
  doc: jsPDF,
  startY: number,
  notes: StaffDailyFocusNote[],
  staffAccounts: StaffAccount[],
  startIso: string
): number {
  const year = Number(startIso.slice(0, 4));
  const month = Number(startIso.slice(5, 7));
  if (!year || !month) return startY;
  const days = buildMonthCalendarDays(year, month);
  const activeStaff = staffAccounts
    .filter((s) => s.isActive)
    .sort((a, b) => a.name.localeCompare(b.name));
  if (activeStaff.length === 0) return startY;

  doc.setFontSize(8.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Matriks Kehadiran Catatan Fokus — ${ID_MONTH_NAMES[month - 1]} ${year}`, 14, startY);

  const head = ['Staff', ...days.map((d) => String(d.day)), 'Hari'];
  const body = activeStaff.map((staff) => {
    let filledDays = 0;
    const row = [staff.name];
    days.forEach((cd) => {
      const matched = notes.filter((n) => n.date === cd.iso && matchesNoteToStaff(n, staff));
      if (matched.length === 0) {
        row.push('');
      } else {
        filledDays += 1;
        const hasOpenKendala = matched.some((n) => n.status === 'kendala' && !n.blockerResolved);
        if (hasOpenKendala) row.push(matched.length > 1 ? `K${matched.length}` : 'K');
        else row.push(matched.length > 1 ? String(matched.length) : 'v');
      }
    });
    row.push(`${filledDays}h`);
    return row;
  });

  autoTable(doc, {
    startY: startY + 2.5,
    head: [head],
    body,
    styles: { fontSize: 5.8, cellPadding: 1, halign: 'center', valign: 'middle', lineWidth: 0.1, lineColor: [226, 232, 240] },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 5.6 },
    columnStyles: {
      0: { cellWidth: 28, halign: 'left', fontStyle: 'bold' },
      [head.length - 1]: { cellWidth: 9, fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index >= 1 && data.column.index <= days.length) {
        const val = String(data.cell.raw || '');
        const cd = days[data.column.index - 1];
        if (val.startsWith('K')) {
          data.cell.styles.fillColor = [254, 226, 226];
          data.cell.styles.textColor = [159, 18, 57];
          data.cell.styles.fontStyle = 'bold';
        } else if (val) {
          data.cell.styles.fillColor = [209, 250, 229];
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fontStyle = 'bold';
        } else if (cd && cd.isWeekend) {
          data.cell.styles.fillColor = [241, 245, 249];
        }
      }
    },
    margin: { left: 14, right: 14 },
  });

  const endY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 20) + 2;
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Keterangan:  v = 1 catatan, angka = jumlah catatan/hari, K = ada kendala terbuka, kotak abu-abu = akhir pekan.', 14, endY + 2.5);
  return endY + 7;
}

export function exportDailyFocusPdf(options: ExportDailyFocusReportOptions): void {
  const {
    notes,
    periodLabel,
    startIso,
    endIso,
    scopeTitle,
    staffCount,
    includeStaffColumn,
    preparedBy,
    spkPicMap,
    mode = 'custom',
    staffAccounts = [],
    isTeamMode = true,
    attendanceNotes,
  } = options;
  const effectiveAttendanceNotes = attendanceNotes ?? notes;

  const summary = computeDailyFocusSummary(notes, startIso, endIso, staffCount);
  const insights = computeFocusInsights(notes);
  const sortedChrono = [...notes].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
    return a.staffName.localeCompare(b.staffName);
  });

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const headerTitle =
    mode === 'day'
      ? 'LAPORAN FOKUS KERJA HARIAN STAFF'
      : mode === 'week'
      ? 'LAPORAN REKAP MINGGUAN FOKUS KERJA STAFF'
      : mode === 'month'
      ? 'LAPORAN REKAP BULANAN FOKUS KERJA STAFF'
      : 'LAPORAN REKAP FOKUS KERJA HARIAN STAFF';

  const headerSub =
    mode === 'day'
      ? 'Divisi Engineering  |  Lembar Briefing & Arsip Harian Staff'
      : mode === 'week'
      ? 'Divisi Engineering  |  Evaluasi Progres & Kendala Mingguan'
      : mode === 'month'
      ? 'Divisi Engineering  |  Rekapitulasi Kehadiran & Kinerja Bulanan'
      : 'Divisi Engineering  |  Monitoring Progres & Kendala Harian';

  let tableStartY = drawPdfHeaderAndKpis(doc, headerTitle, headerSub, periodLabel, scopeTitle, summary);

  // For monthly team report, place 1–31 attendance matrix right under KPI cards
  if (mode === 'month' && isTeamMode && staffAccounts.length > 0) {
    tableStartY = drawMonthlyAttendanceMatrixPdf(doc, tableStartY + 1, effectiveAttendanceNotes, staffAccounts, startIso);
    if (tableStartY > doc.internal.pageSize.getHeight() - 45) {
      doc.addPage();
      tableStartY = 16;
    }
    doc.setFontSize(8.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Lampiran Detail Catatan Fokus Bulanan', 14, tableStartY);
    tableStartY += 2.5;
  }

  // Main Table
  const dateColLabel = mode === 'day' ? 'Jam Input' : 'Tanggal / Jam';
  const headRow = includeStaffColumn
    ? ['No', dateColLabel, 'Staff (Role)', 'SPK / PIC', 'Fokus Kerja Utama', 'Target Output', 'Kendala', 'Status', 'Feedback Atasan']
    : ['No', dateColLabel, 'SPK / PIC', 'Fokus Kerja Utama', 'Target Output', 'Kendala', 'Status', 'Feedback Atasan'];

  const buildNoteRow = (n: StaffDailyFocusNote, idx: number) => {
    const feedback = n.supervisorReply
      ? `${n.supervisorReply}${n.supervisorReplyBy ? ` (${n.supervisorReplyBy})` : ''}`
      : '-';
    const spkCode = (n.relatedSpk || '').trim();
    const spkPic = spkCode && spkPicMap ? (spkPicMap[spkCode] || '').trim() : '';
    const spkCell = spkCode ? (spkPic ? `${spkCode}\nPIC: ${spkPic}` : spkCode) : '-';
    const collabList =
      Array.isArray(n.collaborators) && n.collaborators.length > 0
        ? `\nTim: ${n.collaborators.map((c) => c.staffName).join(', ')}`
        : '';
    const createdHm = formatTimestampTime(n.createdAt);
    const updatedHm = formatTimestampTime(n.updatedAt);
    const timeNote = createdHm !== '-' ? (updatedHm !== '-' && updatedHm !== createdHm ? `${createdHm} / ${updatedHm}` : createdHm) : '-';
    const dateCell = mode === 'day' ? timeNote : `${n.date}\n${timeNote}`;
    return [
      String(idx + 1),
      dateCell,
      ...(includeStaffColumn ? [`${n.staffName}\n(${n.staffRole})${collabList}`] : []),
      spkCell,
      n.focusTitle || '-',
      n.targetToday || '-',
      n.blockerNote || '-',
      getFocusStatusLabel(n),
      feedback,
    ];
  };

  const totalCols = headRow.length;
  const bodyRows: Array<Array<string | { content: string; colSpan: number; styles?: Record<string, unknown> }>> = [];

  if (sortedChrono.length === 0) {
    bodyRows.push([
      '-',
      '-',
      ...(includeStaffColumn ? ['-'] : []),
      '-',
      'Tidak ada catatan fokus pada periode ini.',
      '-',
      '-',
      '-',
      '-',
    ]);
  } else if (mode === 'week') {
    const groupedByDate = new Map<string, StaffDailyFocusNote[]>();
    sortedChrono.forEach((n) => {
      const list = groupedByDate.get(n.date) || [];
      list.push(n);
      groupedByDate.set(n.date, list);
    });
    let seq = 0;
    groupedByDate.forEach((dayNotes, dateIso) => {
      const openBlk = dayNotes.filter((x) => x.status === 'kendala' && !x.blockerResolved).length;
      bodyRows.push([
        {
          content: `${formatIndonesianDateLabel(dateIso)}   —   ${dayNotes.length} catatan${openBlk > 0 ? `, ${openBlk} kendala terbuka` : ''}`,
          colSpan: totalCols,
          styles: {
            fillColor: [224, 231, 255],
            textColor: [30, 27, 75],
            fontStyle: 'bold',
            fontSize: 7.2,
          },
        },
      ]);
      dayNotes.forEach((n) => {
        bodyRows.push(buildNoteRow(n, seq));
        seq += 1;
      });
    });
  } else {
    sortedChrono.forEach((n, i) => {
      bodyRows.push(buildNoteRow(n, i));
    });
  }

  autoTable(doc, {
    startY: tableStartY,
    head: [headRow],
    body: bodyRows,
    styles: { fontSize: 7.1, cellPadding: 2, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: includeStaffColumn
      ? {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 20 },
          2: { cellWidth: 28 },
          3: { cellWidth: 26 },
          4: { cellWidth: 48 },
          5: { cellWidth: 33 },
          6: { cellWidth: 35 },
          7: { cellWidth: 23 },
          8: { cellWidth: 'auto' },
        }
      : {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 22 },
          2: { cellWidth: 30 },
          3: { cellWidth: 58 },
          4: { cellWidth: 39 },
          5: { cellWidth: 41 },
          6: { cellWidth: 24 },
          7: { cellWidth: 'auto' },
        },
    margin: { left: 14, right: 14 },
  });

  let cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || tableStartY + 15) + 7;

  // Daily mode: List active staff who haven't filled in yet
  if (mode === 'day' && isTeamMode && staffAccounts.length > 0) {
    const { filled, missing } = computeMissingStaffForDate(effectiveAttendanceNotes, staffAccounts, startIso);
    if (cursorY > doc.internal.pageSize.getHeight() - 45) {
      doc.addPage();
      cursorY = 16;
    }
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Status Pengisian Harian (${filled.length} sudah mengisi · ${missing.length} belum mengisi):`, 14, cursorY);
    cursorY += 4.5;
    doc.setFontSize(7.6);
    if (missing.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(5, 150, 105);
      doc.text('Seluruh staff aktif telah mengisi Catatan Fokus Kerja pada tanggal ini.', 14, cursorY);
      cursorY += 6;
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(159, 18, 57);
      const missingText = `Belum mengisi: ${missing.map((s) => `${s.name} (${s.role})`).join(', ')}`;
      doc.text(missingText, 14, cursorY, { maxWidth: pageWidth - 28 });
      const lines = doc.splitTextToSize(missingText, pageWidth - 28);
      cursorY += lines.length * 4 + 4;
    }
  }

  // Weekly mode: Open blockers follow-up checklist
  if (mode === 'week') {
    const openBlockers = sortedChrono.filter((n) => n.status === 'kendala' && !n.blockerResolved);
    if (openBlockers.length > 0) {
      if (cursorY > doc.internal.pageSize.getHeight() - 50) {
        doc.addPage();
        cursorY = 16;
      }
      doc.setFontSize(8.6);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(159, 18, 57);
      doc.text(`Daftar Tindak Lanjut Kendala Terbuka (${openBlockers.length}):`, 14, cursorY);
      autoTable(doc, {
        startY: cursorY + 2,
        head: [['Tanggal', 'Staff', 'SPK', 'Fokus / Pekerjaan', 'Uraian Kendala']],
        body: openBlockers.map((n) => [
          n.date,
          `${n.staffName} (${n.staffRole})`,
          n.relatedSpk || '-',
          n.focusTitle || '-',
          n.blockerNote || '-',
        ]),
        styles: { fontSize: 7, cellPadding: 1.8 },
        headStyles: { fillColor: [190, 18, 60], textColor: [255, 255, 255], fontStyle: 'bold' },
        margin: { left: 14, right: 14 },
      });
      cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || cursorY + 15) + 7;
    }
  }

  // Insights strip (Top SPKs & Kendala)
  if (insights.topSpks.length > 0 || insights.topBlockers.length > 0) {
    if (cursorY > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage();
      cursorY = 16;
    }
    doc.setFontSize(8.2);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    if (insights.topSpks.length > 0) {
      const spkSummary = insights.topSpks
        .map((s) => `${s.spk} (${s.count}x${s.kendalaCount > 0 ? `, ${s.kendalaCount} kendala` : ''})`)
        .join('   |   ');
      doc.text('SPK Paling Sering Muncul:', 14, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(spkSummary, 58, cursorY, { maxWidth: pageWidth - 72 });
      cursorY += 6;
    }
    if (insights.topBlockers.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(159, 18, 57);
      const blkSummary = insights.topBlockers
        .slice(0, 4)
        .map((b) => `"${b.text.slice(0, 45)}" (${b.count}x)`)
        .join('   |   ');
      doc.text('Kendala Terbanyak:', 14, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.text(blkSummary, 48, cursorY, { maxWidth: pageWidth - 62 });
      cursorY += 8;
    }
  }

  drawPdfSignatureBlock(doc, cursorY, preparedBy);

  const safeScope = scopeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28);
  const prefix =
    mode === 'day'
      ? 'Laporan_Harian'
      : mode === 'week'
      ? 'Rekap_Mingguan'
      : mode === 'month'
      ? 'Rekap_Bulanan'
      : 'Rekap_Fokus_Harian';
  doc.save(`${prefix}_${safeScope}_${safePeriod}.pdf`);
}

export function exportDailyFocusArchivePdf(options: {
  notes: StaffDailyFocusNote[];
  scopeTitle: string;
  staffCount: number;
  preparedBy?: string;
  spkPicMap?: Record<string, string>;
}): void {
  const { notes, scopeTitle, staffCount, preparedBy, spkPicMap } = options;
  const weekly = buildWeeklyArchiveEntries(notes, staffCount);
  const monthly = buildMonthlyArchiveEntries(notes, staffCount);
  const sortedDates = notes.map((n) => n.date).filter(Boolean).sort();
  const minDate = sortedDates[0] || formatIsoDateLocal(new Date());
  const maxDate = sortedDates[sortedDates.length - 1] || minDate;
  const summary = computeDailyFocusSummary(notes, minDate, maxDate, staffCount);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let cursorY = drawPdfHeaderAndKpis(
    doc,
    'ARSIP HISTORI LENGKAP FOKUS KERJA STAFF',
    'Divisi Engineering  |  Rekapitulasi Mingguan, Bulanan & Seluruh Catatan Terekam',
    `${minDate} s/d ${maxDate}`,
    scopeTitle,
    summary
  );

  // Table 1: Monthly Archive Summary
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`1. Ringkasan Histori Bulanan (${monthly.length} bulan)`, 14, cursorY + 1);
  autoTable(doc, {
    startY: cursorY + 3.5,
    head: [['Bulan', 'Hari Aktif', 'Staff Mengisi', 'Total Catatan', 'Kepatuhan', 'Selesai', 'Fokus', 'Kendala (Open/Total)', 'Feedback']],
    body:
      monthly.length > 0
        ? monthly.map((m) => [
            m.label,
            String(m.summary.uniqueFilledDays),
            String(m.filledStaffCount),
            String(m.summary.totalNotes),
            `${m.summary.compliancePct}%`,
            String(m.summary.selesaiCount),
            String(m.summary.fokusCount),
            `${m.summary.kendalaOpenCount} / ${m.summary.kendalaCount}`,
            String(m.summary.repliedCount),
          ])
        : [['Belum ada histori bulanan.', '-', '-', '-', '-', '-', '-', '-', '-']],
    styles: { fontSize: 7.4, cellPadding: 2 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || cursorY + 20) + 8;
  if (cursorY > doc.internal.pageSize.getHeight() - 50) {
    doc.addPage();
    cursorY = 16;
  }

  // Table 2: Weekly Archive Summary
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`2. Ringkasan Histori Mingguan (${weekly.length} minggu)`, 14, cursorY);
  autoTable(doc, {
    startY: cursorY + 2.5,
    head: [['Minggu', 'Hari Aktif', 'Staff Mengisi', 'Total Catatan', 'Kepatuhan', 'Selesai', 'Fokus', 'Kendala (Open/Total)', 'Feedback']],
    body:
      weekly.length > 0
        ? weekly.map((w) => [
            w.label,
            String(w.summary.uniqueFilledDays),
            String(w.filledStaffCount),
            String(w.summary.totalNotes),
            `${w.summary.compliancePct}%`,
            String(w.summary.selesaiCount),
            String(w.summary.fokusCount),
            `${w.summary.kendalaOpenCount} / ${w.summary.kendalaCount}`,
            String(w.summary.repliedCount),
          ])
        : [['Belum ada histori mingguan.', '-', '-', '-', '-', '-', '-', '-', '-']],
    styles: { fontSize: 7.2, cellPadding: 1.9 },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  // Table 3: All Recorded Notes Chronological
  doc.addPage();
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`3. Lampiran Seluruh Catatan Terekam (${notes.length} catatan)`, 14, 15);
  const sortedChrono = [...notes].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });

  autoTable(doc, {
    startY: 18,
    head: [['No', 'Tanggal / Jam', 'Staff (Role)', 'SPK / PIC', 'Fokus Kerja Utama', 'Target Output', 'Kendala', 'Status', 'Feedback Atasan']],
    body:
      sortedChrono.length > 0
        ? sortedChrono.map((n, i) => {
            const spkCode = (n.relatedSpk || '').trim();
            const spkPic = spkCode && spkPicMap ? (spkPicMap[spkCode] || '').trim() : '';
            const spkCell = spkCode ? (spkPic ? `${spkCode}\nPIC: ${spkPic}` : spkCode) : '-';
            const collabList =
              Array.isArray(n.collaborators) && n.collaborators.length > 0
                ? `\nTim: ${n.collaborators.map((c) => c.staffName).join(', ')}`
                : '';
            const feedback = n.supervisorReply
              ? `${n.supervisorReply}${n.supervisorReplyBy ? ` (${n.supervisorReplyBy})` : ''}`
              : '-';
            return [
              String(i + 1),
              `${n.date}\n${formatTimestampTime(n.createdAt)}`,
              `${n.staffName}\n(${n.staffRole})${collabList}`,
              spkCell,
              n.focusTitle || '-',
              n.targetToday || '-',
              n.blockerNote || '-',
              getFocusStatusLabel(n),
              feedback,
            ];
          })
        : [['-', '-', '-', '-', 'Belum ada catatan tersimpan.', '-', '-', '-', '-']],
    styles: { fontSize: 6.8, cellPadding: 1.7, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 20 },
      2: { cellWidth: 28 },
      3: { cellWidth: 26 },
      4: { cellWidth: 48 },
      5: { cellWidth: 33 },
      6: { cellWidth: 35 },
      7: { cellWidth: 23 },
      8: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14 },
  });

  const endY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 40) + 8;
  drawPdfSignatureBlock(doc, endY, preparedBy);

  const safeScope = scopeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  doc.save(`Arsip_Histori_Fokus_Kerja_${safeScope}_${formatIsoDateLocal(new Date())}.pdf`);
}

export function exportDailyFocusExcel(options: ExportDailyFocusReportOptions): void {
  const {
    notes,
    periodLabel,
    startIso,
    endIso,
    scopeTitle,
    staffCount,
    spkPicMap,
    mode = 'custom',
    staffAccounts = [],
    isTeamMode = true,
    attendanceNotes,
  } = options;
  const effectiveAttendanceNotes = attendanceNotes ?? notes;
  const summary = computeDailyFocusSummary(notes, startIso, endIso, staffCount);
  const insights = computeFocusInsights(notes);
  const weekly = buildWeeklyArchiveEntries(notes, staffCount);
  const monthly = buildMonthlyArchiveEntries(notes, staffCount);

  const sortedChrono = [...notes].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
    return a.staffName.localeCompare(b.staffName);
  });

  const wb = XLSX.utils.book_new();

  // Sheet 1: Detail Catatan
  const detailRows = sortedChrono.map((n, i) => {
    const spkCode = (n.relatedSpk || '').trim();
    const spkPic = spkCode && spkPicMap ? (spkPicMap[spkCode] || '').trim() : '';
    return {
      No: i + 1,
      Tanggal: n.date,
      Nama_Staff: n.staffName,
      Role: n.staffRole,
      Tim_Staff_Terlibat: formatFocusCollaborators(n) || '-',
      SPK_Terkait: spkCode || '-',
      PIC_SPK: spkPic || '-',
      Fokus_Kerja_Utama: n.focusTitle,
      Target_Output: n.targetToday || '-',
      Status: getFocusStatusLabel(n),
      Catatan_Kendala: n.blockerNote || '-',
      Kendala_Selesai: n.status === 'kendala' ? (n.blockerResolved ? 'Ya' : 'Belum') : '-',
      Feedback_Atasan: n.supervisorReply || '-',
      Ditanggapi_Oleh: n.supervisorReplyBy || '-',
      Waktu_Dibuat: formatTimestampDateTime(n.createdAt),
      Waktu_Update: formatTimestampDateTime(n.updatedAt),
    };
  });
  const wsDetail = XLSX.utils.json_to_sheet(
    detailRows.length > 0
      ? detailRows
      : [{ Info: `Tidak ada catatan fokus pada periode ${periodLabel}.` }]
  );
  wsDetail['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 18 },
    { wch: 12 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 36 },
    { wch: 24 },
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
    { wch: 30 },
    { wch: 16 },
    { wch: 20 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Catatan Fokus');

  // Sheet 2: Ringkasan & Insight
  const summaryRows = [
    { Indikator: 'Cakupan Laporan', Nilai: scopeTitle },
    { Indikator: 'Periode', Nilai: periodLabel },
    { Indikator: 'Rentang Tanggal', Nilai: `${startIso} s/d ${endIso}` },
    { Indikator: 'Total Catatan', Nilai: summary.totalNotes },
    { Indikator: 'Hari Kerja (s/d hari ini)', Nilai: summary.workingDaysInPeriod },
    { Indikator: 'Kepatuhan Pengisian (%)', Nilai: `${summary.compliancePct}%` },
    { Indikator: 'Target Tercapai', Nilai: summary.selesaiCount },
    { Indikator: 'Sedang Fokus', Nilai: summary.fokusCount },
    { Indikator: 'Ada Kendala (Total)', Nilai: summary.kendalaCount },
    { Indikator: 'Kendala Belum Selesai', Nilai: summary.kendalaOpenCount },
    { Indikator: 'Kendala Selesai', Nilai: summary.kendalaResolvedCount },
    { Indikator: 'Catatan Ditanggapi Atasan', Nilai: summary.repliedCount },
    ...insights.topSpks.map((s) => ({
      Indikator: `SPK Sering Muncul: ${s.spk}`,
      Nilai: `${s.count}x (${s.kendalaCount} kendala)`,
    })),
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 30 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');

  // Sheet 3: Histori Mingguan
  const weeklyRows = weekly.map((w) => ({
    Periode_Minggu: w.label,
    Mulai: w.start,
    Selesai: w.end,
    Hari_Aktif: w.summary.uniqueFilledDays,
    Staff_Mengisi: w.filledStaffCount,
    Total_Catatan: w.summary.totalNotes,
    Kepatuhan: `${w.summary.compliancePct}%`,
    Target_Tercapai: w.summary.selesaiCount,
    Sedang_Fokus: w.summary.fokusCount,
    Kendala_Open: w.summary.kendalaOpenCount,
    Kendala_Total: w.summary.kendalaCount,
    Feedback_Atasan: w.summary.repliedCount,
  }));
  const wsWeekly = XLSX.utils.json_to_sheet(
    weeklyRows.length > 0 ? weeklyRows : [{ Info: 'Belum ada histori mingguan.' }]
  );
  wsWeekly['!cols'] = [{ wch: 38 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 13 }, { wch: 11 }, { wch: 14 }, { wch: 13 }, { wch: 12 }, { wch: 13 }, { wch: 15 }];
  XLSX.utils.book_append_sheet(wb, wsWeekly, 'Histori Mingguan');

  // Sheet 4: Histori Bulanan
  const monthlyRows = monthly.map((m) => ({
    Bulan: m.label,
    Hari_Aktif: m.summary.uniqueFilledDays,
    Staff_Mengisi: m.filledStaffCount,
    Total_Catatan: m.summary.totalNotes,
    Kepatuhan: `${m.summary.compliancePct}%`,
    Target_Tercapai: m.summary.selesaiCount,
    Sedang_Fokus: m.summary.fokusCount,
    Kendala_Open: m.summary.kendalaOpenCount,
    Kendala_Total: m.summary.kendalaCount,
    Feedback_Atasan: m.summary.repliedCount,
  }));
  const wsMonthly = XLSX.utils.json_to_sheet(
    monthlyRows.length > 0 ? monthlyRows : [{ Info: 'Belum ada histori bulanan.' }]
  );
  wsMonthly['!cols'] = [{ wch: 22 }, { wch: 10 }, { wch: 12 }, { wch: 13 }, { wch: 11 }, { wch: 14 }, { wch: 13 }, { wch: 12 }, { wch: 13 }, { wch: 15 }];
  XLSX.utils.book_append_sheet(wb, wsMonthly, 'Histori Bulanan');

  // Sheet 5 (Daily team mode): Staff Belum Mengisi
  if (mode === 'day' && isTeamMode && staffAccounts.length > 0) {
    const { filled, missing } = computeMissingStaffForDate(effectiveAttendanceNotes, staffAccounts, startIso);
    const statusRows = [
      ...filled.map((s) => ({ Nama_Staff: s.name, Role: s.role, Status_Pengisian: 'Sudah Mengisi' })),
      ...missing.map((s) => ({ Nama_Staff: s.name, Role: s.role, Status_Pengisian: 'Belum Mengisi' })),
    ];
    const wsStatus = XLSX.utils.json_to_sheet(statusRows);
    wsStatus['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsStatus, 'Status Harian Staff');
  }

  const safeScope = scopeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28);
  const prefix =
    mode === 'day'
      ? 'Laporan_Harian'
      : mode === 'week'
      ? 'Rekap_Mingguan'
      : mode === 'month'
      ? 'Rekap_Bulanan'
      : 'Rekap_Fokus_Harian';
  XLSX.writeFile(wb, `${prefix}_${safeScope}_${safePeriod}.xlsx`);
}
