import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileDown,
  FileText,
  Inbox,
  ListChecks,
  MessageSquare,
  Scale,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Delegation4M1EWorkspace,
  DesignFeedbackItem,
  EngineeringProject,
  FmeaWorkspace,
  KPIApprovalRequest,
  KPIItem,
  MeetingBriefWorkspace,
  MonitoringSubTab,
  ReviewErrorItem,
  StaffAccount,
  StaffDailyFocusWorkspace,
} from '../types/engineering';
import {
  buildExecutiveDigestText,
  buildManagerInboxItems,
  buildUnifiedActionTracker,
  computeEarlyWarningSpks,
  computeLoadBalancingPlan,
  computeStaffScorecards,
  exportActionTrackerPdf,
  exportExecutiveOnePagerPdf,
  exportStaffScorecardPdf,
  ManagerInboxItem,
  ManagerRiskLevel,
  ScorecardPeriod,
  UnifiedActionSource,
} from '../utils/managerCommandCenter';

type ManagerSubSection =
  | 'inbox'
  | 'earlyWarning'
  | 'scorecard'
  | 'tracker'
  | 'balancing'
  | 'onePager';

interface ManagerCommandCenterViewProps {
  actorLabel: string;
  projects: EngineeringProject[];
  activeChecklistKeys: readonly string[];
  staffAccounts: StaffAccount[];
  approvalRequests: KPIApprovalRequest[];
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  fmeaWorkspace?: FmeaWorkspace;
  meetingBriefWorkspace?: MeetingBriefWorkspace;
  reviewErrorList: ReviewErrorItem[];
  kpiItems: KPIItem[];
  feedbackList: DesignFeedbackItem[];
  onApproveRequest?: (requestId: string) => void;
  onRejectRequest?: (requestId: string, note?: string) => void;
  onSaveFocusFeedback?: (
    noteId: string,
    patch: { supervisorReply?: string; blockerResolved?: boolean }
  ) => Promise<void> | void;
  onUpdateProject?: (updated: EngineeringProject) => void;
  onJumpToSpk: (spk: string) => void;
  onNavigateTab: (tab: MonitoringSubTab) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const riskBadgeClass = (level: ManagerRiskLevel) => {
  if (level === 'kritis') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (level === 'tinggi') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-sky-50 text-sky-800 border-sky-200';
};

const gradeBadgeClass = (grade: 'A' | 'B' | 'C' | 'D') => {
  if (grade === 'A') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (grade === 'B') return 'bg-blue-100 text-blue-800 border-blue-300';
  if (grade === 'C') return 'bg-amber-100 text-amber-800 border-amber-300';
  return 'bg-rose-100 text-rose-800 border-rose-300';
};

export const ManagerCommandCenterView: React.FC<ManagerCommandCenterViewProps> = ({
  actorLabel,
  projects,
  activeChecklistKeys,
  staffAccounts,
  approvalRequests,
  staffDailyFocusWorkspace,
  delegation4m1eWorkspace,
  fmeaWorkspace,
  meetingBriefWorkspace,
  reviewErrorList,
  kpiItems,
  feedbackList,
  onApproveRequest,
  onRejectRequest,
  onSaveFocusFeedback,
  onUpdateProject,
  onJumpToSpk,
  onNavigateTab,
  showToast,
}) => {
  const [section, setSection] = useState<ManagerSubSection>('inbox');
  const [inboxFilter, setInboxFilter] = useState<'ALL' | ManagerRiskLevel>('ALL');
  const [warningWindow, setWarningWindow] = useState<number>(7);
  const [scorePeriod, setScorePeriod] = useState<ScorecardPeriod>('month');
  const [trackerSource, setTrackerSource] = useState<'ALL' | UnifiedActionSource>('ALL');
  const [trackerStatus, setTrackerStatus] = useState<'ACTIVE' | 'OVERDUE' | 'DONE' | 'ALL'>('ACTIVE');
  const [trackerSearch, setTrackerSearch] = useState<string>('');
  const [replyingNoteId, setReplyingNoteId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedDigest, setCopiedDigest] = useState<boolean>(false);
  const [manualSpkMove, setManualSpkMove] = useState<Record<string, string>>({});
  const [confirmMoveId, setConfirmMoveId] = useState<string | null>(null);

  const inboxItems = useMemo(
    () =>
      buildManagerInboxItems({
        projects,
        approvalRequests,
        staffDailyFocusWorkspace,
        delegation4m1eWorkspace,
        fmeaWorkspace,
        activeChecklistKeys,
      }),
    [projects, approvalRequests, staffDailyFocusWorkspace, delegation4m1eWorkspace, fmeaWorkspace, activeChecklistKeys]
  );

  const filteredInbox = useMemo(
    () => (inboxFilter === 'ALL' ? inboxItems : inboxItems.filter((i) => i.severity === inboxFilter)),
    [inboxItems, inboxFilter]
  );

  const warnings = useMemo(
    () => computeEarlyWarningSpks(projects, activeChecklistKeys, warningWindow),
    [projects, activeChecklistKeys, warningWindow]
  );

  const scorecards = useMemo(
    () =>
      computeStaffScorecards({
        staffAccounts,
        projects,
        staffDailyFocusWorkspace,
        delegation4m1eWorkspace,
        reviewErrorList,
        period: scorePeriod,
      }),
    [staffAccounts, projects, staffDailyFocusWorkspace, delegation4m1eWorkspace, reviewErrorList, scorePeriod]
  );

  const trackerAll = useMemo(
    () =>
      buildUnifiedActionTracker({
        projects,
        meetingBriefWorkspace,
        staffDailyFocusWorkspace,
        delegation4m1eWorkspace,
        fmeaWorkspace,
      }),
    [projects, meetingBriefWorkspace, staffDailyFocusWorkspace, delegation4m1eWorkspace, fmeaWorkspace]
  );

  const filteredTracker = useMemo(() => {
    const q = trackerSearch.trim().toLowerCase();
    return trackerAll.filter((item) => {
      if (trackerSource !== 'ALL' && item.source !== trackerSource) return false;
      if (trackerStatus === 'ACTIVE' && item.status === 'done') return false;
      if (trackerStatus === 'OVERDUE' && !item.isOverdue) return false;
      if (trackerStatus === 'DONE' && item.status !== 'done') return false;
      if (q) {
        const hay = `${item.title} ${item.pic} ${item.relatedSpk || ''} ${item.source} ${item.detail || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [trackerAll, trackerSource, trackerStatus, trackerSearch]);

  const balancing = useMemo(
    () =>
      computeLoadBalancingPlan({
        staffAccounts,
        projects,
        delegation4m1eWorkspace,
      }),
    [staffAccounts, projects, delegation4m1eWorkspace]
  );

  const digestText = useMemo(
    () =>
      buildExecutiveDigestText({
        projects,
        warnings,
        inboxItems,
        scorecards,
        recommendations: balancing.recommendations,
        kpiItems,
        feedbackList,
      }),
    [projects, warnings, inboxItems, scorecards, balancing.recommendations, kpiItems, feedbackList]
  );

  const kritisCount = inboxItems.filter((i) => i.severity === 'kritis').length;
  const overdueTrackerCount = trackerAll.filter((i) => i.isOverdue).length;
  const overloadCount = balancing.slots.filter((s) => s.status === 'overload').length;

  const handleInboxReply = async (item: ManagerInboxItem) => {
    if (!item.rawFocusNote || !onSaveFocusFeedback || !replyDraft.trim()) return;
    setBusyId(item.id);
    try {
      await onSaveFocusFeedback(item.rawFocusNote.id, { supervisorReply: replyDraft.trim() });
      setReplyingNoteId(null);
      setReplyDraft('');
      showToast(`Feedback untuk ${item.rawFocusNote.staffName} tersimpan.`, 'success');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveFocus = async (item: ManagerInboxItem) => {
    if (!item.rawFocusNote || !onSaveFocusFeedback) return;
    setBusyId(item.id);
    try {
      await onSaveFocusFeedback(item.rawFocusNote.id, { blockerResolved: true });
      showToast('Kendala ditandai selesai.', 'success');
    } finally {
      setBusyId(null);
    }
  };

  const handleReassignPic = (project: EngineeringProject, newPicName: string, keyId: string) => {
    if (!onUpdateProject || !newPicName.trim()) {
      showToast('Fitur pemindahan PIC belum tersedia.', 'error');
      return;
    }
    if (project.PIC === newPicName) return;
    onUpdateProject({ ...project, PIC: newPicName });
    setConfirmMoveId(null);
    setManualSpkMove((prev) => {
      const next = { ...prev };
      delete next[keyId];
      return next;
    });
    showToast(`SPK ${project.SPK} berhasil dipindahkan ke PIC ${newPicName}.`, 'success');
  };

  const handleCopyDigest = async () => {
    try {
      await navigator.clipboard.writeText(digestText);
      setCopiedDigest(true);
      showToast('Ringkasan eksekutif disalin — siap tempel ke WhatsApp/Email.', 'success');
      setTimeout(() => setCopiedDigest(false), 2200);
    } catch {
      showToast('Gagal menyalin otomatis. Silakan blok teks & salin manual.', 'error');
    }
  };

  const scorePeriodLabel =
    scorePeriod === 'month' ? 'Bulan Berjalan' : scorePeriod === 'quarter' ? '90 Hari Terakhir' : 'Semua Waktu';

  return (
    <div className="space-y-4">
      {/* Executive Header */}
      <div className="rounded-2xl bg-slate-900 text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-amber-400" />
            <h2 className="text-base sm:text-lg font-extrabold tracking-tight">Pusat Kendali Manager</h2>
          </div>
          <p className="text-xs text-slate-300">
            Antrean keputusan, peringatan dini SPK, rapor performa tim, tracker komitmen lintas-modul, load balancing &amp; one-pager eksekutif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-center min-w-[78px]">
            <div className="text-lg font-extrabold font-mono text-amber-300 leading-none">{inboxItems.length}</div>
            <div className="text-[10px] text-slate-300 mt-0.5">Antrean</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-center min-w-[78px]">
            <div className="text-lg font-extrabold font-mono text-rose-300 leading-none">{warnings.length}</div>
            <div className="text-[10px] text-slate-300 mt-0.5">Risiko Dini</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-center min-w-[78px]">
            <div className="text-lg font-extrabold font-mono text-emerald-300 leading-none">{overloadCount}</div>
            <div className="text-[10px] text-slate-300 mt-0.5">Overload</div>
          </div>
          <button
            type="button"
            onClick={() =>
              exportExecutiveOnePagerPdf({
                projects,
                warnings,
                inboxItems,
                scorecards,
                recommendations: balancing.recommendations,
                preparedBy: actorLabel,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>One-Pager PDF</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation */}
      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
        {(
          [
            { id: 'inbox', label: 'Action Inbox', icon: Inbox, count: inboxItems.length, alert: kritisCount > 0 },
            { id: 'earlyWarning', label: 'Peringatan Dini', icon: ShieldAlert, count: warnings.length, alert: warnings.some((w) => w.riskLevel === 'kritis') },
            { id: 'scorecard', label: 'Scorecard Staff', icon: Award, count: scorecards.length, alert: false },
            { id: 'tracker', label: 'Tracker Komitmen', icon: ListChecks, count: overdueTrackerCount, alert: overdueTrackerCount > 0 },
            { id: 'balancing', label: 'Load Balancing', icon: Scale, count: balancing.recommendations.length, alert: overloadCount > 0 },
            { id: 'onePager', label: 'One-Pager & Digest', icon: FileText, count: 0, alert: false },
          ] as Array<{ id: ManagerSubSection; label: string; icon: React.ComponentType<{ className?: string }>; count: number; alert: boolean }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono leading-none ${
                    active
                      ? tab.alert
                        ? 'bg-rose-500 text-white'
                        : 'bg-white/20 text-white'
                      : tab.alert
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 1. ACTION INBOX */}
      {section === 'inbox' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Antrean Keputusan Manager</h3>
              <p className="text-[11px] text-slate-500">
                Semua approval KPI, kendala staff terbuka, SPK terlambat, delegasi menunggu verifikasi, dan risiko FMEA tinggi.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(['ALL', 'kritis', 'tinggi', 'waspada'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setInboxFilter(lvl)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border uppercase cursor-pointer ${
                    inboxFilter === lvl
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {lvl === 'ALL' ? `Semua (${inboxItems.length})` : lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredInbox.length === 0 ? (
              <div className="py-12 px-4 text-center text-xs text-slate-500">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                Tidak ada antrean yang menunggu keputusan pada filter ini.
              </div>
            ) : (
              filteredInbox.map((item) => {
                const isReplying = replyingNoteId === item.id;
                const isBusy = busyId === item.id;
                return (
                  <div key={item.id} className="p-3.5 sm:px-4 hover:bg-slate-50/70 transition space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${riskBadgeClass(item.severity)}`}>
                            {item.severity}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-slate-500">{item.dateLabel}</span>
                          {item.relatedSpk && (
                            <button
                              type="button"
                              onClick={() => onJumpToSpk(item.relatedSpk!)}
                              className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-mono text-[10px] font-bold cursor-pointer"
                            >
                              {item.relatedSpk}
                            </button>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-slate-900">{item.title}</p>
                        <p className="text-[11px] text-slate-600">{item.subtitle}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {item.kind === 'kpi_approval' && item.rawApproval && (
                          <>
                            {onApproveRequest && (
                              <button
                                type="button"
                                onClick={() => onApproveRequest(item.rawApproval!.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Setujui
                              </button>
                            )}
                            {onRejectRequest && (
                              <button
                                type="button"
                                onClick={() => onRejectRequest(item.rawApproval!.id, 'Ditolak dari Pusat Manager')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                Tolak
                              </button>
                            )}
                          </>
                        )}

                        {item.kind === 'daily_focus_blocker' && item.rawFocusNote && onSaveFocusFeedback && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (isReplying) {
                                  setReplyingNoteId(null);
                                  setReplyDraft('');
                                } else {
                                  setReplyingNoteId(item.id);
                                  setReplyDraft(item.rawFocusNote?.supervisorReply || '');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Tanggapi
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleResolveFocus(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Selesai
                            </button>
                          </>
                        )}

                        {item.relatedSpk && item.kind === 'overdue_spk' && (
                          <button
                            type="button"
                            onClick={() => onJumpToSpk(item.relatedSpk!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Buka SPK
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}

                        {item.targetTab && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(item.targetTab as MonitoringSubTab)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                          >
                            Lihat Modul
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isReplying && (
                      <div className="pt-1 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          placeholder="Tulis arahan / tindak lanjut untuk kendala ini..."
                          className="flex-1 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50/40 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                        />
                        <button
                          type="button"
                          disabled={isBusy || !replyDraft.trim()}
                          onClick={() => handleInboxReply(item)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          <Send className="w-3 h-3" />
                          Kirim
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 2. EARLY WARNING */}
      {section === 'earlyWarning' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Peringatan Dini SPK Berisiko Telat</h3>
              <p className="text-[11px] text-slate-500">
                Mendeteksi SPK aktif yang mendekati Target Design dengan progres tertinggal atau memiliki tahap jadwal yang macet.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Rentang deteksi:</span>
              {[3, 5, 7, 14].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setWarningWindow(d)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    warningWindow === d
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  ≤ {d} hr
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200 text-[10px] uppercase">
                  <th className="py-2.5 px-3 text-left font-bold">Risiko</th>
                  <th className="py-2.5 px-3 text-left font-bold">SPK / Project</th>
                  <th className="py-2.5 px-3 text-left font-bold">PIC</th>
                  <th className="py-2.5 px-3 text-center font-bold">Target</th>
                  <th className="py-2.5 px-3 text-center font-bold">Progres</th>
                  <th className="py-2.5 px-3 text-left font-bold">Alasan Peringatan</th>
                  <th className="py-2.5 px-3 text-right font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {warnings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-xs text-slate-500">
                      Seluruh SPK aktif berada dalam jalur aman untuk jendela {warningWindow} hari ke depan.
                    </td>
                  </tr>
                ) : (
                  warnings.map((w) => (
                    <tr key={w.spk} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${riskBadgeClass(w.riskLevel)}`}>
                          {w.riskLevel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-indigo-700">{w.spk}</div>
                        <div className="text-[11px] font-semibold text-slate-800">{w.projectName}</div>
                        <div className="text-[10px] text-slate-500">{w.customer}</div>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">{w.pic}</td>
                      <td className="py-2.5 px-3 text-center font-mono whitespace-nowrap">
                        <div className="text-slate-800 font-bold">{w.targetDate}</div>
                        {w.daysRemaining !== null && (
                          <div className={`text-[10px] font-bold ${w.daysRemaining < 0 ? 'text-rose-600' : 'text-amber-700'}`}>
                            {w.daysRemaining < 0 ? `Telat ${Math.abs(w.daysRemaining)} hr` : w.daysRemaining === 0 ? 'Hari ini' : `Sisa ${w.daysRemaining} hr`}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center min-w-[92px]">
                        <div className="font-mono font-bold text-slate-800">{w.progressPct}%</div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1">
                          <div
                            className={`h-full rounded-full ${
                              w.progressPct >= 80 ? 'bg-emerald-500' : w.progressPct >= 45 ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                            style={{ width: `${w.progressPct}%` }}
                          />
                        </div>
                        <div className="text-[9.5px] text-slate-500 mt-0.5">{w.doneCount}/{w.totalCount}</div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-700">
                        <ul className="space-y-0.5">
                          {w.reasons.map((r, i) => (
                            <li key={i} className="inline-flex items-start gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
                              <span>{r}</span>
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onJumpToSpk(w.spk)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Buka SPK
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. STAFF SCORECARD */}
      {section === 'scorecard' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Scorecard &amp; Rapor Performa Staff</h3>
              <p className="text-[11px] text-slate-500">
                Bobot penilaian: On-Time SPK 40% · Kepatuhan Fokus Harian 30% · Kualitas/Error 15% · Penyelesaian Delegasi 15%.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                {([
                  { id: 'month', label: 'Bulan Ini' },
                  { id: 'quarter', label: '90 Hari' },
                  { id: 'all', label: 'Semua' },
                ] as Array<{ id: ScorecardPeriod; label: string }>).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setScorePeriod(p.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      scorePeriod === p.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => exportStaffScorecardPdf(scorecards, scorePeriodLabel, actorLabel)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                Cetak Rapor PDF
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200 text-[10px] uppercase">
                  <th className="py-2.5 px-3 text-left font-bold">Staff</th>
                  <th className="py-2.5 px-2 text-center font-bold">Aktif</th>
                  <th className="py-2.5 px-2 text-center font-bold">Overdue</th>
                  <th className="py-2.5 px-2 text-center font-bold">Selesai</th>
                  <th className="py-2.5 px-2 text-center font-bold">On-Time</th>
                  <th className="py-2.5 px-2 text-center font-bold">Fokus Harian</th>
                  <th className="py-2.5 px-2 text-center font-bold">Kendala Open</th>
                  <th className="py-2.5 px-2 text-center font-bold">Error</th>
                  <th className="py-2.5 px-2 text-center font-bold">Delegasi</th>
                  <th className="py-2.5 px-3 text-center font-bold">Skor / Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scorecards.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-xs text-slate-500">
                      Belum ada akun staff aktif.
                    </td>
                  </tr>
                ) : (
                  scorecards.map((r) => (
                    <tr key={r.staff.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900">{r.staff.name}</div>
                        <div className="text-[10px] text-slate-500">{r.staff.role}</div>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-800">{r.activeSpkCount}</td>
                      <td className="py-2.5 px-2 text-center font-mono">
                        <span className={r.overdueSpkCount > 0 ? 'text-rose-600 font-bold' : 'text-slate-400'}>
                          {r.overdueSpkCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-700">{r.completedSpkCount}</td>
                      <td className="py-2.5 px-2 text-center font-mono font-bold text-emerald-700">{r.onTimeRatePct}%</td>
                      <td className="py-2.5 px-2 text-center font-mono">
                        <span className="font-bold text-indigo-700">{r.focusCompliancePct}%</span>
                        <span className="text-[10px] text-slate-400 ml-1">({r.focusNotesCount})</span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono">
                        <span className={r.kendalaOpenCount > 0 ? 'text-rose-600 font-bold' : 'text-slate-400'}>
                          {r.kendalaOpenCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono">
                        <span className={r.errorCount > 0 ? 'text-amber-700 font-bold' : 'text-slate-400'}>
                          {r.errorCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-700">
                        {r.delegationTotal > 0 ? `${r.delegationClosed}/${r.delegationTotal}` : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className="font-mono font-extrabold text-slate-900 mr-1.5">{r.compositeScore}</span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${gradeBadgeClass(r.grade)}`}>
                          {r.grade}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. UNIFIED ACTION TRACKER */}
      {section === 'tracker' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Tracker Komitmen Lintas-Modul</h3>
                <p className="text-[11px] text-slate-500">
                  Gabungan tindak lanjut dari Meeting Brief, Fokus Harian, Delegasi 4M+1E, Delay RCA, dan FMEA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportActionTrackerPdf(filteredTracker, actorLabel)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                Cetak Tracker PDF
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={trackerSource}
                onChange={(e) => setTrackerSource(e.target.value as 'ALL' | UnifiedActionSource)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ALL">Semua Sumber</option>
                <option value="Meeting Brief">Meeting Brief</option>
                <option value="Fokus Harian">Fokus Harian</option>
                <option value="Delegasi 4M+1E">Delegasi 4M+1E</option>
                <option value="Delay RCA">Delay RCA</option>
                <option value="FMEA">FMEA</option>
              </select>
              <select
                value={trackerStatus}
                onChange={(e) => setTrackerStatus(e.target.value as 'ACTIVE' | 'OVERDUE' | 'DONE' | 'ALL')}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ACTIVE">Belum Selesai</option>
                <option value="OVERDUE">Overdue Saja ({overdueTrackerCount})</option>
                <option value="DONE">Selesai</option>
                <option value="ALL">Semua Status ({trackerAll.length})</option>
              </select>
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={trackerSearch}
                  onChange={(e) => setTrackerSearch(e.target.value)}
                  placeholder="Cari komitmen, PIC, atau SPK..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200 text-[10px] uppercase">
                  <th className="py-2.5 px-3 text-left font-bold">Sumber</th>
                  <th className="py-2.5 px-3 text-left font-bold">Komitmen / Tindak Lanjut</th>
                  <th className="py-2.5 px-2 text-center font-bold">SPK</th>
                  <th className="py-2.5 px-3 text-left font-bold">PIC</th>
                  <th className="py-2.5 px-2 text-center font-bold">Target</th>
                  <th className="py-2.5 px-3 text-center font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTracker.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                      Tidak ada action item yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredTracker.map((it) => (
                    <tr key={it.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {it.source}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{it.title}</div>
                        {it.detail && <div className="text-[10px] text-slate-500 mt-0.5">{it.detail}</div>}
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        {it.relatedSpk ? (
                          <button
                            type="button"
                            onClick={() => onJumpToSpk(it.relatedSpk!)}
                            className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                          >
                            {it.relatedSpk}
                          </button>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">{it.pic}</td>
                      <td className="py-2.5 px-2 text-center font-mono text-[11px] whitespace-nowrap">{it.dueDate || '-'}</td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {it.status === 'done' ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            Selesai
                          </span>
                        ) : it.isOverdue ? (
                          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                            Overdue
                          </span>
                        ) : it.status === 'in_progress' ? (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                            Proses
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            Open
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. LOAD BALANCING */}
      {section === 'balancing' && (
        <div className="space-y-4">
          {balancing.recommendations.length > 0 && (
            <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 space-y-2.5">
              <h3 className="text-xs sm:text-sm font-extrabold text-amber-900 inline-flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-amber-700" />
                Rekomendasi Penyeimbangan Otomatis ({balancing.recommendations.length})
              </h3>
              <div className="space-y-2">
                {balancing.recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className="bg-white rounded-xl border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900">
                        <span className="font-mono text-indigo-700">{rec.project.SPK}</span>
                        <span>· {rec.project['Nama Project']}</span>
                        <span className="text-slate-400">→</span>
                        <span className="text-rose-700">{rec.fromStaff.name}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span className="text-emerald-700">{rec.toStaff.name}</span>
                      </div>
                      <p className="text-[11px] text-slate-600">{rec.reason}</p>
                    </div>
                    {onUpdateProject && (
                      confirmMoveId === rec.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReassignPic(rec.project, rec.toStaff.name, rec.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Ya, Pindahkan
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmMoveId(null)}
                            className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmMoveId(rec.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Pindahkan PIC
                        </button>
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Peta Beban Kerja Tim Engineering</h3>
                <p className="text-[11px] text-slate-500">
                  Rata-rata beban aktif: <strong className="font-mono text-slate-800">{balancing.avgLoad}</strong> SPK / staff.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {balancing.slots.map((slot) => {
                const statusCls =
                  slot.status === 'overload'
                    ? 'border-rose-200 bg-rose-50/40'
                    : slot.status === 'longgar'
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-slate-200 bg-white';
                const badgeCls =
                  slot.status === 'overload'
                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                    : slot.status === 'longgar'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-blue-50 text-blue-800 border-blue-200';
                return (
                  <div key={slot.staff.id} className={`rounded-xl border p-3.5 space-y-2.5 ${statusCls}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">{slot.staff.name}</div>
                        <div className="text-[10px] text-slate-500">{slot.staff.role}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${badgeCls}`}>
                        {slot.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-center">
                      <div className="rounded-lg bg-white border border-slate-200 p-1.5">
                        <div className="text-sm font-extrabold font-mono text-slate-900">{slot.activeCount}</div>
                        <div className="text-[9.5px] text-slate-500">SPK Aktif</div>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-1.5">
                        <div className={`text-sm font-extrabold font-mono ${slot.overdueCount > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                          {slot.overdueCount}
                        </div>
                        <div className="text-[9.5px] text-slate-500">Overdue</div>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-1.5">
                        <div className="text-sm font-extrabold font-mono text-indigo-700">{slot.openDelegations}</div>
                        <div className="text-[9.5px] text-slate-500">Delegasi</div>
                      </div>
                    </div>

                    {slot.activeProjects.length > 0 && onUpdateProject && (
                      <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
                        <p className="text-[10px] font-bold text-slate-500 uppercase">Pindah cepat SPK:</p>
                        {slot.activeProjects.slice(0, 3).map((p) => {
                          const targetKey = `${slot.staff.id}_${p.SPK}`;
                          const chosen = manualSpkMove[targetKey] || '';
                          return (
                            <div key={p.SPK} className="flex items-center gap-1 text-[10px]">
                              <button
                                type="button"
                                onClick={() => onJumpToSpk(p.SPK)}
                                className="font-mono font-bold text-indigo-700 hover:underline truncate max-w-[90px] cursor-pointer"
                                title={p['Nama Project']}
                              >
                                {p.SPK}
                              </button>
                              <select
                                value={chosen}
                                onChange={(e) => setManualSpkMove((prev) => ({ ...prev, [targetKey]: e.target.value }))}
                                className="flex-1 px-1.5 py-1 rounded border border-slate-200 bg-white text-[10px]"
                              >
                                <option value="">→ Pilih PIC baru</option>
                                {balancing.slots
                                  .filter((s) => s.staff.id !== slot.staff.id)
                                  .map((s) => (
                                    <option key={s.staff.id} value={s.staff.name}>
                                      {s.staff.name} ({s.activeCount})
                                    </option>
                                  ))}
                              </select>
                              {chosen && (
                                <button
                                  type="button"
                                  onClick={() => handleReassignPic(p, chosen, targetKey)}
                                  className="px-2 py-1 rounded bg-slate-900 text-white font-bold cursor-pointer"
                                >
                                  OK
                                </button>
                              )}
                            </div>
                          );
                        })}
                        {slot.activeProjects.length > 3 && (
                          <p className="text-[10px] text-slate-400">+{slot.activeProjects.length - 3} SPK aktif lainnya</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 6. EXECUTIVE ONE-PAGER & DIGEST */}
      {section === 'onePager' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Executive One-Pager &amp; Ringkasan Siap Kirim</h3>
              <p className="text-[11px] text-slate-500">
                Salin teks ringkas untuk WhatsApp/Email direksi atau cetak PDF 1 halaman rapi untuk bahan rapat manajemen.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyDigest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {copiedDigest ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedDigest ? 'Tersalin!' : 'Salin Teks WA/Email'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportExecutiveOnePagerPdf({
                    projects,
                    warnings,
                    inboxItems,
                    scorecards,
                    recommendations: balancing.recommendations,
                    preparedBy: actorLabel,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Cetak One-Pager PDF</span>
              </button>
            </div>
          </div>

          <div className="p-4">
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-4">
              {digestText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
