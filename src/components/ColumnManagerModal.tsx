import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Calendar,
  Columns3,
  Eye,
  EyeOff,
  Hash,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Type,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  MonitoringColumnConfig,
  MonitoringColumnGroup,
  MonitoringColumnInputType,
} from '../types/engineering';
import {
  cloneDefaultMonitoringColumns,
  createCustomMonitoringColumn,
  insertColumnAtDefaultPosition,
} from '../utils/monitoringColumns';

interface ColumnManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: MonitoringColumnConfig[];
  onSaveColumns: (
    nextColumns: MonitoringColumnConfig[],
    options?: { applyNewChecklistKeysToExisting?: string[] }
  ) => void;
}

const INPUT_TYPE_OPTIONS: Array<{
  value: Exclude<MonitoringColumnInputType, 'system'>;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    value: 'checklist_date',
    label: 'Checklist + Tanggal',
    hint: 'Checkbox & tanggal (masuk Progress)',
    icon: CheckSquare,
  },
  {
    value: 'text',
    label: 'Teks Singkat',
    hint: 'Catatan, PIC tambahan, dll.',
    icon: Type,
  },
  {
    value: 'date',
    label: 'Tanggal Saja',
    hint: 'Milestone tanggal tanpa checkbox',
    icon: Calendar,
  },
  {
    value: 'number',
    label: 'Angka',
    hint: 'Kuantitas, durasi jam, atau skor',
    icon: Hash,
  },
];

function getColumnTypeDescription(col: MonitoringColumnConfig): string {
  const typeLabel =
    col.inputType === 'checklist_date'
      ? 'Checklist + Tanggal'
      : col.inputType === 'text'
      ? 'Teks Singkat'
      : col.inputType === 'date'
      ? 'Tanggal'
      : col.inputType === 'number'
      ? 'Angka'
      : 'Data Proyek';

  const originLabel = col.locked
    ? 'Terkunci Sistem'
    : col.isCustom
    ? 'Kustom Manager'
    : col.frozenWidthPx
    ? 'Inti (Beku di Kiri)'
    : col.group === 'checklist'
    ? 'Tahapan Bawaan'
    : 'Inti';

  return `${typeLabel} · ${originLabel}`;
}

export const ColumnManagerModal: React.FC<ColumnManagerModalProps> = ({
  isOpen,
  onClose,
  columns,
  onSaveColumns,
}) => {
  const [draftColumns, setDraftColumns] = useState<MonitoringColumnConfig[]>([]);
  const [newlyAddedChecklistKeys, setNewlyAddedChecklistKeys] = useState<string[]>([]);

  // New column form state
  const [newLabel, setNewLabel] = useState('');
  const [newInputType, setNewInputType] = useState<Exclude<MonitoringColumnInputType, 'system'>>('checklist_date');
  const [newGroup, setNewGroup] = useState<MonitoringColumnGroup>('checklist');
  const [applyToExistingProjects, setApplyToExistingProjects] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // List filter & confirmation states
  const [groupFilter, setGroupFilter] = useState<'all' | 'core' | 'checklist'>('all');
  const [colSearch, setColSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraftColumns(columns.map((c) => ({ ...c })));
    setNewlyAddedChecklistKeys([]);
    setNewLabel('');
    setNewInputType('checklist_date');
    setNewGroup('checklist');
    setApplyToExistingProjects(true);
    setFormError(null);
    setGroupFilter('all');
    setColSearch('');
    setConfirmDeleteId(null);
    setConfirmReset(false);
  }, [isOpen, columns]);

  const counts = useMemo(() => {
    const visible = draftColumns.filter((c) => c.visible).length;
    const hidden = draftColumns.length - visible;
    const custom = draftColumns.filter((c) => c.isCustom).length;
    return { total: draftColumns.length, visible, hidden, custom };
  }, [draftColumns]);

  const filteredDraft = useMemo(() => {
    const q = colSearch.trim().toLowerCase();
    return draftColumns.filter((c) => {
      if (groupFilter === 'core' && c.group !== 'core') return false;
      if (groupFilter === 'checklist' && c.group !== 'checklist' && !c.isCustom) return false;
      if (q && !c.label.toLowerCase().includes(q) && !c.key.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [draftColumns, groupFilter, colSearch]);

  if (!isOpen) return null;

  const handleSelectInputType = (t: Exclude<MonitoringColumnInputType, 'system'>) => {
    setNewInputType(t);
    setNewGroup(t === 'checklist_date' ? 'checklist' : 'core');
    setFormError(null);
  };

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const { column, error } = createCustomMonitoringColumn({
      label: newLabel,
      inputType: newInputType,
      group: newGroup,
      existingColumns: draftColumns,
    });

    if (error || !column) {
      setFormError(error || 'Gagal menambahkan kolom baru.');
      return;
    }

    setDraftColumns((prev) => insertColumnAtDefaultPosition(prev, column));
    if (column.inputType === 'checklist_date' && applyToExistingProjects) {
      setNewlyAddedChecklistKeys((prev) => [...prev, column.key]);
    }
    setNewLabel('');
    setConfirmReset(false);
  };

  const handleToggleVisible = (colId: string) => {
    setDraftColumns((prev) =>
      prev.map((c) => {
        if (c.id !== colId || c.locked) return c;
        return { ...c, visible: !c.visible };
      })
    );
  };

  const handleDeleteColumn = (col: MonitoringColumnConfig) => {
    if (col.locked || (!col.isCustom && col.group !== 'checklist')) return;
    setDraftColumns((prev) => prev.filter((c) => c.id !== col.id));
    setNewlyAddedChecklistKeys((prev) => prev.filter((k) => k !== col.key));
    setConfirmDeleteId(null);
  };

  const handleMoveColumn = (colId: string, direction: 'up' | 'down') => {
    setDraftColumns((prev) => {
      const idx = prev.findIndex((c) => c.id === colId);
      if (idx === -1) return prev;
      if (prev[idx].key === '__action__') return prev;

      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      // Keep Action column pinned at the end
      if (prev[targetIdx].key === '__action__') return prev;

      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleResetDefault = () => {
    setDraftColumns(cloneDefaultMonitoringColumns());
    setNewlyAddedChecklistKeys([]);
    setConfirmReset(false);
    setConfirmDeleteId(null);
    setFormError(null);
  };

  const handleApplyAndClose = () => {
    onSaveColumns(draftColumns, {
      applyNewChecklistKeysToExisting: newlyAddedChecklistKeys,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/80 z-[165] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92dvh] border border-slate-200 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="theme-header-bg text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-white/15 border border-white/20 shrink-0">
              <Columns3 className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">
                Kelola Kolom Tabel Monitoring Drawing
              </h3>
              <p className="text-[11px] text-indigo-100 truncate">
                Tambah kolom baru (mis. APPROVAL KASTAMER), atur urutan, sembunyikan, atau hapus kolom
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal kelola kolom"
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5">
          {/* Add New Column Form */}
          <form
            onSubmit={handleAddColumn}
            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-slate-900">
                Tambah Kolom Baru
              </h4>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {counts.visible} tampil · {counts.hidden} tersembunyi · {counts.custom} kustom
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nama Kolom
                </label>
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => {
                    setNewLabel(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Contoh: APPROVAL KASTAMER, No. Revisi, PIC Quality..."
                  maxLength={48}
                  className="w-full text-base sm:text-xs bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:ring-2 focus:ring-indigo-500 focus:outline-none font-medium text-slate-900"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Posisi Kelompok
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setNewGroup('checklist')}
                    className={`min-h-[36px] px-2 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                      newGroup === 'checklist'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Checklist
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewGroup('core')}
                    className={`min-h-[36px] px-2 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                      newGroup === 'core'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Info Proyek
                  </button>
                </div>
              </div>
            </div>

            {/* Input Type Selection */}
            <div>
              <span className="block text-[11px] font-bold text-slate-700 mb-1.5">
                Tipe Isian Kolom
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {INPUT_TYPE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = newInputType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectInputType(opt.value)}
                      className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2 ${
                        active
                          ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          active ? 'text-indigo-600' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <span className="block text-[11px] font-extrabold truncate">
                          {opt.label}
                        </span>
                        <span className="block text-[10px] text-slate-500 leading-tight mt-0.5">
                          {opt.hint}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {newInputType === 'checklist_date' ? (
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyToExistingProjects}
                    onChange={(e) => setApplyToExistingProjects(e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Langsung wajibkan pada proyek SPK yang sudah ada</span>
                </label>
              ) : (
                <span className="text-[11px] text-slate-500">
                  Nilai dapat diisi langsung di tabel atau lewat form Tambah/Edit Data.
                </span>
              )}

              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-xl theme-btn-primary text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ml-auto"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Kolom</span>
              </button>
            </div>

            {formError && (
              <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </form>

          {/* Existing Columns List */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setGroupFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                    groupFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({draftColumns.length})
                </button>
                <button
                  type="button"
                  onClick={() => setGroupFilter('core')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                    groupFilter === 'core'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Data Proyek
                </button>
                <button
                  type="button"
                  onClick={() => setGroupFilter('checklist')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                    groupFilter === 'checklist'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Checklist & Kustom
                </button>
              </div>

              <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={colSearch}
                  onChange={(e) => setColSearch(e.target.value)}
                  placeholder="Cari nama kolom..."
                  className="w-full text-base sm:text-xs bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden bg-white">
              {filteredDraft.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Tidak ada kolom yang cocok dengan pencarian Anda.
                </div>
              ) : (
                filteredDraft.map((col) => {
                  const realIndex = draftColumns.findIndex((c) => c.id === col.id);
                  const canMoveUp = !col.locked && col.key !== '__action__' && realIndex > 0;
                  const canMoveDown =
                    !col.locked &&
                    col.key !== '__action__' &&
                    realIndex < draftColumns.length - 1 &&
                    draftColumns[realIndex + 1]?.key !== '__action__';
                  const canDelete = !col.locked && (Boolean(col.isCustom) || col.group === 'checklist');
                  const isDeletingConfirm = confirmDeleteId === col.id;

                  return (
                    <div
                      key={col.id}
                      className={`px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 transition ${
                        !col.visible ? 'bg-slate-50/90 opacity-70' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-6 text-center text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                          {realIndex + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-xs font-bold truncate ${
                                col.visible ? 'text-slate-900' : 'text-slate-500 line-through'
                              }`}
                            >
                              {col.label}
                            </span>
                            {col.locked && (
                              <Lock
                                className="w-3 h-3 text-slate-400 shrink-0"
                                aria-label="Kolom terkunci sistem"
                              />
                            )}
                          </div>
                          <span className="block text-[10px] text-slate-500 truncate">
                            {getColumnTypeDescription(col)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                        {isDeletingConfirm ? (
                          <div className="flex items-center gap-1 bg-rose-50 border border-rose-200 px-2 py-1 rounded-xl">
                            <span className="text-[10px] font-bold text-rose-800 mr-1">
                              Hapus kolom?
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteColumn(col)}
                              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold whitespace-nowrap"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[30px] px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] font-semibold"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleMoveColumn(col.id, 'up')}
                              disabled={!canMoveUp}
                              title="Geser kolom ke kiri / atas"
                              className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveColumn(col.id, 'down')}
                              disabled={!canMoveDown}
                              title="Geser kolom ke kanan / bawah"
                              className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>

                            {col.locked ? (
                              <span className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 text-slate-500 text-[10px] font-bold inline-flex items-center gap-1 select-none whitespace-nowrap">
                                <Lock className="w-3 h-3" />
                                <span>Wajib</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleVisible(col.id)}
                                title={
                                  col.visible
                                    ? 'Sembunyikan kolom dari tabel'
                                    : 'Tampilkan kembali kolom di tabel'
                                }
                                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition ${
                                  col.visible
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {col.visible ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Tampil</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>Sembunyi</span>
                                  </>
                                )}
                              </button>
                            )}

                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(col.id)}
                                title={`Hapus kolom "${col.label}"`}
                                className="min-w-[34px] min-h-[34px] rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white flex items-center justify-center transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div>
            {confirmReset ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-amber-800">
                  Kembalikan 31 kolom awal?
                </span>
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                >
                  Ya, Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Default</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold transition"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApplyAndClose}
              className="min-h-[40px] px-5 py-2 rounded-xl theme-btn-primary text-xs font-bold inline-flex items-center gap-1.5 shadow transition"
            >
              <Check className="w-4 h-4" />
              <span>Simpan & Terapkan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
