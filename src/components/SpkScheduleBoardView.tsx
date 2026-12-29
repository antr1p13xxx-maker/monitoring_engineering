import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Search,
  SlidersHorizontal,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  Filter,
  Plus,
  X,
  Check,
  EyeOff,
} from 'lucide-react';
import { EngineeringProject } from '../types/engineering';
import { FULL_MONTH_NAMES, normalizeIndonesianMonthName } from '../data/initialData';
import {
  buildProjectScheduleRows,
  diffDays,
  extractProjectYear,
  formatScheduleShortDate,
  getTodayUtcMs,
  isProjectScheduleEnabled,
  msToIsoDate,
  parseScheduleDateMs,
  PROJECT_HEALTH_META,
  ProjectScheduleHealth,
  SCHEDULE_STATUS_META,
  summarizeProjectSchedule,
} from '../utils/spkSchedule';

interface SpkScheduleBoardViewProps {
  projects: EngineeringProject[];
  activeChecklistKeys: readonly string[];
  checklistLabelResolver?: (key: string) => string;
  initialMonth: string;
  initialYear: string;
  canEdit: boolean;
  canConfigureChecklist?: boolean;
  onOpenSpkSchedule: (project: EngineeringProject) => void;
  onOpenChecklistScope?: (project: EngineeringProject) => void;
  onJumpToSpk?: (spk: string) => void;
  onBulkToggleScheduleEnabled?: (
    changes: Array<{ spk: string; scheduleEnabled: boolean }>
  ) => Promise<void> | void;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const SHOW_STEP = 40;

type ZoomMode = 'compact' | 'standard' | 'detail';
type HealthFilter = 'ALL' | 'overdue' | 'due_soon' | 'on_track' | 'unscheduled' | 'done';
type SortMode = 'spk_asc' | 'spk_desc' | 'no_asc' | 'deadline_asc' | 'health_priority';

const compareNaturalText = (a: string, b: string) =>
  a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });

export const SpkScheduleBoardView: React.FC<SpkScheduleBoardViewProps> = ({
  projects,
  activeChecklistKeys,
  checklistLabelResolver,
  initialMonth,
  initialYear,
  canEdit,
  canConfigureChecklist,
  onOpenSpkSchedule,
  onOpenChecklistScope,
  onJumpToSpk,
  onBulkToggleScheduleEnabled,
}) => {
  const [monthFilter, setMonthFilter] = useState<string>(initialMonth || 'ALL');
  const [yearFilter, setYearFilter] = useState<string>(initialYear || 'ALL');
  const [picFilter, setPicFilter] = useState<string>('ALL');
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('spk_asc');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [scheduledOnly, setScheduledOnly] = useState<boolean>(false);
  const [zoom, setZoom] = useState<ZoomMode>('standard');
  const [expandedSpks, setExpandedSpks] = useState<Record<string, boolean>>({});
  const [visibleLimit, setVisibleLimit] = useState<number>(SHOW_STEP);

  // + Pilih SPK Picker Modal state
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerMonth, setPickerMonth] = useState<string>('ALL');
  const [pickerYear, setPickerYear] = useState<string>('ALL');
  const [pickerStatus, setPickerStatus] = useState<'ALL' | 'enabled' | 'disabled'>('ALL');
  const [pickerSelection, setPickerSelection] = useState<Record<string, boolean>>({});
  const [pickerSaving, setPickerSaving] = useState<boolean>(false);

  const todayMs = useMemo(() => getTodayUtcMs(), []);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      const y = extractProjectYear(p);
      if (y) set.add(y);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [projects]);

  const availablePics = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      const pic = String(p.PIC || '').trim();
      if (pic) set.add(pic);
      if (p.checklistSchedule && typeof p.checklistSchedule === 'object') {
        Object.values(p.checklistSchedule).forEach((item) => {
          const stagePic = String(item?.pic || '').trim();
          if (stagePic) set.add(stagePic);
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const optedInProjects = useMemo(
    () => projects.filter((p) => isProjectScheduleEnabled(p)),
    [projects]
  );

  const enrichedAll = useMemo(() => {
    return optedInProjects.map((project) => {
      const rows = buildProjectScheduleRows(
        project,
        activeChecklistKeys,
        undefined,
        checklistLabelResolver,
        todayMs
      );
      const summary = summarizeProjectSchedule(project, rows);
      const year = extractProjectYear(project);
      const normMonth = normalizeIndonesianMonthName(project.Bulan);
      return { project, rows, summary, year, normMonth };
    });
  }, [optedInProjects, activeChecklistKeys, checklistLabelResolver, todayMs]);

  const pickerFilteredProjects = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return [...projects]
      .filter((p) => {
        const y = extractProjectYear(p);
        const m = normalizeIndonesianMonthName(p.Bulan);
        if (pickerMonth !== 'ALL' && m !== pickerMonth) return false;
        if (pickerYear !== 'ALL' && y !== pickerYear) return false;
        const checked = Boolean(pickerSelection[p.SPK]);
        if (pickerStatus === 'enabled' && !checked) return false;
        if (pickerStatus === 'disabled' && checked) return false;
        if (q) {
          const hay = `${p.SPK} ${p['Nama Project']} ${p.Customer} ${p.PIC}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => compareNaturalText(String(a.SPK || ''), String(b.SPK || '')));
  }, [projects, pickerSearch, pickerMonth, pickerYear, pickerStatus, pickerSelection]);

  const pickerPendingChanges = useMemo(() => {
    const changes: Array<{ spk: string; scheduleEnabled: boolean }> = [];
    projects.forEach((p) => {
      const wasEnabled = isProjectScheduleEnabled(p);
      const nextEnabled = Boolean(pickerSelection[p.SPK]);
      if (wasEnabled !== nextEnabled) {
        changes.push({ spk: p.SPK, scheduleEnabled: nextEnabled });
      }
    });
    return changes;
  }, [projects, pickerSelection]);

  const pickerAddedCount = useMemo(
    () => pickerPendingChanges.filter((c) => c.scheduleEnabled).length,
    [pickerPendingChanges]
  );
  const pickerRemovedCount = useMemo(
    () => pickerPendingChanges.filter((c) => !c.scheduleEnabled).length,
    [pickerPendingChanges]
  );

  const openPickerModal = () => {
    const initial: Record<string, boolean> = {};
    projects.forEach((p) => {
      if (isProjectScheduleEnabled(p)) initial[p.SPK] = true;
    });
    setPickerSelection(initial);
    setPickerMonth(monthFilter);
    setPickerYear(yearFilter);
    setPickerSearch('');
    setPickerStatus('ALL');
    setPickerOpen(true);
  };

  const handlePickerSetVisible = (value: boolean) => {
    setPickerSelection((prev) => {
      const next = { ...prev };
      pickerFilteredProjects.forEach((p) => {
        if (value) next[p.SPK] = true;
        else delete next[p.SPK];
      });
      return next;
    });
  };

  const handlePickerSave = async () => {
    if (!onBulkToggleScheduleEnabled || pickerSaving || pickerPendingChanges.length === 0) {
      setPickerOpen(false);
      return;
    }
    setPickerSaving(true);
    try {
      await onBulkToggleScheduleEnabled(pickerPendingChanges);
      setPickerOpen(false);
    } finally {
      setPickerSaving(false);
    }
  };

  const periodFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedAll.filter(({ project, rows, year, normMonth, summary }) => {
      if (monthFilter !== 'ALL' && normMonth !== monthFilter) return false;
      if (yearFilter !== 'ALL' && year !== yearFilter) return false;
      if (picFilter !== 'ALL') {
        const matchProjectPic = String(project.PIC || '').trim() === picFilter;
        const matchStagePic = rows.some((r) => String(r.pic || '').trim() === picFilter);
        if (!matchProjectPic && !matchStagePic) return false;
      }
      if (scheduledOnly && summary.scheduled === 0) return false;
      if (q) {
        const stagePics = rows.map((r) => r.pic).filter(Boolean).join(' ');
        const hay = `${project.SPK} ${project['Nama Project']} ${project.Customer} ${project.PIC} ${stagePics}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedAll, monthFilter, yearFilter, picFilter, scheduledOnly, searchQuery]);

  const kpiCounts = useMemo(() => {
    let scheduled = 0;
    let overdue = 0;
    let dueSoon = 0;
    let doneOnTime = 0;
    let doneLate = 0;
    periodFiltered.forEach(({ summary }) => {
      if (summary.scheduled > 0) scheduled += 1;
      if (summary.health === 'overdue') overdue += 1;
      if (summary.health === 'due_soon') dueSoon += 1;
      if (summary.health === 'done_ontime') doneOnTime += 1;
      if (summary.health === 'done_late') doneLate += 1;
    });
    return {
      total: periodFiltered.length,
      scheduled,
      overdue,
      dueSoon,
      done: doneOnTime + doneLate,
      doneOnTime,
    };
  }, [periodFiltered]);

  const filteredItems = useMemo(() => {
    const list = periodFiltered.filter(({ summary }) => {
      if (healthFilter === 'ALL') return true;
      if (healthFilter === 'done') return summary.health === 'done_ontime' || summary.health === 'done_late';
      return summary.health === (healthFilter as ProjectScheduleHealth);
    });
    // Sort: overdue first, then due_soon, on_track, unscheduled, done
    const rank: Record<ProjectScheduleHealth, number> = {
      overdue: 0,
      due_soon: 1,
      on_track: 2,
      unscheduled: 3,
      done_late: 4,
      done_ontime: 5,
      no_checklist: 6,
    };
    return [...list].sort((a, b) => {
      if (sortMode === 'spk_asc') {
        const cmp = compareNaturalText(String(a.project.SPK || ''), String(b.project.SPK || ''));
        return cmp !== 0 ? cmp : (Number(a.project.No) || 0) - (Number(b.project.No) || 0);
      }
      if (sortMode === 'spk_desc') {
        const cmp = compareNaturalText(String(b.project.SPK || ''), String(a.project.SPK || ''));
        return cmp !== 0 ? cmp : (Number(b.project.No) || 0) - (Number(a.project.No) || 0);
      }
      if (sortMode === 'no_asc') {
        const noDiff = (Number(a.project.No) || 0) - (Number(b.project.No) || 0);
        return noDiff !== 0 ? noDiff : compareNaturalText(String(a.project.SPK || ''), String(b.project.SPK || ''));
      }
      if (sortMode === 'deadline_asc') {
        const aEnd = parseScheduleDateMs(a.project['Delivery Time'] || a.summary.spanEnd) ?? Number.MAX_SAFE_INTEGER;
        const bEnd = parseScheduleDateMs(b.project['Delivery Time'] || b.summary.spanEnd) ?? Number.MAX_SAFE_INTEGER;
        return aEnd !== bEnd ? aEnd - bEnd : compareNaturalText(String(a.project.SPK || ''), String(b.project.SPK || ''));
      }
      // health_priority
      const rDiff = rank[a.summary.health] - rank[b.summary.health];
      if (rDiff !== 0) return rDiff;
      const aEnd = parseScheduleDateMs(a.summary.spanEnd) ?? Number.MAX_SAFE_INTEGER;
      const bEnd = parseScheduleDateMs(b.summary.spanEnd) ?? Number.MAX_SAFE_INTEGER;
      return aEnd !== bEnd ? aEnd - bEnd : compareNaturalText(String(a.project.SPK || ''), String(b.project.SPK || ''));
    });
  }, [periodFiltered, healthFilter, sortMode]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit]
  );

  // Global timeline bounds for visible rows
  const timeline = useMemo(() => {
    let minMs: number | null = null;
    let maxMs: number | null = null;
    visibleItems.forEach(({ project, summary }) => {
      const s = parseScheduleDateMs(summary.spanStart);
      const e = parseScheduleDateMs(summary.spanEnd);
      const d = parseScheduleDateMs(project['Delivery Time']);
      [s, e, d].forEach((ms) => {
        if (ms === null) return;
        if (minMs === null || ms < minMs) minMs = ms;
        if (maxMs === null || ms > maxMs) maxMs = ms;
      });
    });
    if (minMs === null || maxMs === null) {
      minMs = todayMs - 7 * MS_PER_DAY;
      maxMs = todayMs + 21 * MS_PER_DAY;
    }
    minMs -= 2 * MS_PER_DAY;
    maxMs += 2 * MS_PER_DAY;
    const totalDays = Math.max(7, diffDays(maxMs, minMs) + 1);
    const minWidthPx =
      zoom === 'compact'
        ? 460
        : zoom === 'detail'
        ? Math.max(820, Math.min(2400, totalDays * 28))
        : Math.max(620, Math.min(1400, totalDays * 14));

    const tickCount = Math.min(zoom === 'detail' ? 12 : 8, totalDays);
    const ticks: Array<{ pct: number; label: string }> = [];
    for (let i = 0; i < tickCount; i++) {
      const frac = tickCount === 1 ? 0 : i / (tickCount - 1);
      const ms = minMs + Math.round(frac * (totalDays - 1)) * MS_PER_DAY;
      ticks.push({
        pct: (diffDays(ms, minMs) / totalDays) * 100,
        label: formatScheduleShortDate(msToIsoDate(ms)),
      });
    }
    const todayPct = ((todayMs - minMs) / (totalDays * MS_PER_DAY)) * 100;
    return {
      minMs,
      maxMs,
      totalDays,
      minWidthPx,
      ticks,
      todayPct: todayPct >= 0 && todayPct <= 100 ? todayPct : null,
    };
  }, [visibleItems, todayMs, zoom]);

  const barSpan = (startStr?: string, endStr?: string) => {
    const s = parseScheduleDateMs(startStr);
    const e = parseScheduleDateMs(endStr);
    if (s === null && e === null) return null;
    const lo = Math.min(s ?? e!, e ?? s!);
    const hi = Math.max(s ?? e!, e ?? s!);
    const leftPct = Math.max(0, (diffDays(lo, timeline.minMs) / timeline.totalDays) * 100);
    const widthPct = Math.min(
      100 - leftPct,
      Math.max(1.8, ((Math.max(1, diffDays(hi, lo) + 1)) / timeline.totalDays) * 100)
    );
    return { leftPct, widthPct };
  };

  const pointPct = (dateStr?: string) => {
    const ms = parseScheduleDateMs(dateStr);
    if (ms === null) return null;
    const pct = ((diffDays(ms, timeline.minMs) + 0.5) / timeline.totalDays) * 100;
    if (pct < 0 || pct > 100) return null;
    return pct;
  };

  const toggleExpand = (spk: string) => {
    setExpandedSpks((prev) => ({ ...prev, [spk]: !prev[spk] }));
  };

  const resetFilters = () => {
    setMonthFilter('ALL');
    setYearFilter('ALL');
    setPicFilter('ALL');
    setHealthFilter('ALL');
    setSortMode('spk_asc');
    setSearchQuery('');
    setScheduledOnly(false);
    setVisibleLimit(SHOW_STEP);
  };

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <button
          type="button"
          onClick={() => setHealthFilter('ALL')}
          className={`p-3 rounded-2xl border text-left transition ${
            healthFilter === 'ALL'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-semibold ${healthFilter === 'ALL' ? 'text-slate-300' : 'text-slate-500'}`}>
              Total SPK
            </span>
            <Layers className={`w-4 h-4 ${healthFilter === 'ALL' ? 'text-indigo-300' : 'text-slate-400'}`} />
          </div>
          <p className="text-xl font-extrabold font-mono tabular-nums mt-1">{kpiCounts.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setScheduledOnly((v) => !v)}
          className={`p-3 rounded-2xl border text-left transition ${
            scheduledOnly
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-white border-slate-200 hover:border-indigo-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-semibold ${scheduledOnly ? 'text-indigo-100' : 'text-slate-500'}`}>
              Sudah Diatur
            </span>
            <CalendarRange className={`w-4 h-4 ${scheduledOnly ? 'text-white' : 'text-indigo-500'}`} />
          </div>
          <p className="text-xl font-extrabold font-mono tabular-nums mt-1">{kpiCounts.scheduled}</p>
        </button>

        <button
          type="button"
          onClick={() => setHealthFilter(healthFilter === 'overdue' ? 'ALL' : 'overdue')}
          className={`p-3 rounded-2xl border text-left transition ${
            healthFilter === 'overdue'
              ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
              : 'bg-white border-slate-200 hover:border-rose-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-semibold ${healthFilter === 'overdue' ? 'text-rose-100' : 'text-slate-500'}`}>
              Terlambat
            </span>
            <AlertTriangle className={`w-4 h-4 ${healthFilter === 'overdue' ? 'text-white' : 'text-rose-500'}`} />
          </div>
          <p className="text-xl font-extrabold font-mono tabular-nums mt-1">{kpiCounts.overdue}</p>
        </button>

        <button
          type="button"
          onClick={() => setHealthFilter(healthFilter === 'due_soon' ? 'ALL' : 'due_soon')}
          className={`p-3 rounded-2xl border text-left transition ${
            healthFilter === 'due_soon'
              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
              : 'bg-white border-slate-200 hover:border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-semibold ${healthFilter === 'due_soon' ? 'text-amber-50' : 'text-slate-500'}`}>
              Mendekati Target
            </span>
            <Clock className={`w-4 h-4 ${healthFilter === 'due_soon' ? 'text-white' : 'text-amber-500'}`} />
          </div>
          <p className="text-xl font-extrabold font-mono tabular-nums mt-1">{kpiCounts.dueSoon}</p>
        </button>

        <button
          type="button"
          onClick={() => setHealthFilter(healthFilter === 'done' ? 'ALL' : 'done')}
          className={`p-3 rounded-2xl border text-left transition col-span-2 sm:col-span-1 ${
            healthFilter === 'done'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white border-slate-200 hover:border-emerald-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-semibold ${healthFilter === 'done' ? 'text-emerald-100' : 'text-slate-500'}`}>
              Checklist Selesai
            </span>
            <CheckCircle2 className={`w-4 h-4 ${healthFilter === 'done' ? 'text-white' : 'text-emerald-500'}`} />
          </div>
          <p className="text-xl font-extrabold font-mono tabular-nums mt-1">{kpiCounts.done}</p>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleLimit(SHOW_STEP);
              }}
              placeholder="Cari SPK, Nama Project, Customer, PIC..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setVisibleLimit(SHOW_STEP);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="ALL">Semua Bulan</option>
            {FULL_MONTH_NAMES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setVisibleLimit(SHOW_STEP);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="ALL">Semua Tahun</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={picFilter}
            onChange={(e) => {
              setPicFilter(e.target.value);
              setVisibleLimit(SHOW_STEP);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="ALL">Semua PIC</option>
            {availablePics.map((pic) => (
              <option key={pic} value={pic}>
                {pic}
              </option>
            ))}
          </select>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            title="Urutan tampilan SPK"
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="spk_asc">Urut: SPK ↑</option>
            <option value="spk_desc">Urut: SPK ↓</option>
            <option value="no_asc">Urut: No Tabel ↑</option>
            <option value="deadline_asc">Urut: Delivery Terdekat</option>
            <option value="health_priority">Urut: Prioritas Terlambat</option>
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
            {(['compact', 'standard', 'detail'] as ZoomMode[]).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`px-2.5 py-2 text-[11px] font-bold transition ${
                  zoom === z
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {z === 'compact' ? 'Ringkas' : z === 'standard' ? 'Standar' : 'Detail'}
              </button>
            ))}
          </div>

          {canEdit && onBulkToggleScheduleEnabled && (
            <button
              type="button"
              onClick={openPickerModal}
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition whitespace-nowrap"
              title="Pilih SPK mana saja yang perlu ditampilkan di Schedule SPK"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Pilih SPK</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Tepat
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Selesai Telat
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Terlambat
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Mendekati
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Berjalan
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rotate-45 bg-rose-600 inline-block" /> Delivery
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 border-t-2 border-dashed border-sky-600" /> Hari Ini
            </span>
          </div>
          {(monthFilter !== 'ALL' || yearFilter !== 'ALL' || picFilter !== 'ALL' || healthFilter !== 'ALL' || searchQuery || scheduledOnly) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-semibold"
            >
              <Filter className="w-3 h-3" /> Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Board Content */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-14 px-4 text-center">
          <CalendarRange className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          {optedInProjects.length === 0 ? (
            <>
              <p className="text-sm font-bold text-slate-700">
                Belum ada SPK yang dipilih untuk Schedule SPK
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Tidak semua SPK perlu penjadwalan detail. Pilih SPK yang membutuhkan timeline checklist agar papan ini tetap fokus dan rapi.
              </p>
              {canEdit && onBulkToggleScheduleEnabled && (
                <button
                  type="button"
                  onClick={openPickerModal}
                  className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Pilih SPK Sekarang</span>
                </button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-slate-700">
                Tidak ada SPK terjadwal yang cocok dengan filter ini
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Ubah filter bulan/tahun, reset filter, atau tambahkan SPK lain ke Schedule SPK.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition"
                >
                  Tampilkan Semua ({optedInProjects.length})
                </button>
                {canEdit && onBulkToggleScheduleEnabled && (
                  <button
                    type="button"
                    onClick={openPickerModal}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Pilih SPK</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Desktop Combined Gantt */}
          <div className="hidden md:block overflow-x-auto">
            <div style={{ minWidth: `${timeline.minWidthPx + 360}px` }}>
              {/* Header */}
              <div className="flex border-b border-slate-200 bg-slate-100/90 text-[11px] font-bold text-slate-600 sticky top-0 z-10">
                <div className="w-[360px] shrink-0 px-3 py-2.5 border-r border-slate-200 sticky left-0 bg-slate-100 z-20 flex items-center justify-between">
                  <span>SPK &amp; Checklist Wajib ({filteredItems.length})</span>
                  <span className="text-[10px] font-semibold text-slate-500">Klik baris untuk detail</span>
                </div>
                <div className="flex-1 px-3 py-2.5 relative min-h-[34px]">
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
                      className="absolute top-2.5 text-[10px] font-mono text-slate-500 whitespace-nowrap"
                    >
                      {t.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Rows */}
              <div className="divide-y divide-slate-100">
                {visibleItems.map(({ project, rows, summary }, spkIdx) => {
                  const isExpanded = Boolean(expandedSpks[project.SPK]);
                  const hMeta = PROJECT_HEALTH_META[summary.health];
                  const span = barSpan(summary.spanStart, summary.spanEnd);
                  const deliveryPct = pointPct(project['Delivery Time']);

                  return (
                    <div key={project.SPK}>
                      <div className="flex hover:bg-indigo-50/35 transition group">
                        {/* Sticky SPK Info */}
                        <div className="w-[360px] shrink-0 px-3 py-2.5 border-r border-slate-200 sticky left-0 bg-white group-hover:bg-indigo-50/35 z-10 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleExpand(project.SPK)}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                            title={isExpanded ? 'Tutup rincian checklist' : 'Lihat rincian checklist wajib'}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>

                          <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-600 text-[10px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {spkIdx + 1}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-extrabold text-slate-900 font-mono truncate">
                                {project.SPK}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-bold shrink-0 ${hMeta.badgeClass}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${hMeta.dotClass}`} />
                                {hMeta.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 truncate" title={project['Nama Project']}>
                              {project['Nama Project']}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden shrink-0">
                                <div
                                  className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full"
                                  style={{ width: `${summary.progressPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-mono text-slate-600 tabular-nums shrink-0">
                                {summary.done}/{summary.total}
                              </span>
                              <span
                                className={`text-[10px] font-mono font-extrabold tabular-nums shrink-0 ${
                                  summary.progressPct === 100
                                    ? 'text-emerald-600'
                                    : summary.progressPct > 0
                                    ? 'text-indigo-600'
                                    : 'text-slate-400'
                                }`}
                              >
                                ({summary.progressPct}%)
                              </span>
                              <span className="text-[10px] text-slate-400 truncate">
                                &bull; {project.PIC || '-'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenSpkSchedule(project)}
                              className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 text-[10px] font-bold transition whitespace-nowrap"
                              title={canEdit ? 'Atur jadwal target checklist SPK' : 'Lihat detail jadwal SPK'}
                            >
                              {canEdit ? 'Atur' : 'Lihat'}
                            </button>
                          </div>
                        </div>

                        {/* Timeline Bar Area */}
                        <div
                          className="flex-1 px-3 py-2.5 flex items-center cursor-pointer"
                          onClick={() => toggleExpand(project.SPK)}
                        >
                          <div className="relative w-full h-8 rounded-lg bg-slate-50 border border-slate-200/70 overflow-hidden">
                            {timeline.ticks.map((t, i) => (
                              <div
                                key={i}
                                style={{ left: `${t.pct}%` }}
                                className="absolute inset-y-0 border-l border-slate-200/60"
                              />
                            ))}

                            {timeline.todayPct !== null && (
                              <div
                                style={{ left: `${timeline.todayPct}%` }}
                                className="absolute inset-y-0 border-l-2 border-dashed border-sky-600/85 z-20"
                              />
                            )}

                            {span && (
                              <div
                                style={{ left: `${span.leftPct}%`, width: `${span.widthPct}%` }}
                                className={`absolute top-2 h-4 rounded-md border z-10 ${
                                  summary.scheduled > 0
                                    ? 'bg-indigo-100/80 border-indigo-300'
                                    : 'bg-slate-200/70 border-slate-300 border-dashed'
                                }`}
                                title={`${project.SPK}: ${formatScheduleShortDate(summary.spanStart)} – ${formatScheduleShortDate(summary.spanEnd)} (${summary.scheduled}/${summary.total} terjadwal)`}
                              />
                            )}

                            {/* Nested Checklist Stage Dots */}
                            {rows.map((r) => {
                              const targetPct = pointPct(r.actualDate || r.planEnd || r.planStart);
                              if (targetPct === null) return null;
                              const meta = SCHEDULE_STATUS_META[r.status];
                              return (
                                <span
                                  key={r.key}
                                  style={{ left: `${targetPct}%` }}
                                  className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-white shadow-xs z-30 ${meta.dotClass}`}
                                  title={`${r.label}${r.pic ? `\nPIC: ${r.pic}` : ''}\nPlan: ${r.planStart ? formatScheduleShortDate(r.planStart) : '-'} – ${r.planEnd ? formatScheduleShortDate(r.planEnd) : '-'}\nActual: ${r.actualDate ? formatScheduleShortDate(r.actualDate) : '-'}\nStatus: ${meta.label}`}
                                />
                              );
                            })}

                            {/* Delivery Diamond Marker */}
                            {deliveryPct !== null && (
                              <span
                                style={{ left: `${deliveryPct}%` }}
                                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-rose-600 border border-white shadow-xs z-30"
                                title={`Delivery Time: ${formatScheduleShortDate(project['Delivery Time'])}`}
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Expanded Checked Checklist Breakdown */}
                      {isExpanded && (
                        <div className="bg-slate-50/90 border-t border-slate-100">
                          <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60">
                            <span className="text-[11px] font-bold text-slate-600">
                              Tahapan Checklist Wajib — {project.SPK} ({summary.done}/{summary.total} selesai &middot;{' '}
                              <span className="font-mono tabular-nums text-indigo-700">{summary.progressPct}%</span>)
                            </span>
                            <div className="flex items-center gap-2">
                              {canConfigureChecklist && onOpenChecklistScope && (
                                <button
                                  type="button"
                                  onClick={() => onOpenChecklistScope(project)}
                                  className="px-2 py-1 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <SlidersHorizontal className="w-3 h-3" /> Ubah Checklist Wajib
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenSpkSchedule(project)}
                                className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold inline-flex items-center gap-1"
                              >
                                <CalendarRange className="w-3 h-3" /> {canEdit ? 'Edit Jadwal Lengkap' : 'Buka Detail Jadwal'}
                              </button>
                              {onJumpToSpk && (
                                <button
                                  type="button"
                                  onClick={() => onJumpToSpk(project.SPK)}
                                  className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3 h-3" /> Tabel SPK
                                </button>
                              )}
                              {canEdit && onBulkToggleScheduleEnabled && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onBulkToggleScheduleEnabled([
                                      { spk: project.SPK, scheduleEnabled: false },
                                    ])
                                  }
                                  className="px-2 py-1 rounded-lg bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-[10px] font-bold inline-flex items-center gap-1 transition"
                                  title="Keluarkan dari daftar Schedule SPK (tanggal yang tersimpan tetap aman)"
                                >
                                  <EyeOff className="w-3 h-3" /> Keluarkan
                                </button>
                              )}
                            </div>
                          </div>

                          {rows.map((r, rIdx) => {
                            const rSpan = barSpan(r.planStart || r.actualDate, r.planEnd || r.actualDate);
                            const rMeta = SCHEDULE_STATUS_META[r.status];
                            const rActPct = pointPct(r.actualDate);
                            return (
                              <div key={r.key} className="flex border-b border-slate-100 last:border-b-0">
                                <div className="w-[360px] shrink-0 pl-8 pr-3 py-1.5 border-r border-slate-200 sticky left-0 bg-slate-50 z-10 flex items-center justify-between gap-2 text-[11px]">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="w-4 h-4 rounded bg-slate-200/80 text-slate-600 text-[9px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums">
                                      {rIdx + 1}
                                    </span>
                                    <span className="font-semibold text-slate-700 truncate">{r.label}</span>
                                    {r.pic && (
                                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-[9px] font-semibold whitespace-nowrap shrink-0 max-w-[96px] truncate" title={`PIC tahapan: ${r.pic}`}>
                                        {r.pic}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`px-1.5 py-0.5 rounded border text-[9px] font-bold whitespace-nowrap ${rMeta.badgeClass}`}
                                  >
                                    {r.actualDate
                                      ? formatScheduleShortDate(r.actualDate)
                                      : r.planEnd
                                      ? `Target ${formatScheduleShortDate(r.planEnd)}`
                                      : 'Belum diatur'}
                                  </span>
                                </div>
                                <div className="flex-1 px-3 py-1.5 flex items-center">
                                  <div className="relative w-full h-4 rounded bg-white border border-slate-200/70 overflow-hidden">
                                    {timeline.todayPct !== null && (
                                      <div
                                        style={{ left: `${timeline.todayPct}%` }}
                                        className="absolute inset-y-0 border-l border-dashed border-sky-500/70 z-10"
                                      />
                                    )}
                                    {rSpan ? (
                                      <div
                                        style={{ left: `${rSpan.leftPct}%`, width: `${rSpan.widthPct}%` }}
                                        className={`absolute top-0.5 h-3 rounded-xs ${rMeta.barClass} opacity-85 z-10`}
                                      />
                                    ) : (
                                      <span className="px-2 text-[9px] text-slate-400 italic leading-4">
                                        Belum ada tanggal plan
                                      </span>
                                    )}
                                    {rActPct !== null && (
                                      <span
                                        style={{ left: `${rActPct}%` }}
                                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border border-white z-20 ${
                                          r.status === 'done_late' ? 'bg-orange-600' : 'bg-emerald-600'
                                        }`}
                                      />
                                    )}
                                  </div>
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
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-100">
            {visibleItems.map(({ project, rows, summary }, spkIdx) => {
              const hMeta = PROJECT_HEALTH_META[summary.health];
              const isExpanded = Boolean(expandedSpks[project.SPK]);
              return (
                <div key={project.SPK} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono font-bold tabular-nums">
                          #{spkIdx + 1}
                        </span>
                        <span className="text-xs font-extrabold font-mono text-slate-900">{project.SPK}</span>
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${hMeta.badgeClass}`}>
                          {hMeta.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 font-semibold mt-0.5 line-clamp-1">
                        {project['Nama Project']}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        PIC: {project.PIC || '-'} &bull; Delivery: {formatScheduleShortDate(project['Delivery Time'])}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSpkSchedule(project)}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-bold shrink-0"
                    >
                      {canEdit ? 'Atur' : 'Lihat'}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full"
                        style={{ width: `${summary.progressPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono font-bold text-slate-700 tabular-nums">
                      {summary.done}/{summary.total} ({summary.progressPct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleExpand(project.SPK)}
                      className="text-[11px] font-bold text-indigo-600"
                    >
                      {isExpanded ? 'Tutup' : 'Rinci'}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 divide-y divide-slate-200/60 overflow-hidden">
                      {rows.map((r, rIdx) => {
                        const rMeta = SCHEDULE_STATUS_META[r.status];
                        return (
                          <div key={r.key} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-4 h-4 rounded bg-slate-200/80 text-slate-600 text-[9px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums">
                                {rIdx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-700 truncate">{r.label}</p>
                                {r.pic && (
                                  <p className="text-[9px] font-semibold text-sky-700 truncate">
                                    PIC: {r.pic}
                                  </p>
                                )}
                              </div>
                            </div>
                            <span className={`px-2 py-0.5 rounded border text-[9px] font-bold shrink-0 ${rMeta.badgeClass}`}>
                              {r.actualDate
                                ? `Actual ${formatScheduleShortDate(r.actualDate)}`
                                : r.planEnd
                                ? `Target ${formatScheduleShortDate(r.planEnd)}`
                                : 'Belum diatur'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Load More Footer */}
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Menampilkan <strong className="text-slate-800">{visibleItems.length}</strong> dari{' '}
              <strong className="text-slate-800">{filteredItems.length}</strong> SPK
            </span>
            {visibleItems.length < filteredItems.length && (
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + SHOW_STEP)}
                className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold transition"
              >
                Muat {Math.min(SHOW_STEP, filteredItems.length - visibleItems.length)} SPK Lagi
              </button>
            )}
          </div>
        </div>
      )}

      {/* Multi-Select SPK Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={() => !pickerSaving && setPickerOpen(false)}
        >
          <div
            className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90dvh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2">
                  <CalendarRange className="w-4 h-4 text-indigo-300" />
                  <span>Pilih SPK untuk Schedule SPK</span>
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Centang SPK yang perlu jadwal detail. Menonaktifkan SPK tidak menghapus tanggal yang sudah tersimpan.
                </p>
              </div>
              <button
                type="button"
                disabled={pickerSaving}
                onClick={() => setPickerOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filters */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 space-y-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Cari SPK, Nama Project, Customer, PIC..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                </div>
                <select
                  value={pickerMonth}
                  onChange={(e) => setPickerMonth(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Bulan</option>
                  {FULL_MONTH_NAMES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={pickerYear}
                  onChange={(e) => setPickerYear(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Tahun</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <select
                  value={pickerStatus}
                  onChange={(e) => setPickerStatus(e.target.value as 'ALL' | 'enabled' | 'disabled')}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="enabled">Aktif di Schedule</option>
                  <option value="disabled">Belum Dipilih</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  Menampilkan <strong className="text-slate-800">{pickerFilteredProjects.length}</strong> SPK &middot; Total dipilih:{' '}
                  <strong className="text-indigo-700">
                    {Object.values(pickerSelection).filter(Boolean).length}
                  </strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePickerSetVisible(true)}
                    className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-[10px]"
                  >
                    Pilih yang Tampil
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePickerSetVisible(false)}
                    className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[10px]"
                  >
                    Lepas yang Tampil
                  </button>
                </div>
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
              {pickerFilteredProjects.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Tidak ada SPK yang cocok dengan filter pencarian.
                </div>
              ) : (
                pickerFilteredProjects.map((p) => {
                  const checked = Boolean(pickerSelection[p.SPK]);
                  const savedCount = p.checklistSchedule ? Object.keys(p.checklistSchedule).length : 0;
                  return (
                    <label
                      key={p.SPK}
                      className={`px-4 sm:px-5 py-2.5 flex items-center gap-3 cursor-pointer transition ${
                        checked ? 'bg-indigo-50/45 hover:bg-indigo-50/75' : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const isChecked = e.target.checked;
                          setPickerSelection((prev) => {
                            const next = { ...prev };
                            if (isChecked) next[p.SPK] = true;
                            else delete next[p.SPK];
                            return next;
                          });
                        }}
                        className="sr-only"
                      />
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                          checked
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold font-mono text-slate-900">
                            {p.SPK}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-semibold">
                            {p.Bulan || '-'}
                          </span>
                          {savedCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold">
                              {savedCount} tanggal tersimpan
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 truncate">{p['Nama Project']}</p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {p.Customer || '-'} &middot; PIC: {p.PIC || '-'}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 pb-safe">
              <div className="text-[11px] text-slate-600">
                {pickerPendingChanges.length === 0 ? (
                  <span>Belum ada perubahan pilihan.</span>
                ) : (
                  <span>
                    Perubahan:{' '}
                    {pickerAddedCount > 0 && (
                      <strong className="text-emerald-700">+{pickerAddedCount} ditambah</strong>
                    )}
                    {pickerAddedCount > 0 && pickerRemovedCount > 0 && ' · '}
                    {pickerRemovedCount > 0 && (
                      <strong className="text-rose-700">-{pickerRemovedCount} dilepas</strong>
                    )}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pickerSaving}
                  onClick={() => setPickerOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={pickerSaving || pickerPendingChanges.length === 0}
                  onClick={handlePickerSave}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-bold transition"
                >
                  {pickerSaving
                    ? 'Menyimpan...'
                    : `Simpan Pilihan (${pickerPendingChanges.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
