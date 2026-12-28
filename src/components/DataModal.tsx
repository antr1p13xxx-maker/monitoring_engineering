import React, { useState, useEffect, useMemo } from 'react';
import { ChecklistKey, DelayFishboneCategory, EngineeringProject, MonitoringColumnConfig, ProjectPendingNote, RoleViewPermissions, UserRole } from '../types/engineering';
import { ALL_PERMISSIONS_ENABLED } from '../utils/roleAccess';
import { CHECKLIST_KEYS, CHECKLIST_PRESETS, MONTH_FULL_NAMES, MONTH_NAMES, getProjectRequiredChecklists, getCurrentIndonesianMonthName, getLocalIsoDateString } from '../data/initialData';
import { getActiveChecklistKeys, getCustomFormColumns } from '../utils/monitoringColumns';
import { FISHBONE_BRANCHES, getDelayedProjectInfo } from '../utils/delayAnalysis';
import {
  createPendingNote,
  formatPendingNoteTimestamp,
  getPendingNoteCategories,
  normalizePendingNotes
} from '../utils/pendingNotes';
import { useI18n } from '../utils/i18n';
import {
  generateNextSequentialSpk,
  getMonthNumberFromIndonesianName,
  resolveProjectYearAndMonth
} from '../utils/spkFormat';
import { isProjectScheduleEnabled } from '../utils/spkSchedule';
import { PenSquare, Plus, X, Save, ListChecks, Check, Lock, AlertCircle, CopyPlus, ClipboardList, Trash2, RotateCw, CalendarRange } from 'lucide-react';

interface DataModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Partial<EngineeringProject>, isEdit: boolean) => void;
  initialData?: EngineeringProject | null;
  existingProjects?: EngineeringProject[];
  onSwitchToEdit?: (project: EngineeringProject) => void;
  userRole?: UserRole;
  columns?: MonitoringColumnConfig[];
  rolePermissions?: RoleViewPermissions;
}

const INDONESIAN_MONTHS = MONTH_NAMES.map((abbr) => MONTH_FULL_NAMES[abbr]);

const getMonthNameFromDate = (dateStr?: string): string | null => {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const idx = Number(match[2]) - 1;
  return INDONESIAN_MONTHS[idx] || null;
};

export const DataModal: React.FC<DataModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  existingProjects = [],
  onSwitchToEdit,
  userRole = 'Viewer',
  columns,
  rolePermissions = ALL_PERMISSIONS_ENABLED
}) => {
  const { tr, tx, formatMonth, formatStatus } = useI18n();
  const isManager = userRole === 'Manager';
  const isSupervisor = userRole === 'Supervisor';
  const canConfigureChecklist = isManager || isSupervisor;
  const activeChecklistKeys = useMemo(() => getActiveChecklistKeys(columns), [columns]);
  const customFormColumns = useMemo(() => getCustomFormColumns(columns), [columns]);
  const noteCategories = useMemo(() => getPendingNoteCategories(activeChecklistKeys), [activeChecklistKeys]);
  const [bulanTouched, setBulanTouched] = useState(false);
  const [spkTouched, setSpkTouched] = useState(false);
  const [newNoteCategory, setNewNoteCategory] = useState<string>('list material');
  const [newNoteText, setNewNoteText] = useState<string>('');
  const [formData, setFormData] = useState<Partial<EngineeringProject>>({
    Bulan: getCurrentIndonesianMonthName(),
    SPK: '',
    'Nomor PO': '',
    Customer: '',
    Status: 'In Progress',
    'Delivery Time': '',
    'Nama Project': '',
    PIC: '',
    'Qty Drawing': 1,
    'Permintaan Drawing/Design': '',
    'Target Design': '',
    'Tanggal Penyelesaian': '',
    keterangan: '',
    delayCategory: undefined,
    requiredChecklists: [...CHECKLIST_KEYS],
    scheduleEnabled: false,
    pendingNotes: []
  });

  useEffect(() => {
    setBulanTouched(false);
    setSpkTouched(false);
    setNewNoteCategory('list material');
    setNewNoteText('');
    if (initialData) {
      setFormData({
        ...initialData,
        requiredChecklists: getProjectRequiredChecklists(initialData, activeChecklistKeys),
        scheduleEnabled: isProjectScheduleEnabled(initialData),
        pendingNotes: normalizePendingNotes(initialData.pendingNotes)
      });
    } else {
      const now = new Date();
      const today = getLocalIsoDateString(now);
      const currentMonthName = getCurrentIndonesianMonthName(now);
      const currentYear = now.getFullYear();
      const currentMonthNum = now.getMonth() + 1;
      const autoSpk = generateNextSequentialSpk(existingProjects, currentYear, currentMonthNum);
      setFormData({
        Bulan: currentMonthName,
        SPK: autoSpk,
        'Nomor PO': `PO/${currentYear}/${String(Math.floor(Math.random() * 900) + 100)}`,
        Customer: '',
        Status: 'In Progress',
        'Delivery Time': today,
        'Nama Project': '',
        PIC: '',
        'Qty Drawing': 1,
        'Permintaan Drawing/Design': today,
        'Target Design': today,
        'Tanggal Penyelesaian': '',
        'File CAD Drive': '',
        keterangan: '',
        delayCategory: undefined,
        requiredChecklists: [...activeChecklistKeys],
        scheduleEnabled: false,
        pendingNotes: []
      });
    }
  }, [initialData, isOpen, activeChecklistKeys]);

  const trimmedInputSpk = String(formData.SPK || '').trim();

  const existingSpkMatch = useMemo(() => {
    if (initialData || !trimmedInputSpk) return null;
    const normalized = trimmedInputSpk.toLowerCase();
    return (
      existingProjects.find(
        (p) => String(p.SPK || '').trim().toLowerCase() === normalized
      ) || null
    );
  }, [initialData, trimmedInputSpk, existingProjects]);

  const suggestedSubSpk = useMemo(() => {
    if (!existingSpkMatch) return '';
    const base = existingSpkMatch.SPK.trim();
    for (let i = 1; i <= 50; i++) {
      const candidate = `${base}-R${i}`;
      const taken = existingProjects.some(
        (p) => String(p.SPK || '').trim().toLowerCase() === candidate.toLowerCase()
      );
      if (!taken) return candidate;
    }
    return `${base}-${Date.now().toString().slice(-3)}`;
  }, [existingSpkMatch, existingProjects]);

  const currentPendingNotes: ProjectPendingNote[] = useMemo(
    () => normalizePendingNotes(formData.pendingNotes),
    [formData.pendingNotes]
  );

  if (!isOpen) return null;

  const activeRequiredChecklists: ChecklistKey[] = Array.isArray(formData.requiredChecklists)
    ? formData.requiredChecklists.filter((k) => activeChecklistKeys.includes(k))
    : [...activeChecklistKeys];

  const toggleRequiredChecklist = (key: ChecklistKey) => {
    if (!canConfigureChecklist) return;
    setFormData((prev) => {
      const current = Array.isArray(prev.requiredChecklists)
        ? prev.requiredChecklists
        : [...activeChecklistKeys];
      const exists = current.includes(key);
      const next = exists
        ? current.filter((k) => k !== key)
        : activeChecklistKeys.filter((k) => k === key || current.includes(k));
      return {
        ...prev,
        requiredChecklists: next
      };
    });
  };

  const applyChecklistPreset = (keys: ChecklistKey[]) => {
    if (!canConfigureChecklist) return;
    const validSet = new Set(activeChecklistKeys);
    setFormData((prev) => ({
      ...prev,
      requiredChecklists: keys.filter((k) => validSet.has(k))
    }));
  };

  const openPendingCount = currentPendingNotes.filter((n) => n.status === 'open').length;
  const resolvedPendingCount = currentPendingNotes.filter((n) => n.status === 'resolved').length;

  const handleAddPendingNote = () => {
    const trimmed = newNoteText.trim();
    if (!trimmed) return;
    const entry = createPendingNote({
      category: newNoteCategory,
      note: trimmed,
      createdBy: userRole
    });
    setFormData((prev) => ({
      ...prev,
      pendingNotes: [entry, ...normalizePendingNotes(prev.pendingNotes)]
    }));
    setNewNoteText('');
  };

  const handleTogglePendingNoteStatus = (noteId: string) => {
    const nowIso = new Date().toISOString();
    setFormData((prev) => ({
      ...prev,
      pendingNotes: normalizePendingNotes(prev.pendingNotes).map((n) => {
        if (n.id !== noteId) return n;
        if (n.status === 'open') {
          return {
            ...n,
            status: 'resolved',
            resolvedAt: nowIso,
            resolvedBy: userRole
          };
        }
        return {
          id: n.id,
          category: n.category,
          note: n.note,
          status: 'open',
          createdAt: n.createdAt,
          ...(n.createdBy ? { createdBy: n.createdBy } : {})
        };
      })
    }));
  };

  const handleDeletePendingNote = (noteId: string) => {
    setFormData((prev) => ({
      ...prev,
      pendingNotes: normalizePendingNotes(prev.pendingNotes).filter((n) => n.id !== noteId)
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let finalPendingNotes = normalizePendingNotes(formData.pendingNotes);
    const pendingDraft = newNoteText.trim();
    if (pendingDraft) {
      finalPendingNotes = [
        createPendingNote({
          category: newNoteCategory,
          note: pendingDraft,
          createdBy: userRole
        }),
        ...finalPendingNotes
      ];
    }
    onSave(
      {
        ...formData,
        SPK: trimmedInputSpk,
        delayCategory: formData.delayCategory || undefined,
        requiredChecklists: activeRequiredChecklists,
        pendingNotes: finalPendingNotes
      },
      !!initialData
    );
  };

  const computeAutoSpkForDraft = (draft: Partial<EngineeringProject>): string => {
    const resolved = resolveProjectYearAndMonth(
      { ...draft, SPK: '' },
      new Date().getFullYear()
    );
    const explicitMonth = getMonthNumberFromIndonesianName(draft.Bulan);
    return generateNextSequentialSpk(
      existingProjects,
      resolved.year,
      explicitMonth || resolved.month
    );
  };

  const handleRegenerateAutoSpk = () => {
    setSpkTouched(false);
    setFormData((prev) => ({
      ...prev,
      SPK: computeAutoSpkForDraft(prev)
    }));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (name === 'Bulan') {
      setBulanTouched(true);
    }
    if (name === 'SPK') {
      setSpkTouched(true);
    }
    setFormData((prev) => {
      const next = {
        ...prev,
        [name]: type === 'number' ? Number(value) : value
      };
      if (
        !initialData &&
        !bulanTouched &&
        (name === 'Target Design' || name === 'Permintaan Drawing/Design' || name === 'Delivery Time')
      ) {
        const inferredMonth = getMonthNameFromDate(value);
        if (inferredMonth) {
          next.Bulan = inferredMonth;
        }
      }
      if (
        !initialData &&
        !spkTouched &&
        (name === 'Bulan' ||
          name === 'Permintaan Drawing/Design' ||
          name === 'Target Design' ||
          name === 'Delivery Time')
      ) {
        next.SPK = computeAutoSpkForDraft(next);
      }
      return next;
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 z-[140] flex items-end sm:items-center justify-center p-0 sm:p-6 backdrop-blur-sm">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92dvh] border border-indigo-200/70">
        <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 shrink-0" />
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0a0f2c] via-[#172554] to-[#1e1b4b] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex justify-between items-center shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2 sm:p-2.5 bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-600 rounded-xl text-white shadow-lg shadow-cyan-500/25 shrink-0">
              {initialData ? <PenSquare className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                {initialData
                  ? tr('Edit Data Proyek Engineering', 'Edit Engineering Project Data', '設計案件データを編集')
                  : tr('Tambah Data Engineering Baru', 'Add New Engineering Project', '新規設計案件を追加')}
              </h3>
              <p className="text-[11px] sm:text-xs text-cyan-200/80 truncate">
                {tr(
                  'Lengkapi rincian SPK, target desain, dan spesifikasi gambar manufaktur',
                  'Complete SPK details, design targets, and manufacturing drawing specs',
                  'SPK詳細、設計目標日、製造図面仕様を入力してください'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1 pb-safe">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Bulan', 'Month', '月')} *</label>
              <select
                name="Bulan"
                value={formData.Bulan || getCurrentIndonesianMonthName()}
                onChange={handleChange}
                required
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                {INDONESIAN_MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {formatMonth(m)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  {tr('Nomor SPK', 'SPK Number', 'SPK番号')} *
                </label>
                {!initialData && (
                  <button
                    type="button"
                    onClick={handleRegenerateAutoSpk}
                    title={tr(
                      'Buat ulang nomor urut otomatis (SPK-YYYY-MM-NNN) sesuai bulan & tahun proyek',
                      'Regenerate sequential SPK (SPK-YYYY-MM-NNN) based on project month & year',
                      '案件の年月に合わせて自動連番(SPK-YYYY-MM-NNN)を再生成'
                    )}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-bold transition"
                  >
                    <RotateCw className="w-2.5 h-2.5" />
                    <span>{tr('Auto Urut', 'Auto Seq', '自動連番')}</span>
                  </button>
                )}
              </div>
              <input
                type="text"
                name="SPK"
                value={formData.SPK || ''}
                onChange={handleChange}
                required
                placeholder={tr('Cth: SPK-2027-01-001', 'e.g. SPK-2027-01-001', '例: SPK-2027-01-001')}
                className={`w-full text-base sm:text-xs bg-slate-50 border rounded-xl p-2.5 focus:ring-2 focus:outline-none font-mono ${
                  existingSpkMatch
                    ? 'border-amber-400 focus:ring-amber-500'
                    : 'border-slate-300 focus:ring-blue-500'
                }`}
              />
              {!initialData && (
                <p className="mt-1 text-[10px] text-slate-500">
                  {spkTouched
                    ? tr(
                        'Mode edit manual aktif — klik "Auto Urut" untuk mengikuti urutan otomatis.',
                        'Manual edit mode — click "Auto Seq" to revert to sequential format.',
                        '手動編集モード — 「自動連番」を押すと連番に戻ります。'
                      )
                    : tr(
                        'Otomatis berurutan (SPK-YYYY-MM-NNN) & tetap bisa diedit manual.',
                        'Auto-sequential (SPK-YYYY-MM-NNN) and still manually editable.',
                        '自動連番(SPK-YYYY-MM-NNN)・手動編集も可能です。'
                      )}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Nomor PO', 'PO Number', '注文番号(PO)')} *</label>
              <input
                type="text"
                name="Nomor PO"
                value={formData['Nomor PO'] || ''}
                onChange={handleChange}
                required
                placeholder={tr('Cth: PO/2026/088', 'e.g. PO/2026/088', '例: PO/2026/088')}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
              />
            </div>

            {existingSpkMatch && (
              <div className="md:col-span-3 rounded-xl border border-amber-300 bg-amber-50/90 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-[11px] text-amber-950 min-w-0">
                    <p className="font-bold">
                      {tr(
                        `SPK Lama "${existingSpkMatch.SPK}" sudah terdaftar (${existingSpkMatch['Nama Project']} · ${formatMonth(existingSpkMatch.Bulan)}).`,
                        `Existing SPK "${existingSpkMatch.SPK}" is already registered (${existingSpkMatch['Nama Project']} · ${formatMonth(existingSpkMatch.Bulan)}).`,
                        `既存SPK「${existingSpkMatch.SPK}」はすでに登録されています（${existingSpkMatch['Nama Project']} · ${formatMonth(existingSpkMatch.Bulan)}）。`
                      )}
                    </p>
                    <p className="text-amber-800">
                      {tr(
                        'Jika disimpan langsung, data SPK lama akan diperbarui tanpa menghapus checklist yang sudah ada. Atau pilih muat data / buat Sub-SPK baru.',
                        'Saving directly updates the existing SPK without deleting existing checklists. Or choose Load & Edit / create a new Sub-SPK.',
                        'そのまま保存すると既存のチェックリストを維持したまま更新されます。または既存データを読み込むか新規Sub-SPKを作成してください。'
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onSwitchToEdit && (
                    <button
                      type="button"
                      onClick={() => onSwitchToEdit(existingSpkMatch)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 transition"
                    >
                      <PenSquare className="w-3 h-3" />
                      <span>{tr('Muat & Edit SPK Ini', 'Load & Edit This SPK', 'このSPKを読み込んで編集')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        SPK: suggestedSubSpk
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold flex items-center gap-1 transition"
                  >
                    <CopyPlus className="w-3 h-3" />
                    <span>Sub-SPK ({suggestedSubSpk})</span>
                  </button>
                </div>
              </div>
            )}

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Customer / Klien', 'Customer / Client', '顧客・取引先')} *</label>
              <input
                type="text"
                name="Customer"
                value={formData.Customer || ''}
                onChange={handleChange}
                required
                placeholder={tr('Cth: PT. Astra International Tbk', 'e.g. PT. Astra International Tbk', '例: PT. Astra International Tbk')}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Status Proyek', 'Project Status', '案件ステータス')} *</label>
              <select
                name="Status"
                value={formData.Status || 'In Progress'}
                onChange={handleChange}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold text-slate-700"
              >
                <option value="In Progress">{formatStatus('In Progress')}</option>
                <option value="Selesai">{formatStatus('Selesai')}</option>
                <option value="Revisi">{formatStatus('Revisi')}</option>
                <option value="Batal">{formatStatus('Batal')}</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Nama Project', 'Project Name', '案件名')} *</label>
              <input
                type="text"
                name="Nama Project"
                value={formData['Nama Project'] || ''}
                onChange={handleChange}
                required
                placeholder={tr('Cth: Automated Welding Jig Machine Assembly', 'e.g. Automated Welding Jig Machine Assembly', '例: 自動溶接治具装置アセンブリ')}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('PIC (Drafter/Engineer)', 'PIC (Drafter/Engineer)', '担当者（設計・製図）')} *</label>
              <input
                type="text"
                name="PIC"
                value={formData.PIC || ''}
                onChange={handleChange}
                required
                placeholder={tr('Nama Engineer PIC', 'Engineer PIC Name', '担当者名')}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Qty Drawing', 'Drawing Qty', '図面枚数')} *</label>
              <input
                type="number"
                name="Qty Drawing"
                min={1}
                value={formData['Qty Drawing'] || 1}
                onChange={handleChange}
                required
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Delivery Time Proyek', 'Project Delivery Time', '案件納期')} *</label>
              <input
                type="date"
                name="Delivery Time"
                value={formData['Delivery Time'] || ''}
                onChange={handleChange}
                required
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Permintaan Drawing/Design', 'Drawing/Design Request Date', '図面・設計依頼日')}</label>
              <input
                type="date"
                name="Permintaan Drawing/Design"
                value={formData['Permintaan Drawing/Design'] || ''}
                onChange={handleChange}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Target Design', 'Design Target Date', '設計目標日')} *</label>
                <input
                  type="date"
                  name="Target Design"
                  value={formData['Target Design'] || ''}
                  onChange={handleChange}
                  required
                  className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{tr('Tanggal Penyelesaian', 'Completion Date', '完了日')}</label>
                <input
                  type="date"
                  name="Tanggal Penyelesaian"
                  value={formData['Tanggal Penyelesaian'] || ''}
                  onChange={handleChange}
                  className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {rolePermissions.cadDriveLink && (
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tr('Link File CAD / Drawing PDF (Google Drive / Cloud URL)', 'CAD / Drawing PDF File Link (Google Drive / Cloud URL)', 'CAD / 図面PDFリンク（Google Drive / クラウドURL）')}
                </label>
                <input
                  type="text"
                  name="File CAD Drive"
                  value={formData['File CAD Drive'] || ''}
                  onChange={handleChange}
                  placeholder={tr(
                    'https://drive.google.com/file/d/... atau upload file PDF/CAD langsung di tabel monitoring',
                    'https://drive.google.com/file/d/... or upload PDF/CAD directly from the monitoring table',
                    'https://drive.google.com/file/d/... または監視テーブルから直接アップロード'
                  )}
                  className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            )}

            {customFormColumns.length > 0 && (
              <div className="md:col-span-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <h4 className="text-xs font-extrabold text-slate-900">
                  {tr('Kolom Kustom Tambahan (Konfigurasi Manager)', 'Additional Custom Columns (Manager Config)', '追加カスタム列（マネージャー設定）')}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {customFormColumns.map((col) => {
                    const fieldValue = formData[col.key] ?? '';
                    return (
                      <div key={col.id}>
                        <label className="block text-xs font-bold text-slate-700 mb-1 truncate" title={col.label}>
                          {col.label}
                        </label>
                        <input
                          type={
                            col.inputType === 'date'
                              ? 'date'
                              : col.inputType === 'number'
                              ? 'number'
                              : 'text'
                          }
                          name={col.key}
                          value={String(fieldValue)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setFormData((prev) => ({
                              ...prev,
                              [col.key]: col.inputType === 'number' && raw !== '' ? Number(raw) : raw,
                            }));
                          }}
                          placeholder={
                            col.inputType === 'number'
                              ? '0'
                              : col.inputType === 'date'
                              ? ''
                              : tr(`Isi ${col.label}...`, `Enter ${col.label}...`, `${col.label}を入力...`)
                          }
                          className="w-full text-base sm:text-xs bg-white border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="md:col-span-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-indigo-600 shrink-0" />
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">
                      {tr('Item Checklist Wajib untuk Project Ini', 'Required Checklist Items for This Project', 'この案件の必須チェックリスト項目')}
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      {isManager
                        ? tr(
                            'Tentukan tahapan checklist yang wajib dikerjakan. Item yang tidak dipilih otomatis ditandai N/A.',
                            'Select required checklist stages. Unselected items are automatically marked N/A.',
                            '必須となるチェック工程を選択してください。未選択の項目は自動的に対象外(N/A)になります。'
                          )
                        : isSupervisor
                        ? 'Atur usulan tahapan checklist untuk project ini (memerlukan persetujuan Manager agar aktif).'
                        : 'Daftar tahapan checklist yang ditetapkan oleh Manager untuk project ini.'}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-extrabold tabular-nums">
                  {activeRequiredChecklists.length} / {activeChecklistKeys.length} {tr('Item Aktif', 'Active Items', '項目有効')}
                </span>
              </div>

              {isSupervisor && (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium">
                  <strong>Persetujuan Manager Diperlukan:</strong> Perubahan pada item checklist wajib oleh Supervisor akan diajukan terlebih dahulu ke Manager sebelum diterapkan.
                </div>
              )}

              {canConfigureChecklist ? (
                <>
                  {/* Quick Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CHECKLIST_PRESETS.map((preset) => {
                      const presetKeys =
                        preset.id === 'full'
                          ? activeChecklistKeys
                          : preset.keys.filter((k) => activeChecklistKeys.includes(k));
                      const isSame =
                        presetKeys.length === activeRequiredChecklists.length &&
                        presetKeys.every((k) => activeRequiredChecklists.includes(k));
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyChecklistPreset(presetKeys)}
                          title={preset.description}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                            isSame
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-indigo-50 hover:border-indigo-300'
                          }`}
                        >
                          {preset.id === 'full' ? tr(`Full ${activeChecklistKeys.length} Item`, `Full ${activeChecklistKeys.length} Items`, `全${activeChecklistKeys.length}項目`) : tx(preset.label)}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => applyChecklistPreset([])}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        activeRequiredChecklists.length === 0
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-500 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {tr('Tanpa Checklist', 'No Checklist', 'チェックなし')}
                    </button>
                  </div>

                  {/* Checklist Toggle Items */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                    {activeChecklistKeys.map((ck) => {
                      const active = activeRequiredChecklists.includes(ck);
                      return (
                        <button
                          key={ck}
                          type="button"
                          onClick={() => toggleRequiredChecklist(ck)}
                          className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-bold flex items-center justify-between gap-1.5 transition ${
                            active
                              ? 'bg-white border-emerald-400 text-slate-900 shadow-xs ring-1 ring-emerald-200'
                              : 'bg-slate-100/80 border-slate-200 text-slate-400 hover:bg-slate-100'
                          }`}
                        >
                          <span className="truncate">{ck}</span>
                          {active ? (
                            <span className="w-4 h-4 rounded bg-emerald-500 text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          ) : (
                            <span className="px-1 py-0.2 rounded bg-slate-200 text-slate-500 text-[9px] font-extrabold shrink-0">
                              N/A
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {activeChecklistKeys.map((ck) => {
                      const active = activeRequiredChecklists.includes(ck);
                      return (
                        <span
                          key={ck}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                            active
                              ? 'bg-white border-emerald-300 text-emerald-800'
                              : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                          }`}
                        >
                          {ck} {!active && '(N/A)'}
                        </span>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-500 flex items-center gap-1 font-medium">
                    <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>Hanya Manager atau Supervisor (dengan persetujuan Manager) yang dapat mengatur checklist wajib.</span>
                  </p>
                </div>
              )}
            </div>

            {(() => {
              const delayStatus = getDelayedProjectInfo(formData as EngineeringProject);
              const showDelayField =
                delayStatus.isDelayed ||
                formData.Status === 'Revisi' ||
                Boolean(formData.delayCategory);
              if (!showDelayField) return null;
              return (
                <div className="md:col-span-3 rounded-2xl border border-rose-200 bg-rose-50/50 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-extrabold text-rose-950">
                      {tr('Kategori Penyebab Keterlambatan / Revisi (Fishbone 6M + Environment)', 'Delay / Revision Root Cause Category (Fishbone 6M + Environment)', '遅延・修正原因カテゴリ（フィッシュボーン 6M＋環境）')}
                    </label>
                    {delayStatus.isDelayed && (
                      <span className="text-[11px] font-bold text-rose-700 tabular-nums">
                        {delayStatus.delayType === 'overdue' ? tr('Overdue', 'Overdue', '期限超過') : tr('Selesai Telat', 'Finished Late', '遅延完了')}{' '}
                        {tr(`${delayStatus.delayDays} hari`, `${delayStatus.delayDays} days`, `${delayStatus.delayDays}日`)}
                      </span>
                    )}
                  </div>
                  <select
                    name="delayCategory"
                    value={formData.delayCategory || ''}
                    onChange={(e) => {
                      const val = e.target.value as DelayFishboneCategory | '';
                      setFormData((prev) => ({
                        ...prev,
                        delayCategory: val || undefined
                      }));
                    }}
                    className="w-full text-base sm:text-xs bg-white border border-rose-200 rounded-xl p-2.5 focus:ring-2 focus:ring-rose-500 focus:outline-none font-semibold text-slate-800"
                  >
                    <option value="">{tr('Deteksi Otomatis dari Keterangan', 'Auto-Detect from Notes', '備考から自動判定')}</option>
                    {FISHBONE_BRANCHES.map((branch) => (
                      <option key={branch.key} value={branch.key}>
                        {tx(branch.title)} ({branch.sixMLabel})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-600">
                    {tr(
                      'Memudahkan pengelompokan otomatis pada grafik Fishbone & Pareto di tab Analisa Keterlambatan.',
                      'Simplifies automatic grouping in the Fishbone & Pareto charts on the Delay Analysis tab.',
                      '遅延分析タブの特性要因図およびパレート図での自動分類に利用されます。'
                    )}
                  </p>
                </div>
              );
            })()}

            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {tr('Keterangan / Catatan Tambahan', 'Notes / Additional Remarks', '備考・追加メモ')}
              </label>
              <textarea
                name="keterangan"
                rows={2}
                value={formData.keterangan || ''}
                onChange={handleChange}
                placeholder={tr(
                  'Catatan standar toleransi, feedback revisi, atau alasan keterlambatan...',
                  'Tolerance standard notes, revision feedback, or delay reason...',
                  '公差基準のメモ、修正フィードバック、遅延理由など...'
                )}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            {/* Opt-in Schedule SPK Toggle */}
            <div className="md:col-span-3 rounded-2xl border border-indigo-200 bg-indigo-50/45 p-3.5 sm:p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700 shrink-0 mt-0.5">
                  <CalendarRange className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-extrabold text-slate-900">
                    {tr('Perlu Schedule SPK', 'Requires SPK Schedule', 'SPK工程表が必要')}
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {tr(
                      'Aktifkan jika SPK ini perlu tampil di tab Schedule SPK & diberi tanda badge di tabel Monitoring. Mematikan toggle tidak menghapus tanggal plan yang sudah tersimpan.',
                      'Enable if this SPK should appear in the Schedule SPK tab with a table badge. Turning this off keeps existing planned dates intact.',
                      'このSPKをSchedule SPKタブと表のバッジに表示する場合に有効化します。オフにしても保存済みの予定日は削除されません。'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(formData.scheduleEnabled)}
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    scheduleEnabled: !prev.scheduleEnabled
                  }))
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                  formData.scheduleEnabled ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
                title={formData.scheduleEnabled ? 'Schedule SPK Aktif' : 'Schedule SPK Nonaktif'}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    formData.scheduleEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Structured Pending / Follow-Up Notes */}
            {rolePermissions.pendingNotes && (
            <div className="md:col-span-3 rounded-2xl border border-amber-200 bg-amber-50/45 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900">
                      {tr('Catatan Pending / Tindak Lanjut Item', 'Pending / Follow-Up Item Notes', '保留・フォローアップ項目メモ')}
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      {tr(
                        'Catat item yang masih tertunda walau pekerjaan utama sudah Selesai (mis. sebagian part list material di-pending). Tidak mempengaruhi nilai KPI.',
                        'Track items still pending even when the main task is Completed (e.g. partial BOM items on hold). Does not affect KPI scores.',
                        '主作業完了後も保留中の項目を記録します（例: 一部BOM部品の保留など）。KPIスコアには影響しません。'
                      )}
                    </p>
                  </div>
                </div>
                <div className="text-[11px] font-semibold text-slate-600 tabular-nums">
                  <span className={openPendingCount > 0 ? 'text-amber-700 font-bold' : ''}>
                    {openPendingCount} {tr('Pending', 'Pending', '保留中')}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="text-emerald-700">{resolvedPendingCount} {tr('Selesai', 'Resolved', '完了')}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={newNoteCategory}
                  onChange={(e) => setNewNoteCategory(e.target.value)}
                  className="text-base sm:text-xs bg-white border border-slate-300 rounded-xl px-2.5 py-2 sm:w-48 focus:ring-2 focus:ring-amber-500 focus:outline-none font-semibold text-slate-700"
                >
                  {noteCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPendingNote();
                    }
                  }}
                  placeholder={tr(
                    'Contoh: Part A & B sudah PO, Part C pending tunggu spek motor...',
                    'e.g. Part A & B ordered, Part C pending motor spec...',
                    '例: 部品A・Bは手配済、部品Cはモーター仕様待ち...'
                  )}
                  className="flex-1 text-base sm:text-xs bg-white border border-slate-300 rounded-xl px-3 py-2 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddPendingNote}
                  disabled={!newNoteText.trim()}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{tr('Tambah', 'Add', '追加')}</span>
                </button>
              </div>

              {currentPendingNotes.length > 0 ? (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {currentPendingNotes.map((pn) => {
                    const isResolved = pn.status === 'resolved';
                    return (
                      <div
                        key={pn.id}
                        className={`flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2 text-xs transition ${
                          isResolved
                            ? 'bg-emerald-50/50 border-emerald-200/80 text-slate-500'
                            : 'bg-white border-amber-200 text-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleTogglePendingNoteStatus(pn.id)}
                          title={
                            isResolved
                              ? tr('Buka kembali sebagai Pending', 'Reopen as Pending', '保留中に戻す')
                              : tr('Tandai catatan ini sudah beres', 'Mark this note as resolved', '完了済みにする')
                          }
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition ${
                            isResolved
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-amber-400 hover:bg-amber-50'
                          }`}
                        >
                          {isResolved && <Check className="w-3 h-3" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-bold text-slate-900">{pn.category}</span>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className={isResolved ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                              {isResolved ? tr('Beres', 'Resolved', '完了') : tr('Pending', 'Pending', '保留中')}
                            </span>
                            {pn.createdAt && (
                              <>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className="text-slate-500 tabular-nums">
                                  {formatPendingNoteTimestamp(pn.createdAt)}
                                </span>
                              </>
                            )}
                          </div>
                          <p className={`text-xs mt-0.5 break-words ${isResolved ? 'line-through text-slate-500' : 'text-slate-800'}`}>
                            {pn.note}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeletePendingNote(pn.id)}
                          title={tr('Hapus catatan', 'Delete note', 'メモを削除')}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 italic">
                  {tr(
                    'Belum ada catatan pending. Tambahkan poin di atas bila ada part atau dokumen yang masih menunggu tindak lanjut.',
                    'No pending notes yet. Add items above if any parts or documents are still awaiting follow-up.',
                    '保留メモはまだありません。後続対応待ちの部品や図面がある場合は上から追加してください。'
                  )}
                </p>
              )}
            </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
            >
              {tr('Batal', 'Cancel', 'キャンセル')}
            </button>
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/25 transition flex items-center justify-center space-x-1.5"
            >
              <Save className="w-4 h-4" />
              <span>{tr('Simpan Data', 'Save Data', 'データを保存')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
