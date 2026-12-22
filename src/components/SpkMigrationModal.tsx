import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  X
} from 'lucide-react';
import { EngineeringProject } from '../types/engineering';
import {
  SpkMigrationPreviewRow,
  SpkMigrationSources,
  buildSpkMigrationPlan,
  buildSpkRenameMap,
  countSpkReferences,
  isCanonicalSpk
} from '../utils/spkFormat';
import { useI18n } from '../utils/i18n';

export interface SpkMigrationExecutionResult {
  migratedCount: number;
  updatedRefsTotal: number;
  standartPartCount: number;
  approvalsCount: number;
  chatMessagesCount: number;
  auditLogsCount: number;
}

interface SpkMigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: EngineeringProject[];
  sources: SpkMigrationSources;
  onExecuteMigration: (
    pairs: Array<{ oldSpk: string; newSpk: string }>
  ) => Promise<SpkMigrationExecutionResult>;
}

export const SpkMigrationModal: React.FC<SpkMigrationModalProps> = ({
  isOpen,
  onClose,
  projects,
  sources,
  onExecuteMigration
}) => {
  const { tr } = useI18n();
  const currentYear = new Date().getFullYear();

  const [fallbackYear, setFallbackYear] = useState<number>(currentYear);
  const [rows, setRows] = useState<SpkMigrationPreviewRow[]>([]);
  const [filterMode, setFilterMode] = useState<'needs_migration' | 'already_canonical' | 'all'>('needs_migration');
  const [searchQuery, setSearchQuery] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<SpkMigrationExecutionResult | null>(null);
  const [confirmedUnderstand, setConfirmedUnderstand] = useState(false);

  const rebuildPlan = (year: number) => {
    const plan = buildSpkMigrationPlan(projects, year, sources);
    setRows(plan);
    setErrorMessage(null);
    setResult(null);
    setConfirmedUnderstand(false);
  };

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setFilterMode('needs_migration');
      rebuildPlan(fallbackYear);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleFallbackYearChange = (year: number) => {
    setFallbackYear(year);
    rebuildPlan(year);
  };

  const candidateYearOptions = useMemo(() => {
    const set = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    projects.forEach((p) => {
      const m = /(20\d{2})/.exec(String(p.SPK || ''));
      if (m) set.add(Number(m[1]));
      const d = /^(\d{4})-/.exec(String(p['Permintaan Drawing/Design'] || p['Target Design'] || ''));
      if (d) set.add(Number(d[1]));
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [projects, currentYear]);

  // Duplicate validation against ALL untouched projects + ALL selected target SPKs
  const duplicateErrors = useMemo(() => {
    const targetOwner = new Map<string, string[]>();
    const selectedOldSet = new Set(
      rows
        .filter((r) => r.selected && r.status !== 'already_canonical' && r.status !== 'empty')
        .map((r) => r.oldSpk.toLowerCase())
    );

    // Reserve SPKs from projects that are NOT being renamed
    rows.forEach((r) => {
      const oldLower = r.oldSpk.toLowerCase();
      if (!oldLower) return;
      if (!selectedOldSet.has(oldLower)) {
        const list = targetOwner.get(oldLower) || [];
        list.push(r.oldSpk);
        targetOwner.set(oldLower, list);
      }
    });

    // Reserve proposed target SPKs from selected rows
    rows.forEach((r) => {
      if (!r.selected || r.status === 'already_canonical' || r.status === 'empty') return;
      const newLower = r.newSpk.trim().toLowerCase();
      if (!newLower) return;
      const list = targetOwner.get(newLower) || [];
      list.push(r.oldSpk);
      targetOwner.set(newLower, list);
    });

    const badOldSpks = new Set<string>();
    rows.forEach((r) => {
      if (!r.selected || r.status === 'already_canonical' || r.status === 'empty') return;
      const trimmed = r.newSpk.trim();
      if (!trimmed) {
        badOldSpks.add(r.oldSpk);
        return;
      }
      const owners = targetOwner.get(trimmed.toLowerCase()) || [];
      if (owners.length > 1) {
        badOldSpks.add(r.oldSpk);
      }
    });

    return badOldSpks;
  }, [rows]);

  const stats = useMemo(() => {
    const total = rows.length;
    const canonical = rows.filter((r) => r.status === 'already_canonical').length;
    const needsMigration = rows.filter((r) => r.status === 'ready' || r.status === 'adjusted').length;
    const adjusted = rows.filter((r) => r.status === 'adjusted').length;
    const selectedRows = rows.filter(
      (r) => r.selected && (r.status === 'ready' || r.status === 'adjusted') && r.newSpk.trim() && r.newSpk.trim() !== r.oldSpk
    );
    const renameMap = buildSpkRenameMap(
      selectedRows.map((r) => ({ oldSpk: r.oldSpk, newSpk: r.newSpk.trim() }))
    );
    const refCounts = countSpkReferences(renameMap, sources);
    return {
      total,
      canonical,
      needsMigration,
      adjusted,
      selectedCount: selectedRows.length,
      selectedRows,
      refCounts
    };
  }, [rows, sources]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterMode === 'needs_migration' && r.status === 'already_canonical') return false;
      if (filterMode === 'already_canonical' && r.status !== 'already_canonical') return false;
      if (!q) return true;
      return (
        r.oldSpk.toLowerCase().includes(q) ||
        r.newSpk.toLowerCase().includes(q) ||
        r.projectName.toLowerCase().includes(q) ||
        r.customer.toLowerCase().includes(q) ||
        r.bulan.toLowerCase().includes(q)
      );
    });
  }, [rows, filterMode, searchQuery]);

  if (!isOpen) return null;

  const toggleRow = (oldSpk: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.oldSpk === oldSpk && (r.status === 'ready' || r.status === 'adjusted')
          ? { ...r, selected: !r.selected }
          : r
      )
    );
  };

  const toggleSelectAllFiltered = (checked: boolean) => {
    const visibleOldSet = new Set(
      filteredRows
        .filter((r) => r.status === 'ready' || r.status === 'adjusted')
        .map((r) => r.oldSpk)
    );
    setRows((prev) =>
      prev.map((r) => (visibleOldSet.has(r.oldSpk) ? { ...r, selected: checked } : r))
    );
  };

  const handleEditTargetSpk = (oldSpk: string, value: string) => {
    setRows((prev) =>
      prev.map((r) => (r.oldSpk === oldSpk ? { ...r, newSpk: value } : r))
    );
  };

  const handleExecute = async () => {
    setErrorMessage(null);
    if (stats.selectedCount === 0) {
      setErrorMessage('Pilih minimal satu SPK yang ingin dikonversi.');
      return;
    }
    if (duplicateErrors.size > 0) {
      setErrorMessage(
        `Masih ada ${duplicateErrors.size} nomor SPK baru yang kosong atau bentrok. Perbaiki terlebih dahulu.`
      );
      return;
    }
    if (!confirmedUnderstand) {
      setErrorMessage('Centang konfirmasi terlebih dahulu sebelum menjalankan migrasi.');
      return;
    }

    setIsExecuting(true);
    try {
      const pairs = stats.selectedRows.map((r) => ({
        oldSpk: r.oldSpk,
        newSpk: r.newSpk.trim()
      }));
      const res = await onExecuteMigration(pairs);
      setResult(res);
      setConfirmedUnderstand(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menjalankan migrasi SPK.');
    } finally {
      setIsExecuting(false);
    }
  };

  const refChips = [
    { label: 'Standart Part', count: stats.refCounts.standartPart },
    { label: '4M+1E', count: stats.refCounts.analysis4m1e },
    { label: 'Delegasi', count: stats.refCounts.delegation },
    { label: 'FMEA', count: stats.refCounts.fmea },
    { label: '8D', count: stats.refCounts.eightD },
    { label: 'DFMA', count: stats.refCounts.dfma },
    { label: 'Fokus Harian', count: stats.refCounts.dailyFocus },
    { label: 'Meeting', count: stats.refCounts.meetingBrief },
    { label: 'Approval', count: stats.refCounts.approvals },
    { label: 'Team Chat', count: stats.refCounts.chatMessages },
    { label: 'Audit Log', count: stats.refCounts.auditLogs }
  ];

  const allFilteredEligible = filteredRows.filter(
    (r) => r.status === 'ready' || r.status === 'adjusted'
  );
  const allFilteredSelected =
    allFilteredEligible.length > 0 && allFilteredEligible.every((r) => r.selected);

  return (
    <div className="fixed inset-0 bg-slate-950/80 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-5 backdrop-blur-sm">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-6xl overflow-hidden flex flex-col max-h-[94dvh] border border-indigo-200/80">
        <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-violet-600 shrink-0" />

        {/* Header */}
        <div className="bg-gradient-to-r from-[#0a0f2c] via-[#172554] to-[#1e1b4b] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex justify-between items-center shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2 bg-gradient-to-br from-cyan-400 via-indigo-500 to-violet-600 rounded-xl text-white shadow-lg shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                {tr(
                  'Migrasi Format SPK Otomatis (Khusus Manager)',
                  'Automatic SPK Format Migration (Manager Only)',
                  'SPK番号フォーマット一括変換（マネージャー専用）'
                )}
              </h3>
              <p className="text-[11px] sm:text-xs text-cyan-200/85 truncate">
                {tr(
                  'Preview perubahan SPK lama ke format SPK-YYYY-MM-NNN beserta sinkronisasi referensi lintas modul',
                  'Preview legacy SPK conversion to SPK-YYYY-MM-NNN with cross-module reference sync',
                  '既存SPKを SPK-YYYY-MM-NNN 形式へ変換し、関連モジュールの参照も同期します'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isExecuting}
            onClick={onClose}
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {result ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-md">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h4 className="text-lg font-extrabold text-emerald-950">
                Migrasi Format SPK Selesai!
              </h4>
              <p className="text-xs sm:text-sm text-emerald-800 max-w-xl mx-auto">
                Sebanyak <strong>{result.migratedCount} SPK</strong> berhasil disalin ke format baru,
                {' '}<strong>{result.updatedRefsTotal} referensi lintas modul</strong> ikut diperbarui,
                dan perubahan telah dicatat di Audit Log.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2 text-[11px] font-bold">
                <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800">
                  Proyek + Alias QR: {result.migratedCount}
                </span>
                <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800">
                  Standart Part: {result.standartPartCount}
                </span>
                <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800">
                  Team Chat: {result.chatMessagesCount}
                </span>
                <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800">
                  Audit Log: {result.auditLogsCount}
                </span>
                <span className="px-3 py-1 rounded-full bg-white border border-emerald-200 text-emerald-800">
                  Approval: {result.approvalsCount}
                </span>
              </div>
              <div className="pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                >
                  Tutup & Lihat Tabel
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold text-slate-500">Total Proyek</p>
                  <p className="text-xl font-extrabold text-slate-900 tabular-nums">{stats.total}</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="text-[11px] font-semibold text-emerald-700">Sudah Format Baru</p>
                  <p className="text-xl font-extrabold text-emerald-900 tabular-nums">{stats.canonical}</p>
                </div>
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
                  <p className="text-[11px] font-semibold text-indigo-700">Perlu Konversi</p>
                  <p className="text-xl font-extrabold text-indigo-900 tabular-nums">
                    {stats.needsMigration}
                    {stats.adjusted > 0 && (
                      <span className="ml-1.5 text-[10px] font-bold text-amber-700">
                        ({stats.adjusted} geser bentrok)
                      </span>
                    )}
                  </p>
                </div>
                <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-3">
                  <p className="text-[11px] font-semibold text-cyan-800">Terpilih untuk Eksekusi</p>
                  <p className="text-xl font-extrabold text-cyan-950 tabular-nums">
                    {stats.selectedCount}
                    <span className="ml-1.5 text-[10px] font-bold text-cyan-700">
                      ({stats.refCounts.total} ref modul)
                    </span>
                  </p>
                </div>
              </div>

              {/* Honest Notice Banner */}
              <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-3.5 flex items-start gap-2.5 text-[11px] sm:text-xs text-amber-950">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">Catatan Penting Sebelum Migrasi:</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                    <li>
                      Proses berjalan aman <strong>(salin ke ID baru dulu, baru hapus ID lama)</strong>; seluruh checklist, catatan pending, checklist wajib, dan RCA keterlambatan otomatis ikut terbawa.
                    </li>
                    <li>
                      Referensi <strong>Standart Part, 4M+1E, Delegasi, FMEA, 8D, DFMA, Catatan Fokus Harian, Ringkasan Meeting, dan Approval</strong> ikut diperbarui otomatis.
                    </li>
                    <li>
                      <strong>Team Chat lama</strong> ikut diperbarui langsung (salin pesan baru dengan pengirim &amp; waktu asli lalu hapus dokumen lama), dan <strong>Audit Log historis</strong> diperbarui sambil menyimpan jejak nomor lama.
                    </li>
                    <li>
                      <strong>Alias QR/Barcode Lama:</strong> Nomor SPK lama disimpan otomatis di <code>legacySpks</code> sehingga stiker QR/Barcode cetak lama yang sudah terpasang tetap mengarah ke SPK baru.
                    </li>
                  </ul>
                </div>
              </div>

              {/* Cross-module Reference Badges */}
              {stats.selectedCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="text-slate-500 mr-1">Referensi ikut diperbarui:</span>
                  {refChips.map((chip) => (
                    <span
                      key={chip.label}
                      className={`px-2 py-0.5 rounded-md border tabular-nums ${
                        chip.count > 0
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                      }`}
                    >
                      {chip.label}: {chip.count}
                    </span>
                  ))}
                </div>
              )}

              {/* Controls Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-slate-500" />
                    <select
                      value={filterMode}
                      onChange={(e) => setFilterMode(e.target.value as any)}
                      className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    >
                      <option value="needs_migration">Perlu Konversi ({stats.needsMigration})</option>
                      <option value="already_canonical">Sudah Sesuai ({stats.canonical})</option>
                      <option value="all">Semua Proyek ({stats.total})</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-600">Tahun Default:</span>
                    <select
                      value={fallbackYear}
                      onChange={(e) => handleFallbackYearChange(Number(e.target.value))}
                      className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    >
                      {candidateYearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => rebuildPlan(fallbackYear)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reset Preview</span>
                  </button>
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari SPK lama, baru, atau project..."
                    className="w-full text-xs bg-white border border-slate-300 rounded-lg pl-8 pr-3 py-1.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="max-h-[40vh] overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-900 text-white text-[11px]">
                      <tr>
                        <th className="p-2.5 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={allFilteredSelected}
                            disabled={allFilteredEligible.length === 0 || isExecuting}
                            onChange={(e) => toggleSelectAllFiltered(e.target.checked)}
                            className="w-4 h-4 rounded accent-cyan-400 cursor-pointer"
                            title="Pilih semua baris yang tampil"
                          />
                        </th>
                        <th className="p-2.5 whitespace-nowrap">SPK Lama</th>
                        <th className="p-2.5 w-8 text-center"></th>
                        <th className="p-2.5 whitespace-nowrap min-w-[200px]">SPK Baru (Bisa Diedit)</th>
                        <th className="p-2.5 min-w-[180px]">Proyek / Customer</th>
                        <th className="p-2.5 whitespace-nowrap">Bulan</th>
                        <th className="p-2.5 whitespace-nowrap text-center">Ref Modul</th>
                        <th className="p-2.5 min-w-[200px]">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-slate-500">
                            {filterMode === 'needs_migration'
                              ? 'Semua SPK sudah menggunakan format SPK-YYYY-MM-NNN.'
                              : 'Tidak ada data yang cocok dengan filter/pencarian.'}
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row) => {
                          const isEligible = row.status === 'ready' || row.status === 'adjusted';
                          const hasError = duplicateErrors.has(row.oldSpk);
                          const isCanonicalEdited = !row.newSpk.trim() || isCanonicalSpk(row.newSpk.trim());
                          return (
                            <tr
                              key={row.oldSpk || `${row.projectName}-${row.customer}`}
                              className={
                                hasError
                                  ? 'bg-rose-50/70'
                                  : row.status === 'adjusted'
                                  ? 'bg-amber-50/50'
                                  : row.status === 'already_canonical'
                                  ? 'bg-emerald-50/30 text-slate-500'
                                  : row.selected
                                  ? 'bg-white hover:bg-indigo-50/30'
                                  : 'bg-slate-50/70 text-slate-500'
                              }
                            >
                              <td className="p-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={row.selected}
                                  disabled={!isEligible || isExecuting}
                                  onChange={() => toggleRow(row.oldSpk)}
                                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer disabled:opacity-40"
                                />
                              </td>
                              <td className="p-2.5 font-mono font-bold text-slate-800 break-words [overflow-wrap:anywhere] max-w-[190px] leading-snug">
                                {row.oldSpk || '-'}
                              </td>
                              <td className="p-2.5 text-center text-slate-400">
                                {isEligible && <ArrowRight className="w-3.5 h-3.5 mx-auto text-indigo-500" />}
                              </td>
                              <td className="p-2.5">
                                {isEligible ? (
                                  <div className="space-y-0.5">
                                    <input
                                      type="text"
                                      value={row.newSpk}
                                      disabled={isExecuting}
                                      onChange={(e) => handleEditTargetSpk(row.oldSpk, e.target.value)}
                                      className={`w-full font-mono text-xs px-2 py-1 rounded-lg border focus:outline-none focus:ring-2 ${
                                        hasError
                                          ? 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-500'
                                          : !isCanonicalEdited
                                          ? 'border-amber-400 bg-amber-50 text-amber-950 focus:ring-amber-500'
                                          : 'border-slate-300 bg-white text-indigo-900 font-bold focus:ring-indigo-500'
                                      }`}
                                    />
                                    {hasError && (
                                      <p className="text-[10px] font-bold text-rose-700">
                                        Bentrok / kosong — ubah nomor ini
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="font-mono text-emerald-700 font-semibold">
                                    {row.newSpk || '-'}
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5">
                                <p className="font-semibold text-slate-800 truncate max-w-[230px]" title={row.projectName}>
                                  {row.projectName}
                                </p>
                                <p className="text-[10px] text-slate-500 truncate max-w-[230px]" title={row.customer}>
                                  {row.customer}
                                </p>
                              </td>
                              <td className="p-2.5 whitespace-nowrap font-medium text-slate-700">
                                {row.bulan}
                              </td>
                              <td className="p-2.5 text-center tabular-nums">
                                {row.refCount > 0 ? (
                                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                                    {row.refCount}
                                  </span>
                                ) : (
                                  <span className="text-slate-300">0</span>
                                )}
                              </td>
                              <td className="p-2.5 text-[11px] text-slate-600">
                                {row.status === 'adjusted' && (
                                  <span className="inline-flex items-center gap-1 font-bold text-amber-700 mr-1">
                                    <AlertTriangle className="w-3 h-3" />
                                  </span>
                                )}
                                {row.reason}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {errorMessage && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Confirmation Checkbox */}
              {stats.selectedCount > 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={confirmedUnderstand}
                    disabled={isExecuting}
                    onChange={(e) => setConfirmedUnderstand(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded accent-indigo-600"
                  />
                  <span className="text-xs text-slate-700 leading-relaxed">
                    Saya sudah memeriksa preview di atas dan menyetujui perubahan permanen{' '}
                    <strong>{stats.selectedCount} SPK</strong> beserta seluruh referensi lintas modul,{' '}
                    <strong>Team Chat ({stats.refCounts.chatMessages})</strong>,{' '}
                    <strong>Audit Log ({stats.refCounts.auditLogs})</strong>, dan penyimpanan alias QR/Barcode lama.
                  </span>
                </label>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!result && (
          <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
            <p className="text-[11px] text-slate-500">
              {duplicateErrors.size > 0 ? (
                <span className="text-rose-700 font-bold">
                  Perbaiki {duplicateErrors.size} konflik nomor sebelum eksekusi.
                </span>
              ) : (
                <span>
                  {stats.selectedCount} SPK siap dimigrasi • Mode aman (copy lalu hapus lama)
                </span>
              )}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isExecuting}
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-700 transition disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  isExecuting ||
                  stats.selectedCount === 0 ||
                  duplicateErrors.size > 0 ||
                  !confirmedUnderstand
                }
                onClick={handleExecute}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-bold shadow-md transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExecuting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memigrasi {stats.selectedCount} SPK...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Jalankan Migrasi ({stats.selectedCount} SPK)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
