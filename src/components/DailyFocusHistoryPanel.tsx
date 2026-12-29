import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileDown,
  FileSpreadsheet,
  MessageSquare,
  Search,
  Send,
  Target,
  UserCheck,
  Filter,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import {
  EngineeringProject,
  StaffAccount,
  StaffDailyFocusNote,
  StaffDailyFocusStatus,
  UserRole,
} from '../types/engineering';
import {
  buildMonthCalendarDays,
  computeDailyFocusSummary,
  computeFocusInsights,
  exportDailyFocusExcel,
  exportDailyFocusPdf,
  filterDailyFocusNotes,
  FocusDateRangeMode,
  getAvailableFocusYears,
  getCurrentWeekBounds,
  getFocusStatusLabel,
  ID_MONTH_NAMES,
  matchesNoteToStaff,
  resolveEffectiveBounds,
} from '../utils/dailyFocusReport';

interface DailyFocusHistoryPanelProps {
  notes: StaffDailyFocusNote[];
  /** When true, shows team filters (Staff, Role) and multi-staff presence matrix */
  isTeamMode: boolean;
  /** Used in personal mode to scope notes & PDF header */
  singleStaff?: Pick<StaffAccount, 'id' | 'name' | 'role'>;
  /** Used in team mode for presence matrix & staff dropdown */
  staffAccounts?: StaffAccount[];
  /** Used to resolve PIC SPK names for linked SPK badges & PDF/Excel exports */
  projects?: EngineeringProject[];
  canExportData?: boolean;
  /** When true, shows Supervisor/Manager reply, Resolve Blocker & Delegate 4M+1E buttons */
  canGiveFeedback?: boolean;
  actorLabel?: string;
  onSaveFeedback?: (
    noteId: string,
    patch: {
      supervisorReply?: string;
      blockerResolved?: boolean;
    }
  ) => Promise<void> | void;
  onDelegateBlocker?: (note: StaffDailyFocusNote) => void;
  onJumpToSpk?: (spk: string) => void;
  onPickDateToEdit?: (isoDate: string) => void;
  onEditNote?: (note: StaffDailyFocusNote) => void;
  onDeleteNote?: (noteId: string) => Promise<void> | void;
}

const getBadgeClass = (note: Pick<StaffDailyFocusNote, 'status' | 'blockerResolved'>) => {
  if (note.status === 'kendala') {
    return note.blockerResolved
      ? 'bg-teal-50 text-teal-700 border-teal-200'
      : 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (note.status === 'selesai') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  return 'bg-indigo-50 text-indigo-700 border-indigo-200';
};

export const DailyFocusHistoryPanel: React.FC<DailyFocusHistoryPanelProps> = ({
  notes,
  isTeamMode,
  singleStaff,
  staffAccounts = [],
  projects = [],
  canExportData = true,
  canGiveFeedback = false,
  actorLabel,
  onSaveFeedback,
  onDelegateBlocker,
  onJumpToSpk,
  onPickDateToEdit,
  onEditNote,
  onDeleteNote,
}) => {
  const now = useMemo(() => new Date(), []);
  const defaultWeek = useMemo(() => getCurrentWeekBounds(now), [now]);

  const [rangeMode, setRangeMode] = useState<FocusDateRangeMode>('month');
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [startDate, setStartDate] = useState<string>(defaultWeek.start);
  const [endDate, setEndDate] = useState<string>(defaultWeek.end);
  const [statusFilter, setStatusFilter] = useState<'ALL' | StaffDailyFocusStatus>('ALL');
  const [staffFilter, setStaffFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [replyingNoteId, setReplyingNoteId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const scopedNotes = useMemo(() => {
    if (!isTeamMode && singleStaff) {
      return notes.filter((n) => matchesNoteToStaff(n, singleStaff));
    }
    return notes;
  }, [notes, isTeamMode, singleStaff]);

  const availableYears = useMemo(() => getAvailableFocusYears(scopedNotes), [scopedNotes]);

  const activeStaffList = useMemo(() => {
    const active = staffAccounts.filter((s) => s.isActive);
    return active.sort((a, b) => a.name.localeCompare(b.name));
  }, [staffAccounts]);

  const bounds = useMemo(
    () => resolveEffectiveBounds({ rangeMode, month, year, startDate, endDate }),
    [rangeMode, month, year, startDate, endDate]
  );

  const spkPicMap = useMemo(() => {
    const map: Record<string, string> = {};
    projects.forEach((p) => {
      const spk = String(p.SPK || '').trim();
      const pic = String(p.PIC || '').trim();
      if (spk && pic) map[spk] = pic;
    });
    return map;
  }, [projects]);

  const filteredNotes = useMemo(
    () =>
      filterDailyFocusNotes({
        notes: scopedNotes,
        rangeMode,
        month,
        year,
        startDate,
        endDate,
        status: statusFilter,
        staffKey: isTeamMode ? staffFilter : 'ALL',
        role: isTeamMode ? roleFilter : 'ALL',
        search: searchQuery,
        spkPicMap,
      }),
    [scopedNotes, rangeMode, month, year, startDate, endDate, statusFilter, isTeamMode, staffFilter, roleFilter, searchQuery, spkPicMap]
  );

  const effectiveStaffCount = useMemo(() => {
    if (!isTeamMode) return 1;
    if (staffFilter !== 'ALL') return 1;
    const filtered = activeStaffList.filter((s) => roleFilter === 'ALL' || s.role === roleFilter);
    return Math.max(1, filtered.length);
  }, [isTeamMode, staffFilter, roleFilter, activeStaffList]);

  const summary = useMemo(
    () => computeDailyFocusSummary(filteredNotes, bounds.start, bounds.end, effectiveStaffCount),
    [filteredNotes, bounds, effectiveStaffCount]
  );

  const insights = useMemo(() => computeFocusInsights(filteredNotes), [filteredNotes]);

  const calendarDays = useMemo(
    () => (rangeMode === 'month' ? buildMonthCalendarDays(year, month) : []),
    [rangeMode, year, month]
  );

  // Build quick lookup maps for month presence strip/matrix (multiple notes per day)
  const personalDayMap = useMemo(() => {
    const m = new Map<string, StaffDailyFocusNote[]>();
    if (!isTeamMode) {
      scopedNotes.forEach((n) => {
        const list = m.get(n.date) || [];
        list.push(n);
        m.set(n.date, list);
      });
    }
    return m;
  }, [isTeamMode, scopedNotes]);

  const teamMatrixRows = useMemo(() => {
    if (!isTeamMode || rangeMode !== 'month') return [];
    const targetStaff = activeStaffList.filter((s) => {
      if (roleFilter !== 'ALL' && s.role !== roleFilter) return false;
      if (staffFilter !== 'ALL') {
        const key = staffFilter.toLowerCase();
        if (s.id.toLowerCase() !== key && s.name.trim().toLowerCase() !== key) return false;
      }
      return true;
    });
    return targetStaff.map((staff) => {
      const byDate = new Map<string, StaffDailyFocusNote[]>();
      scopedNotes.forEach((n) => {
        if (matchesNoteToStaff(n, staff)) {
          const list = byDate.get(n.date) || [];
          list.push(n);
          byDate.set(n.date, list);
        }
      });
      let filled = 0;
      let kendala = 0;
      let selesai = 0;
      calendarDays.forEach((cd) => {
        const foundList = byDate.get(cd.iso);
        if (foundList && foundList.length > 0) {
          filled += 1;
          kendala += foundList.filter((f) => f.status === 'kendala').length;
          selesai += foundList.filter((f) => f.status === 'selesai').length;
        }
      });
      return { staff, byDate, filled, kendala, selesai };
    });
  }, [isTeamMode, rangeMode, activeStaffList, roleFilter, staffFilter, scopedNotes, calendarDays]);

  const scopeTitle = useMemo(() => {
    if (!isTeamMode && singleStaff) return `${singleStaff.name} (${singleStaff.role})`;
    if (staffFilter !== 'ALL') {
      const found = activeStaffList.find(
        (s) => s.id === staffFilter || s.name.toLowerCase() === staffFilter.toLowerCase()
      );
      return found ? `${found.name} (${found.role})` : staffFilter;
    }
    if (roleFilter !== 'ALL') return `Tim Role ${roleFilter}`;
    return 'Seluruh Tim Engineering';
  }, [isTeamMode, singleStaff, staffFilter, roleFilter, activeStaffList]);

  const handleExportPdf = () => {
    exportDailyFocusPdf({
      notes: filteredNotes,
      periodLabel: bounds.label,
      startIso: bounds.start,
      endIso: bounds.end,
      scopeTitle,
      staffCount: effectiveStaffCount,
      includeStaffColumn: true,
      preparedBy: actorLabel || singleStaff?.name || 'Admin Engineering',
      spkPicMap,
    });
  };

  const handleExportExcel = () => {
    exportDailyFocusExcel({
      notes: filteredNotes,
      periodLabel: bounds.label,
      startIso: bounds.start,
      endIso: bounds.end,
      scopeTitle,
      staffCount: effectiveStaffCount,
      includeStaffColumn: true,
      preparedBy: actorLabel || singleStaff?.name || 'Admin Engineering',
      spkPicMap,
    });
  };

  const handleSubmitReply = async (note: StaffDailyFocusNote) => {
    if (!onSaveFeedback) return;
    setSavingId(note.id);
    try {
      await onSaveFeedback(note.id, { supervisorReply: replyDraft.trim() });
      setReplyingNoteId(null);
      setReplyDraft('');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleResolve = async (note: StaffDailyFocusNote) => {
    if (!onSaveFeedback) return;
    setSavingId(note.id);
    try {
      await onSaveFeedback(note.id, { blockerResolved: !note.blockerResolved });
    } finally {
      setSavingId(null);
    }
  };

  const resetFilters = () => {
    setRangeMode('month');
    setMonth(now.getMonth() + 1);
    setYear(now.getFullYear());
    setStartDate(defaultWeek.start);
    setEndDate(defaultWeek.end);
    setStatusFilter('ALL');
    setStaffFilter('ALL');
    setRoleFilter('ALL');
    setSearchQuery('');
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
            {([
              { id: 'month', label: 'Bulanan' },
              { id: 'week', label: 'Mingguan' },
              { id: 'custom', label: 'Rentang Kustom' },
            ] as Array<{ id: FocusDateRangeMode; label: string }>).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setRangeMode(m.id);
                  if (m.id === 'week') {
                    const wb = getCurrentWeekBounds();
                    setStartDate(wb.start);
                    setEndDate(wb.end);
                  }
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  rangeMode === m.id
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {canExportData && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shadow-xs transition cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Cetak PDF</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rangeMode === 'month' ? (
            <>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                {ID_MONTH_NAMES.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setStartDate(v);
                  if (v && endDate && v > endDate) setEndDate(v);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-700"
              />
              <span className="text-[11px] font-bold text-slate-400">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setEndDate(v);
                  if (v && startDate && v < startDate) setStartDate(v);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-700"
              />
            </div>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | StaffDailyFocusStatus)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Semua Status</option>
            <option value="fokus">Sedang Fokus</option>
            <option value="kendala">Ada Kendala</option>
            <option value="selesai">Target Tercapai</option>
          </select>

          {isTeamMode && (
            <>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Role</option>
                <option value="Supervisor">Supervisor</option>
                <option value="Lead">Lead</option>
                <option value="Designer">Designer</option>
                <option value="Drafter">Drafter</option>
                <option value="Manager">Manager</option>
              </select>

              <select
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Staff</option>
                {activeStaffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </select>
            </>
          )}

          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari staff, PIC, SPK, fokus, kendala..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            title="Reset ke bulan berjalan"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="bg-white rounded-xl border border-slate-200 p-3">
          <p className="text-[10px] font-bold uppercase text-slate-500">Kepatuhan Isi</p>
          <p className="text-lg font-extrabold font-mono text-indigo-700 tabular-nums mt-0.5">
            {summary.compliancePct}%
          </p>
          <p className="text-[10px] text-slate-500">
            {summary.totalNotes} catatan &middot; {summary.workingDaysInPeriod} hari kerja
          </p>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200 p-3">
          <p className="text-[10px] font-bold uppercase text-emerald-700">Target Tercapai</p>
          <p className="text-lg font-extrabold font-mono text-emerald-700 tabular-nums mt-0.5">
            {summary.selesaiCount}
          </p>
          <p className="text-[10px] text-emerald-600">{summary.completionRatePct}% dari total</p>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 p-3">
          <p className="text-[10px] font-bold uppercase text-blue-700">Sedang Fokus</p>
          <p className="text-lg font-extrabold font-mono text-blue-700 tabular-nums mt-0.5">
            {summary.fokusCount}
          </p>
          <p className="text-[10px] text-slate-500">Berjalan normal</p>
        </div>

        <div className="bg-white rounded-xl border border-rose-200 p-3">
          <p className="text-[10px] font-bold uppercase text-rose-700">Ada Kendala</p>
          <p className="text-lg font-extrabold font-mono text-rose-700 tabular-nums mt-0.5">
            {summary.kendalaCount}
          </p>
          <p className="text-[10px] text-rose-600">
            {summary.kendalaOpenCount} belum selesai
          </p>
        </div>

        <div className="bg-white rounded-xl border border-amber-200 p-3 col-span-2 sm:col-span-1">
          <p className="text-[10px] font-bold uppercase text-amber-700">Feedback Atasan</p>
          <p className="text-lg font-extrabold font-mono text-amber-700 tabular-nums mt-0.5">
            {summary.repliedCount}
          </p>
          <p className="text-[10px] text-slate-500">Catatan ditanggapi</p>
        </div>
      </div>

      {/* Monthly Presence Strip (Personal) or Matrix (Team) */}
      {rangeMode === 'month' && !isTeamMode && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-extrabold text-slate-800 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              Kalender Pengisian — {ID_MONTH_NAMES[month - 1]} {year}
            </span>
            <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Tercapai</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" /> Fokus</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Kendala</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-teal-500" /> Kendala Beres</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-slate-200" /> Kosong</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1">
            {calendarDays.map((cd) => {
              const dayList = personalDayMap.get(cd.iso) || [];
              const hasOpenBlocker = dayList.some((f) => f.status === 'kendala' && !f.blockerResolved);
              const hasResolvedBlocker = dayList.some((f) => f.status === 'kendala' && f.blockerResolved);
              const allDone = dayList.length > 0 && dayList.every((f) => f.status === 'selesai');
              let cls = 'bg-slate-100 text-slate-400 border-slate-200';
              if (dayList.length > 0) {
                if (hasOpenBlocker) cls = 'bg-rose-500 text-white border-rose-600';
                else if (allDone) cls = 'bg-emerald-500 text-white border-emerald-600';
                else if (hasResolvedBlocker) cls = 'bg-teal-500 text-white border-teal-600';
                else cls = 'bg-indigo-500 text-white border-indigo-600';
              } else if (cd.isWeekend) {
                cls = 'bg-slate-50 text-slate-300 border-slate-100';
              }
              const tooltip =
                dayList.length > 0
                  ? `${cd.iso} (${dayList.length} pekerjaan):\n${dayList.map((f) => `• ${f.focusTitle} [${getFocusStatusLabel(f)}]`).join('\n')}`
                  : `${cd.iso}: ${cd.isWeekend ? 'Akhir pekan' : cd.isFuture ? 'Belum lewat' : 'Belum diisi (klik untuk isi)'}`;
              return (
                <button
                  key={cd.iso}
                  type="button"
                  disabled={!onPickDateToEdit || cd.isFuture}
                  onClick={() => onPickDateToEdit && !cd.isFuture && onPickDateToEdit(cd.iso)}
                  title={tooltip}
                  className={`relative w-7 h-7 rounded-md border text-[10px] font-mono font-bold transition ${cls} ${
                    cd.isToday ? 'ring-2 ring-slate-900 ring-offset-1' : ''
                  } ${onPickDateToEdit && !cd.isFuture ? 'cursor-pointer hover:scale-105' : 'cursor-default'}`}
                >
                  {cd.day}
                  {dayList.length > 1 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-slate-900 text-white text-[8px] font-bold flex items-center justify-center border border-white">
                      {dayList.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {rangeMode === 'month' && isTeamMode && teamMatrixRows.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-extrabold text-slate-800 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              Matriks Kehadiran Catatan Fokus — {ID_MONTH_NAMES[month - 1]} {year}
            </span>
            <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Tercapai</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" /> Fokus</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Kendala</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-teal-500" /> Beres</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] border-collapse">
              <thead>
                <tr className="bg-slate-100/70 text-slate-500 border-b border-slate-200">
                  <th className="py-2 px-3 text-left font-bold sticky left-0 bg-slate-100 min-w-[140px]">Staff</th>
                  {calendarDays.map((cd) => (
                    <th
                      key={cd.iso}
                      className={`py-1.5 px-0.5 text-center font-mono min-w-[20px] ${
                        cd.isToday
                          ? 'bg-indigo-100 text-indigo-800 font-extrabold'
                          : cd.isWeekend
                          ? 'text-slate-300'
                          : ''
                      }`}
                    >
                      {cd.day}
                    </th>
                  ))}
                  <th className="py-2 px-2 text-right font-bold min-w-[54px]">Terisi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teamMatrixRows.map(({ staff, byDate, filled, kendala }) => (
                  <tr key={staff.id} className="hover:bg-slate-50">
                    <td className="py-1.5 px-3 sticky left-0 bg-white font-bold text-slate-800 whitespace-nowrap">
                      <span>{staff.name}</span>
                      <span className="ml-1 text-[9px] font-semibold text-slate-400">({staff.role})</span>
                    </td>
                    {calendarDays.map((cd) => {
                      const dayList = byDate.get(cd.iso) || [];
                      let dotCls = cd.isWeekend ? 'bg-slate-100' : 'bg-slate-200/70';
                      if (dayList.length > 0) {
                        const hasOpenBlocker = dayList.some((f) => f.status === 'kendala' && !f.blockerResolved);
                        const hasResolvedBlocker = dayList.some((f) => f.status === 'kendala' && f.blockerResolved);
                        const allDone = dayList.every((f) => f.status === 'selesai');
                        if (hasOpenBlocker) dotCls = 'bg-rose-500';
                        else if (allDone) dotCls = 'bg-emerald-500';
                        else if (hasResolvedBlocker) dotCls = 'bg-teal-500';
                        else dotCls = 'bg-indigo-500';
                      }
                      const title =
                        dayList.length > 0
                          ? `${staff.name} (${cd.iso}) · ${dayList.length} catatan:\n${dayList.map((f) => `• ${f.focusTitle} [${getFocusStatusLabel(f)}]`).join('\n')}`
                          : `${staff.name} (${cd.iso}): Belum diisi`;
                      return (
                        <td key={cd.iso} className="py-1.5 px-0.5 text-center">
                          <span
                            title={title}
                            className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-xs text-[8px] font-bold text-white ${dotCls} ${cd.isToday ? 'ring-1 ring-slate-900' : ''}`}
                          >
                            {dayList.length > 1 ? dayList.length : ''}
                          </span>
                        </td>
                      );
                    })}
                    <td className="py-1.5 px-2 text-right font-mono font-bold whitespace-nowrap">
                      <span className="text-slate-800">{filled}h</span>
                      {kendala > 0 && <span className="text-rose-600 ml-1">({kendala}!)</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Top SPKs & Blockers Insights */}
      {(insights.topSpks.length > 0 || insights.topBlockers.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
            <h4 className="text-[11px] font-extrabold text-slate-800 inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-indigo-600" />
              SPK Paling Sering Muncul ({bounds.label})
            </h4>
            {insights.topSpks.length === 0 ? (
              <p className="text-[11px] text-slate-400">Belum ada SPK tertaut pada periode ini.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {insights.topSpks.map((s) => (
                  <button
                    key={s.spk}
                    type="button"
                    onClick={() => setSearchQuery(s.spk)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[10px] font-bold text-indigo-800 cursor-pointer"
                  >
                    <span className="font-mono">{s.spk}</span>
                    <span className="px-1 rounded bg-white text-slate-700 font-mono">{s.count}x</span>
                    {s.kendalaCount > 0 && (
                      <span className="px-1 rounded bg-rose-600 text-white font-mono">{s.kendalaCount}!</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
            <h4 className="text-[11px] font-extrabold text-rose-800 inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              Kendala Terbanyak ({bounds.label})
            </h4>
            {insights.topBlockers.length === 0 ? (
              <p className="text-[11px] text-slate-400">Tidak ada kendala yang tercatat pada periode ini.</p>
            ) : (
              <div className="space-y-1">
                {insights.topBlockers.slice(0, 4).map((b, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-700 truncate">{b.text}</span>
                    <span className="shrink-0 font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                      {b.count}x{b.openCount > 0 ? ` (${b.openCount} aktif)` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Chronological Notes List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 font-semibold px-1">
          <span className="inline-flex items-center gap-1">
            <Filter className="w-3 h-3" />
            Menampilkan <strong className="text-slate-800">{filteredNotes.length}</strong> catatan ({bounds.label})
          </span>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-10 px-4 text-center text-xs text-slate-500">
            Tidak ada catatan fokus kerja harian yang cocok dengan filter periode ini.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredNotes.map((note) => {
              const isReplying = replyingNoteId === note.id;
              const isBusy = savingId === note.id;
              return (
                <div
                  key={note.id}
                  className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold font-mono text-slate-800">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {note.date}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-bold">
                        {note.staffName} <span className="text-slate-500 font-semibold">({note.staffRole})</span>
                      </span>
                      {Array.isArray(note.collaborators) && note.collaborators.length > 0 && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-800 border border-violet-200 text-[10px] font-semibold"
                          title={note.collaborators.map((c) => (c.staffRole ? `${c.staffName} (${c.staffRole})` : c.staffName)).join(', ')}
                        >
                          <Users className="w-3 h-3 text-violet-600 shrink-0" />
                          <span>Tim: {note.collaborators.map((c) => c.staffName).join(', ')}</span>
                        </span>
                      )}
                      {note.relatedSpk && (() => {
                        const spkPic = spkPicMap[note.relatedSpk.trim()] || '';
                        return (
                          <>
                            {onJumpToSpk ? (
                              <button
                                type="button"
                                onClick={() => onJumpToSpk(note.relatedSpk!)}
                                className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                              >
                                {note.relatedSpk}
                              </button>
                            ) : (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {note.relatedSpk}
                              </span>
                            )}
                            {spkPic && (
                              <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-semibold">
                                PIC: {spkPic}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeClass(note)}`}>
                        {getFocusStatusLabel(note)}
                      </span>
                      {(onEditNote || onPickDateToEdit) && !isTeamMode && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onEditNote) onEditNote(note);
                            else if (onPickDateToEdit) onPickDateToEdit(note.date);
                          }}
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                      {onDeleteNote && (
                        confirmDeleteId === note.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setSavingId(note.id);
                                try {
                                  await onDeleteNote(note.id);
                                } finally {
                                  setSavingId(null);
                                  setConfirmDeleteId(null);
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Yakin?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(note.id)}
                            title="Hapus catatan ini"
                            className="p-1 rounded bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <p className="text-xs font-bold text-slate-900">{note.focusTitle}</p>

                  {note.targetToday && (
                    <p className="text-[11px] text-slate-600">
                      <strong>Target Output:</strong> {note.targetToday}
                    </p>
                  )}

                  {note.blockerNote && (
                    <div
                      className={`text-[11px] rounded-lg px-2.5 py-1.5 border font-semibold ${
                        note.blockerResolved
                          ? 'bg-teal-50 border-teal-200 text-teal-800'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      <span>{note.blockerResolved ? 'Kendala (Selesai):' : 'Kendala:'} {note.blockerNote}</span>
                      {note.blockerResolved && note.blockerResolvedBy && (
                        <span className="ml-1.5 text-[10px] font-normal opacity-80">
                          — ditandai selesai oleh {note.blockerResolvedBy}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Existing Supervisor Feedback */}
                  {note.supervisorReply && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                      <div className="flex items-center gap-1 font-extrabold text-[10px] text-amber-800 mb-0.5">
                        <MessageSquare className="w-3 h-3" />
                        <span>Feedback Atasan{note.supervisorReplyBy ? ` (${note.supervisorReplyBy})` : ''}</span>
                      </div>
                      <p className="font-medium">{note.supervisorReply}</p>
                    </div>
                  )}

                  {/* Supervisor / Manager Action Controls */}
                  {canGiveFeedback && (
                    <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                      {onSaveFeedback && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isReplying) {
                              setReplyingNoteId(null);
                              setReplyDraft('');
                            } else {
                              setReplyingNoteId(note.id);
                              setReplyDraft(note.supervisorReply || '');
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>{note.supervisorReply ? 'Ubah Feedback' : 'Beri Feedback'}</span>
                        </button>
                      )}
                      {onSaveFeedback && note.status === 'kendala' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleResolve(note)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer disabled:opacity-60 ${
                            note.blockerResolved
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                              : 'bg-teal-600 hover:bg-teal-700 text-white border-teal-600'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{note.blockerResolved ? 'Buka Kembali Kendala' : 'Tandai Kendala Selesai'}</span>
                        </button>
                      )}
                      {onDelegateBlocker && note.status === 'kendala' && !note.blockerResolved && (
                        <button
                          type="button"
                          onClick={() => onDelegateBlocker(note)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 text-[10px] font-bold transition cursor-pointer"
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>Kirim ke Delegasi 4M+1E</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Inline Reply Editor */}
                  {isReplying && onSaveFeedback && (
                    <div className="pt-2 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Tulis arahan / tanggapan untuk staff ini..."
                        className="flex-1 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50/40 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSubmitReply(note)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          <Send className="w-3 h-3" />
                          <span>{isBusy ? 'Menyimpan...' : 'Simpan'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingNoteId(null);
                            setReplyDraft('');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
