import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Edit3,
  History,
  Save,
  Target,
  X,
} from 'lucide-react';
import {
  EngineeringProject,
  StaffAccount,
  StaffDailyFocusNote,
  StaffDailyFocusStatus,
  StaffDailyFocusWorkspace,
} from '../types/engineering';
import { getTodayIsoDate } from '../utils/staffActivityMonitor';
import { useI18n } from '../utils/i18n';

interface DailyFocusBannerProps {
  activeStaff: StaffAccount;
  projects: EngineeringProject[];
  workspace: StaffDailyFocusWorkspace;
  onSaveFocusNote: (note: StaffDailyFocusNote) => Promise<void> | void;
}

export const DailyFocusBanner: React.FC<DailyFocusBannerProps> = ({
  activeStaff,
  projects,
  workspace,
  onSaveFocusNote,
}) => {
  const { tr, formatRole } = useI18n();
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [focusTitle, setFocusTitle] = useState('');
  const [relatedSpk, setRelatedSpk] = useState('');
  const [targetToday, setTargetToday] = useState('');
  const [status, setStatus] = useState<StaffDailyFocusStatus>('fokus');
  const [blockerNote, setBlockerNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const myHistory = useMemo(() => {
    const normName = activeStaff.name.trim().toLowerCase();
    return (workspace?.notes || [])
      .filter(
        (n) =>
          (activeStaff.id && n.staffId === activeStaff.id) ||
          n.staffName.trim().toLowerCase() === normName
      )
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [workspace, activeStaff]);

  const todayNote = useMemo(
    () => myHistory.find((n) => n.date === todayIso) || null,
    [myHistory, todayIso]
  );

  const activeSpkOptions = useMemo(() => {
    return projects
      .filter((p) => p.Status !== 'Batal')
      .slice()
      .sort((a, b) => {
        const aIsMine = (a.PIC || '').toLowerCase().includes(activeStaff.name.toLowerCase()) ? 0 : 1;
        const bIsMine = (b.PIC || '').toLowerCase().includes(activeStaff.name.toLowerCase()) ? 0 : 1;
        if (aIsMine !== bIsMine) return aIsMine - bIsMine;
        return (a.SPK || '').localeCompare(b.SPK || '');
      });
  }, [projects, activeStaff.name]);

  useEffect(() => {
    if (!isModalOpen) return;
    if (todayNote) {
      setFocusTitle(todayNote.focusTitle || '');
      setRelatedSpk(todayNote.relatedSpk || '');
      setTargetToday(todayNote.targetToday || '');
      setStatus(todayNote.status || 'fokus');
      setBlockerNote(todayNote.blockerNote || '');
    } else {
      setFocusTitle('');
      setRelatedSpk('');
      setTargetToday('');
      setStatus('fokus');
      setBlockerNote('');
    }
    setErrorMsg('');
  }, [isModalOpen, todayNote]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFocus = focusTitle.trim();
    if (!cleanFocus) {
      setErrorMsg(
        tr(
          'Tuliskan fokus pekerjaan utama hari ini terlebih dahulu.',
          'Please enter today main work focus first.',
          '本日の主な作業内容を記入してください。'
        )
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const payload: StaffDailyFocusNote = {
      id: todayNote?.id || `${activeStaff.id || activeStaff.name}_${todayIso}`,
      staffId: activeStaff.id,
      staffName: activeStaff.name,
      staffRole: activeStaff.role,
      date: todayIso,
      relatedSpk: relatedSpk.trim(),
      focusTitle: cleanFocus,
      targetToday: targetToday.trim(),
      blockerNote: blockerNote.trim(),
      status: blockerNote.trim() && status === 'fokus' ? 'kendala' : status,
      createdAt: todayNote?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    try {
      setIsSaving(true);
      await onSaveFocusNote(payload);
      setIsModalOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Gagal menyimpan catatan fokus.', 'Failed to save focus note.', '保存に失敗しました。')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const statusMeta = useMemo(() => {
    if (!todayNote) {
      return {
        label: tr('Belum Diisi', 'Not Set', '未入力'),
        cls: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    }
    if (todayNote.status === 'kendala') {
      return {
        label: tr('Ada Kendala', 'Blocker', '課題あり'),
        cls: 'bg-rose-100 text-rose-800 border-rose-200',
      };
    }
    if (todayNote.status === 'selesai') {
      return {
        label: tr('Target Tercapai', 'Completed', '目標達成'),
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      };
    }
    return {
      label: tr('Sedang Fokus', 'Focused', '作業中'),
      cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    };
  }, [todayNote, tr]);

  return (
    <>
      {/* Compact Top Strip */}
      <div
        className={`rounded-2xl border px-3.5 py-2.5 shadow-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
          todayNote
            ? todayNote.status === 'kendala'
              ? 'bg-rose-50/70 border-rose-200'
              : todayNote.status === 'selesai'
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-indigo-50/50 border-indigo-200'
            : 'bg-amber-50/60 border-amber-200'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
            <Target className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-slate-800">
                {tr('Fokus Kerja Hari Ini', 'Today Work Focus', '本日の注力業務')} ({activeStaff.name})
              </span>
              <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusMeta.cls}`}>
                {statusMeta.label}
              </span>
              {todayNote?.relatedSpk && (
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-indigo-700">
                  {todayNote.relatedSpk}
                </span>
              )}
            </div>
            {todayNote ? (
              <p className="text-xs text-slate-700 font-semibold truncate mt-0.5">
                {todayNote.focusTitle}
                {todayNote.blockerNote ? (
                  <span className="text-rose-700 font-bold"> — {tr('Kendala:', 'Blocker:', '課題:')} {todayNote.blockerNote}</span>
                ) : null}
              </p>
            ) : (
              <p className="text-[11px] text-amber-800 mt-0.5">
                {tr(
                  'Tuliskan rencana fokus kerja atau kendala Anda hari ini agar Supervisor & Manager bisa memantau progres lebih akurat.',
                  'Log your main work focus or blocker today so Supervisor & Manager can coordinate support accurately.',
                  '本日の作業計画や課題を記入すると、上長が正確に進捗を把握できます。'
                )}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold transition shrink-0 cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
          {todayNote
            ? tr('Edit Fokus Hari Ini', 'Edit Today Focus', '本日の注力を編集')
            : tr('Isi Fokus Hari Ini', 'Set Today Focus', '本日の注力を記入')}
        </button>
      </div>

      {/* Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Target className="w-5 h-5 text-indigo-400" />
                <div>
                  <h3 className="text-sm font-extrabold">
                    {tr('Catatan Fokus Kerja Harian Staff', 'Staff Daily Work Focus Note', 'スタッフ日次注力メモ')}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {activeStaff.name} ({formatRole(activeStaff.role)}) · {todayIso}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {errorMsg && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tr('SPK Terkait (Opsional)', 'Related SPK (Optional)', '関連SPK（任意）')}
                </label>
                <select
                  value={relatedSpk}
                  onChange={(e) => setRelatedSpk(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 px-3 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                >
                  <option value="">
                    {tr('-- Umum / Non-SPK Spesifik --', '-- General / No Specific SPK --', '-- 一般 / 特定SPKなし --')}
                  </option>
                  {activeSpkOptions.map((proj) => (
                    <option key={proj.SPK} value={proj.SPK}>
                      {proj.SPK} — {proj['Nama Project']} ({proj.Kastamer})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tr('Fokus Pekerjaan Utama Hari Ini *', 'Main Work Focus Today *', '本日の主な注力業務 *')}
                </label>
                <textarea
                  rows={2}
                  value={focusTitle}
                  onChange={(e) => setFocusTitle(e.target.value)}
                  placeholder={tr(
                    'Contoh: Penyelesaian detail drawing 2D fixture & verifikasi tolerance assembly',
                    'Example: Finalize 2D fixture detail drawings & assembly tolerance verification',
                    '例：2D冶具詳細図の仕上げと組立公差確認'
                  )}
                  className="w-full text-xs rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {tr('Target Output Hari Ini', 'Today Target Output', '本日の目標アウトプット')}
                  </label>
                  <input
                    type="text"
                    value={targetToday}
                    onChange={(e) => setTargetToday(e.target.value)}
                    placeholder={tr('Misal: 12 sheet 2D selesai review', 'e.g., Complete 12 2D sheets', '例：2D図面12枚完了')}
                    className="w-full text-xs rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {tr('Status Kerja Hari Ini', 'Today Work Status', '本日のステータス')}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StaffDailyFocusStatus)}
                    className="w-full text-xs font-semibold rounded-xl border border-slate-200 px-3 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  >
                    <option value="fokus">{tr('Sedang Fokus Berjalan', 'Focused & On Track', '順調に作業中')}</option>
                    <option value="kendala">{tr('Ada Kendala / Butuh Bantuan', 'Blocker / Need Support', '課題あり・要支援')}</option>
                    <option value="selesai">{tr('Target Hari Ini Tercapai', 'Today Target Completed', '本日目標達成')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tr('Catatan Kendala / Dukungan yang Dibutuhkan (Opsional)', 'Blocker / Support Needed (Optional)', '課題・必要なサポート（任意）')}
                </label>
                <input
                  type="text"
                  value={blockerNote}
                  onChange={(e) => setBlockerNote(e.target.value)}
                  placeholder={tr(
                    'Misal: Menunggu konfirmasi dimensi part dari kastamer / butuh review Supervisor',
                    'e.g., Waiting for customer part dimensions / need Supervisor review',
                    '例：顧客の部品寸法確認待ち / 上長レビュー依頼'
                  )}
                  className="w-full text-xs rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>

              {/* Own Recent History */}
              {myHistory.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    <History className="w-3.5 h-3.5 text-slate-400" />
                    {tr('Riwayat Fokus Saya (5 Terakhir)', 'My Recent Focus History (Last 5)', '自分の履歴（直近5件）')}
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {myHistory.slice(0, 5).map((item) => (
                      <div key={item.id} className="bg-slate-50 rounded-xl border border-slate-200 px-3 py-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2 font-bold text-slate-700">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {item.date}
                          </span>
                          {item.relatedSpk && <span className="font-mono text-indigo-600">{item.relatedSpk}</span>}
                        </div>
                        <p className="text-slate-800 font-semibold mt-0.5">{item.focusTitle}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? <Clock className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  {tr('Simpan Fokus Kerja', 'Save Work Focus', '保存する')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
