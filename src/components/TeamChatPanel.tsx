import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Send,
  Users,
  MessageCircle,
  Hash,
  Reply,
  Trash2,
  FolderKanban,
  Pencil,
  Check,
  AtSign,
  Lock,
  Sparkles,
  UserCheck,
  Clock,
  Search,
  ExternalLink
} from 'lucide-react';
import {
  ActiveSessionPresence,
  EngineeringProject,
  TeamChatMessage,
  UserRole
} from '../types/engineering';
import { TEAM_CHAT_RETENTION_DAYS } from '../firebase/firestoreService';
import { isGuestRole } from '../utils/roleAccess';
import { AppLanguage, useI18n } from '../utils/i18n';

interface TeamChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  messages: TeamChatMessage[];
  onlineSessions: ActiveSessionPresence[];
  currentSessionId: string;
  currentIdentityKey: string;
  currentDisplayName: string;
  currentRole: UserRole;
  viewerNickname: string;
  onChangeViewerNickname: (name: string) => void;
  projects: EngineeringProject[];
  activeRoomId: string;
  onSelectRoom: (roomId: string) => void;
  onSendMessage: (payload: {
    roomId: string;
    text: string;
    recipientKey?: string;
    recipientName?: string;
    relatedSpk?: string;
    replyTo?: TeamChatMessage | null;
  }) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onJumpToSpk?: (spk: string) => void;
  unreadByRoom: Record<string, number>;
}

export function getPresenceIdentityKey(session: Pick<ActiveSessionPresence, 'sessionId' | 'staffId'>): string {
  return session.staffId && session.staffId !== 'viewer' && session.staffId !== 'tamu'
    ? `stf_${session.staffId}`
    : `ses_${session.sessionId}`;
}

export function buildDirectRoomId(keyA: string, keyB: string): string {
  return `dm__${[keyA, keyB].sort().join('__')}`;
}

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  Manager: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
  Supervisor: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
  Lead: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
  Designer: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  Drafter: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  Viewer: 'bg-slate-600/40 text-slate-300 border-slate-500/40',
  Tamu: 'bg-teal-500/20 text-teal-200 border-teal-400/40'
};

const ROLE_LIGHT_BADGE: Record<UserRole, string> = {
  Manager: 'bg-purple-100 text-purple-800 border-purple-200',
  Supervisor: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  Lead: 'bg-blue-100 text-blue-800 border-blue-200',
  Designer: 'bg-amber-100 text-amber-800 border-amber-200',
  Drafter: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Viewer: 'bg-slate-200 text-slate-700 border-slate-300',
  Tamu: 'bg-teal-50 text-teal-800 border-teal-200'
};

function getViewLabel(
  view: ActiveSessionPresence['currentView'],
  tr: (idText: string, enText: string, jaText: string) => string
): string {
  switch (view) {
    case 'monitoring':
      return tr('Monitoring Drawing', 'Drawing Monitor', '図面監視');
    case 'standartPart':
      return tr('Serah Terima Std Part', 'Std Part Handover', '標準部品引渡し');
    case 'barcodes':
      return tr('Barcode Kastamer', 'Customer Barcodes', '顧客バーコード');
    case 'kpi':
      return tr('Dashboard KPI CDR', 'KPI CDR Dashboard', 'KPI CDR ダッシュボード');
    case 'appsScript':
      return tr('GAS Code', 'GAS Code', 'GASコード');
  }
}

function getLocaleForLang(lang: AppLanguage): string {
  if (lang === 'en') return 'en-US';
  if (lang === 'ja') return 'ja-JP';
  return 'id-ID';
}

function formatMessageTime(iso: string, lang: AppLanguage): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(getLocaleForLang(lang), { hour: '2-digit', minute: '2-digit' });
}

function formatMessageDay(
  iso: string,
  lang: AppLanguage,
  tr: (idText: string, enText: string, jaText: string) => string
): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  if (
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  ) {
    return tr('Hari ini', 'Today', '今日');
  }
  return d.toLocaleDateString(getLocaleForLang(lang), {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export const TeamChatPanel: React.FC<TeamChatPanelProps> = ({
  isOpen,
  onClose,
  messages,
  onlineSessions,
  currentSessionId,
  currentIdentityKey,
  currentDisplayName,
  currentRole,
  viewerNickname,
  onChangeViewerNickname,
  projects,
  activeRoomId,
  onSelectRoom,
  onSendMessage,
  onDeleteMessage,
  onJumpToSpk,
  unreadByRoom
}) => {
  const { lang, tr, formatStatus, formatRole } = useI18n();
  const [draftText, setDraftText] = useState('');
  const [selectedSpk, setSelectedSpk] = useState('');
  const [spkSearchQuery, setSpkSearchQuery] = useState('');
  const [showSpkPicker, setShowSpkPicker] = useState(false);
  const [replyTarget, setReplyTarget] = useState<TeamChatMessage | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isEditingViewerName, setIsEditingViewerName] = useState(false);
  const [tempViewerName, setTempViewerName] = useState(viewerNickname);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setTempViewerName(viewerNickname);
  }, [viewerNickname]);

  // Deduplicate other online peers by identity key (merge multi-tab same staff)
  const onlinePeers = useMemo(() => {
    const map = new Map<
      string,
      {
        identityKey: string;
        session: ActiveSessionPresence;
        isSelf: boolean;
        tabCount: number;
      }
    >();

    onlineSessions.forEach((sess) => {
      const idKey = getPresenceIdentityKey(sess);
      const isSelf = idKey === currentIdentityKey || sess.sessionId === currentSessionId;
      const existing = map.get(idKey);
      if (!existing) {
        map.set(idKey, { identityKey: idKey, session: sess, isSelf, tabCount: 1 });
      } else {
        existing.tabCount += 1;
        if (sess.status === 'editing' && existing.session.status !== 'editing') {
          existing.session = sess;
        }
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? 1 : -1;
      if (a.session.status !== b.session.status) return a.session.status === 'editing' ? -1 : 1;
      const aGuest = isGuestRole(a.session.role) ? 1 : 0;
      const bGuest = isGuestRole(b.session.role) ? 1 : 0;
      if (aGuest !== bGuest) return aGuest - bGuest;
      return a.session.staffName.localeCompare(b.session.staffName);
    });
  }, [onlineSessions, currentIdentityKey, currentSessionId]);

  const otherOnlinePeers = useMemo(() => onlinePeers.filter((p) => !p.isSelf), [onlinePeers]);

  // Identify selected DM partner metadata if activeRoomId is a DM room
  const activeDmInfo = useMemo(() => {
    if (activeRoomId === 'global') return null;
    const matchedPeer = otherOnlinePeers.find(
      (p) => buildDirectRoomId(currentIdentityKey, p.identityKey) === activeRoomId
    );
    if (matchedPeer) {
      return {
        identityKey: matchedPeer.identityKey,
        name: matchedPeer.session.staffName,
        role: matchedPeer.session.role,
        isOnline: true,
        status: matchedPeer.session.status,
        currentView: matchedPeer.session.currentView,
        editingTarget: matchedPeer.session.editingTarget
      };
    }

    // Fallback from existing chat messages if peer went offline
    const sampleMsg = messages.find((m) => m.roomId === activeRoomId);
    if (sampleMsg) {
      const senderKey =
        sampleMsg.senderStaffId !== 'viewer' && sampleMsg.senderStaffId !== 'tamu'
          ? `stf_${sampleMsg.senderStaffId}`
          : `ses_${sampleMsg.senderSessionId}`;
      const isMeSender = senderKey === currentIdentityKey;
      return {
        identityKey: isMeSender ? sampleMsg.recipientKey || '' : senderKey,
        name: isMeSender
          ? sampleMsg.recipientName || tr('Rekan Tim', 'Teammate', 'チームメンバー')
          : sampleMsg.senderName,
        role: isMeSender ? ('Viewer' as UserRole) : sampleMsg.senderRole,
        isOnline: false,
        status: 'online' as const,
        currentView: 'monitoring' as const,
        editingTarget: undefined
      };
    }

    return null;
  }, [activeRoomId, otherOnlinePeers, currentIdentityKey, messages, tr]);

  const roomMessages = useMemo(
    () => messages.filter((m) => m.roomId === activeRoomId),
    [messages, activeRoomId]
  );

  const selectedSpkProject = useMemo(
    () => (selectedSpk ? projects.find((p) => p.SPK === selectedSpk) || null : null),
    [projects, selectedSpk]
  );

  const filteredSpkProjects = useMemo(() => {
    const q = spkSearchQuery.trim().toLowerCase();
    const sorted = [...projects].sort((a, b) => {
      const rank = (status?: string) =>
        status === 'In Progress' || status === 'Revisi' ? 0 : status === 'Selesai' ? 1 : 2;
      const diff = rank(a.Status) - rank(b.Status);
      if (diff !== 0) return diff;
      return (a.SPK || '').localeCompare(b.SPK || '');
    });
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        (p.SPK || '').toLowerCase().includes(q) ||
        (p['Nama Project'] || '').toLowerCase().includes(q) ||
        (p.Customer || '').toLowerCase().includes(q) ||
        (p.PIC || '').toLowerCase().includes(q)
    );
  }, [projects, spkSearchQuery]);

  // Scroll to bottom when panel opens, room changes, or messages arrive
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, activeRoomId, roomMessages.length]);

  if (!isOpen) return null;

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = draftText.trim();
    if (!cleanText || isSending) return;

    setIsSending(true);
    try {
      await onSendMessage({
        roomId: activeRoomId,
        text: cleanText,
        recipientKey: activeDmInfo?.identityKey,
        recipientName: activeDmInfo?.name,
        relatedSpk: selectedSpk || undefined,
        replyTo: replyTarget
      });
      setDraftText('');
      setReplyTarget(null);
      setSelectedSpk('');
      setSpkSearchQuery('');
      setShowSpkPicker(false);
    } finally {
      setIsSending(false);
    }
  };

  const handleInsertMention = (name: string) => {
    const prefix = draftText && !draftText.endsWith(' ') ? `${draftText} ` : draftText;
    setDraftText(`${prefix}@${name} `);
    textareaRef.current?.focus();
  };

  const handleSaveViewerNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tempViewerName.trim();
    onChangeViewerNickname(cleaned);
    setIsEditingViewerName(false);
  };

  const editingOnlineCount = onlinePeers.filter((p) => p.session.status === 'editing').length;

  return (
    <div
      className="fixed inset-0 z-[165] flex justify-end bg-slate-950/60 backdrop-blur-[2px] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={tr('Chat Real-Time Tim Online', 'Real-Time Team Chat', 'リアルタイムチームチャット')}
        className="w-full sm:max-w-md md:max-w-lg h-full bg-slate-50 shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Dark Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white px-4 py-3.5 border-b border-white/10 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
                <MessageCircle className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-extrabold tracking-tight truncate">
                    {tr('Chat Tim Online', 'Online Team Chat', 'オンラインチームチャット')}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {onlinePeers.length} {tr('Online', 'Online', 'オンライン')}
                  </span>
                  {editingOnlineCount > 0 && (
                    <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                      {editingOnlineCount} {tr('Edit', 'Editing', '編集中')}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-indigo-200/80 truncate">
                  {tr('Terhubung sebagai', 'Connected as', '接続中:')}{' '}
                  <span className="font-bold text-cyan-300">{currentDisplayName}</span> ({formatRole(currentRole)})
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Tutup Chat', 'Close Chat', 'チャットを閉じる')}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition active:scale-95 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Optional Guest Display Name Setter */}
          {isGuestRole(currentRole) && (
            <div className="mt-2.5 pt-2.5 border-t border-white/10">
              {isEditingViewerName ? (
                <form onSubmit={handleSaveViewerNickname} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={tempViewerName}
                    onChange={(e) => setTempViewerName(e.target.value)}
                    placeholder={tr(
                      'Ketik nama Anda (mis. Budi - Produksi)...',
                      'Enter your name (e.g. Budi - Production)...',
                      'お名前を入力（例：Budi - 製造部）...'
                    )}
                    maxLength={40}
                    autoFocus
                    className="flex-1 bg-slate-950/80 border border-cyan-400/50 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{tr('Simpan', 'Save', '保存')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingViewerName(false);
                      setTempViewerName(viewerNickname);
                    }}
                    className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                  >
                    {tr('Batal', 'Cancel', 'キャンセル')}
                  </button>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px] bg-slate-950/45 border border-white/10 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-300 truncate">
                    {tr('Nama tampilan chat Anda:', 'Your chat display name:', 'チャット表示名:')}{' '}
                    <strong className="text-white">{currentDisplayName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingViewerName(true)}
                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-bold shrink-0"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{tr('Ganti Nama', 'Rename', '名前変更')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Room & Online Teammates Switcher */}
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-200/75 flex items-center gap-1">
                <Users className="w-3 h-3" />
                {tr('Pilih Ruang / Chat Langsung User Online', 'Select Room / Direct Chat Online Users', 'ルーム選択 / オンライン個別チャット')}
              </span>
              {otherOnlinePeers.length > 0 && (
                <span className="text-[10px] text-emerald-300/90 font-semibold">
                  {tr('Klik nama untuk DM', 'Click name for DM', '名前クリックでDM')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {/* Global Team Room */}
              <button
                type="button"
                onClick={() => onSelectRoom('global')}
                className={`relative shrink-0 px-3 py-2 rounded-xl border text-left transition flex items-center gap-2 ${
                  activeRoomId === 'global'
                    ? 'bg-white text-slate-900 border-white shadow-md'
                    : 'bg-slate-900/70 text-slate-200 border-white/15 hover:bg-white/10'
                }`}
              >
                <Hash
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeRoomId === 'global' ? 'text-indigo-600' : 'text-cyan-300'
                  }`}
                />
                <div className="leading-tight">
                  <p className="text-xs font-extrabold whitespace-nowrap">
                    {tr('Semua Online', 'All Online', '全員オンライン')}
                  </p>
                  <p
                    className={`text-[9px] font-semibold whitespace-nowrap ${
                      activeRoomId === 'global' ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {tr('Grup Tim Engineering', 'Engineering Team Group', 'エンジニアリング全体')}
                  </p>
                </div>
                {(unreadByRoom['global'] || 0) > 0 && activeRoomId !== 'global' && (
                  <span className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow">
                    {unreadByRoom['global']}
                  </span>
                )}
              </button>

              {/* Individual Online Teammates */}
              {otherOnlinePeers.map((peer) => {
                const dmRoomId = buildDirectRoomId(currentIdentityKey, peer.identityKey);
                const isSelected = activeRoomId === dmRoomId;
                const unreadCount = unreadByRoom[dmRoomId] || 0;
                const isEditing = peer.session.status === 'editing';

                return (
                  <button
                    key={peer.identityKey}
                    type="button"
                    onClick={() => onSelectRoom(dmRoomId)}
                    title={`${peer.session.staffName} (${formatRole(peer.session.role)}) • ${
                      isEditing
                        ? tr(
                            `Sedang edit: ${peer.session.editingTarget || 'Data'}`,
                            `Editing: ${peer.session.editingTarget || 'Data'}`,
                            `編集中: ${peer.session.editingTarget || 'データ'}`
                          )
                        : tr(
                            `Di halaman ${getViewLabel(peer.session.currentView, tr)}`,
                            `On ${getViewLabel(peer.session.currentView, tr)}`,
                            `${getViewLabel(peer.session.currentView, tr)}を閲覧中`
                          )
                    }`}
                    className={`relative shrink-0 px-2.5 py-2 rounded-xl border text-left transition flex items-center gap-2 max-w-[185px] ${
                      isSelected
                        ? 'bg-cyan-50 border-cyan-300 text-slate-900 shadow-md'
                        : 'bg-slate-900/70 border-white/15 text-slate-100 hover:bg-white/10'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`w-7 h-7 rounded-lg text-[10px] font-extrabold flex items-center justify-center border ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-500'
                            : ROLE_BADGE_STYLES[peer.session.role]
                        }`}
                      >
                        {peer.session.staffName.slice(0, 2).toUpperCase()}
                      </div>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                          isSelected ? 'border-cyan-50' : 'border-slate-900'
                        } ${isEditing ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`}
                      />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <p className="text-[11px] font-bold truncate">{peer.session.staffName}</p>
                      <p
                        className={`text-[9px] font-semibold truncate ${
                          isSelected
                            ? isEditing
                              ? 'text-amber-700'
                              : 'text-slate-600'
                            : isEditing
                            ? 'text-amber-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {isEditing
                          ? tr('Sedang Edit', 'Editing', '編集中')
                          : formatRole(peer.session.role)}
                      </p>
                    </div>
                    {unreadCount > 0 && !isSelected && (
                      <span className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}

              {otherOnlinePeers.length === 0 && (
                <div className="px-3 py-2 rounded-xl bg-slate-900/40 border border-white/10 text-[11px] text-slate-400 whitespace-nowrap">
                  {tr(
                    'Belum ada user lain yang online saat ini',
                    'No other users are currently online',
                    '現在オンラインの他ユーザーはいません'
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Active Room Context Banner */}
        <div className="px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          {activeRoomId === 'global' ? (
            <div className="flex items-center gap-2 min-w-0">
              <Hash className="w-4 h-4 text-indigo-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-800 truncate">
                  {tr(
                    'Obrolan Grup — Semua User Online',
                    'Group Chat — All Online Users',
                    'グループチャット — オンライン全員'
                  )}
                </p>
                <p className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>
                    {tr(
                      `Histori chat otomatis terhapus setelah ${TEAM_CHAT_RETENTION_DAYS} hari`,
                      `Chat history auto-deletes after ${TEAM_CHAT_RETENTION_DAYS} days`,
                      `チャット履歴は${TEAM_CHAT_RETENTION_DAYS}日後に自動削除されます`
                    )}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-extrabold text-slate-800 truncate">
                    {tr(
                      `Chat Pribadi dengan ${activeDmInfo?.name || 'Rekan Tim'}`,
                      `Private Chat with ${activeDmInfo?.name || 'Teammate'}`,
                      `${activeDmInfo?.name || 'チームメンバー'}との個別チャット`
                    )}
                  </p>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                      activeDmInfo?.isOnline
                        ? activeDmInfo.status === 'editing'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    {activeDmInfo?.isOnline
                      ? activeDmInfo.status === 'editing'
                        ? tr('Sedang Edit', 'Editing', '編集中')
                        : tr('Online', 'Online', 'オンライン')
                      : tr('Offline', 'Offline', 'オフライン')}
                  </span>
                </div>
                {activeDmInfo?.isOnline && activeDmInfo.editingTarget ? (
                  <p className="text-[10px] text-amber-700 font-medium truncate">
                    {tr('Aktivitas:', 'Activity:', '作業内容:')} {activeDmInfo.editingTarget}
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>
                      {tr(
                        `Auto-hapus setelah ${TEAM_CHAT_RETENTION_DAYS} hari`,
                        `Auto-delete after ${TEAM_CHAT_RETENTION_DAYS} days`,
                        `${TEAM_CHAT_RETENTION_DAYS}日後に自動削除`
                      )}
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}

          {otherOnlinePeers.length > 0 && activeRoomId === 'global' && (
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              {otherOnlinePeers.slice(0, 3).map((peer) => (
                <button
                  key={peer.identityKey}
                  type="button"
                  onClick={() => handleInsertMention(peer.session.staffName)}
                  title={`${tr('Mention', 'Mention', 'メンション')} @${peer.session.staffName}`}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 text-[10px] font-bold flex items-center gap-0.5 transition"
                >
                  <AtSign className="w-2.5 h-2.5" />
                  <span className="max-w-[60px] truncate">{peer.session.staffName.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 bg-slate-100/75">
          {roomMessages.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-6 py-8">
              <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3 shadow-sm">
                <Sparkles className="w-6 h-6" />
              </div>
              <p className="text-sm font-extrabold text-slate-700">
                {activeRoomId === 'global'
                  ? tr('Belum ada pesan di Obrolan Tim', 'No messages in Team Chat yet', 'チームチャットにまだメッセージはありません')
                  : tr(
                      `Mulai obrolan dengan ${activeDmInfo?.name || 'rekan online'}`,
                      `Start a chat with ${activeDmInfo?.name || 'online teammate'}`,
                      `${activeDmInfo?.name || 'オンラインメンバー'}とチャットを開始`
                    )}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs leading-relaxed">
                {tr(
                  'Kirim pesan koordinasi drawing, cek revisi, atau tautkan nomor SPK agar rekan yang sedang online langsung melihatnya secara real-time.',
                  'Send drawing coordination messages, check revisions, or link an SPK number so online teammates see it immediately in real time.',
                  '図面の連絡、改訂確認、またはSPK番号の添付を送信すると、オンラインのチームメンバーへリアルタイムで通知されます。'
                )}
              </p>
            </div>
          ) : (
            roomMessages.map((msg, idx) => {
              const senderKey =
                msg.senderStaffId !== 'viewer' && msg.senderStaffId !== 'tamu'
                  ? `stf_${msg.senderStaffId}`
                  : `ses_${msg.senderSessionId}`;
              const isMine =
                senderKey === currentIdentityKey || msg.senderSessionId === currentSessionId;
              const prevMsg = idx > 0 ? roomMessages[idx - 1] : null;
              const dayLabel = formatMessageDay(msg.createdAt, lang, tr);
              const prevDayLabel = prevMsg ? formatMessageDay(prevMsg.createdAt, lang, tr) : '';
              const showDayDivider = dayLabel && dayLabel !== prevDayLabel;
              const canDelete = isMine || currentRole === 'Manager';

              const linkedProj = msg.relatedSpk
                ? projects.find((p) => p.SPK === msg.relatedSpk)
                : undefined;

              return (
                <React.Fragment key={msg.id}>
                  {showDayDivider && (
                    <div className="flex items-center justify-center my-2">
                      <span className="px-3 py-0.5 rounded-full bg-slate-200/90 text-slate-600 text-[10px] font-bold">
                        {dayLabel}
                      </span>
                    </div>
                  )}

                  <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    {/* Sender label */}
                    <div
                      className={`flex items-center gap-1.5 mb-1 px-1 ${
                        isMine ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <span className="text-[11px] font-extrabold text-slate-700">
                        {isMine ? `${msg.senderName} ${tr('(Anda)', '(You)', '(自分)')}` : msg.senderName}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                          ROLE_LIGHT_BADGE[msg.senderRole] || ROLE_LIGHT_BADGE.Viewer
                        }`}
                      >
                        {formatRole(msg.senderRole)}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {formatMessageTime(msg.createdAt, lang)}
                      </span>
                    </div>

                    {/* Message Bubble */}
                    <div className={`group flex items-end gap-1.5 max-w-[88%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 shadow-sm border text-xs leading-relaxed break-words ${
                          isMine
                            ? 'bg-gradient-to-br from-indigo-600 to-blue-700 text-white border-indigo-500 rounded-tr-sm'
                            : 'bg-white text-slate-800 border-slate-200 rounded-tl-sm'
                        }`}
                      >
                        {msg.replyToSender && (
                          <div
                            className={`mb-2 px-2.5 py-1.5 rounded-xl border-l-2 text-[11px] ${
                              isMine
                                ? 'bg-slate-950/25 border-cyan-300 text-indigo-100'
                                : 'bg-slate-100 border-indigo-500 text-slate-600'
                            }`}
                          >
                            <p className="font-bold text-[10px] truncate">{msg.replyToSender}</p>
                            <p className="truncate opacity-85">{msg.replyToPreview}</p>
                          </div>
                        )}

                        {msg.relatedSpk && (
                          <button
                            type="button"
                            onClick={() => onJumpToSpk && onJumpToSpk(msg.relatedSpk!)}
                            className={`mb-2 w-full text-left px-2.5 py-2 rounded-xl border transition flex items-start justify-between gap-2 ${
                              isMine
                                ? 'bg-white/15 hover:bg-white/25 text-white border-white/25'
                                : 'bg-indigo-50/90 hover:bg-indigo-100 text-slate-800 border-indigo-200'
                            }`}
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <FolderKanban
                                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                  isMine ? 'text-cyan-200' : 'text-indigo-600'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`text-[11px] font-black tabular-nums ${
                                      isMine ? 'text-cyan-100' : 'text-indigo-900'
                                    }`}
                                  >
                                    {msg.relatedSpk}
                                  </span>
                                  {linkedProj?.Status && (
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold border ${
                                        isMine
                                          ? 'bg-white/15 text-white border-white/25'
                                          : linkedProj.Status === 'Selesai'
                                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                          : linkedProj.Status === 'Revisi'
                                          ? 'bg-amber-100 text-amber-800 border-amber-200'
                                          : linkedProj.Status === 'Batal'
                                          ? 'bg-rose-100 text-rose-800 border-rose-200'
                                          : 'bg-blue-100 text-blue-800 border-blue-200'
                                      }`}
                                    >
                                      {formatStatus(linkedProj.Status)}
                                    </span>
                                  )}
                                </div>
                                {linkedProj ? (
                                  <>
                                    <p
                                      className={`text-[11px] font-bold truncate mt-0.5 ${
                                        isMine ? 'text-white' : 'text-slate-900'
                                      }`}
                                    >
                                      {linkedProj['Nama Project']}
                                    </p>
                                    <p
                                      className={`text-[10px] truncate ${
                                        isMine ? 'text-indigo-100/85' : 'text-slate-500'
                                      }`}
                                    >
                                      {linkedProj.Customer}
                                      {linkedProj.PIC ? ` • PIC: ${linkedProj.PIC}` : ''}
                                    </p>
                                  </>
                                ) : (
                                  <p
                                    className={`text-[10px] ${
                                      isMine ? 'text-indigo-100/80' : 'text-slate-500'
                                    }`}
                                  >
                                    {tr('Proyek SPK tertaut', 'Linked SPK project', '紐付けSPK案件')}
                                  </p>
                                )}
                              </div>
                            </div>
                            {onJumpToSpk && (
                              <span
                                className={`inline-flex items-center gap-0.5 text-[9px] font-extrabold shrink-0 mt-0.5 ${
                                  isMine ? 'text-cyan-200' : 'text-indigo-600'
                                }`}
                              >
                                <span>{tr('Buka', 'Open', '開く')}</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </button>
                        )}

                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      </div>

                      {/* Quick Actions */}
                      <div className="flex flex-col gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget(msg);
                            textareaRef.current?.focus();
                          }}
                          title={tr('Balas pesan ini', 'Reply to this message', 'このメッセージに返信')}
                          className="p-1.5 rounded-lg bg-white hover:bg-indigo-50 text-slate-500 hover:text-indigo-600 border border-slate-200 shadow-xs"
                        >
                          <Reply className="w-3 h-3" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteMessage(msg.id)}
                            title={tr('Hapus pesan', 'Delete message', 'メッセージを削除')}
                            className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 shadow-xs"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Composer Area */}
        <div className="bg-white border-t border-slate-200 px-3.5 py-3 space-y-2 shrink-0 pb-safe">
          {/* Reply Quote Preview */}
          {replyTarget && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold text-indigo-700">
                  {tr('Membalas', 'Replying to', '返信先:')} {replyTarget.senderName}:
                </p>
                <p className="text-[11px] text-slate-600 truncate">{replyTarget.text}</p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-indigo-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Searchable SPK Link Picker Drawer */}
          {showSpkPicker && (
            <div className="bg-slate-50 border border-indigo-200 rounded-xl p-2.5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-indigo-900">
                  <FolderKanban className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>{tr('Pilih SPK Proyek untuk Disertakan', 'Select Project SPK to Attach', '添付するSPK案件を選択')}</span>
                </div>
                <div className="flex items-center gap-1">
                  {selectedSpk && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSpk('');
                        setShowSpkPicker(false);
                      }}
                      className="px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold"
                    >
                      {tr('Tanpa SPK', 'No SPK', 'SPKなし')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowSpkPicker(false)}
                    aria-label={tr('Tutup pemilih SPK', 'Close SPK picker', 'SPK選択を閉じる')}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={spkSearchQuery}
                  onChange={(e) => setSpkSearchQuery(e.target.value)}
                  placeholder={tr(
                    'Cari nomor SPK, nama project, customer, atau PIC...',
                    'Search SPK number, project name, customer, or PIC...',
                    'SPK番号・案件名・顧客名・担当者で検索...'
                  )}
                  className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {spkSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setSpkSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                {filteredSpkProjects.length === 0 ? (
                  <div className="py-4 text-center text-[11px] text-slate-500">
                    {tr(
                      'Tidak ada SPK yang cocok dengan pencarian Anda.',
                      'No SPK projects match your search.',
                      '検索条件に一致するSPKがありません。'
                    )}
                  </div>
                ) : (
                  filteredSpkProjects.slice(0, 40).map((p) => {
                    const isPicked = selectedSpk === p.SPK;
                    return (
                      <button
                        key={p.SPK}
                        type="button"
                        onClick={() => {
                          setSelectedSpk(p.SPK);
                          setShowSpkPicker(false);
                          textareaRef.current?.focus();
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg border transition flex items-start justify-between gap-2 ${
                          isPicked
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white hover:bg-indigo-50/70 text-slate-800 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[11px] font-black tabular-nums ${
                                isPicked ? 'text-cyan-200' : 'text-indigo-700'
                              }`}
                            >
                              {p.SPK}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                isPicked
                                  ? 'bg-white/15 text-white border-white/30'
                                  : p.Status === 'Selesai'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : p.Status === 'Revisi'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : p.Status === 'Batal'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}
                            >
                              {formatStatus(p.Status)}
                            </span>
                          </div>
                          <p className="text-[11px] font-bold truncate mt-0.5">{p['Nama Project']}</p>
                          <p
                            className={`text-[10px] truncate ${
                              isPicked ? 'text-indigo-100' : 'text-slate-500'
                            }`}
                          >
                            {p.Customer}
                            {p.PIC ? ` • PIC: ${p.PIC}` : ''}
                          </p>
                        </div>
                        {isPicked && <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Selected SPK Preview Card above composer */}
          {selectedSpkProject && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
              <div className="flex items-start gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-black text-emerald-900 tabular-nums">
                      {selectedSpkProject.SPK}
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-white text-emerald-800 border border-emerald-200 text-[9px] font-bold">
                      {formatStatus(selectedSpkProject.Status)}
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-800 truncate">
                    {selectedSpkProject['Nama Project']}
                  </p>
                  <p className="text-[10px] text-slate-600 truncate">
                    {selectedSpkProject.Customer}
                    {selectedSpkProject.PIC ? ` • PIC: ${selectedSpkProject.PIC}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpk('')}
                title={tr('Lepas tautan SPK', 'Unlink SPK', 'SPKリンク解除')}
                className="p-1 rounded-lg text-emerald-700 hover:text-rose-700 hover:bg-emerald-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form onSubmit={handleSend} className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => setShowSpkPicker((v) => !v)}
              title={tr('Tautkan SPK Proyek ke pesan', 'Attach Project SPK to message', 'メッセージにSPK案件を添付')}
              className={`min-h-[42px] px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-[11px] font-extrabold whitespace-nowrap transition shrink-0 ${
                showSpkPicker || selectedSpk
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
              }`}
            >
              <FolderKanban className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">
                {selectedSpk ? selectedSpk : tr('Tautkan SPK', 'Link SPK', 'SPK添付')}
              </span>
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              maxLength={1500}
              placeholder={
                activeRoomId === 'global'
                  ? tr(
                      'Ketik pesan ke semua user online... (Enter kirim)',
                      'Type a message to all online users... (Enter to send)',
                      'オンライン全員へメッセージを入力...（Enterで送信）'
                    )
                  : tr(
                      `Pesan ke ${activeDmInfo?.name || 'rekan tim'}...`,
                      `Message to ${activeDmInfo?.name || 'teammate'}...`,
                      `${activeDmInfo?.name || 'メンバー'}へのメッセージ...`
                    )
              }
              className="flex-1 min-h-[42px] max-h-28 resize-none bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm sm:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
            />

            <button
              type="submit"
              disabled={!draftText.trim() || isSending}
              aria-label={tr('Kirim Pesan', 'Send Message', 'メッセージを送信')}
              className="min-w-[44px] min-h-[42px] px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-45 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/20 transition active:scale-95 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{tr('Kirim', 'Send', '送信')}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
