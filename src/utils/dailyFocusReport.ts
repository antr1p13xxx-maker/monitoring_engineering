import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  StaffAccount,
  StaffDailyFocusNote,
  StaffDailyFocusStatus,
  UserRole,
} from '../types/engineering';

export type FocusDateRangeMode = 'month' | 'week' | 'custom';

export interface DailyFocusFilterParams {
  notes: StaffDailyFocusNote[];
  rangeMode: FocusDateRangeMode;
  month: number; // 1..12
  year: number;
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

export function resolveEffectiveBounds(params: Pick<DailyFocusFilterParams, 'rangeMode' | 'month' | 'year' | 'startDate' | 'endDate'>): {
  start: string;
  end: string;
  label: string;
} {
  if (params.rangeMode === 'month') {
    const { start, end } = getMonthBounds(params.year, params.month);
    const mName = ID_MONTH_NAMES[params.month - 1] || `${params.month}`;
    return { start, end, label: `${mName} ${params.year}` };
  }
  if (params.rangeMode === 'week') {
    const wb = params.startDate && params.endDate
      ? { start: params.startDate, end: params.endDate }
      : getCurrentWeekBounds();
    return { start: wb.start, end: wb.end, label: `Minggu (${wb.start} s/d ${wb.end})` };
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
  } = options;

  const summary = computeDailyFocusSummary(notes, startIso, endIso, staffCount);
  const insights = computeFocusInsights(notes);
  const sortedChrono = [...notes].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.staffName.localeCompare(b.staffName);
  });

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const printedDate = formatIsoDateLocal(new Date());

  // Official Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.setFont('helvetica', 'bold');
  doc.text('LAPORAN REKAP FOKUS KERJA HARIAN STAFF', 14, 10.5);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text('Divisi Engineering  |  Monitoring Progres & Kendala Harian', 14, 16.5);
  doc.text(`Dicetak: ${printedDate}`, pageWidth - 14, 10.5, { align: 'right' });
  doc.text(`Periode: ${periodLabel}`, pageWidth - 14, 16.5, { align: 'right' });

  // Scope Info
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Cakupan: ${scopeTitle}`, 14, 31);

  // KPI Summary Strip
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

  // Main Table
  const headRow = includeStaffColumn
    ? ['No', 'Tanggal', 'Staff (Role)', 'SPK / PIC', 'Fokus Kerja Utama', 'Target Output', 'Kendala', 'Status', 'Feedback Atasan']
    : ['No', 'Tanggal', 'SPK / PIC', 'Fokus Kerja Utama', 'Target Output', 'Kendala', 'Status', 'Feedback Atasan'];

  const bodyRows =
    sortedChrono.length > 0
      ? sortedChrono.map((n, i) => {
          const feedback = n.supervisorReply
            ? `${n.supervisorReply}${n.supervisorReplyBy ? ` (${n.supervisorReplyBy})` : ''}`
            : '-';
          const spkCode = (n.relatedSpk || '').trim();
          const spkPic = spkCode && spkPicMap ? (spkPicMap[spkCode] || '').trim() : '';
          const spkCell = spkCode
            ? spkPic
              ? `${spkCode}\nPIC: ${spkPic}`
              : spkCode
            : '-';
          const collabList =
            Array.isArray(n.collaborators) && n.collaborators.length > 0
              ? `\nTim: ${n.collaborators.map((c) => c.staffName).join(', ')}`
              : '';
          const row = [
            String(i + 1),
            n.date,
            ...(includeStaffColumn ? [`${n.staffName}\n(${n.staffRole})${collabList}`] : []),
            spkCell,
            n.focusTitle || '-',
            n.targetToday || '-',
            n.blockerNote || '-',
            getFocusStatusLabel(n),
            feedback,
          ];
          return row;
        })
      : [
          [
            '-',
            '-',
            ...(includeStaffColumn ? ['-'] : []),
            '-',
            'Tidak ada catatan fokus pada periode ini.',
            '-',
            '-',
            '-',
            '-',
          ],
        ];

  autoTable(doc, {
    startY: cardY + 21,
    head: [headRow],
    body: bodyRows,
    styles: { fontSize: 7.2, cellPadding: 2, overflow: 'linebreak', valign: 'top' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: includeStaffColumn
      ? {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 19 },
          2: { cellWidth: 28 },
          3: { cellWidth: 26 },
          4: { cellWidth: 49 },
          5: { cellWidth: 33 },
          6: { cellWidth: 35 },
          7: { cellWidth: 23 },
          8: { cellWidth: 'auto' },
        }
      : {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 21 },
          2: { cellWidth: 30 },
          3: { cellWidth: 59 },
          4: { cellWidth: 39 },
          5: { cellWidth: 41 },
          6: { cellWidth: 24 },
          7: { cellWidth: 'auto' },
        },
    margin: { left: 14, right: 14 },
  });

  let cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || cardY + 35) + 7;

  // Insights strip (Top SPKs & Kendala)
  if (insights.topSpks.length > 0 || insights.topBlockers.length > 0) {
    if (cursorY > doc.internal.pageSize.getHeight() - 55) {
      doc.addPage();
      cursorY = 16;
    }
    doc.setFontSize(8.5);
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

  // Official Signature Block
  if (cursorY > doc.internal.pageSize.getHeight() - 38) {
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

  const safeScope = scopeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28);
  doc.save(`Rekap_Fokus_Harian_${safeScope}_${safePeriod}.pdf`);
}

export function exportDailyFocusExcel(options: ExportDailyFocusReportOptions): void {
  const { notes, periodLabel, startIso, endIso, scopeTitle, staffCount, spkPicMap } = options;
  const summary = computeDailyFocusSummary(notes, startIso, endIso, staffCount);
  const insights = computeFocusInsights(notes);

  const sortedChrono = [...notes].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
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
      Waktu_Update: n.updatedAt,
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
    { wch: 22 },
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

  const safeScope = scopeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28);
  XLSX.writeFile(wb, `Rekap_Fokus_Harian_${safeScope}_${safePeriod}.xlsx`);
}
