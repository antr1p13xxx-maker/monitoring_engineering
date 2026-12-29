import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Copy,
  Edit3,
  History,
  MessageSquare,
  Plus,
  Save,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  EngineeringProject,
  StaffAccount,
  StaffDailyFocusCollaborator,
  StaffDailyFocusNote,
  StaffDailyFocusStatus,
  StaffDailyFocusWorkspace,
} from '../types/engineering';
import { getTodayIsoDate } from '../utils/staffActivityMonitor';
import { useI18n } from '../utils/i18n';
import { DailyFocusHistoryPanel } from './DailyFocusHistoryPanel';

interface DailyFocusBannerProps {
  activeStaff: StaffAccount;
  staffAccounts?: StaffAccount[];
  projects: EngineeringProject[];
  workspace: StaffDailyFocusWorkspace;
  onSaveFocusNote: (note: StaffDailyFocusNote) => Promise<void> | void;
  onDeleteFocusNote?: (noteId: string) => Promise<void> | void;
  canExportData?: boolean;
  onJumpToSpk?: (spk: string) => void;
}

type ModalTab = 'input' | 'history';

export const DailyFocusBanner: React.FC<DailyFocusBannerProps> = ({
  activeStaff,
  staffAccounts = [],
  projects,
  workspace,
  onSaveFocusNote,
  onDeleteFocusNote,
  canExportData = true,
  onJumpToSpk,
}) => {
  const { tr, formatRole } = useI18n();
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ModalTab>('input');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [focusTitle, setFocusTitle] = useState('');
  const [relatedSpk, setRelatedSpk] = useState('');
  const [targetToday, setTargetToday] = useState('');
  const [status, setStatus] = useState<StaffDailyFocusStatus>('fokus');
  const [blockerNote, setBlockerNote] = useState('');
  const [selectedCollabs, setSelectedCollabs] = useState<StaffDailyFocusCollaborator[]>([]);
  const [customCollabName, setCustomCollabName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [savedMoreNotice, setSavedMoreNotice] = useState(false);

  const myHistory = useMemo(() => {
    const normName = activeStaff.name.trim().toLowerCase();
    return (workspace?.notes || [])
      .filter((n) => {
        if (activeStaff.id && n.staffId === activeStaff.id) return true;
        if (n.staffName.trim().toLowerCase() === normName) return true;
        if (Array.isArray(n.collaborators)) {
          return n.collaborators.some(
            (c) =>
              (activeStaff.id && c.staffId === activeStaff.id) ||
              c.staffName.trim().toLowerCase() === normName
          );
        }
        return false;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [workspace, activeStaff]);

  const todayNotes = useMemo(
    () => myHistory.filter((n) => n.date === todayIso),
    [myHistory, todayIso]
  );

  const todayNote = useMemo(
    () =>
      todayNotes.find((n) => n.status === 'kendala' && !n.blockerResolved) ||
      todayNotes[0] ||
      null,
    [todayNotes]
  );

  const notesForSelectedDate = useMemo(
    () => myHistory.filter((n) => n.date === selectedDate),
    [myHistory, selectedDate]
  );

  const editingNote = useMemo(
    () => (editingNoteId ? myHistory.find((n) => n.id === editingNoteId) || null : null),
    [myHistory, editingNoteId]
  );

  const previousEntryBeforeSelected = useMemo(
    () => myHistory.find((n) => n.date < selectedDate) || null,
    [myHistory, selectedDate]
  );

  const otherActiveStaff = useMemo(() => {
    const primaryName = (editingNote?.staffName || activeStaff.name).trim().toLowerCase();
    const primaryId = editingNote?.staffId || activeStaff.id;
    return staffAccounts
      .filter((s) => s.isActive)
      .filter(
        (s) =>
          !(primaryId && s.id === primaryId) &&
          s.name.trim().toLowerCase() !== primaryName
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [staffAccounts, activeStaff, editingNote?.staffId, editingNote?.staffName]);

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

  const resetFormFields = () => {
    setFocusTitle('');
    setRelatedSpk('');
    setTargetToday('');
    setStatus('fokus');
    setBlockerNote('');
    setSelectedCollabs([]);
    setCustomCollabName('');
    setErrorMsg('');
    setCopiedNotice(false);
  };

  const populateFormFromNote = (note: StaffDailyFocusNote) => {
    setFocusTitle(note.focusTitle || '');
    setRelatedSpk(note.relatedSpk || '');
    setTargetToday(note.targetToday || '');
    setStatus(note.status || 'fokus');
    setBlockerNote(note.blockerNote || '');
    setSelectedCollabs(Array.isArray(note.collaborators) ? note.collaborators : []);
    setCustomCollabName('');
    setErrorMsg('');
    setCopiedNotice(false);
  };

  // Sync form when modal opens or switches between editing a note vs adding a new one
  useEffect(() => {
    if (!isModalOpen) return;
    if (editingNote) {
      populateFormFromNote(editingNote);
    } else {
      resetFormFields();
    }
  }, [isModalOpen, editingNoteId, editingNote?.id, editingNote?.updatedAt]);

  const openModal = (tab: ModalTab, dateOverride?: string, noteToEdit?: StaffDailyFocusNote | null) => {
    const nextDate = noteToEdit?.date || dateOverride || todayIso;
    setSelectedDate(nextDate);
    setEditingNoteId(noteToEdit ? noteToEdit.id : null);
    setSavedMoreNotice(false);
    setActiveTab(tab);
    setIsModalOpen(true);
  };

  const handleToggleCollab = (staff: StaffAccount) => {
    setSelectedCollabs((prev) => {
      const exists = prev.some(
        (c) =>
          (staff.id && c.staffId === staff.id) ||
          c.staffName.trim().toLowerCase() === staff.name.trim().toLowerCase()
      );
      if (exists) {
        return prev.filter(
          (c) =>
            !(
              (staff.id && c.staffId === staff.id) ||
              c.staffName.trim().toLowerCase() === staff.name.trim().toLowerCase()
            )
        );
      }
      return [...prev, { staffId: staff.id, staffName: staff.name, staffRole: staff.role }];
    });
  };

  const handleAddCustomCollab = () => {
    const clean = customCollabName.trim();
    if (!clean) return;
    const primaryName = (editingNote?.staffName || activeStaff.name).trim().toLowerCase();
    if (clean.toLowerCase() === primaryName) {
      setCustomCollabName('');
      return;
    }
    const alreadyAdded = selectedCollabs.some(
      (c) => c.staffName.trim().toLowerCase() === clean.toLowerCase()
    );
    if (!alreadyAdded) {
      const matched = staffAccounts.find((s) => s.name.trim().toLowerCase() === clean.toLowerCase());
      setSelectedCollabs((prev) => [
        ...prev,
        matched
          ? { staffId: matched.id, staffName: matched.name, staffRole: matched.role }
          : { staffName: clean },
      ]);
    }
    setCustomCollabName('');
  };

  const handleCopyPrevious = () => {
    if (!previousEntryBeforeSelected) return;
    setRelatedSpk(previousEntryBeforeSelected.relatedSpk || '');
    setFocusTitle(previousEntryBeforeSelected.focusTitle || '');
    setTargetToday(previousEntryBeforeSelected.targetToday || '');
    setSelectedCollabs(
      Array.isArray(previousEntryBeforeSelected.collaborators)
        ? previousEntryBeforeSelected.collaborators
        : []
    );
    setStatus('fokus');
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2000);
  };

  const saveNoteCore = async (keepOpenForMore: boolean) => {
    const cleanFocus = focusTitle.trim();
    if (!cleanFocus) {
      setErrorMsg(
        tr(
          'Tuliskan fokus pekerjaan utama terlebih dahulu.',
          'Please enter the main work focus first.',
          '主な作業内容を記入してください。'
        )
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const newId = `${activeStaff.id || 'staff'}_${selectedDate}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const payload: StaffDailyFocusNote = {
      id: editingNote?.id || newId,
      staffId: editingNote?.staffId || activeStaff.id,
      staffName: editingNote?.staffName || activeStaff.name,
      staffRole: editingNote?.staffRole || activeStaff.role,
      ...(selectedCollabs.length > 0 ? { collaborators: selectedCollabs } : {}),
      date: selectedDate,
      relatedSpk: relatedSpk.trim(),
      focusTitle: cleanFocus,
      targetToday: targetToday.trim(),
      blockerNote: blockerNote.trim(),
      status: blockerNote.trim() && status === 'fokus' ? 'kendala' : status,
      // Preserve any existing Supervisor/Manager feedback when editing
      ...(editingNote?.supervisorReply
        ? {
            supervisorReply: editingNote.supervisorReply,
            supervisorReplyBy: editingNote.supervisorReplyBy,
            supervisorReplyAt: editingNote.supervisorReplyAt,
          }
        : {}),
      ...(editingNote?.blockerResolved
        ? {
            blockerResolved: editingNote.blockerResolved,
            blockerResolvedBy: editingNote.blockerResolvedBy,
            blockerResolvedAt: editingNote.blockerResolvedAt,
          }
        : {}),
      createdAt: editingNote?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    try {
      setIsSaving(true);
      await onSaveFocusNote(payload);
      if (keepOpenForMore) {
        setEditingNoteId(null);
        resetFormFields();
        setSavedMoreNotice(true);
        setTimeout(() => setSavedMoreNotice(false), 2600);
      } else {
        setIsModalOpen(false);
      }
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveNoteCore(false);
  };

  const statusMeta = useMemo(() => {
    if (!todayNote) {
      return {
        label: tr('Belum Diisi', 'Not Set', '未入力'),
        cls: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    }
    if (todayNote.status === 'kendala') {
      return todayNote.blockerResolved
        ? {
            label: tr('Kendala Selesai', 'Resolved', '課題解消'),
            cls: 'bg-teal-100 text-teal-800 border-teal-200',
          }
        : {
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
            ? todayNote.status === 'kendala' && !todayNote.blockerResolved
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
              {todayNotes.length > 1 && (
                <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">
                  {todayNotes.length} pekerjaan
                </span>
              )}
              {todayNote?.relatedSpk && (
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-indigo-700">
                  {todayNote.relatedSpk}
                </span>
              )}
              {todayNote?.collaborators && todayNote.collaborators.length > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-200 text-[10px] font-bold">
                  <Users className="w-2.5 h-2.5" />
                  +{todayNote.collaborators.length} staff
                </span>
              )}
              {todayNote?.supervisorReply && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
                  <MessageSquare className="w-2.5 h-2.5" />
                  Feedback
                </span>
              )}
            </div>
            {todayNote ? (
              <p className="text-xs text-slate-700 font-semibold truncate mt-0.5">
                {todayNote.focusTitle}
                {todayNotes.length > 1 && (
                  <span className="text-indigo-700 font-bold"> (+{todayNotes.length - 1} lainnya)</span>
                )}
                {todayNote.blockerNote ? (
                  <span className={`font-bold ${todayNote.blockerResolved ? 'text-teal-700' : 'text-rose-700'}`}>
                    {' '}— {tr('Kendala:', 'Blocker:', '課題:')} {todayNote.blockerNote}
                  </span>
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

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openModal('history')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold transition cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>{tr('Riwayat & PDF', 'History & PDF', '履歴・PDF')}</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('input', todayIso, null)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {todayNotes.length > 0
              ? tr('Tambah Fokus', 'Add Focus', '追加記入')
              : tr('Isi Fokus Hari Ini', 'Set Today Focus', '本日の注力を記入')}
          </button>
        </div>
      </div>

      {/* Modal Form & Full History/Report */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[140] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className={`bg-white rounded-2xl border border-slate-200 shadow-2xl w-full ${
              activeTab === 'history' ? 'max-w-5xl' : 'max-w-xl'
            } max-h-[92vh] flex flex-col overflow-hidden transition-all`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-slate-900 text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Target className="w-5 h-5 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate">
                    {tr('Catatan Fokus Kerja Harian Staff', 'Staff Daily Work Focus Note', 'スタッフ日次注力メモ')}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    {activeStaff.name} ({formatRole(activeStaff.role)}) · {myHistory.length} catatan tersimpan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tab Switcher */}
            <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('input')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === 'input'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{tr('Input Catatan', 'Write Note', '入力')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === 'history'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>{tr('Riwayat & Laporan PDF', 'History & PDF Report', '履歴・PDF出力')}</span>
              </button>
            </div>

            {/* Tab Body */}
            {activeTab === 'history' ? (
              <div className="p-4 sm:p-5 overflow-y-auto flex-1 bg-slate-50/40">
                <DailyFocusHistoryPanel
                  notes={myHistory}
                  isTeamMode={false}
                  singleStaff={activeStaff}
                  staffAccounts={staffAccounts}
                  projects={projects}
                  canExportData={canExportData}
                  actorLabel={`${activeStaff.name} (${activeStaff.role})`}
                  onJumpToSpk={
                    onJumpToSpk
                      ? (spk) => {
                          setIsModalOpen(false);
                          onJumpToSpk(spk);
                        }
                      : undefined
                  }
                  onPickDateToEdit={(iso) => {
                    setSelectedDate(iso);
                    setEditingNoteId(null);
                    setActiveTab('input');
                  }}
                  onEditNote={(note) => {
                    setSelectedDate(note.date);
                    setEditingNoteId(note.id);
                    setActiveTab('input');
                  }}
                  onDeleteNote={onDeleteFocusNote}
                />
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4">
                {errorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {savedMoreNotice && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                    Catatan tersimpan! Silakan isi pekerjaan berikutnya pada tanggal {selectedDate}.
                  </div>
                )}

                {/* Date Picker + Copy Previous Day */}
                <div className="flex flex-wrap items-end justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                        {tr('Tanggal Catatan (bisa isi tanggal tertinggal)', 'Note Date (backfill missed days)', '記録日')}
                      </span>
                    </label>
                    <input
                      type="date"
                      max={todayIso}
                      value={selectedDate}
                      onChange={(e) => {
                        setSelectedDate(e.target.value || todayIso);
                        setEditingNoteId(null);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-800"
                    />
                  </div>

                  {previousEntryBeforeSelected && (
                    <button
                      type="button"
                      onClick={handleCopyPrevious}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold transition cursor-pointer"
                      title={`Salin fokus & SPK dari ${previousEntryBeforeSelected.date}`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {copiedNotice
                          ? 'Berhasil disalin!'
                          : `Salin dari ${previousEntryBeforeSelected.date}`}
                      </span>
                    </button>
                  )}
                </div>

                {/* Existing Notes on Selected Date (supports multiple jobs per day) */}
                {notesForSelectedDate.length > 0 && (
                  <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-2.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-indigo-900">
                        Catatan pada {selectedDate} ({notesForSelectedDate.length} pekerjaan)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(null);
                          resetFormFields();
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          editingNoteId === null
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Pekerjaan Baru</span>
                      </button>
                    </div>
                    <div className="flex flex-col gap-1.5 max-h-32 overflow-y-auto">
                      {notesForSelectedDate.map((n, i) => {
                        const isSelected = editingNoteId === n.id;
                        return (
                          <div
                            key={n.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] transition ${
                              isSelected
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(n.id)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span className="font-bold mr-1">#{i + 1}</span>
                              <span className="font-semibold truncate">{n.focusTitle}</span>
                              {n.relatedSpk && (
                                <span className={`ml-1.5 font-mono text-[10px] ${isSelected ? 'text-indigo-100' : 'text-indigo-600'}`}>
                                  [{n.relatedSpk}]
                                </span>
                              )}
                            </button>
                            {onDeleteFocusNote && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteFocusNote(n.id);
                                  if (editingNoteId === n.id) setEditingNoteId(null);
                                }}
                                title="Hapus catatan ini"
                                className={`p-1 rounded cursor-pointer shrink-0 ${
                                  isSelected
                                    ? 'hover:bg-white/20 text-white'
                                    : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editingNote?.supervisorReply && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900">
                    <div className="flex items-center gap-1 font-extrabold text-[10px] text-amber-800 mb-0.5">
                      <MessageSquare className="w-3 h-3" />
                      <span>
                        Feedback Atasan
                        {editingNote.supervisorReplyBy ? ` (${editingNote.supervisorReplyBy})` : ''}
                      </span>
                    </div>
                    <p>{editingNote.supervisorReply}</p>
                  </div>
                )}

                {/* Multi-Staff / Collaborators Selector */}
                <div className="space-y-2 bg-slate-50/70 border border-slate-200 rounded-xl p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-violet-600" />
                      <span>Staff Terlibat / Tim (Opsional)</span>
                    </label>
                    <span className="text-[10px] font-semibold text-slate-500">
                      Pembuat: <strong className="text-slate-700">{editingNote?.staffName || activeStaff.name}</strong>
                    </span>
                  </div>

                  {otherActiveStaff.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {otherActiveStaff.map((s) => {
                        const checked = selectedCollabs.some(
                          (c) =>
                            (s.id && c.staffId === s.id) ||
                            c.staffName.trim().toLowerCase() === s.name.trim().toLowerCase()
                        );
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleToggleCollab(s)}
                            className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                              checked
                                ? 'bg-violet-600 text-white border-violet-600 shadow-2xs'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-violet-300 hover:bg-violet-50'
                            }`}
                          >
                            {checked ? '✓ ' : '+ '}
                            {s.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Selected custom/non-list collaborators */}
                  {selectedCollabs.some(
                    (c) =>
                      !otherActiveStaff.some(
                        (s) =>
                          (s.id && c.staffId === s.id) ||
                          s.name.trim().toLowerCase() === c.staffName.trim().toLowerCase()
                      )
                  ) && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCollabs
                        .filter(
                          (c) =>
                            !otherActiveStaff.some(
                              (s) =>
                                (s.id && c.staffId === s.id) ||
                                s.name.trim().toLowerCase() === c.staffName.trim().toLowerCase()
                            )
                        )
                        .map((c) => (
                          <span
                            key={c.staffName}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-100 text-violet-800 border border-violet-200 text-[10px] font-bold"
                          >
                            {c.staffName}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCollabs((prev) =>
                                  prev.filter((x) => x.staffName !== c.staffName)
                                )
                              }
                              className="hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customCollabName}
                      onChange={(e) => setCustomCollabName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomCollab();
                        }
                      }}
                      placeholder="Atau ketik nama staff tambahan lalu tekan Tambah..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomCollab}
                      className="px-2.5 py-1.5 rounded-lg bg-violet-100 hover:bg-violet-200 text-violet-800 text-[11px] font-bold cursor-pointer"
                    >
                      Tambah
                    </button>
                  </div>
                </div>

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
                        {proj.SPK} — {proj['Nama Project']} ({proj.Customer || proj.Kastamer}){proj.PIC ? ` • PIC: ${proj.PIC}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {tr('Fokus Pekerjaan Utama *', 'Main Work Focus *', '主な注力業務 *')}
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
                      {tr('Target Output', 'Target Output', '目標アウトプット')}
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
                      {tr('Status Kerja', 'Work Status', 'ステータス')}
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as StaffDailyFocusStatus)}
                      className="w-full text-xs font-semibold rounded-xl border border-slate-200 px-3 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    >
                      <option value="fokus">{tr('Sedang Fokus Berjalan', 'Focused & On Track', '順調に作業中')}</option>
                      <option value="kendala">{tr('Ada Kendala / Butuh Bantuan', 'Blocker / Need Support', '課題あり・要支援')}</option>
                      <option value="selesai">{tr('Target Tercapai', 'Target Completed', '目標達成')}</option>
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

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    Lihat semua riwayat ({myHistory.length})
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                    >
                      {tr('Batal', 'Cancel', 'キャンセル')}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => saveNoteCore(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-60 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Simpan &amp; Tambah Lagi</span>
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition shadow-xs disabled:opacity-60 cursor-pointer"
                    >
                      {isSaving ? <Clock className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      {editingNote
                        ? tr('Simpan Perubahan', 'Save Changes', '変更を保存')
                        : tr('Simpan Fokus', 'Save Focus', '保存する')}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
