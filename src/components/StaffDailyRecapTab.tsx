import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileDown,
  FileSpreadsheet,
  Filter,
  Info,
  Layers,
  Search,
  Target,
  Upload,
  Users,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AuditLog,
  EngineeringProject,
  StaffAccount,
  StaffDailyFocusNote,
  UserRole,
} from '../types/engineering';
import {
  AuditModuleKey,
  computeStaffDailyRecap,
  getMonthStartIsoDate,
  getTodayIsoDate,
  isChecklistCompletionLog,
  shiftIsoDate,
  StaffDailyRecapRow,
} from '../utils/staffActivityMonitor';
import { useI18n } from '../utils/i18n';

interface StaffDailyRecapTabProps {
  userRole: UserRole;
  staffAccounts: StaffAccount[];
  projects: EngineeringProject[];
  auditLogs: AuditLog[];
  dailyFocusNotes: StaffDailyFocusNote[];
  canExportData?: boolean;
  onJumpToSpk?: (spk: string) => void;
}

type DatePresetKey = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom';

const ACTION_BADGE_MAP: Record<
  string,
  { labelId: string; labelEn: string; labelJa: string; cls: string }
> = {
  create: {
    labelId: 'Tambah',
    labelEn: 'Create',
    labelJa: '新規',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  update: {
    labelId: 'Edit',
    labelEn: 'Update',
    labelJa: '編集',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  delete: {
    labelId: 'Hapus',
    labelEn: 'Delete',
    labelJa: '削除',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  checklist: {
    labelId: 'Checklist',
    labelEn: 'Checklist',
    labelJa: 'チェック',
    cls: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  upload: {
    labelId: 'Upload',
    labelEn: 'Upload',
    labelJa: 'アップロード',
    cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  approval: {
    labelId: 'Approval',
    labelEn: 'Approval',
    labelJa: '承認',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  pin: {
    labelId: 'PIN/Akun',
    labelEn: 'PIN/Account',
    labelJa: 'PIN/アカウント',
    cls: 'bg-purple-50 text-purple-700 border-purple-200',
  },
};

const DAY_LOG_INITIAL_LIMIT = 40;
const PDF_DETAIL_MAX_ROWS = 300;

export const StaffDailyRecapTab: React.FC<StaffDailyRecapTabProps> = ({
  userRole,
  staffAccounts,
  projects,
  auditLogs,
  dailyFocusNotes,
  canExportData = true,
  onJumpToSpk,
}) => {
  const { tr, formatRole, lang } = useI18n();
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const [activePreset, setActivePreset] = useState<DatePresetKey>('today');
  const [startDate, setStartDate] = useState<string>(todayIso);
  const [endDate, setEndDate] = useState<string>(todayIso);
  const [staffFilter, setStaffFilter] = useState<'ALL' | string>('ALL');
  const [moduleFilter, setModuleFilter] = useState<'ALL' | AuditModuleKey>('ALL');
  const [onlyActiveStaff, setOnlyActiveStaff] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedStaffIds, setExpandedStaffIds] = useState<Record<string, boolean>>({});
  const [expandedDayLogs, setExpandedDayLogs] = useState<Record<string, boolean>>({});

  const locale = lang === 'en' ? 'en-US' : lang === 'ja' ? 'ja-JP' : 'id-ID';

  const applyPreset = (preset: DatePresetKey) => {
    setActivePreset(preset);
    if (preset === 'today') {
      setStartDate(todayIso);
      setEndDate(todayIso);
    } else if (preset === 'yesterday') {
      const y = shiftIsoDate(todayIso, -1);
      setStartDate(y);
      setEndDate(y);
    } else if (preset === '7d') {
      setStartDate(shiftIsoDate(todayIso, -6));
      setEndDate(todayIso);
    } else if (preset === '30d') {
      setStartDate(shiftIsoDate(todayIso, -29));
      setEndDate(todayIso);
    } else if (preset === 'month') {
      setStartDate(getMonthStartIsoDate());
      setEndDate(todayIso);
    }
  };

  const handleStartDateChange = (value: string) => {
    setActivePreset('custom');
    setStartDate(value);
    if (value && endDate && value > endDate) {
      setEndDate(value);
    }
  };

  const handleEndDateChange = (value: string) => {
    setActivePreset('custom');
    setEndDate(value);
    if (value && startDate && value < startDate) {
      setStartDate(value);
    }
  };

  const activeStaffOptions = useMemo(
    () =>
      staffAccounts
        .filter((s) => s.isActive)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [staffAccounts]
  );

  const recap = useMemo(
    () =>
      computeStaffDailyRecap({
        staffAccounts,
        auditLogs,
        dailyFocusNotes,
        projects,
        startDate,
        endDate,
        moduleFilter,
        staffFilter,
        searchQuery,
      }),
    [
      staffAccounts,
      auditLogs,
      dailyFocusNotes,
      projects,
      startDate,
      endDate,
      moduleFilter,
      staffFilter,
      searchQuery,
    ]
  );

  const visibleRows = useMemo(
    () => (onlyActiveStaff ? recap.rows.filter((r) => r.hasAnyActivity) : recap.rows),
    [recap.rows, onlyActiveStaff]
  );

  const formatTimeOnly = (iso?: string | null) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  };

  const formatDateDisplay = (isoDate: string) => {
    const parts = isoDate.split('-').map((n) => Number(n));
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString(locale, {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatActionLabel = (actionType: string) => {
    const meta = ACTION_BADGE_MAP[actionType] || ACTION_BADGE_MAP.update;
    return {
      label: tr(meta.labelId, meta.labelEn, meta.labelJa),
      cls: meta.cls,
    };
  };

  const getFocusStatusMeta = (note: StaffDailyFocusNote) => {
    if (note.status === 'kendala') {
      return {
        label: tr('Ada Kendala', 'Blocker', '課題あり'),
        cls: 'bg-rose-100 text-rose-800 border-rose-200',
      };
    }
    if (note.status === 'selesai') {
      return {
        label: tr('Selesai', 'Done', '完了'),
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      };
    }
    return {
      label: tr('Fokus', 'Focused', '作業中'),
      cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    };
  };

  const getRowStatusMeta = (row: StaffDailyRecapRow) => {
    if (row.blockerCount > 0) {
      return {
        label: tr('Ada Kendala', 'Blocker', '課題あり'),
        cls: 'bg-rose-100 text-rose-800 border-rose-200',
        border: 'border-rose-200',
      };
    }
    if (row.totalActions > 0) {
      return {
        label: tr('Ada Aktivitas', 'Active', '活動あり'),
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        border: 'border-slate-200',
      };
    }
    if (row.focusCount > 0) {
      return {
        label: tr('Fokus Saja', 'Focus Only', 'メモのみ'),
        cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        border: 'border-indigo-200',
      };
    }
    return {
      label: tr('Belum Ada Input', 'No Input', '入力なし'),
      cls: 'bg-slate-100 text-slate-600 border-slate-200',
      border: 'border-slate-200',
    };
  };

  const periodLabel = recap.isSingleDay
    ? recap.startDate
    : `${recap.startDate} s/d ${recap.endDate}`;

  const toggleExpandStaff = (staffId: string) => {
    setExpandedStaffIds((prev) => ({ ...prev, [staffId]: !prev[staffId] }));
  };

  const expandOrCollapseAll = () => {
    const activeIds = visibleRows.filter((r) => r.hasAnyActivity).map((r) => r.staff.id);
    const allExpanded = activeIds.length > 0 && activeIds.every((id) => expandedStaffIds[id]);
    const next: Record<string, boolean> = {};
    if (!allExpanded) {
      activeIds.forEach((id) => {
        next[id] = true;
      });
    }
    setExpandedStaffIds(next);
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryRows = visibleRows.map((row) => ({
      'Nama Staff': row.staff.name,
      Role: formatRole(row.staff.role),
      Status: getRowStatusMeta(row).label,
      'Hari Aktif': row.activeDaysCount,
      'Total Aktivitas Log': row.totalActions,
      'Checklist Selesai': row.checklistCompletedCount,
      'Upload CAD/PDF': row.uploadCount,
      'Tambah Data': row.createCount,
      'Edit Data': row.updateCount,
      'Hapus Data': row.deleteCount,
      Approval: row.approvalCount,
      'Jumlah SPK Disentuh': row.touchedSpks.length,
      'Daftar SPK': row.touchedSpks.map((s) => s.spk).join(', ') || '-',
      'Fokus Harian Diisi': row.focusCount,
      'Kendala Dilaporkan': row.blockerCount,
      'Aktivitas Pertama': row.firstActivityAt ? `${row.firstActivityAt.slice(0, 10)} ${formatTimeOnly(row.firstActivityAt)}` : '-',
      'Aktivitas Terakhir': row.lastActivityAt ? `${row.lastActivityAt.slice(0, 10)} ${formatTimeOnly(row.lastActivityAt)}` : '-',
      'Fokus Terakhir': row.latestFocusNote?.focusTitle || '-',
      'Kendala Terakhir': row.latestFocusNote?.blockerNote || '-',
    }));

    const wsSummary = XLSX.utils.json_to_sheet(
      summaryRows.length > 0
        ? summaryRows
        : [{ Info: 'Tidak ada data pada periode & filter yang dipilih' }]
    );
    wsSummary['!cols'] = [
      { wch: 24 }, { wch: 13 }, { wch: 15 }, { wch: 10 }, { wch: 16 },
      { wch: 15 }, { wch: 14 }, { wch: 12 }, { wch: 11 }, { wch: 11 },
      { wch: 10 }, { wch: 16 }, { wch: 32 }, { wch: 14 }, { wch: 15 },
      { wch: 18 }, { wch: 18 }, { wch: 36 }, { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan per Staff');

    const detailSheetRows = recap.detailRows.map((d) => ({
      Tanggal: d.date,
      Jam: formatTimeOnly(d.timestamp),
      'Nama Staff': d.staffName,
      Role: formatRole(d.staffRole),
      Modul: d.module,
      'Jenis Aksi': formatActionLabel(d.actionType).label,
      'SPK / Target': d.target,
      Aktivitas: d.activity,
      'Nilai Sebelum': d.oldValue,
      'Nilai Sesudah': d.newValue,
      'Checklist Selesai': d.isChecklistCompleted ? 'Ya' : '-',
    }));

    const wsDetail = XLSX.utils.json_to_sheet(
      detailSheetRows.length > 0
        ? detailSheetRows
        : [{ Info: 'Tidak ada log aktivitas pada periode & filter yang dipilih' }]
    );
    wsDetail['!cols'] = [
      { wch: 12 }, { wch: 8 }, { wch: 22 }, { wch: 12 }, { wch: 14 },
      { wch: 12 }, { wch: 22 }, { wch: 42 }, { wch: 26 }, { wch: 28 }, { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail Aktivitas');

    const focusSheetRows = recap.focusRows.map((f) => ({
      Tanggal: f.date,
      'Nama Staff': f.staffName,
      Role: formatRole(f.staffRole),
      Status: getFocusStatusMeta(f).label,
      'SPK Terkait': f.relatedSpk || '-',
      'Fokus Utama': f.focusTitle || '-',
      'Target Hari Ini': f.targetToday || '-',
      Kendala: f.blockerNote || '-',
    }));

    const wsFocus = XLSX.utils.json_to_sheet(
      focusSheetRows.length > 0
        ? focusSheetRows
        : [{ Info: 'Tidak ada catatan fokus harian pada periode & filter yang dipilih' }]
    );
    wsFocus['!cols'] = [
      { wch: 12 }, { wch: 22 }, { wch: 12 }, { wch: 13 },
      { wch: 20 }, { wch: 38 }, { wch: 32 }, { wch: 32 },
    ];
    XLSX.utils.book_append_sheet(wb, wsFocus, 'Fokus Kerja Harian');

    const fileSuffix = recap.isSingleDay
      ? recap.startDate
      : `${recap.startDate}_sd_${recap.endDate}`;
    XLSX.writeFile(wb, `Rekap_Harian_Staff_${fileSuffix}.xlsx`);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(
      tr(
        'Rekap Harian Pekerjaan Staff Engineering',
        'Engineering Staff Daily Work Recap',
        '設計スタッフ日次業務レポート'
      ),
      14,
      14
    );
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `${tr('Periode', 'Period', '期間')}: ${periodLabel}  |  ${tr('Modul', 'Module', 'モジュール')}: ${
        moduleFilter === 'ALL' ? tr('Semua', 'All', '全て') : moduleFilter
      }  |  ${tr('Diakses oleh', 'Exported by', '出力者')}: ${formatRole(userRole)}`,
      14,
      20
    );
    doc.text(
      `${tr('Staff Beraktivitas', 'Active Staff', '活動人数')}: ${recap.totals.staffWithActivityCount}/${recap.totals.totalStaffCount}  |  ${tr('Total Log', 'Total Logs', 'ログ数')}: ${recap.totals.totalActions}  |  ${tr('Checklist Selesai', 'Checklist Done', '完了チェック')}: ${recap.totals.totalChecklistCompleted}  |  ${tr('SPK Unik', 'Unique SPKs', '関連SPK')}: ${recap.totals.totalUniqueSpks}  |  ${tr('Kendala', 'Blockers', '課題')}: ${recap.totals.totalBlockers}`,
      14,
      25
    );

    autoTable(doc, {
      startY: 30,
      head: [
        [
          tr('Nama Staff', 'Staff', 'スタッフ'),
          tr('Role', 'Role', '役割'),
          tr('Status', 'Status', '状態'),
          tr('Hari Aktif', 'Days', '日数'),
          tr('Total Log', 'Logs', 'ログ'),
          tr('Chk Selesai', 'Chk Done', '完了Chk'),
          'Upload',
          tr('SPK Disentuh', 'SPKs Touched', '関連SPK'),
          tr('Fokus / Kendala', 'Focus / Blocker', '注力/課題'),
          tr('Jam Pertama → Terakhir', 'First → Last', '最初→最後'),
        ],
      ],
      body: visibleRows.map((row) => [
        row.staff.name,
        formatRole(row.staff.role),
        getRowStatusMeta(row).label,
        String(row.activeDaysCount),
        String(row.totalActions),
        String(row.checklistCompletedCount),
        String(row.uploadCount),
        row.touchedSpks.length > 0
          ? `${row.touchedSpks.length}: ${row.touchedSpks.slice(0, 4).map((s) => s.spk).join(', ')}${row.touchedSpks.length > 4 ? '…' : ''}`
          : '-',
        row.latestFocusNote
          ? `${row.latestFocusNote.focusTitle}${row.latestFocusNote.blockerNote ? ` | Kendala: ${row.latestFocusNote.blockerNote}` : ''}`
          : '-',
        row.firstActivityAt
          ? `${formatTimeOnly(row.firstActivityAt)} → ${formatTimeOnly(row.lastActivityAt)}`
          : '-',
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [30, 41, 59] },
      columnStyles: {
        7: { cellWidth: 48 },
        8: { cellWidth: 55 },
      },
    });

    if (recap.detailRows.length > 0) {
      doc.addPage();
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      const isTruncated = recap.detailRows.length > PDF_DETAIL_MAX_ROWS;
      doc.text(
        `${tr('Rincian Kronologi Aktivitas', 'Activity Timeline Detail', '活動タイムライン詳細')} (${periodLabel})${
          isTruncated
            ? ` — ${tr(`Menampilkan ${PDF_DETAIL_MAX_ROWS} dari ${recap.detailRows.length} baris (gunakan Excel untuk semua)`, `Showing ${PDF_DETAIL_MAX_ROWS} of ${recap.detailRows.length} rows (use Excel for full)`, `${recap.detailRows.length}件中${PDF_DETAIL_MAX_ROWS}件表示`)}`
            : ''
        }`,
        14,
        14
      );
      autoTable(doc, {
        startY: 19,
        head: [
          [
            tr('Tanggal', 'Date', '日付'),
            tr('Jam', 'Time', '時刻'),
            tr('Staff', 'Staff', 'スタッフ'),
            tr('Modul', 'Module', 'モジュール'),
            tr('Aksi', 'Action', '操作'),
            tr('SPK/Target', 'Target', '対象'),
            tr('Aktivitas', 'Activity', '内容'),
            tr('Hasil Baru', 'New Value', '変更後'),
          ],
        ],
        body: recap.detailRows.slice(0, PDF_DETAIL_MAX_ROWS).map((d) => [
          d.date,
          formatTimeOnly(d.timestamp),
          d.staffName,
          d.module,
          formatActionLabel(d.actionType).label,
          d.target,
          d.activity,
          d.newValue,
        ]),
        styles: { fontSize: 6.8, cellPadding: 1.8 },
        headStyles: { fillColor: [51, 65, 85] },
        columnStyles: {
          6: { cellWidth: 72 },
          7: { cellWidth: 48 },
        },
      });
    }

    const fileSuffix = recap.isSingleDay
      ? recap.startDate
      : `${recap.startDate}_sd_${recap.endDate}`;
    doc.save(`Rekap_Harian_Staff_${fileSuffix}.pdf`);
  };

  return (
    <div className="space-y-4">
      {/* Period & Filters Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 pb-0.5 sm:pb-0 w-full lg:w-auto">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 mr-1 shrink-0 whitespace-nowrap">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              {tr('Periode:', 'Period:', '期間:')}
            </span>
            {(
              [
                { key: 'today', label: tr('Hari Ini', 'Today', '本日') },
                { key: 'yesterday', label: tr('Kemarin', 'Yesterday', '昨日') },
                { key: '7d', label: tr('7 Hari', '7 Days', '7日間') },
                { key: '30d', label: tr('30 Hari', '30 Days', '30日間') },
                { key: 'month', label: tr('Bulan Ini', 'This Month', '今月') },
              ] as const
            ).map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyPreset(preset.key)}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                  activePreset === preset.key
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {canExportData && (
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={handleExportExcel}
                className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-extrabold shadow-xs transition cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">{tr('Export Excel (.xlsx)', 'Export Excel (.xlsx)', 'Excel出力')}</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] sm:text-xs font-extrabold shadow-xs transition cursor-pointer"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                <span className="truncate">{tr('Export PDF Rekap', 'Export Recap PDF', 'PDF出力')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Date Pickers + Dropdowns + Search */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100">
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">
              {tr('Dari Tanggal', 'From Date', '開始日')}
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:border-indigo-400"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">
              {tr('Sampai Tanggal', 'To Date', '終了日')}
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => handleEndDateChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:border-indigo-400"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">
              {tr('Staff', 'Staff', 'スタッフ')}
            </label>
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:border-indigo-400"
            >
              <option value="ALL">{tr('Semua Staff', 'All Staff', '全スタッフ')}</option>
              {activeStaffOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({formatRole(s.role)})
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">
              {tr('Modul Log', 'Module', 'モジュール')}
            </label>
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value as 'ALL' | AuditModuleKey)}
              className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:border-indigo-400"
            >
              <option value="ALL">{tr('Semua Modul', 'All Modules', '全モジュール')}</option>
              <option value="Monitoring">Monitoring</option>
              <option value="Standart Part">Standart Part</option>
              <option value="KPI">KPI</option>
              <option value="Staff & PIN">Staff & PIN</option>
            </select>
          </div>
          <div className="lg:col-span-4">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">
              {tr('Cari SPK / Aktivitas / Catatan', 'Search SPK / Activity / Notes', 'SPK・作業内容で検索')}
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Contoh: SPK-2026, checklist, 3D...', 'e.g. SPK-2026, checklist, 3D...', '例: SPK-2026, 3D...')}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyActiveStaff}
                onChange={(e) => setOnlyActiveStaff(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {tr('Hanya tampilkan staff yang ada aktivitas / fokus', 'Only show staff with activity / focus', '活動・メモありのみ表示')}
              </span>
            </label>
          </div>
          <button
            type="button"
            onClick={expandOrCollapseAll}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
          >
            {visibleRows.filter((r) => r.hasAnyActivity).length > 0 &&
            visibleRows
              .filter((r) => r.hasAnyActivity)
              .every((r) => expandedStaffIds[r.staff.id])
              ? tr('Tutup Semua Rincian', 'Collapse All', 'すべて折りたたむ')
              : tr('Buka Semua Rincian', 'Expand All', 'すべて展開')}
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>{tr('Staff Beraktivitas', 'Active Staff', '活動人数')}</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {recap.totals.staffWithActivityCount}
            <span className="text-sm font-bold text-slate-400">/{recap.totals.totalStaffCount}</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">{periodLabel}</p>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-indigo-700 text-xs font-semibold">
            <span>{tr('Total Aktivitas', 'Total Logs', '総ログ数')}</span>
            <Activity className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-extrabold text-indigo-700 mt-1 tabular-nums">
            {recap.totals.totalActions}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tr('Catatan audit input', 'Recorded audit logs', '監査入力記録')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-cyan-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-cyan-800 text-xs font-semibold">
            <span>{tr('Checklist Selesai', 'Checklist Done', '完了チェック')}</span>
            <CheckCircle2 className="w-4 h-4 text-cyan-600" />
          </div>
          <p className="text-2xl font-extrabold text-cyan-800 mt-1 tabular-nums">
            {recap.totals.totalChecklistCompleted}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tr('Item dicentang/diisi', 'Items checked/dated', '完了登録項目')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-blue-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-blue-700 text-xs font-semibold">
            <span>{tr('SPK Disentuh', 'SPKs Touched', '関連SPK')}</span>
            <Layers className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {recap.totals.totalUniqueSpks}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {recap.totals.totalUploads} {tr('upload file CAD/PDF', 'CAD/PDF uploads', 'ファイル登録')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-teal-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-teal-700 text-xs font-semibold">
            <span>{tr('Fokus Harian', 'Daily Focus', '日次注力')}</span>
            <Target className="w-4 h-4 text-teal-500" />
          </div>
          <p className="text-2xl font-extrabold text-teal-700 mt-1 tabular-nums">
            {recap.totals.totalFocusNotes}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tr('Catatan kerja diisi', 'Focus notes logged', '記入メモ数')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-rose-700 text-xs font-semibold">
            <span>{tr('Kendala', 'Blockers', '課題')}</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
            {recap.totals.totalBlockers}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tr('Perlu tindak lanjut', 'Needs follow-up', '要対応')}
          </p>
        </div>
      </div>

      {/* Fairness / Context Note */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {tr(
            'Jumlah log bukan satu-satunya ukuran produktivitas (misalnya pekerjaan desain CAD offline bisa hanya menghasilkan sedikit log saat upload). Baca selalu bersama SPK yang disentuh, checklist selesai, dan catatan Fokus Kerja Harian.',
            'Log count alone is not the sole measure of productivity (offline CAD work may produce only a few logs on upload). Always review alongside SPKs touched, completed checklists, and Daily Focus notes.',
            'ログ件数だけで生産性を判断せず、関連SPK・完了チェック項目・日次注力メモ（オフラインCAD作業含む）とあわせて確認してください。'
          )}
        </p>
      </div>

      {/* Staff Recap Cards */}
      {visibleRows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">
            {tr('Tidak ada data rekap pada periode dan filter ini.', 'No recap records match this period and filters.', 'この期間・条件に一致する記録はありません。')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRows.map((row) => {
            const statusMeta = getRowStatusMeta(row);
            const isExpanded = Boolean(expandedStaffIds[row.staff.id]);
            const timeRangeLabel = row.firstActivityAt
              ? recap.isSingleDay
                ? `${formatTimeOnly(row.firstActivityAt)} → ${formatTimeOnly(row.lastActivityAt)}`
                : `${row.activeDaysCount} ${tr('hari aktif', 'active days', '活動日')}`
              : row.focusCount > 0
              ? `${row.activeDaysCount} ${tr('hari fokus', 'focus days', 'メモ日')}`
              : '-';

            return (
              <div
                key={row.staff.id}
                className={`bg-white rounded-2xl border ${statusMeta.border} shadow-xs overflow-hidden`}
              >
                {/* Summary Header */}
                <div className="p-4 flex flex-col gap-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                          row.blockerCount > 0
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : row.totalActions > 0
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : row.focusCount > 0
                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {row.staff.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-extrabold text-slate-900">
                            {row.staff.name}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                            {formatRole(row.staff.role)}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusMeta.cls}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-600 tabular-nums">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {recap.isSingleDay
                              ? tr('Aktivitas:', 'Activity:', '活動時間:')
                              : tr('Rentang:', 'Span:', '期間:')}{' '}
                            {timeRangeLabel}
                          </span>
                          {Object.keys(row.moduleCounts).length > 0 && (
                            <span className="inline-flex flex-wrap items-center gap-1">
                              {Object.entries(row.moduleCounts).map(([mod, cnt]) => (
                                <span
                                  key={mod}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold"
                                >
                                  {mod}: {cnt}
                                </span>
                              ))}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right Metric Counters + Toggle */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <div className="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-center min-w-[54px]">
                          <p className="text-xs font-extrabold text-indigo-800 tabular-nums">{row.totalActions}</p>
                          <p className="text-[9px] font-bold text-indigo-600 uppercase">Log</p>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-xl bg-cyan-50 border border-cyan-100 text-center min-w-[54px]">
                          <p className="text-xs font-extrabold text-cyan-800 tabular-nums">{row.checklistCompletedCount}</p>
                          <p className="text-[9px] font-bold text-cyan-700 uppercase">Chk ✓</p>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-xl bg-blue-50 border border-blue-100 text-center min-w-[54px]">
                          <p className="text-xs font-extrabold text-blue-800 tabular-nums">{row.uploadCount}</p>
                          <p className="text-[9px] font-bold text-blue-600 uppercase flex items-center justify-center gap-0.5">
                            <Upload className="w-2.5 h-2.5" />
                            File
                          </p>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-center min-w-[54px]">
                          <p className="text-xs font-extrabold text-slate-800 tabular-nums">{row.touchedSpks.length}</p>
                          <p className="text-[9px] font-bold text-slate-500 uppercase">SPK</p>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-xl bg-teal-50 border border-teal-100 text-center min-w-[54px]">
                          <p className="text-xs font-extrabold text-teal-800 tabular-nums">{row.focusCount}</p>
                          <p className="text-[9px] font-bold text-teal-700 uppercase">{tr('Fokus', 'Focus', '注力')}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!row.hasAnyActivity}
                        onClick={() => toggleExpandStaff(row.staff.id)}
                        className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                          !row.hasAnyActivity
                            ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                            : isExpanded
                            ? 'bg-slate-900 text-white border-slate-900 cursor-pointer'
                            : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50 cursor-pointer'
                        }`}
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            {tr('Tutup', 'Hide', '閉じる')}
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            {tr('Lihat Rincian', 'Details', '詳細')}
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Latest Focus Preview + SPK Chips */}
                  {(row.latestFocusNote || row.touchedSpks.length > 0) && (
                    <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                      {row.latestFocusNote && (
                        <div className="flex flex-wrap items-start gap-2 text-xs">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${getFocusStatusMeta(row.latestFocusNote).cls}`}>
                            {tr('Fokus', 'Focus', '注力')} {row.latestFocusNote.date} · {getFocusStatusMeta(row.latestFocusNote).label}
                          </span>
                          <span className="font-semibold text-slate-800">{row.latestFocusNote.focusTitle}</span>
                          {row.latestFocusNote.blockerNote && (
                            <span className="text-rose-700 font-semibold">
                              — {tr('Kendala:', 'Blocker:', '課題:')} {row.latestFocusNote.blockerNote}
                            </span>
                          )}
                        </div>
                      )}
                      {row.touchedSpks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                            {tr('SPK Disentuh:', 'SPKs:', '関連SPK:')}
                          </span>
                          {row.touchedSpks.slice(0, 10).map((ref) => (
                            <button
                              key={ref.spk}
                              type="button"
                              disabled={!ref.existsInProjects || !onJumpToSpk}
                              onClick={() => ref.existsInProjects && onJumpToSpk?.(ref.spk)}
                              title={ref.projectName ? `${ref.spk} — ${ref.projectName}${ref.customer ? ` (${ref.customer})` : ''}` : ref.spk}
                              className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border transition ${
                                ref.existsInProjects && onJumpToSpk
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 cursor-pointer'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 cursor-default'
                              }`}
                            >
                              {ref.spk}
                            </button>
                          ))}
                          {row.touchedSpks.length > 10 && (
                            <span className="text-[10px] font-bold text-slate-500">
                              +{row.touchedSpks.length - 10} {tr('SPK lainnya', 'more', '件')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Expandable Per-Day Chronological Breakdown */}
                {isExpanded && row.dayBuckets.length > 0 && (
                  <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-4">
                    {row.dayBuckets.map((day) => {
                      const dayKey = `${row.staff.id}__${day.date}`;
                      const showAllDayLogs = Boolean(expandedDayLogs[dayKey]);
                      const visibleDayLogs = showAllDayLogs
                        ? day.logs
                        : day.logs.slice(0, DAY_LOG_INITIAL_LIMIT);

                      return (
                        <div
                          key={dayKey}
                          className="bg-white rounded-xl border border-slate-200 overflow-hidden"
                        >
                          {/* Day Header */}
                          <div className="px-3.5 py-2.5 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                              <span className="text-xs font-extrabold text-slate-900">
                                {formatDateDisplay(day.date)}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">
                                ({day.date})
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600 tabular-nums">
                              {day.firstActivityAt && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-slate-400" />
                                  {formatTimeOnly(day.firstActivityAt)} → {formatTimeOnly(day.lastActivityAt)}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                                {day.logs.length} log
                              </span>
                              {day.checklistCompletedCount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-800">
                                  {day.checklistCompletedCount} checklist ✓
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="p-3.5 space-y-3">
                            {/* Day Focus Note */}
                            {day.focusNote && (
                              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[10px] font-extrabold uppercase tracking-wide text-teal-800 flex items-center gap-1">
                                    <Target className="w-3 h-3" />
                                    {tr('Fokus Kerja Harian (Input Staff)', 'Daily Work Focus (Staff Note)', '日次注力メモ')}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getFocusStatusMeta(day.focusNote).cls}`}>
                                    {getFocusStatusMeta(day.focusNote).label}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-slate-900">
                                  {day.focusNote.focusTitle}
                                </p>
                                {day.focusNote.targetToday && (
                                  <p className="text-[11px] text-slate-700">
                                    <strong>{tr('Target:', 'Target:', '目標:')}</strong> {day.focusNote.targetToday}
                                  </p>
                                )}
                                {day.focusNote.relatedSpk && (
                                  <p className="text-[11px] text-indigo-700 font-mono font-semibold">
                                    SPK: {day.focusNote.relatedSpk}
                                  </p>
                                )}
                                {day.focusNote.blockerNote && (
                                  <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1 font-semibold">
                                    {tr('Kendala:', 'Blocker:', '課題:')} {day.focusNote.blockerNote}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Day Activity Chronological Table */}
                            {day.logs.length === 0 ? (
                              <p className="text-xs text-slate-500 italic">
                                {tr(
                                  'Tidak ada input log sistem pada tanggal ini (hanya catatan fokus harian).',
                                  'No system audit logs recorded on this date (daily focus note only).',
                                  'この日のシステム入力ログはありません（日次注力メモのみ）。'
                                )}
                              </p>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                                      <th className="py-1.5 pr-3 w-16">{tr('Jam', 'Time', '時刻')}</th>
                                      <th className="py-1.5 pr-3 w-24">{tr('Modul', 'Module', 'モジュール')}</th>
                                      <th className="py-1.5 pr-3 w-24">{tr('Aksi', 'Action', '操作')}</th>
                                      <th className="py-1.5 pr-3">{tr('Aktivitas & Target', 'Activity & Target', '作業内容・対象')}</th>
                                      <th className="py-1.5">{tr('Perubahan', 'Change', '変更内容')}</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {visibleDayLogs.map((log) => {
                                      const actionMeta = formatActionLabel(log.actionType || 'update');
                                      const isChkDone = isChecklistCompletionLog(log);
                                      return (
                                        <tr key={log.id} className="align-top hover:bg-slate-50/80">
                                          <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                                            {formatTimeOnly(log.timestamp)}
                                          </td>
                                          <td className="py-2 pr-3 whitespace-nowrap">
                                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                                              {log.module || 'Monitoring'}
                                            </span>
                                          </td>
                                          <td className="py-2 pr-3 whitespace-nowrap">
                                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${actionMeta.cls}`}>
                                              {actionMeta.label}
                                              {isChkDone ? ' ✓' : ''}
                                            </span>
                                          </td>
                                          <td className="py-2 pr-3 min-w-[200px]">
                                            <p className="font-semibold text-slate-800 whitespace-normal break-words leading-snug">
                                              {log.activity}
                                            </p>
                                            {log.target && (
                                              <p className="text-[10px] font-mono text-slate-500 mt-0.5 break-words">
                                                {log.target}
                                              </p>
                                            )}
                                          </td>
                                          <td className="py-2 min-w-[160px] text-[11px] whitespace-normal break-words leading-snug">
                                            {log.oldValue && log.oldValue !== '-' && (
                                              <span className="line-through text-slate-400 mr-1.5">
                                                {log.oldValue}
                                              </span>
                                            )}
                                            <span className="text-emerald-700 font-semibold">
                                              {log.newValue}
                                            </span>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                                {day.logs.length > DAY_LOG_INITIAL_LIMIT && (
                                  <div className="pt-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedDayLogs((prev) => ({
                                          ...prev,
                                          [dayKey]: !prev[dayKey],
                                        }))
                                      }
                                      className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                                    >
                                      {showAllDayLogs
                                        ? tr('Tampilkan lebih sedikit', 'Show fewer', '少なく表示')
                                        : tr(
                                            `Tampilkan semua (${day.logs.length} aktivitas)`,
                                            `Show all (${day.logs.length} activities)`,
                                            `すべて表示 (${day.logs.length}件)`
                                          )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
