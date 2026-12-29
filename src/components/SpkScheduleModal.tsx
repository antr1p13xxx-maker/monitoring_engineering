import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  CalendarRange,
  Wand2,
  Save,
  SlidersHorizontal,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MessageSquare,
  RotateCcw,
  User,
} from 'lucide-react';
import {
  ChecklistKey,
  ChecklistScheduleMap,
  EngineeringProject,
  StaffAccount,
} from '../types/engineering';
import { getProjectRequiredChecklists } from '../data/initialData';
import {
  autoDistributeChecklistSchedule,
  buildProjectScheduleRows,
  diffDays,
  formatScheduleFullDate,
  formatScheduleShortDate,
  getProjectScheduleBounds,
  getTodayUtcMs,
  isProjectScheduleEnabled,
  msToIsoDate,
  normalizeChecklistSchedule,
  parseScheduleDateMs,
  PROJECT_HEALTH_META,
  SCHEDULE_STATUS_META,
  summarizeProjectSchedule,
} from '../utils/spkSchedule';

interface SpkScheduleModalProps {
  project: EngineeringProject | null;
  activeChecklistKeys: readonly string[];
  staffAccounts?: StaffAccount[];
  checklistLabelResolver?: (key: string) => string;
  canEdit: boolean;
  canConfigureChecklist?: boolean;
  onClose: () => void;
  onSaveSchedule: (
    spk: string,
    nextSchedule: ChecklistScheduleMap,
    scheduleEnabled: boolean
  ) => Promise<void> | void;
  onChecklistDateChange?: (spk: string, key: ChecklistKey, value: string) => void;
  onOpenChecklistScope?: (project: EngineeringProject) => void;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const SpkScheduleModal: React.FC<SpkScheduleModalProps> = ({
  project,
  activeChecklistKeys,
  staffAccounts = [],
  checklistLabelResolver,
  canEdit,
  canConfigureChecklist,
  onClose,
  onSaveSchedule,
  onChecklistDateChange,
  onOpenChecklistScope,
}) => {
  const [draft, setDraft] = useState<ChecklistScheduleMap>({});
  const [scheduleEnabled, setScheduleEnabled] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [expandedNoteKey, setExpandedNoteKey] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const requiredKeys = useMemo(() => {
    if (!project) return [] as ChecklistKey[];
    return getProjectRequiredChecklists(project, activeChecklistKeys) as ChecklistKey[];
  }, [project, activeChecklistKeys]);

  useEffect(() => {
    if (!project) return;
    setDraft(normalizeChecklistSchedule(project.checklistSchedule, activeChecklistKeys));
    setScheduleEnabled(isProjectScheduleEnabled(project));
    setIsDirty(false);
    setExpandedNoteKey(null);
    setConfirmClear(false);
  }, [project?.SPK, project?.lastModifiedAt, project?.scheduleEnabled, activeChecklistKeys]);

  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [project, onClose]);

  const todayMs = useMemo(() => getTodayUtcMs(), []);

  const rows = useMemo(() => {
    if (!project) return [];
    return buildProjectScheduleRows(project, activeChecklistKeys, draft, checklistLabelResolver, todayMs);
  }, [project, activeChecklistKeys, draft, checklistLabelResolver, todayMs]);

  const summary = useMemo(() => {
    if (!project) return null;
    return summarizeProjectSchedule(project, rows);
  }, [project, rows]);

  const bounds = useMemo(() => {
    if (!project) return null;
    return getProjectScheduleBounds(project);
  }, [project]);

  const picSuggestions = useMemo(() => {
    const names = new Set<string>();
    staffAccounts.forEach((s) => {
      if (s.isActive && s.name.trim()) names.add(s.name.trim());
    });
    if (project?.PIC && project.PIC.trim()) names.add(project.PIC.trim());
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [staffAccounts, project?.PIC]);

  // Compute timeline window spanning plan, actual, bounds, and today (capped reasonably around bounds)
  const timeline = useMemo(() => {
    if (!project || !bounds) return null;
    let minMs = bounds.startMs;
    let maxMs = bounds.endMs;
    const expand = (val?: string | null) => {
      const ms = parseScheduleDateMs(val);
      if (ms === null) return;
      if (ms < minMs) minMs = ms;
      if (ms > maxMs) maxMs = ms;
    };
    rows.forEach((r) => {
      expand(r.planStart);
      expand(r.planEnd);
      expand(r.actualDate);
    });
    expand(project['Delivery Time']);
    expand(project['Target Design']);
    // Pad by 1 day on each side for clean visual breathing room
    minMs -= MS_PER_DAY;
    maxMs += MS_PER_DAY;
    const totalDays = Math.max(3, diffDays(maxMs, minMs) + 1);
    const tickCount = Math.min(7, totalDays);
    const ticks: Array<{ ms: number; pct: number; label: string }> = [];
    for (let i = 0; i < tickCount; i++) {
      const frac = tickCount === 1 ? 0 : i / (tickCount - 1);
      const ms = minMs + Math.round(frac * (totalDays - 1)) * MS_PER_DAY;
      ticks.push({
        ms,
        pct: (diffDays(ms, minMs) / totalDays) * 100,
        label: formatScheduleShortDate(msToIsoDate(ms)),
      });
    }
    const todayPct = ((todayMs - minMs) / (totalDays * MS_PER_DAY)) * 100;
    const targetMs = parseScheduleDateMs(project['Target Design']);
    const deliveryMs = parseScheduleDateMs(project['Delivery Time']);
    const targetPct = targetMs !== null ? ((targetMs - minMs) / (totalDays * MS_PER_DAY)) * 100 : null;
    const deliveryPct = deliveryMs !== null ? ((deliveryMs - minMs) / (totalDays * MS_PER_DAY)) * 100 : null;
    return {
      minMs,
      maxMs,
      totalDays,
      ticks,
      todayPct: todayPct >= 0 && todayPct <= 100 ? todayPct : null,
      targetPct: targetPct !== null && targetPct >= 0 && targetPct <= 100 ? targetPct : null,
      deliveryPct: deliveryPct !== null && deliveryPct >= 0 && deliveryPct <= 100 ? deliveryPct : null,
    };
  }, [project, bounds, rows, todayMs]);

  if (!project || !summary || !bounds || !timeline) return null;

  const healthMeta = PROJECT_HEALTH_META[summary.health];

  const barPosition = (startStr?: string, endStr?: string) => {
    const sMs = parseScheduleDateMs(startStr);
    const eMs = parseScheduleDateMs(endStr);
    if (sMs === null && eMs === null) return null;
    const effStart = sMs ?? eMs!;
    const effEnd = eMs ?? effStart;
    const lo = Math.min(effStart, effEnd);
    const hi = Math.max(effStart, effEnd);
    const leftPct = Math.max(0, (diffDays(lo, timeline.minMs) / timeline.totalDays) * 100);
    const widthDays = Math.max(1, diffDays(hi, lo) + 1);
    const widthPct = Math.min(100 - leftPct, Math.max(2.2, (widthDays / timeline.totalDays) * 100));
    return { leftPct, widthPct };
  };

  const markerPosition = (dateStr?: string) => {
    const ms = parseScheduleDateMs(dateStr);
    if (ms === null) return null;
    const pct = ((diffDays(ms, timeline.minMs) + 0.5) / timeline.totalDays) * 100;
    return Math.min(99, Math.max(1, pct));
  };

  const updateRowField = (key: ChecklistKey, field: 'planStart' | 'planEnd' | 'pic' | 'note', value: string) => {
    setDraft((prev) => {
      const curr = prev[key] || { planStart: '', planEnd: '' };
      const nextItem = { ...curr, [field]: value };
      if (field === 'planStart' && value && nextItem.planEnd && nextItem.planEnd < value) {
        nextItem.planEnd = value;
      }
      if (field === 'planEnd' && value && nextItem.planStart && nextItem.planStart > value) {
        nextItem.planStart = value;
      }
      return { ...prev, [key]: nextItem };
    });
    if ((field === 'planStart' || field === 'planEnd') && value) {
      setScheduleEnabled(true);
    }
    setIsDirty(true);
    setConfirmClear(false);
  };

  const handleToggleScheduleEnabled = () => {
    if (!canEdit) return;
    setScheduleEnabled((prev) => !prev);
    setIsDirty(true);
    setConfirmClear(false);
  };

  const handleAutoDistribute = () => {
    const auto = autoDistributeChecklistSchedule(project, requiredKeys, draft);
    setDraft(auto);
    if (Object.keys(auto).length > 0) {
      setScheduleEnabled(true);
    }
    setIsDirty(true);
    setConfirmClear(false);
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setDraft({});
    setIsDirty(true);
    setConfirmClear(false);
  };

  const handleResetDraft = () => {
    setDraft(normalizeChecklistSchedule(project.checklistSchedule, activeChecklistKeys));
    setScheduleEnabled(isProjectScheduleEnabled(project));
    setIsDirty(false);
    setConfirmClear(false);
  };

  const handleSave = async () => {
    if (!canEdit || isSaving) return;
    setIsSaving(true);
    try {
      const clean = normalizeChecklistSchedule(draft, activeChecklistKeys);
      await onSaveSchedule(project.SPK, clean, scheduleEnabled);
      setIsDirty(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-6xl rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 shrink-0">
                <CalendarRange className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                    Schedule SPK — {project.SPK}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${healthMeta.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${healthMeta.dotClass}`} />
                    {healthMeta.label}
                  </span>
                  {!canEdit && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300">
                      Read-Only
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-300 truncate mt-0.5">
                  {project['Nama Project']} &middot; {project.Customer} &middot; PIC:{' '}
                  <strong className="text-white">{project.PIC || '-'}</strong>
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
              <span>
                Permintaan:{' '}
                <strong className="text-white font-mono">
                  {formatScheduleFullDate(project['Permintaan Drawing/Design'])}
                </strong>
              </span>
              <span>
                Target Design:{' '}
                <strong className="text-amber-300 font-mono">
                  {formatScheduleFullDate(project['Target Design'])}
                </strong>
              </span>
              <span>
                Delivery Time:{' '}
                <strong className="text-rose-300 font-mono">
                  {formatScheduleFullDate(project['Delivery Time'])}
                </strong>
              </span>
              <span>
                Progress:{' '}
                <strong className="text-emerald-300 font-mono tabular-nums">
                  {summary.done}/{summary.total} ({summary.progressPct}%)
                </strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {/* Opt-in Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={scheduleEnabled}
              disabled={!canEdit}
              onClick={handleToggleScheduleEnabled}
              title={
                scheduleEnabled
                  ? 'SPK tampil di tab Schedule SPK & diberi tanda di tabel Monitoring. Mematikan toggle tidak menghapus tanggal yang sudah tersimpan.'
                  : 'Aktifkan agar SPK ini tampil di tab Schedule SPK & diberi tanda di tabel Monitoring.'
              }
              className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition disabled:opacity-65 ${
                scheduleEnabled
                  ? 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  scheduleEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                    scheduleEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span className="whitespace-nowrap">Tampilkan di Schedule SPK</span>
            </button>

            {canEdit && rows.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleAutoDistribute}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
                  title={`Bagi rata rentang ${formatScheduleShortDate(bounds.startIso)} – ${formatScheduleShortDate(bounds.endIso)} ke ${rows.length} checklist wajib`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Auto-Bagi Tanggal</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition ${
                    confirmClear
                      ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600'
                      : 'bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border-slate-200'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmClear ? 'Klik Lagi untuk Kosongkan' : 'Kosongkan Plan'}</span>
                </button>
                {isDirty && (
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Batal Ubah</span>
                  </button>
                )}
              </>
            )}

            {canConfigureChecklist && onOpenChecklistScope && (
              <button
                type="button"
                onClick={() => onOpenChecklistScope(project)}
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Atur Checklist Wajib ({rows.length})</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              <strong className="tabular-nums">{summary.doneOnTime}</strong> Tepat
            </span>
            {summary.doneLate > 0 && (
              <span className="inline-flex items-center gap-1 text-orange-700">
                <Clock className="w-3.5 h-3.5 text-orange-500" />
                <strong className="tabular-nums">{summary.doneLate}</strong> Selesai Telat
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-rose-700">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              <strong className="tabular-nums">{summary.overdue}</strong> Terlambat
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-5 bg-white">
          {rows.length === 0 ? (
            <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-slate-50">
              <CalendarRange className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-700">
                Belum ada item checklist wajib yang dipilih untuk SPK ini
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Aktifkan item checklist wajib terlebih dahulu agar baris jadwal otomatis terbentuk.
              </p>
              {canConfigureChecklist && onOpenChecklistScope && (
                <button
                  type="button"
                  onClick={() => onOpenChecklistScope(project)}
                  className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>Atur Checklist Wajib</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <datalist id="spk-schedule-pic-list">
                {picSuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>

              {/* Desktop Mini-Gantt Table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100/90 text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-3 text-left font-bold w-52 min-w-[180px]">
                        Tahapan Checklist Wajib
                      </th>
                      <th className="py-2.5 px-2 text-left font-bold w-32 min-w-[120px]">PIC / Staff</th>
                      <th className="py-2.5 px-2 text-left font-bold w-32">Plan Mulai</th>
                      <th className="py-2.5 px-2 text-left font-bold w-32">Plan Selesai</th>
                      <th className="py-2.5 px-2 text-left font-bold w-32">Actual (Tabel)</th>
                      <th className="py-2.5 px-2 text-left font-bold w-36">Status</th>
                      <th className="py-2 px-3 text-left font-bold min-w-[260px]">
                        <div className="relative h-5 w-full">
                          {timeline.ticks.map((t, i) => (
                            <span
                              key={i}
                              style={{
                                left: `${t.pct}%`,
                                transform:
                                  i === 0
                                    ? 'translateX(0)'
                                    : i === timeline.ticks.length - 1
                                    ? 'translateX(-100%)'
                                    : 'translateX(-50%)',
                              }}
                              className="absolute top-0.5 text-[10px] font-mono font-semibold text-slate-500 whitespace-nowrap"
                            >
                              {t.label}
                            </span>
                          ))}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, idx) => {
                      const stMeta = SCHEDULE_STATUS_META[row.status];
                      const planPos = barPosition(row.planStart, row.planEnd);
                      const actualPos = markerPosition(row.actualDate);
                      const noteOpen = expandedNoteKey === row.key;
                      return (
                        <React.Fragment key={row.key}>
                          <tr className="hover:bg-slate-50/80 transition">
                            <td className="py-2 px-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <span className="font-semibold text-slate-800 truncate" title={row.label}>
                                    {row.label}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setExpandedNoteKey(noteOpen ? null : row.key)}
                                  title={row.note ? `Catatan: ${row.note}` : 'Tambah catatan tahapan'}
                                  className={`p-1 rounded-md transition shrink-0 ${
                                    row.note
                                      ? 'text-indigo-600 bg-indigo-50'
                                      : 'text-slate-300 hover:text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>

                            <td className="py-2 px-2">
                              <input
                                type="text"
                                list="spk-schedule-pic-list"
                                value={row.pic}
                                disabled={!canEdit}
                                placeholder={project.PIC || 'Pilih/ketik PIC'}
                                onChange={(e) => updateRowField(row.key, 'pic', e.target.value)}
                                title="Kosongkan jika mengikuti PIC utama SPK, atau pilih/ketik nama staff khusus tahapan ini"
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:bg-slate-50 disabled:text-slate-500"
                              />
                            </td>

                            <td className="py-2 px-2">
                              <input
                                type="date"
                                value={row.planStart}
                                disabled={!canEdit}
                                onChange={(e) => updateRowField(row.key, 'planStart', e.target.value)}
                                className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:bg-slate-50 disabled:text-slate-500"
                              />
                            </td>

                            <td className="py-2 px-2">
                              <input
                                type="date"
                                value={row.planEnd}
                                disabled={!canEdit}
                                onChange={(e) => updateRowField(row.key, 'planEnd', e.target.value)}
                                className="w-full px-1.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:bg-slate-50 disabled:text-slate-500"
                              />
                            </td>

                            <td className="py-2 px-2">
                              <input
                                type="date"
                                value={row.actualDate}
                                disabled={!canEdit || !onChecklistDateChange}
                                onChange={(e) => {
                                  if (onChecklistDateChange) {
                                    onChecklistDateChange(project.SPK, row.key, e.target.value);
                                  }
                                }}
                                title="Tersinkron langsung dengan kolom checklist di tabel Monitoring"
                                className={`w-full px-1.5 py-1 rounded-lg border text-[11px] font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:bg-slate-50 ${
                                  row.actualDate
                                    ? 'border-emerald-300 bg-emerald-50/60 text-emerald-800 font-semibold'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              />
                            </td>

                            <td className="py-2 px-2">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${stMeta.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dotClass}`} />
                                <span>{stMeta.label}</span>
                                {row.daysDelta !== null && row.daysDelta > 0 && (
                                  <span className="font-mono">+{row.daysDelta}h</span>
                                )}
                                {row.status === 'due_soon' && row.daysDelta !== null && row.daysDelta <= 0 && (
                                  <span className="font-mono">
                                    {row.daysDelta === 0 ? 'Hari ini' : `H${row.daysDelta}`}
                                  </span>
                                )}
                              </span>
                            </td>

                            <td className="py-2 px-3">
                              <div className="relative h-7 rounded-md bg-slate-100/80 border border-slate-200/70 overflow-hidden">
                                {/* Vertical grid lines */}
                                {timeline.ticks.map((t, i) => (
                                  <div
                                    key={i}
                                    style={{ left: `${t.pct}%` }}
                                    className="absolute inset-y-0 border-l border-slate-200/70"
                                  />
                                ))}

                                {/* Target Design line */}
                                {timeline.targetPct !== null && (
                                  <div
                                    style={{ left: `${timeline.targetPct}%` }}
                                    className="absolute inset-y-0 border-l border-amber-400/90 z-10"
                                    title={`Target Design: ${formatScheduleFullDate(project['Target Design'])}`}
                                  />
                                )}

                                {/* Delivery Time line */}
                                {timeline.deliveryPct !== null && (
                                  <div
                                    style={{ left: `${timeline.deliveryPct}%` }}
                                    className="absolute inset-y-0 border-l-2 border-rose-500/80 z-10"
                                    title={`Delivery Time: ${formatScheduleFullDate(project['Delivery Time'])}`}
                                  />
                                )}

                                {/* Today dashed line */}
                                {timeline.todayPct !== null && (
                                  <div
                                    style={{ left: `${timeline.todayPct}%` }}
                                    className="absolute inset-y-0 border-l-2 border-dashed border-sky-600 z-20"
                                    title="Hari ini"
                                  />
                                )}

                                {/* Plan Bar */}
                                {planPos ? (
                                  <div
                                    style={{
                                      left: `${planPos.leftPct}%`,
                                      width: `${planPos.widthPct}%`,
                                    }}
                                    className={`absolute top-1.5 h-4 rounded-sm ${stMeta.barClass} ${
                                      row.status === 'planned' || row.status === 'in_progress'
                                        ? 'opacity-80'
                                        : 'opacity-90'
                                    } shadow-xs flex items-center justify-center px-1 z-10`}
                                    title={`${row.label}${row.pic ? `\nPIC: ${row.pic}` : ''}\nPlan: ${formatScheduleShortDate(row.planStart)} – ${formatScheduleShortDate(row.planEnd)}${row.actualDate ? `\nActual: ${formatScheduleShortDate(row.actualDate)}` : ''}`}
                                  />
                                ) : (
                                  <span className="absolute inset-0 flex items-center px-2 text-[10px] text-slate-400 italic">
                                    Belum diatur
                                  </span>
                                )}

                                {/* Actual completion marker dot */}
                                {actualPos !== null && (
                                  <div
                                    style={{ left: `${actualPos}%` }}
                                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm z-30 ${
                                      row.status === 'done_late' ? 'bg-orange-600' : 'bg-emerald-600'
                                    }`}
                                    title={`Actual selesai: ${formatScheduleFullDate(row.actualDate)}`}
                                  />
                                )}
                              </div>
                            </td>
                          </tr>
                          {noteOpen && (
                            <tr className="bg-indigo-50/40">
                              <td colSpan={7} className="px-4 py-2">
                                <div className="flex items-center gap-2">
                                  <MessageSquare className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                  <input
                                    type="text"
                                    value={row.note}
                                    disabled={!canEdit}
                                    placeholder={`Catatan untuk tahapan ${row.label} (opsional)...`}
                                    onChange={(e) => updateRowField(row.key, 'note', e.target.value)}
                                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:bg-slate-50"
                                  />
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden space-y-2.5">
                {rows.map((row, idx) => {
                  const stMeta = SCHEDULE_STATUS_META[row.status];
                  const planPos = barPosition(row.planStart, row.planEnd);
                  const actualPos = markerPosition(row.actualDate);
                  return (
                    <div
                      key={row.key}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-800 truncate">{row.label}</span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${stMeta.badgeClass}`}
                        >
                          {stMeta.label}
                          {row.daysDelta !== null && row.daysDelta > 0 ? ` +${row.daysDelta}h` : ''}
                        </span>
                      </div>

                      <div className="relative h-5 rounded-md bg-slate-100 border border-slate-200/70 overflow-hidden">
                        {timeline.todayPct !== null && (
                          <div
                            style={{ left: `${timeline.todayPct}%` }}
                            className="absolute inset-y-0 border-l-2 border-dashed border-sky-600 z-20"
                          />
                        )}
                        {planPos && (
                          <div
                            style={{ left: `${planPos.leftPct}%`, width: `${planPos.widthPct}%` }}
                            className={`absolute top-1 h-3 rounded-sm ${stMeta.barClass} opacity-85 z-10`}
                          />
                        )}
                        {actualPos !== null && (
                          <div
                            style={{ left: `${actualPos}%` }}
                            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 border-white shadow-sm z-30 ${
                              row.status === 'done_late' ? 'bg-orange-600' : 'bg-emerald-600'
                            }`}
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[10px] font-semibold text-slate-500">Plan Mulai</span>
                          <input
                            type="date"
                            value={row.planStart}
                            disabled={!canEdit}
                            onChange={(e) => updateRowField(row.key, 'planStart', e.target.value)}
                            className="mt-0.5 w-full px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-700 disabled:bg-slate-50"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] font-semibold text-slate-500">Plan Selesai</span>
                          <input
                            type="date"
                            value={row.planEnd}
                            disabled={!canEdit}
                            onChange={(e) => updateRowField(row.key, 'planEnd', e.target.value)}
                            className="mt-0.5 w-full px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-700 disabled:bg-slate-50"
                          />
                        </label>
                      </div>

                      <label className="block">
                        <span className="text-[10px] font-semibold text-slate-500 inline-flex items-center gap-1">
                          <User className="w-3 h-3 text-slate-400" />
                          PIC / Staff Tahapan
                        </span>
                        <input
                          type="text"
                          list="spk-schedule-pic-list"
                          value={row.pic}
                          disabled={!canEdit}
                          placeholder={project.PIC || 'Pilih atau ketik nama PIC'}
                          onChange={(e) => updateRowField(row.key, 'pic', e.target.value)}
                          className="mt-0.5 w-full px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 placeholder:text-slate-400 disabled:bg-slate-50"
                        />
                      </label>

                      <label className="block">
                        <span className="text-[10px] font-semibold text-slate-500">Actual (tersinkron tabel)</span>
                        <input
                          type="date"
                          value={row.actualDate}
                          disabled={!canEdit || !onChecklistDateChange}
                          onChange={(e) => {
                            if (onChecklistDateChange) {
                              onChecklistDateChange(project.SPK, row.key, e.target.value);
                            }
                          }}
                          className={`mt-0.5 w-full px-2 py-1.5 rounded-lg border text-[11px] font-mono disabled:bg-slate-50 ${
                            row.actualDate
                              ? 'border-emerald-300 bg-emerald-50/60 text-emerald-800 font-semibold'
                              : 'border-slate-200 text-slate-600'
                          }`}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Selesai Tepat
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-orange-500" /> Selesai Terlambat
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Terlambat
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> Mendekati Target
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" /> Sedang Berjalan
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 border border-white shadow-xs" /> Titik Actual
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-sky-600" /> Hari Ini
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-rose-500" /> Delivery Time
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 pb-safe">
          <p className="text-[11px] text-slate-500">
            {isDirty ? (
              <span className="text-amber-700 font-semibold">Ada perubahan jadwal yang belum disimpan.</span>
            ) : (
              <span>Tanggal Actual otomatis tersinkron dengan centangan di tabel Monitoring.</span>
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition"
            >
              Tutup
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving || !isDirty}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan Jadwal'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
