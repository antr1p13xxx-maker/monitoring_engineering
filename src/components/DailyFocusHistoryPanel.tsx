import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileDown,
  FileSpreadsheet,
  Filter,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  Target,
  Trash2,
  UserCheck,
  Users,
  UserX,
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
  buildMonthlyArchiveEntries,
  buildWeeklyArchiveEntries,
  computeDailyFocusSummary,
  computeFocusInsights,
  computeMissingStaffForDate,
  DailyFocusArchiveEntry,
  exportDailyFocusArchivePdf,
  exportDailyFocusExcel,
  exportDailyFocusPdf,
  filterDailyFocusNotes,
  FocusDateRangeMode,
  formatIndonesianDateLabel,
  formatIsoDateLocal,
  formatTimestampTime,
  getAvailableFocusYears,
  getCurrentWeekBounds,
  getFocusStatusLabel,
  ID_MONTH_NAMES,
  matchesNoteToStaff,
  resolveEffectiveBounds,
  shiftIsoDate,
  shiftWeekBounds,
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
  const todayIso = useMemo(() => formatIsoDateLocal(now), [now]);
  const defaultWeek = useMemo(() => getCurrentWeekBounds(now), [now]);

  const [panelTab, setPanelTab] = useState<'period' | 'archive'>('period');
  const [archiveGroup, setArchiveGroup] = useState<'week' | 'month'>('week');
  const [rangeMode, setRangeMode] = useState<FocusDateRangeMode>('month');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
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
    () => resolveEffectiveBounds({ rangeMode, month, year, selectedDate, startDate, endDate }),
    [rangeMode, month, year, selectedDate, startDate, endDate]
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
        selectedDate,
        startDate,
        endDate,
        status: statusFilter,
        staffKey: isTeamMode ? staffFilter : 'ALL',
        role: isTeamMode ? roleFilter : 'ALL',
        search: searchQuery,
        spkPicMap,
      }),
    [scopedNotes, rangeMode, month, year, selectedDate, startDate, endDate, statusFilter, isTeamMode, staffFilter, roleFilter, searchQuery, spkPicMap]
  );

  const scopedArchiveNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normStaff = (isTeamMode ? staffFilter : 'ALL').trim().toLowerCase();
    return scopedNotes.filter((n) => {
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      if (isTeamMode && roleFilter !== 'ALL') {
        const matchPrimaryRole = n.staffRole === roleFilter;
        const matchCollabRole = Array.isArray(n.collaborators) && n.collaborators.some((c) => c.staffRole === roleFilter);
        if (!matchPrimaryRole && !matchCollabRole) return false;
      }
      if (normStaff !== 'all') {
        const matchId = n.staffId && n.staffId.toLowerCase() === normStaff;
        const matchName = n.staffName.trim().toLowerCase() === normStaff;
        const matchCollab =
          Array.isArray(n.collaborators) &&
          n.collaborators.some(
            (c) => (c.staffId && c.staffId.toLowerCase() === normStaff) || c.staffName.trim().toLowerCase() === normStaff
          );
        if (!matchId && !matchName && !matchCollab) return false;
      }
      if (q) {
        const spkPic = n.relatedSpk ? spkPicMap[n.relatedSpk.trim()] || '' : '';
        const collabNames = Array.isArray(n.collaborators) ? n.collaborators.map((c) => c.staffName).join(' ') : '';
        const hay = `${n.staffName} ${n.staffRole} ${collabNames} ${n.relatedSpk || ''} ${spkPic} ${n.focusTitle} ${n.targetToday || ''} ${n.blockerNote || ''} ${n.supervisorReply || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedNotes, statusFilter, isTeamMode, roleFilter, staffFilter, searchQuery, spkPicMap]);

  const effectiveStaffCount = useMemo(() => {
    if (!isTeamMode) return 1;
    if (staffFilter !== 'ALL') return 1;
    const filtered = activeStaffList.filter((s) => roleFilter === 'ALL' || s.role === roleFilter);
    return Math.max(1, filtered.length);
  }, [isTeamMode, staffFilter, roleFilter, activeStaffList]);

  const targetActiveStaff = useMemo(() => {
    return activeStaffList.filter((s) => {
      if (isTeamMode && roleFilter !== 'ALL' && s.role !== roleFilter) return false;
      if (isTeamMode && staffFilter !== 'ALL') {
        const key = staffFilter.toLowerCase();
        if (s.id.toLowerCase() !== key && s.name.trim().toLowerCase() !== key) return false;
      }
      return true;
    });
  }, [activeStaffList, isTeamMode, roleFilter, staffFilter]);

  const dailyAttendance = useMemo(() => {
    if (!isTeamMode || rangeMode !== 'day') return null;
    return computeMissingStaffForDate(scopedNotes, targetActiveStaff, selectedDate);
  }, [isTeamMode, rangeMode, scopedNotes, targetActiveStaff, selectedDate]);

  const weeklyArchive = useMemo(
    () => buildWeeklyArchiveEntries(scopedArchiveNotes, effectiveStaffCount),
    [scopedArchiveNotes, effectiveStaffCount]
  );

  const monthlyArchive = useMemo(
    () => buildMonthlyArchiveEntries(scopedArchiveNotes, effectiveStaffCount),
    [scopedArchiveNotes, effectiveStaffCount]
  );

  const weeklyGroupedNotes = useMemo(() => {
    if (rangeMode !== 'week') return [];
    const byDate = new Map<string, StaffDailyFocusNote[]>();
    filteredNotes.forEach((n) => {
      const list = byDate.get(n.date) || [];
      list.push(n);
      byDate.set(n.date, list);
    });
    return Array.from(byDate.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [rangeMode, filteredNotes]);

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
    if (panelTab === 'archive') {
      exportDailyFocusArchivePdf({
        notes: scopedArchiveNotes,
        scopeTitle,
        staffCount: effectiveStaffCount,
        preparedBy: actorLabel || singleStaff?.name || 'Admin Engineering',
        spkPicMap,
      });
      return;
    }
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
      mode: rangeMode,
      staffAccounts: targetActiveStaff,
      isTeamMode,
      attendanceNotes: scopedNotes,
    });
  };

  const handleExportExcel = () => {
    if (panelTab === 'archive') {
      const sortedDates = scopedArchiveNotes.map((n) => n.date).filter(Boolean).sort();
      const minD = sortedDates[0] || todayIso;
      const maxD = sortedDates[sortedDates.length - 1] || todayIso;
      exportDailyFocusExcel({
        notes: scopedArchiveNotes,
        periodLabel: `Histori_Lengkap_${minD}_sd_${maxD}`,
        startIso: minD,
        endIso: maxD,
        scopeTitle,
        staffCount: effectiveStaffCount,
        includeStaffColumn: true,
        preparedBy: actorLabel || singleStaff?.name || 'Admin Engineering',
        spkPicMap,
        mode: 'custom',
        staffAccounts: targetActiveStaff,
        isTeamMode,
      });
      return;
    }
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
      mode: rangeMode,
      staffAccounts: targetActiveStaff,
      isTeamMode,
      attendanceNotes: scopedNotes,
    });
  };

  const handlePrintArchiveEntry = (entry: DailyFocusArchiveEntry) => {
    exportDailyFocusPdf({
      notes: entry.notes,
      periodLabel: entry.label,
      startIso: entry.start,
      endIso: entry.end,
      scopeTitle,
      staffCount: effectiveStaffCount,
      includeStaffColumn: true,
      preparedBy: actorLabel || singleStaff?.name || 'Admin Engineering',
      spkPicMap,
      mode: entry.kind,
      staffAccounts: targetActiveStaff,
      isTeamMode,
      attendanceNotes: scopedNotes,
    });
  };

  const handleOpenArchiveEntry = (entry: DailyFocusArchiveEntry) => {
    if (entry.kind === 'week') {
      setRangeMode('week');
      setStartDate(entry.start);
      setEndDate(entry.end);
    } else if (entry.kind === 'month' && entry.month) {
      setRangeMode('month');
      setYear(entry.year);
      setMonth(entry.month);
    }
    setPanelTab('period');
  };

  const handleShiftMonth = (delta: number) => {
    const dt = new Date(year, month - 1 + delta, 1);
    setYear(dt.getFullYear());
    setMonth(dt.getMonth() + 1);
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
    setPanelTab('period');
    setRangeMode('month');
    setSelectedDate(todayIso);
    setMonth(now.getMonth() + 1);
    setYear(now.getFullYear());
    setStartDate(defaultWeek.start);
    setEndDate(defaultWeek.end);
    setStatusFilter('ALL');
    setStaffFilter('ALL');
    setRoleFilter('ALL');
    setSearchQuery('');
  };

  const printBtnLabel =
    panelTab === 'archive'
      ? 'Cetak Semua (PDF)'
      : rangeMode === 'day'
      ? 'Cetak Harian'
      : rangeMode === 'week'
      ? 'Cetak Mingguan'
      : rangeMode === 'month'
      ? 'Cetak Bulanan'
      : 'Cetak PDF';

  const renderNoteCard = (note: StaffDailyFocusNote) => {
    const isReplying = replyingNoteId === note.id;
    const isBusy = savingId === note.id;
    const createdHm = formatTimestampTime(note.createdAt);
    const updatedHm = formatTimestampTime(note.updatedAt);
    const showUpdated = updatedHm !== '-' && updatedHm !== createdHm;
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
            {createdHm !== '-' && (
              <span className="px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200 text-[9.5px] font-mono text-slate-500">
                Input {createdHm}{showUpdated ? ` · Edit ${updatedHm}` : ''}
              </span>
            )}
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

        {note.supervisorReply && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
            <div className="flex items-center gap-1 font-extrabold text-[10px] text-amber-800 mb-0.5">
              <MessageSquare className="w-3 h-3" />
              <span>Feedback Atasan{note.supervisorReplyBy ? ` (${note.supervisorReplyBy})` : ''}</span>
            </div>
            <p className="font-medium">{note.supervisorReply}</p>
          </div>
        )}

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
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
              {([
                { id: 'day', label: 'Harian' },
                { id: 'week', label: 'Mingguan' },
                { id: 'month', label: 'Bulanan' },
                { id: 'custom', label: 'Kustom' },
              ] as Array<{ id: FocusDateRangeMode; label: string }>).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPanelTab('period');
                    setRangeMode(m.id);
                    if (m.id === 'day' && !selectedDate) {
                      setSelectedDate(todayIso);
                    }
                    if (m.id === 'week') {
                      const wb = getCurrentWeekBounds();
                      setStartDate(wb.start);
                      setEndDate(wb.end);
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    panelTab === 'period' && rangeMode === m.id
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPanelTab(panelTab === 'archive' ? 'period' : 'archive')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                panelTab === 'archive'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Arsip Histori</span>
              <span className={`px-1.5 rounded text-[10px] font-mono ${panelTab === 'archive' ? 'bg-indigo-500 text-white' : 'bg-indigo-100 text-indigo-800'}`}>
                {scopedArchiveNotes.length}
              </span>
            </button>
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
                <span>{printBtnLabel}</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {panelTab === 'period' && rangeMode === 'day' && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedDate(shiftIsoDate(selectedDate, -1))}
                title="Hari sebelumnya"
                className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || todayIso)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-800"
              />
              <button
                type="button"
                onClick={() => setSelectedDate(shiftIsoDate(selectedDate, 1))}
                title="Hari berikutnya"
                className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(todayIso)}
                className="px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
              >
                Hari Ini
              </button>
            </div>
          )}

          {panelTab === 'period' && rangeMode === 'week' && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const wb = shiftWeekBounds(startDate, -1);
                  setStartDate(wb.start);
                  setEndDate(wb.end);
                }}
                title="Minggu sebelumnya"
                className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-700">
                {bounds.label}
              </span>
              <button
                type="button"
                onClick={() => {
                  const wb = shiftWeekBounds(startDate, 1);
                  setStartDate(wb.start);
                  setEndDate(wb.end);
                }}
                title="Minggu berikutnya"
                className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const wb = getCurrentWeekBounds();
                  setStartDate(wb.start);
                  setEndDate(wb.end);
                }}
                className="px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
              >
                Minggu Ini
              </button>
            </div>
          )}

          {panelTab === 'period' && rangeMode === 'month' && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                title="Bulan sebelumnya"
                className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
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
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                title="Bulan berikutnya"
                className="p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMonth(now.getMonth() + 1);
                  setYear(now.getFullYear());
                }}
                className="px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer"
              >
                Bulan Ini
              </button>
            </div>
          )}

          {panelTab === 'period' && rangeMode === 'custom' && (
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

      {/* ARCHIVE HISTORY VIEW */}
      {panelTab === 'archive' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                <Archive className="w-4 h-4 text-indigo-600" />
                Arsip Histori Fokus Kerja Staff
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Total <strong className="text-slate-800">{scopedArchiveNotes.length}</strong> catatan terekam dalam{' '}
                <strong className="text-slate-800">{weeklyArchive.length}</strong> minggu &amp;{' '}
                <strong className="text-slate-800">{monthlyArchive.length}</strong> bulan.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setArchiveGroup('week')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  archiveGroup === 'week' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Per Minggu ({weeklyArchive.length})
              </button>
              <button
                type="button"
                onClick={() => setArchiveGroup('month')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  archiveGroup === 'month' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Per Bulan ({monthlyArchive.length})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200 text-[10px] uppercase">
                  <th className="py-2.5 px-3 text-left font-bold">Periode</th>
                  <th className="py-2.5 px-2 text-center font-bold">Hari Aktif</th>
                  <th className="py-2.5 px-2 text-center font-bold">Staff</th>
                  <th className="py-2.5 px-2 text-center font-bold">Catatan</th>
                  <th className="py-2.5 px-2 text-center font-bold">Kepatuhan</th>
                  <th className="py-2.5 px-2 text-center font-bold">Selesai</th>
                  <th className="py-2.5 px-2 text-center font-bold">Fokus</th>
                  <th className="py-2.5 px-2 text-center font-bold">Kendala</th>
                  <th className="py-2.5 px-2 text-center font-bold">Feedback</th>
                  <th className="py-2.5 px-3 text-right font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(archiveGroup === 'week' ? weeklyArchive : monthlyArchive).length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 px-4 text-center text-xs text-slate-500">
                      Belum ada histori tercatat yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  (archiveGroup === 'week' ? weeklyArchive : monthlyArchive).map((entry) => (
                    <tr key={entry.key} className="hover:bg-slate-50 transition">
                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {entry.label}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-700">{entry.summary.uniqueFilledDays}</td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-700">{entry.filledStaffCount}</td>
                      <td className="py-2.5 px-2 text-center font-mono font-bold text-indigo-700">{entry.summary.totalNotes}</td>
                      <td className="py-2.5 px-2 text-center font-mono">
                        <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-bold text-[10px]">
                          {entry.summary.compliancePct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-bold text-emerald-700">{entry.summary.selesaiCount}</td>
                      <td className="py-2.5 px-2 text-center font-mono text-blue-700">{entry.summary.fokusCount}</td>
                      <td className="py-2.5 px-2 text-center font-mono">
                        {entry.summary.kendalaCount > 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                            {entry.summary.kendalaOpenCount}/{entry.summary.kendalaCount}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-amber-700">{entry.summary.repliedCount}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenArchiveEntry(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Lihat</span>
                          </button>
                          {canExportData && (
                            <button
                              type="button"
                              onClick={() => handlePrintArchiveEntry(entry)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              <FileDown className="w-3 h-3" />
                              <span>Cetak</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <>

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

      {/* Daily Attendance Panel (Team mode in Harian view) */}
      {rangeMode === 'day' && isTeamMode && dailyAttendance && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              Status Pengisian Harian — {formatIndonesianDateLabel(selectedDate)}
            </h4>
            <div className="flex items-center gap-2 text-[10px] font-bold">
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                Sudah: {dailyAttendance.filled.length}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                Belum: {dailyAttendance.missing.length}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-emerald-50/50 border border-emerald-200 p-2.5 space-y-1.5">
              <p className="text-[10px] font-bold uppercase text-emerald-800 inline-flex items-center gap-1">
                <UserCheck className="w-3 h-3" />
                Sudah Mengisi ({dailyAttendance.filled.length})
              </p>
              {dailyAttendance.filled.length === 0 ? (
                <p className="text-[11px] text-slate-400">Belum ada staff yang mengisi pada tanggal ini.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {dailyAttendance.filled.map((s) => (
                    <span
                      key={s.id}
                      className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[10px] font-bold text-emerald-800"
                    >
                      {s.name} <span className="text-emerald-600 font-semibold">({s.role})</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-rose-50/50 border border-rose-200 p-2.5 space-y-1.5">
              <p className="text-[10px] font-bold uppercase text-rose-800 inline-flex items-center gap-1">
                <UserX className="w-3 h-3" />
                Belum Mengisi ({dailyAttendance.missing.length})
              </p>
              {dailyAttendance.missing.length === 0 ? (
                <p className="text-[11px] text-emerald-700 font-semibold">Seluruh staff aktif sudah mengisi!</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {dailyAttendance.missing.map((s) => (
                    <span
                      key={s.id}
                      className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-[10px] font-bold text-rose-800"
                    >
                      {s.name} <span className="text-rose-500 font-semibold">({s.role})</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
        ) : rangeMode === 'week' ? (
          <div className="space-y-4">
            {weeklyGroupedNotes.map(([dateIso, dayNotes]) => {
              const openBlk = dayNotes.filter((n) => n.status === 'kendala' && !n.blockerResolved).length;
              return (
                <div key={dateIso} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200">
                    <span className="text-xs font-extrabold text-indigo-900 inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      {formatIndonesianDateLabel(dateIso)}
                    </span>
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <span className="px-1.5 py-0.5 rounded bg-white text-indigo-800 border border-indigo-200">
                        {dayNotes.length} catatan
                      </span>
                      {openBlk > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white">
                          {openBlk} kendala aktif
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2.5 pl-1 sm:pl-2 border-l-2 border-indigo-100">
                    {dayNotes.map((note) => renderNoteCard(note))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredNotes.map((note) => renderNoteCard(note))}
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
};
