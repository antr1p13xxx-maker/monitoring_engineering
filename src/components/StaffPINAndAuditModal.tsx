import React, { useMemo, useState, useEffect } from 'react';
import {
  ActiveSessionPresence,
  AuditLog,
  RoleAccessConfig,
  RolePermissionKey,
  StaffAccount,
  UserRole
} from '../types/engineering';
import { generateRandomStaffPin } from '../data/initialData';
import {
  ALL_PERMISSIONS_ENABLED,
  CONFIGURABLE_ROLES,
  DEFAULT_ROLE_ACCESS_CONFIG,
  ROLE_PERMISSION_DEFINITIONS,
  isGuestRole,
  normalizeRoleAccessConfig
} from '../utils/roleAccess';
import {
  X,
  Users,
  KeyRound,
  History,
  Eye,
  EyeOff,
  RefreshCw,
  UserPlus,
  Copy,
  Check,
  Search,
  ShieldCheck,
  Trash2,
  Power,
  FileSpreadsheet,
  ArrowRight,
  Lock,
  Activity,
  Smartphone,
  Monitor,
  PenLine,
  Clock,
  Calendar,
  RotateCcw,
  Filter,
  Sliders,
  Save,
  FileDown
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useI18n } from '../utils/i18n';

interface StaffPINAndAuditModalProps {
  isOpen: boolean;
  initialTab?: 'staff' | 'audit' | 'online' | 'permissions';
  onClose: () => void;
  userRole: UserRole;
  activeStaff: StaffAccount | null;
  staffAccounts: StaffAccount[];
  auditLogs: AuditLog[];
  onlineSessions?: ActiveSessionPresence[];
  currentSessionId?: string;
  onAddStaff: (name: string, role: Exclude<UserRole, 'Viewer'>, pin: string) => void;
  onResetStaffPin: (staffId: string, newPin: string) => void;
  onUpdateStaffRole?: (staffId: string, newRole: Exclude<UserRole, 'Viewer'>) => void;
  onToggleStaffActive: (staffId: string) => void;
  onDeleteStaff: (staffId: string) => void;
  roleAccessConfig?: RoleAccessConfig;
  onSaveRoleAccessConfig?: (config: RoleAccessConfig) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  Manager: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  Supervisor: 'bg-amber-100 text-amber-800 border-amber-200',
  Lead: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  Designer: 'bg-sky-100 text-sky-800 border-sky-200',
  Drafter: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Viewer: 'bg-slate-100 text-slate-700 border-slate-200',
  Tamu: 'bg-teal-50 text-teal-800 border-teal-200'
};

const MODULE_BADGE_STYLES: Record<string, string> = {
  Monitoring: 'bg-blue-100 text-blue-800 border-blue-200',
  'Standart Part': 'bg-rose-100 text-rose-800 border-rose-200',
  KPI: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'Staff & PIN': 'bg-violet-100 text-violet-800 border-violet-200'
};

const getViewLabel = (
  view: ActiveSessionPresence['currentView'],
  tr: (idText: string, enText: string, jaText: string) => string
): string => {
  switch (view) {
    case 'monitoring':
      return tr('Monitoring Drawing SPK', 'SPK Drawing Monitor', 'SPK図面監視');
    case 'standartPart':
      return tr('Serah Terima Standart Part', 'Standard Part Handover', '標準部品引渡し');
    case 'barcodes':
      return tr('Barcode Kastamer', 'Customer Barcodes', '顧客バーコード');
    case 'kpi':
      return tr('Dashboard KPI CDR', 'KPI CDR Dashboard', 'KPI CDR ダッシュボード');
    case 'appsScript':
      return tr('Google Apps Script (GAS)', 'Google Apps Script (GAS)', 'Google Apps Script (GAS)');
    default:
      return view;
  }
};

const getPermTranslation = (
  key: RolePermissionKey,
  fallbackLabel: string,
  fallbackDesc: string,
  tr: (idText: string, enText: string, jaText: string) => string
): { label: string; description: string } => {
  switch (key) {
    case 'monitoringSpk':
      return {
        label: tr('Monitoring Drawing SPK', 'SPK Drawing Monitoring', 'SPK図面モニタリング'),
        description: tr(
          'Tabel & kartu daftar proyek engineering beserta progres checklist',
          'Engineering project table & cards with checklist progress',
          '設計案件テーブル・カードとチェックリスト進捗'
        )
      };
    case 'standartPart':
      return {
        label: tr('Serah Terima Standart Part', 'Standard Part Handover', '標準部品引渡し'),
        description: tr(
          'Sub-tab BAST Standart Part & lampiran part (FM-ENG/01-004)',
          'Standard Part BAST sub-tab & part attachments (FM-ENG/01-004)',
          '標準部品受領書サブタブ・部品添付資料（FM-ENG/01-004）'
        )
      };
    case 'delayAnalysis':
      return {
        label: tr('Analisa Keterlambatan (Fishbone)', 'Delay Analysis (Fishbone)', '遅延分析（フィッシュボーン）'),
        description: tr(
          'Tab Fishbone 6M + Environment, Pareto 80/20, Kesimpulan & analisa RCA per SPK',
          'Fishbone 6M + Environment tab, Pareto 80/20, summary & per-SPK RCA analysis',
          'フィッシュボーン6M+環境・パレート80/20・要約・SPK別RCA分析タブ'
        )
      };
    case 'dfmaGuide':
      return {
        label: tr('DFMA & Guide Desain', 'DFMA & Design Guide', 'DFMA・設計ガイド'),
        description: tr(
          'Tab panduan rekayasa DFM/DFA & scorecard kesiapan desain proyek (Viewer tidak dapat melihat)',
          'DFM/DFA engineering guide & design readiness scorecard tab (hidden from Viewer)',
          'DFM/DFA設計ガイド・設計評価スコアカードタブ（Viewer非表示）'
        )
      };
    case 'barcodes':
      return {
        label: tr('Barcode Kastamer & SPK', 'Customer & SPK Barcodes', '顧客・SPKバーコード'),
        description: tr(
          'Halaman QR/Barcode kastamer, scan kamera & lacak progres SPK',
          'Customer QR/Barcode page, camera scan & SPK progress tracking',
          '顧客QR/バーコード、カメラスキャン、SPK進捗追跡画面'
        )
      };
    case 'kpiDashboard':
      return {
        label: tr('Dashboard KPI CDR', 'KPI CDR Dashboard', 'KPI CDR ダッシュボード'),
        description: tr(
          'Halaman Dashboard KPI Departemen Engineering & Matriks KPI',
          'Engineering Department KPI Dashboard & KPI Matrix page',
          'エンジニアリング部門KPIダッシュボード＆KPIマトリックス'
        )
      };
    case 'monitoringCharts':
      return {
        label: tr('Grafik Analitik Monitoring', 'Monitoring Analytics Charts', 'モニタリング分析グラフ'),
        description: tr(
          '3 grafik vertikal performa proyek, beban engineer & kuartal',
          '3 vertical charts for project performance, engineer load & quarters',
          '案件実績・エンジニア負荷・四半期の3種縦型グラフ'
        )
      };
    case 'aiInsights':
      return {
        label: tr('AI Insight & Rekomendasi', 'AI Insights & Recommendations', 'AIインサイト・推奨事項'),
        description: tr(
          'Panel AI Insight manajerial pada Monitoring & Dashboard KPI',
          'Managerial AI Insight panel on Monitoring & KPI Dashboard',
          'モニタリングおよびKPI画面のマネジメントAIインサイトパネル'
        )
      };
    case 'reviewCost':
      return {
        label: tr('Data Anggaran & Cost Review', 'Budget & Cost Review Data', '予算・コストレビューデータ'),
        description: tr(
          'Tab & rincian anggaran vs realisasi biaya engineering (Rp)',
          'Budget vs actual engineering cost breakdown tab (Rp)',
          'エンジニアリング予算対実績（Rp）内訳タブ'
        )
      };
    case 'pendingNotes':
      return {
        label: tr('Catatan Pending / Tindak Lanjut', 'Pending / Follow-up Notes', '保留・フォローアップメモ'),
        description: tr(
          'Badge & daftar catatan item pending pada tiap proyek SPK',
          'Badge & list of pending item notes on each SPK project',
          '各SPK案件の保留事項バッジ・メモ一覧'
        )
      };
    case 'cadDriveLink':
      return {
        label: tr('Link File CAD / PDF & 3D Viewer', 'CAD / PDF File Links & 3D Viewer', 'CAD/PDFリンク・3Dビューア'),
        description: tr(
          'Tautan file Google Drive CAD/PDF & tombol 3D .STEP Viewer',
          'Google Drive CAD/PDF links & 3D .STEP Viewer button',
          'GoogleドライブCAD/PDFリンク＆3D .STEPビューアボタン'
        )
      };
    case 'exportData':
      return {
        label: tr('Ekspor PDF & Excel', 'Export PDF & Excel', 'PDF・Excel出力'),
        description: tr(
          'Tombol cetak laporan PDF dan unduh data Excel di berbagai menu',
          'Print PDF report & download Excel data buttons across menus',
          '各メニューのPDFレポート印刷・Excel出力ボタン'
        )
      };
    case 'auditLog':
      return {
        label: tr('Audit Log Aktivitas', 'Activity Audit Log', '操作監査ログ'),
        description: tr(
          'Tombol & riwayat jejak audit input perubahan data oleh staff',
          'Button & trail history of staff data change inputs',
          'スタッフによるデータ変更履歴ボタンおよび監査ログ'
        )
      };
    case 'teamChat':
      return {
        label: tr('Chat Tim Online', 'Online Team Chat', 'オンラインチームチャット'),
        description: tr(
          'Akses tombol & panel obrolan real-time antar pengguna aktif',
          'Access real-time chat button & panel across active users',
          'アクティブユーザー間のリアルタイムチャットボタン＆パネル'
        )
      };
    case 'staffActivityMonitor':
      return {
        label: tr(
          'Monitor Aktivitas & Beban Kerja Staff',
          'Staff Activity & Workload Monitor',
          'スタッフ活動・負荷モニター'
        ),
        description: tr(
          'Panel terpadu aktivitas staff, SPK aktif, delegasi 4M+1E, fokus harian & jejak audit (khusus Manager & Supervisor yang dicentang)',
          'Unified staff activity panel: active SPKs, 4M+1E tasks, daily focus & audit trail (Manager & opt-in Supervisor only)',
          'スタッフ活動統合パネル（Managerおよび許可されたSupervisor専用）'
        )
      };
    default:
      return { label: fallbackLabel, description: fallbackDesc };
  }
};

export const StaffPINAndAuditModal: React.FC<StaffPINAndAuditModalProps> = ({
  isOpen,
  initialTab = 'staff',
  onClose,
  userRole,
  activeStaff,
  staffAccounts,
  auditLogs,
  onlineSessions = [],
  currentSessionId,
  onAddStaff,
  onResetStaffPin,
  onUpdateStaffRole,
  onToggleStaffActive,
  onDeleteStaff,
  roleAccessConfig,
  onSaveRoleAccessConfig,
  showToast
}) => {
  const { tr, formatRole } = useI18n();
  const isManager = userRole === 'Manager';
  const [activeTab, setActiveTab] = useState<'staff' | 'permissions' | 'audit' | 'online'>(
    isManager ? initialTab : 'audit'
  );
  const [onlineFilter, setOnlineFilter] = useState<'all' | 'editing' | 'loggedIn' | 'viewer'>('all');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedConfigRole, setSelectedConfigRole] = useState<UserRole>('Tamu');
  const [draftRoleConfig, setDraftRoleConfig] = useState<RoleAccessConfig>(() =>
    normalizeRoleAccessConfig(roleAccessConfig || DEFAULT_ROLE_ACCESS_CONFIG)
  );

  // Sync active tab when initialTab changes on open
  useEffect(() => {
    if (isOpen) {
      setActiveTab(isManager ? initialTab : 'audit');
      setNowMs(Date.now());
      setDraftRoleConfig(normalizeRoleAccessConfig(roleAccessConfig || DEFAULT_ROLE_ACCESS_CONFIG));
    }
  }, [isOpen, initialTab, isManager, roleAccessConfig]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, [isOpen]);

  // PIN visibility & reset state
  const [revealedPinIds, setRevealedPinIds] = useState<Record<string, boolean>>({});
  const [showAllPins, setShowAllPins] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingPinFor, setEditingPinFor] = useState<{ staffId: string; newPin: string } | null>(null);

  // New Staff form state
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<Exclude<UserRole, 'Viewer'>>('Drafter');
  const [newPin, setNewPin] = useState(() => generateRandomStaffPin(staffAccounts.map((s) => s.pin)));

  // Audit Log filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState<string>('ALL');
  const [auditStaffFilter, setAuditStaffFilter] = useState<string>('ALL');
  const [auditDateFrom, setAuditDateFrom] = useState<string>('');
  const [auditDateTo, setAuditDateTo] = useState<string>('');

  const extractLogDateStr = (ts?: string): string => {
    if (!ts) return '';
    const match = ts.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    const parsed = new Date(ts);
    if (Number.isNaN(parsed.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
  };

  const toLocalDateStr = (d: Date): string => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const applyQuickDatePreset = (preset: 'all' | 'today' | '7days' | 'thisMonth') => {
    const today = new Date();
    const todayStr = toLocalDateStr(today);
    if (preset === 'all') {
      setAuditDateFrom('');
      setAuditDateTo('');
    } else if (preset === 'today') {
      setAuditDateFrom(todayStr);
      setAuditDateTo(todayStr);
    } else if (preset === '7days') {
      const past = new Date(today);
      past.setDate(past.getDate() - 6);
      setAuditDateFrom(toLocalDateStr(past));
      setAuditDateTo(todayStr);
    } else if (preset === 'thisMonth') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      setAuditDateFrom(toLocalDateStr(firstDay));
      setAuditDateTo(todayStr);
    }
  };

  const resetAllAuditFilters = () => {
    setAuditSearch('');
    setAuditModuleFilter('ALL');
    setAuditStaffFilter('ALL');
    setAuditDateFrom('');
    setAuditDateTo('');
  };

  const hasActiveAuditFilters = Boolean(
    auditSearch.trim() ||
      auditModuleFilter !== 'ALL' ||
      auditStaffFilter !== 'ALL' ||
      auditDateFrom ||
      auditDateTo
  );

  const uniqueLogUsers = useMemo(() => {
    const names = new Set<string>();
    auditLogs.forEach((l) => {
      if (l.staffName) names.add(l.staffName);
      else if (l.user) names.add(l.user);
    });
    return Array.from(names).sort();
  }, [auditLogs]);

  const moduleLogCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: auditLogs.length,
      Monitoring: 0,
      'Standart Part': 0,
      KPI: 0,
      'Staff & PIN': 0
    };
    auditLogs.forEach((log) => {
      const mod = log.module || 'KPI';
      counts[mod] = (counts[mod] || 0) + 1;
    });
    return counts;
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const mod = log.module || 'KPI';
      if (auditModuleFilter !== 'ALL' && mod !== auditModuleFilter) return false;
      const actor = log.staffName || log.user || '';
      if (auditStaffFilter !== 'ALL' && actor !== auditStaffFilter) return false;

      if (auditDateFrom || auditDateTo) {
        const logDate = extractLogDateStr(log.timestamp);
        if (!logDate) return false;
        if (auditDateFrom && logDate < auditDateFrom) return false;
        if (auditDateTo && logDate > auditDateTo) return false;
      }

      if (!q) return true;
      return (
        (log.user || '').toLowerCase().includes(q) ||
        (log.staffName || '').toLowerCase().includes(q) ||
        (log.target || '').toLowerCase().includes(q) ||
        (log.activity || '').toLowerCase().includes(q) ||
        (log.oldValue || '').toLowerCase().includes(q) ||
        (log.newValue || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditModuleFilter, auditStaffFilter, auditDateFrom, auditDateTo]);

  const loggedInSessions = useMemo(
    () => onlineSessions.filter((s) => s.staffId !== 'viewer' && s.staffId !== 'tamu'),
    [onlineSessions]
  );
  const editingSessions = useMemo(
    () => onlineSessions.filter((s) => s.status === 'editing'),
    [onlineSessions]
  );
  const viewerSessions = useMemo(
    () => onlineSessions.filter((s) => isGuestRole(s.role) && (s.staffId === 'viewer' || s.staffId === 'tamu')),
    [onlineSessions]
  );

  const filteredSessions = useMemo(() => {
    if (onlineFilter === 'editing') return editingSessions;
    if (onlineFilter === 'loggedIn') return loggedInSessions;
    if (onlineFilter === 'viewer') return viewerSessions;
    return onlineSessions;
  }, [onlineSessions, editingSessions, loggedInSessions, viewerSessions, onlineFilter]);

  const hasUnsavedRoleConfig = useMemo(() => {
    if (!roleAccessConfig) return false;
    return JSON.stringify(draftRoleConfig) !== JSON.stringify(normalizeRoleAccessConfig(roleAccessConfig));
  }, [draftRoleConfig, roleAccessConfig]);

  const formatLastSeen = (isoStr: string): string => {
    const ts = Date.parse(isoStr);
    if (Number.isNaN(ts)) return '-';
    const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
    if (diffSec < 10) return tr('Baru saja', 'Just now', 'たった今');
    if (diffSec < 60) return tr(`${diffSec} dtk lalu`, `${diffSec}s ago`, `${diffSec}秒前`);
    const mins = Math.floor(diffSec / 60);
    return tr(`${mins} mnt lalu`, `${mins}m ago`, `${mins}分前`);
  };

  const formatLoginClock = (isoStr: string): string => {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '-';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  const toggleRevealPin = (id: string) => {
    setRevealedPinIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyPin = async (staff: StaffAccount) => {
    try {
      await navigator.clipboard.writeText(staff.pin);
      setCopiedId(staff.id);
      showToast(
        tr(
          `PIN ${staff.name} (${staff.pin}) disalin ke clipboard!`,
          `PIN for ${staff.name} (${staff.pin}) copied to clipboard!`,
          `${staff.name} のPIN（${staff.pin}）をクリップボードにコピーしました！`
        ),
        'success'
      );
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast(`PIN ${staff.name}: ${staff.pin}`, 'info');
    }
  };

  const handleCreateStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager) return;
    const cleanName = newName.trim();
    const cleanPin = newPin.trim();
    if (cleanName.length < 2) {
      showToast(
        tr('Nama staff minimal 2 karakter.', 'Staff name must be at least 2 characters.', 'スタッフ名は2文字以上必要です。'),
        'error'
      );
      return;
    }
    if (cleanPin.length < 4) {
      showToast(
        tr('PIN staff minimal 4 karakter.', 'Staff PIN must be at least 4 characters.', 'スタッフPINは4文字以上必要です。'),
        'error'
      );
      return;
    }
    if (staffAccounts.some((s) => s.pin.toLowerCase() === cleanPin.toLowerCase())) {
      showToast(
        tr(
          'PIN tersebut sudah dipakai staff lain. Gunakan PIN yang unik.',
          'That PIN is already used by another staff member. Choose a unique PIN.',
          'このPINは他のスタッフが使用中です。固有のPINを指定してください。'
        ),
        'error'
      );
      return;
    }
    onAddStaff(cleanName, newRole, cleanPin);
    setNewName('');
    setNewRole('Drafter');
    setNewPin(generateRandomStaffPin([...staffAccounts.map((s) => s.pin), cleanPin]));
  };

  const handleSaveResetPin = (staff: StaffAccount) => {
    if (!isManager || !editingPinFor) return;
    const cleanPin = editingPinFor.newPin.trim();
    if (cleanPin.length < 4) {
      showToast(
        tr('PIN baru minimal 4 karakter.', 'New PIN must be at least 4 characters.', '新しいPINは4文字以上必要です。'),
        'error'
      );
      return;
    }
    const duplicate = staffAccounts.some(
      (s) => s.id !== staff.id && s.pin.toLowerCase() === cleanPin.toLowerCase()
    );
    if (duplicate) {
      showToast(
        tr(
          'PIN tersebut sudah digunakan oleh staff lain. Pilih PIN unik.',
          'That PIN is already used by another staff member. Choose a unique PIN.',
          'このPINは他のスタッフが使用中です。固有のPINを選択してください。'
        ),
        'error'
      );
      return;
    }
    onResetStaffPin(staff.id, cleanPin);
    setEditingPinFor(null);
    setRevealedPinIds((prev) => ({ ...prev, [staff.id]: true }));
  };

  const handleExportAuditExcel = () => {
    const rows = filteredLogs.map((log, idx) => ({
      No: idx + 1,
      Waktu: log.timestamp,
      Pelaku_Staff: log.user,
      Modul: log.module || 'KPI',
      Target: log.target || '-',
      Aktivitas: log.activity,
      Nilai_Lama: log.oldValue || '-',
      Nilai_Baru: log.newValue || '-',
      Periode: `${log.month} ${log.year}`
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Jejak_Audit_Staff');
    XLSX.writeFile(wb, `Jejak_Audit_Input_Engineering_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast(
      tr(
        'Log Jejak Audit berhasil diekspor ke Excel!',
        'Audit Trail log exported to Excel!',
        '監査ログをExcelにエクスポートしました！'
      ),
      'success'
    );
  };

  const handleExportAuditPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(
      tr(
        'Laporan Jejak Audit & Riwayat Input Engineering',
        'Engineering Audit Trail & Input History Report',
        'エンジニアリング監査ログ・入力履歴報告書'
      ),
      14,
      15
    );
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `${tr('Dicetak pada', 'Printed on', '印刷日時')}: ${new Date().toLocaleString('id-ID')} | ${tr('Total Log', 'Total Logs', '総ログ数')}: ${filteredLogs.length}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'No',
          tr('Waktu', 'Time', '日時'),
          tr('Pelaku / Staff', 'Staff Actor', '実行者'),
          tr('Modul', 'Module', 'モジュール'),
          tr('Target', 'Target', '対象'),
          tr('Aktivitas', 'Activity', '操作内容'),
          tr('Nilai Lama', 'Old Value', '変更前'),
          tr('Nilai Baru', 'New Value', '変更後'),
          tr('Periode', 'Period', '期間')
        ]
      ],
      body: filteredLogs.map((log, idx) => [
        String(idx + 1),
        log.timestamp || '-',
        log.user || '-',
        log.module || 'KPI',
        log.target || '-',
        log.activity || '-',
        log.oldValue || '-',
        log.newValue || '-',
        `${log.month || '-'} ${log.year || ''}`.trim()
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42] }
    });

    doc.save(`Jejak_Audit_Engineering_${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(
      tr(
        'PDF Jejak Audit berhasil diunduh.',
        'Audit Trail PDF downloaded.',
        '監査ログPDFをダウンロードしました。'
      ),
      'success'
    );
  };

  const handleExportStaffPdf = () => {
    if (!isManager) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(
      tr(
        'Daftar Akun Staff & Akses PIN Engineering',
        'Engineering Staff Accounts & Access Directory',
        '設計スタッフアカウント・アクセス一覧'
      ),
      14,
      15
    );
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `${tr('Dicetak oleh Manager', 'Printed by Manager', 'マネージャー出力')} | ${new Date().toLocaleString('id-ID')} | PIN: ${showAllPins ? tr('Ditampilkan', 'Visible', '表示') : tr('Disamarkan', 'Masked', '非表示')}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'No',
          tr('Nama Staff', 'Staff Name', 'スタッフ名'),
          tr('Role', 'Role', '役割'),
          'Status',
          tr('PIN Akses', 'Access PIN', 'PIN'),
          tr('Diperbarui', 'Updated', '更新日')
        ]
      ],
      body: staffAccounts.map((s, idx) => [
        String(idx + 1),
        s.name,
        formatRole(s.role),
        s.isActive ? tr('Aktif', 'Active', '有効') : tr('Nonaktif', 'Inactive', '無効'),
        showAllPins ? s.pin : '••••••',
        s.updatedAt ? new Date(s.updatedAt).toLocaleDateString('id-ID') : '-'
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      headStyles: { fillColor: [30, 41, 59] }
    });

    doc.save(`Daftar_Staff_Engineering_${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(
      tr(
        'PDF Daftar Staff berhasil diunduh.',
        'Staff Directory PDF downloaded.',
        'スタッフ一覧PDFをダウンロードしました。'
      ),
      'success'
    );
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/80 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col border border-slate-200 max-h-[92dvh] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="theme-header-bg text-white px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-white/15 border border-white/20 shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                {tr(
                  'Manajemen Staff, PIN Pribadi & Jejak Audit Input',
                  'Staff Management, Personal PINs & Input Audit Trail',
                  'スタッフ管理・個人PIN・入力監査ログ'
                )}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {tr('Operator Aktif:', 'Active Operator:', 'ログイン中:')}{' '}
                <span className="text-emerald-300 font-bold">
                  {activeStaff ? `${activeStaff.name} (${formatRole(activeStaff.role)})` : formatRole(userRole)}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Tutup panel', 'Close panel', 'パネルを閉じる')}
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {isManager && (
            <button
              type="button"
              onClick={() => setActiveTab('online')}
              className={`pb-2.5 px-3 min-h-[40px] text-xs font-bold flex items-center space-x-1.5 border-b-2 transition whitespace-nowrap ${
                activeTab === 'online'
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full animate-pulse ${
                  editingSessions.length > 0 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              <Activity className="w-4 h-4" />
              <span>
                {tr('User Online & Edit', 'Online Users & Edits', 'オンライン・編集中')} ({loggedInSessions.length})
              </span>
              {editingSessions.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-extrabold">
                  {editingSessions.length} {tr('Edit', 'Editing', '編集中')}
                </span>
              )}
            </button>
          )}
          {isManager && (
            <button
              type="button"
              onClick={() => setActiveTab('staff')}
              className={`pb-2.5 px-3 min-h-[40px] text-xs font-bold flex items-center space-x-1.5 border-b-2 transition whitespace-nowrap ${
                activeTab === 'staff'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>
                {tr('Daftar Staff & Kelola PIN', 'Staff List & Manage PINs', 'スタッフ一覧・PIN管理')} ({staffAccounts.length})
              </span>
            </button>
          )}
          {isManager && onSaveRoleAccessConfig && (
            <button
              type="button"
              onClick={() => setActiveTab('permissions')}
              className={`pb-2.5 px-3 min-h-[40px] text-xs font-bold flex items-center space-x-1.5 border-b-2 transition whitespace-nowrap ${
                activeTab === 'permissions'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>{tr('Hak Akses Tampilan', 'View Permissions', '表示権限設定')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`pb-2.5 px-3 min-h-[40px] text-xs font-bold flex items-center space-x-1.5 border-b-2 transition whitespace-nowrap ${
              activeTab === 'audit'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-4 h-4" />
            <span>
              {tr('Jejak Audit & Riwayat Input', 'Audit Trail & Input History', '監査ログ・入力履歴')} ({auditLogs.length})
            </span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-slate-50/50">
          {activeTab === 'online' && isManager && (
            <div className="space-y-4">
              {/* Live Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white rounded-2xl border border-emerald-200 p-3.5 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500 uppercase">
                      {tr('Staff Login Online', 'Logged-In Staff Online', 'ログイン中スタッフ')}
                    </p>
                    <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
                      {loggedInSessions.length}
                    </p>
                    <p className="text-[10px] text-emerald-700 font-semibold">
                      {tr('Terverifikasi PIN aktif', 'Active PIN verified', '有効PIN認証済み')}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-700">
                    <Users className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-amber-200 p-3.5 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500 uppercase">
                      {tr('Sedang Edit Data', 'Editing Data', 'データ編集中')}
                    </p>
                    <p className="text-2xl font-extrabold text-amber-600 tabular-nums mt-0.5">
                      {editingSessions.length}
                    </p>
                    <p className="text-[10px] text-amber-700 font-semibold">
                      {tr('Form / modal terbuka', 'Form / modal currently open', 'フォーム/画面を開いています')}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700">
                    <PenLine className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500 uppercase">
                      {tr('Online (Tamu / Viewer)', 'Online (Guest / Viewer)', 'オンライン（ゲスト/閲覧者）')}
                    </p>
                    <p className="text-2xl font-extrabold text-slate-700 tabular-nums mt-0.5">
                      {viewerSessions.length}
                    </p>
                    <p className="text-[10px] text-slate-500 font-semibold">
                      {tr('Hanya lihat (read-only)', 'Read-only access', '閲覧専用アクセス')}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-100 text-slate-600">
                    <Eye className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: `${tr('Semua', 'All', 'すべて')} (${onlineSessions.length})` },
                    { id: 'editing', label: `${tr('Sedang Edit', 'Editing', '編集中')} (${editingSessions.length})` },
                    { id: 'loggedIn', label: `${tr('Staff Login', 'Logged-In Staff', 'ログインスタッフ')} (${loggedInSessions.length})` },
                    { id: 'viewer', label: `${tr('Tamu/Viewer', 'Guest/Viewer', 'ゲスト/閲覧者')} (${viewerSessions.length})` }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOnlineFilter(f.id as any)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        onlineFilter === f.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500 flex items-center gap-1.5 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  {tr(
                    'Update real-time otomatis setiap aktivitas & heartbeat',
                    'Auto real-time updates on every activity & heartbeat',
                    '操作とハートビートに応じて自動リアルタイム更新'
                  )}
                </span>
              </div>

              {/* Session Cards List */}
              {filteredSessions.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
                  <Activity className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">
                    {tr(
                      'Tidak ada sesi aktif yang sesuai filter saat ini.',
                      'No active sessions match the current filter.',
                      '現在のフィルターに一致するアクティブなセッションはありません。'
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredSessions.map((sess) => {
                    const isSelf = currentSessionId && sess.sessionId === currentSessionId;
                    const isEditing = sess.status === 'editing';
                    const isGuestSession = sess.staffId === 'viewer' || sess.staffId === 'tamu';
                    const isMobile = sess.deviceLabel.toLowerCase().includes('hp') || sess.deviceLabel.toLowerCase().includes('mobile');

                    return (
                      <div
                        key={sess.sessionId}
                        className={`bg-white rounded-2xl border p-3.5 sm:p-4 shadow-xs transition ${
                          isEditing
                            ? 'border-amber-300 ring-1 ring-amber-200/70'
                            : !isGuestSession
                            ? 'border-emerald-200'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="relative shrink-0">
                              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white font-extrabold text-sm flex items-center justify-center">
                                {sess.staffName.slice(0, 2).toUpperCase()}
                              </div>
                              <span
                                className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white ${
                                  isEditing
                                    ? 'bg-amber-500 animate-pulse'
                                    : !isGuestSession
                                    ? 'bg-emerald-500 animate-pulse'
                                    : 'bg-slate-400'
                                }`}
                              />
                            </div>

                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h4 className="text-sm font-extrabold text-slate-900 truncate">
                                  {sess.staffName}
                                </h4>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    ROLE_BADGE_STYLES[sess.role] || ROLE_BADGE_STYLES.Viewer
                                  }`}
                                >
                                  {formatRole(sess.role)}
                                </span>
                                {isSelf && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-600 text-white">
                                    {tr('Perangkat Ini', 'This Device', 'この端末')}
                                  </span>
                                )}
                                {isEditing ? (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                                    <PenLine className="w-3 h-3" />
                                    <span>{tr('Sedang Edit', 'Editing', '編集中')}</span>
                                  </span>
                                ) : !isGuestSession ? (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    {tr('Online & Login', 'Online & Signed In', 'オンライン・ログイン中')}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                    {tr('Online', 'Online', 'オンライン')} ({formatRole(sess.role)})
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                                  {isMobile ? (
                                    <Smartphone className="w-3.5 h-3.5 text-cyan-600" />
                                  ) : (
                                    <Monitor className="w-3.5 h-3.5 text-indigo-600" />
                                  )}
                                  {sess.deviceLabel}
                                </span>
                                <span>
                                  {tr('Halaman:', 'Page:', '画面:')}{' '}
                                  <strong className="text-slate-800">
                                    {getViewLabel(sess.currentView, tr)}
                                  </strong>
                                </span>
                              </div>

                              {isEditing && sess.editingTarget && (
                                <div className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                                  <PenLine className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span>{tr('Aktivitas:', 'Activity:', '作業内容:')} {sess.editingTarget}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 text-[11px] text-slate-500 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <Clock className="w-3 h-3" />
                              {tr('Aktif:', 'Active:', '最終活動:')} {formatLastSeen(sess.lastHeartbeat)}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {tr('Login pkl', 'Logged in at', 'ログイン時刻')} {formatLoginClock(sess.loggedInAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'staff' && isManager && (
            <div className="space-y-5">
              {/* Top Stats & Global PIN Reveal Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-bold border border-indigo-200">
                    {tr('Total Akun:', 'Total Accounts:', '総アカウント:')} {staffAccounts.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                    {tr('Aktif:', 'Active:', '有効:')} {staffAccounts.filter((s) => s.isActive).length}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold border border-slate-200">
                    {tr('Nonaktif:', 'Inactive:', '無効:')} {staffAccounts.filter((s) => !s.isActive).length}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportStaffPdf}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>{tr('Cetak PDF Staff', 'Print Staff PDF', 'スタッフPDF印刷')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAllPins((v) => !v)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer"
                  >
                    {showAllPins ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>
                      {showAllPins
                        ? tr('Sembunyikan Semua PIN', 'Hide All PINs', 'すべてのPINを隠す')
                        : tr('Tampilkan Semua PIN', 'Show All PINs', 'すべてのPINを表示')}
                    </span>
                  </button>
                </div>
              </div>

              {/* Add New Staff Account Form */}
              <form
                onSubmit={handleCreateStaffSubmit}
                className="bg-white p-4 rounded-2xl border border-indigo-200/80 shadow-xs space-y-3"
              >
                <div className="flex items-center space-x-2 text-xs font-extrabold text-slate-800">
                  <UserPlus className="w-4 h-4 text-indigo-600" />
                  <span>
                    {tr(
                      'Tambah Akun Staff Baru + Buat PIN Pribadi',
                      'Add New Staff Account + Generate Personal PIN',
                      '新規スタッフアカウント追加 + 個人PIN作成'
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {tr('Nama Staff', 'Staff Name', 'スタッフ名')}
                    </label>
                    <input
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={tr('Cth: Andi Pratama', 'e.g. Andi Pratama', '例: Andi Pratama')}
                      className="w-full min-h-[40px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base sm:text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {tr('Role Akses', 'Access Role', 'アクセスロール')}
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as Exclude<UserRole, 'Viewer'>)}
                      className="w-full min-h-[40px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base sm:text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="Drafter">{formatRole('Drafter')}</option>
                      <option value="Designer">{formatRole('Designer')}</option>
                      <option value="Lead">{tr('Lead Engineer', 'Lead Engineer', 'リードエンジニア')}</option>
                      <option value="Supervisor">{formatRole('Supervisor')}</option>
                      <option value="Manager">{formatRole('Manager')}</option>
                      <option value="Tamu">{tr('Tamu (Read-Only)', 'Guest (Read-Only)', 'ゲスト（閲覧専用）')}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      {tr('PIN Pribadi (min. 4 karakter)', 'Personal PIN (min. 4 chars)', '個人PIN（4文字以上）')}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        required
                        minLength={4}
                        maxLength={16}
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base sm:text-xs font-mono font-bold text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNewPin(
                            generateRandomStaffPin(staffAccounts.map((s) => s.pin))
                          )
                        }
                        title={tr('Acak PIN baru', 'Generate random PIN', '新しいPINをランダム生成')}
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 flex items-center justify-center shrink-0"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-2 flex items-end">
                    <button
                      type="submit"
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl theme-btn-primary text-xs font-bold flex items-center justify-center space-x-1.5"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{tr('Tambah', 'Add', '追加')}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Staff List with Visible/Resettable PINs */}
              <div className="space-y-2.5">
                {staffAccounts.map((staff) => {
                  const isPinVisible = showAllPins || Boolean(revealedPinIds[staff.id]);
                  const isResetting = editingPinFor?.staffId === staff.id;
                  const isCurrentActor = activeStaff?.id === staff.id;
                  const matchingSessions = onlineSessions.filter((s) => s.staffId === staff.id);
                  const isStaffOnlineAnywhere = matchingSessions.length > 0;
                  const editingSession = matchingSessions.find((s) => s.status === 'editing');

                  return (
                    <div
                      key={staff.id}
                      className={`bg-white rounded-2xl border p-3.5 sm:p-4 shadow-xs transition ${
                        editingSession
                          ? 'border-amber-300 ring-1 ring-amber-200/60'
                          : isStaffOnlineAnywhere
                          ? 'border-emerald-200'
                          : staff.isActive
                          ? 'border-slate-200'
                          : 'border-slate-200 bg-slate-100/70 opacity-80'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        {/* Left: Staff Name & Role */}
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white font-extrabold text-sm flex items-center justify-center">
                              {staff.name.slice(0, 2).toUpperCase()}
                            </div>
                            {isStaffOnlineAnywhere && (
                              <span
                                className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white animate-pulse ${
                                  editingSession ? 'bg-amber-500' : 'bg-emerald-500'
                                }`}
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="text-sm font-extrabold text-slate-900 truncate">
                                {staff.name}
                              </h4>
                              {onUpdateStaffRole && !isCurrentActor ? (
                                <select
                                  value={staff.role}
                                  onChange={(e) =>
                                    onUpdateStaffRole(
                                      staff.id,
                                      e.target.value as Exclude<UserRole, 'Viewer'>
                                    )
                                  }
                                  aria-label={tr(
                                    `Ubah role akses ${staff.name}`,
                                    `Change access role for ${staff.name}`,
                                    `${staff.name} のアクセスロールを変更`
                                  )}
                                  title={tr('Ubah role akses staff', 'Change staff access role', 'スタッフのロールを変更')}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-400 ${
                                    ROLE_BADGE_STYLES[staff.role] || ROLE_BADGE_STYLES.Viewer
                                  }`}
                                >
                                  <option value="Drafter">{formatRole('Drafter')}</option>
                                  <option value="Designer">{formatRole('Designer')}</option>
                                  <option value="Lead">{formatRole('Lead')}</option>
                                  <option value="Supervisor">{formatRole('Supervisor')}</option>
                                  <option value="Manager">{formatRole('Manager')}</option>
                                  <option value="Tamu">{formatRole('Tamu')}</option>
                                </select>
                              ) : (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    ROLE_BADGE_STYLES[staff.role] || ROLE_BADGE_STYLES.Viewer
                                  }`}
                                >
                                  {formatRole(staff.role)}
                                </span>
                              )}
                              {!staff.isActive && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                  {tr('Nonaktif', 'Inactive', '無効')}
                                </span>
                              )}
                              {isCurrentActor && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-600 text-white">
                                  {tr('Perangkat Ini', 'This Device', 'この端末')}
                                </span>
                              )}
                              {isStaffOnlineAnywhere && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                  {tr('Online', 'Online', 'オンライン')} ({matchingSessions.map((m) => m.deviceLabel.split(' ')[0]).join(', ')})
                                </span>
                              )}
                              {editingSession && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                                  <PenLine className="w-3 h-3" />
                                  {editingSession.editingTarget || tr('Sedang Edit', 'Editing', '編集中')}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {tr('Diperbarui:', 'Updated:', '更新日時:')} {staff.updatedAt || staff.createdAt || '-'}
                            </p>
                          </div>
                        </div>

                        {/* Right: PIN Display & Manager Actions */}
                        <div className="flex flex-wrap items-center gap-2">
                          {/* PIN Viewer Box */}
                          <div className="flex items-center gap-1 bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-1.5">
                            <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span className="text-[11px] font-semibold text-slate-500">PIN:</span>
                            <span className="font-mono text-xs font-extrabold text-slate-900 tracking-wider min-w-[68px] text-center">
                              {isPinVisible ? staff.pin : '••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleRevealPin(staff.id)}
                              title={
                                isPinVisible
                                  ? tr('Sembunyikan PIN', 'Hide PIN', 'PINを非表示')
                                  : tr('Lihat PIN', 'Show PIN', 'PINを表示')
                              }
                              className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-indigo-700 transition"
                            >
                              {isPinVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyPin(staff)}
                              title={tr('Salin PIN', 'Copy PIN', 'PINをコピー')}
                              className="p-1 rounded-lg hover:bg-white text-slate-600 hover:text-emerald-700 transition"
                            >
                              {copiedId === staff.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          {/* Reset / Regenerate PIN Button */}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingPinFor(
                                isResetting
                                  ? null
                                  : {
                                      staffId: staff.id,
                                      newPin: generateRandomStaffPin(
                                        staffAccounts.map((s) => s.pin)
                                      )
                                    }
                              )
                            }
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center space-x-1.5 transition"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>{tr('Buat Ulang PIN', 'Reset PIN', 'PIN再発行')}</span>
                          </button>

                          {/* Activate / Deactivate Toggle */}
                          <button
                            type="button"
                            onClick={() => onToggleStaffActive(staff.id)}
                            title={
                              staff.isActive
                                ? tr('Nonaktifkan sementara akun staff', 'Temporarily deactivate staff account', 'スタッフアカウントを一時無効化')
                                : tr('Aktifkan kembali akun staff', 'Reactivate staff account', 'スタッフアカウントを再有効化')
                            }
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center space-x-1 transition ${
                              staff.isActive
                                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {staff.isActive
                                ? tr('Nonaktifkan', 'Deactivate', '無効化')
                                : tr('Aktifkan', 'Activate', '有効化')}
                            </span>
                          </button>

                          {/* Delete Staff */}
                          <button
                            type="button"
                            onClick={() => onDeleteStaff(staff.id)}
                            title={tr('Hapus akun staff', 'Delete staff account', 'スタッフアカウントを削除')}
                            className="min-h-[36px] min-w-[36px] p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Regenerate PIN Bar */}
                      {isResetting && editingPinFor && (
                        <div className="mt-3 pt-3 border-t border-indigo-100 bg-indigo-50/50 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <span className="text-xs font-bold text-indigo-900 shrink-0">
                            {tr('PIN Baru untuk', 'New PIN for', '新しいPIN（対象:')}{' '}
                            {staff.name}
                            {tr(':', ':', '）:')}
                          </span>
                          <div className="flex items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={editingPinFor.newPin}
                              onChange={(e) =>
                                setEditingPinFor({ staffId: staff.id, newPin: e.target.value })
                              }
                              minLength={4}
                              maxLength={16}
                              placeholder={tr('Ketik PIN baru...', 'Type new PIN...', '新しいPINを入力...')}
                              className="flex-1 min-h-[38px] px-3 py-1.5 bg-white border border-indigo-300 rounded-xl text-base sm:text-xs font-mono font-bold text-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditingPinFor({
                                  staffId: staff.id,
                                  newPin: generateRandomStaffPin(staffAccounts.map((s) => s.pin))
                                })
                              }
                              className="min-h-[38px] px-3 py-1.5 bg-white hover:bg-slate-100 border border-indigo-200 text-indigo-700 rounded-xl text-xs font-bold flex items-center space-x-1 shrink-0"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>{tr('Acak', 'Random', 'ランダム')}</span>
                            </button>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSaveResetPin(staff)}
                              className="min-h-[38px] px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1"
                            >
                              <Check className="w-4 h-4" />
                              <span>{tr('Simpan PIN Baru', 'Save New PIN', '新しいPINを保存')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPinFor(null)}
                              className="min-h-[38px] px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold"
                            >
                              {tr('Batal', 'Cancel', 'キャンセル')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'permissions' && isManager && onSaveRoleAccessConfig && (
            <div className="space-y-4">
              {/* Role Access Header Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {tr(
                        'Pengaturan Hak Akses Tampilan per Role',
                        'View Access Permissions per Role',
                        'ロール別表示権限設定'
                      )}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {tr(
                        'Pilih role lalu centang menu, panel, dan data yang boleh dilihat oleh role tersebut. Role',
                        'Select a role then check menus, panels, and data visible to that role. The',
                        'ロールを選択し、表示を許可するメニュー・パネル・データにチェックを入れてください。'
                      )}{' '}
                      <strong className="text-indigo-700">{formatRole('Manager')}</strong>{' '}
                      {tr(
                        'selalu memiliki akses penuh.',
                        'role always has full access.',
                        'ロールは常に全権限を持ちます。'
                      )}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-800 shrink-0">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <span>
                      {tr(
                        'Manager: Akses Penuh (Terkunci)',
                        'Manager: Full Access (Locked)',
                        'マネージャー：全権限（固定）'
                      )}
                    </span>
                  </div>
                </div>

                {/* Role Selector Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  {CONFIGURABLE_ROLES.map((r) => {
                    const perms = draftRoleConfig[r] || DEFAULT_ROLE_ACCESS_CONFIG[r];
                    const enabledCount = Object.values(perms).filter(Boolean).length;
                    const totalCount = ROLE_PERMISSION_DEFINITIONS.length;
                    const isPicked = selectedConfigRole === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSelectedConfigRole(r)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-2 ${
                          isPicked
                            ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>{formatRole(r)}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                            isPicked
                              ? 'bg-white/20 text-cyan-200'
                              : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          {enabledCount}/{totalCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Role Quick Actions & Info */}
              {(() => {
                const currentRolePerms =
                  draftRoleConfig[selectedConfigRole] || DEFAULT_ROLE_ACCESS_CONFIG[selectedConfigRole];
                const isReadOnlyTarget = isGuestRole(selectedConfigRole);

                const togglePerm = (key: RolePermissionKey) => {
                  setDraftRoleConfig((prev) => {
                    const roleMap = { ...(prev[selectedConfigRole] || DEFAULT_ROLE_ACCESS_CONFIG[selectedConfigRole]) };
                    roleMap[key] = !roleMap[key];
                    return normalizeRoleAccessConfig({
                      ...prev,
                      [selectedConfigRole]: roleMap
                    });
                  });
                };

                const applyPresetForSelected = (preset: 'default' | 'all' | 'minimal') => {
                  setDraftRoleConfig((prev) => {
                    const nextMap =
                      preset === 'all'
                        ? { ...ALL_PERMISSIONS_ENABLED }
                        : preset === 'minimal'
                        ? {
                            monitoringSpk: true,
                            standartPart: false,
                            delayAnalysis: false,
                            dfmaGuide: false,
                            barcodes: true,
                            kpiDashboard: false,
                            monitoringCharts: false,
                            aiInsights: false,
                            reviewCost: false,
                            pendingNotes: false,
                            cadDriveLink: false,
                            exportData: false,
                            auditLog: false,
                            teamChat: true,
                            staffActivityMonitor: false
                          }
                        : { ...DEFAULT_ROLE_ACCESS_CONFIG[selectedConfigRole] };
                    return normalizeRoleAccessConfig({
                      ...prev,
                      [selectedConfigRole]: nextMap
                    });
                  });
                };

                return (
                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border ${
                            ROLE_BADGE_STYLES[selectedConfigRole] || ROLE_BADGE_STYLES.Viewer
                          }`}
                        >
                          {tr('Role:', 'Role:', 'ロール:')} {formatRole(selectedConfigRole)}
                        </span>
                        <span className="text-xs text-slate-600">
                          {isReadOnlyTarget
                            ? tr(
                                'Read-Only (hanya melihat, seluruh form input & edit terkunci).',
                                'Read-Only (view only; all input & edit forms are locked).',
                                '閲覧専用（すべての入力・編集フォームはロックされています）。'
                              )
                            : tr(
                                'Hak edit mengikuti aturan role; pengaturan ini mengatur menu & panel yang terlihat.',
                                'Edit rights follow role rules; this controls visible menus & panels.',
                                '編集権限はロール規定に従い、ここでは表示可能なメニューとパネルを設定します。'
                              )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => applyPresetForSelected('minimal')}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition"
                        >
                          {tr('Minimal', 'Minimal', '最小限')}
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetForSelected('default')}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition"
                        >
                          {tr('Reset Default', 'Reset Default', 'デフォルトに戻す')} {formatRole(selectedConfigRole)}
                        </button>
                        <button
                          type="button"
                          onClick={() => applyPresetForSelected('all')}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold transition"
                        >
                          {tr('Izinkan Semua', 'Allow All', 'すべて許可')}
                        </button>
                      </div>
                    </div>

                    {(['Menu Utama', 'Panel & Data Sensitif'] as const).map((groupName) => {
                      const defs = ROLE_PERMISSION_DEFINITIONS.filter((d) => d.group === groupName);
                      const groupTitle =
                        groupName === 'Menu Utama'
                          ? tr('Menu Utama', 'Main Menu', 'メインメニュー')
                          : tr('Panel & Data Sensitif', 'Panels & Sensitive Data', 'パネル・機密データ');
                      return (
                        <div key={groupName} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                              {groupTitle}
                            </h4>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              {defs.filter((d) => currentRolePerms[d.key]).length} / {defs.length}{' '}
                              {tr('diizinkan', 'enabled', '許可中')}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {defs.map((def) => {
                              const isStaffMonitorLocked =
                                def.key === 'staffActivityMonitor' && selectedConfigRole !== 'Supervisor';
                              const isDfmaGuestLocked =
                                def.key === 'dfmaGuide' && isGuestRole(selectedConfigRole);
                              const isLocked = isStaffMonitorLocked || isDfmaGuestLocked;
                              const checked = isLocked ? false : Boolean(currentRolePerms[def.key]);
                              const permText = getPermTranslation(def.key, def.label, def.description, tr);
                              return (
                                <label
                                  key={def.key}
                                  className={`flex items-start gap-3 p-3 rounded-xl border transition ${
                                    isLocked
                                      ? 'bg-slate-100/80 border-slate-200 opacity-65 cursor-not-allowed'
                                      : checked
                                      ? 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-300 cursor-pointer'
                                      : 'bg-slate-50/80 border-slate-200 hover:border-slate-300 opacity-85 cursor-pointer'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={isLocked}
                                    onChange={() => {
                                      if (!isLocked) togglePerm(def.key);
                                    }}
                                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0 disabled:cursor-not-allowed"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-extrabold text-slate-900">
                                        {permText.label}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                          isLocked
                                            ? 'bg-slate-200 text-slate-600'
                                            : checked
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-slate-200 text-slate-600'
                                        }`}
                                      >
                                        {isStaffMonitorLocked
                                          ? tr('Khusus Manager & Spv', 'Manager & Spv Only', '管理者・監督者専用')
                                          : isDfmaGuestLocked
                                          ? tr('Non-Viewer / Staff', 'Staff & Manager Only', 'スタッフ・管理者専用')
                                          : checked
                                          ? tr('Tampil', 'Visible', '表示')
                                          : tr('Tersembunyi', 'Hidden', '非表示')}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                      {permText.description}
                                    </p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    {/* Save Footer */}
                    <div className="bg-slate-900 text-white rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                      <div className="text-xs">
                        <p className="font-bold text-white">
                          {hasUnsavedRoleConfig
                            ? tr(
                                'Ada perubahan hak akses yang belum disimpan.',
                                'You have unsaved permission changes.',
                                '未保存の権限変更があります。'
                              )
                            : tr(
                                'Hak akses tampilan tersinkron dengan Cloud Firestore.',
                                'View permissions are synced with Cloud Firestore.',
                                '表示権限はCloud Firestoreと同期済みです。'
                              )}
                        </p>
                        <p className="text-[11px] text-slate-300">
                          {tr(
                            'Minimal 1 menu utama tetap aktif otomatis agar perangkat tidak menampilkan layar kosong.',
                            'At least 1 main menu remains enabled automatically so devices never show a blank screen.',
                            '空白画面を防ぐため、メインメニューは最低1つが自動的に有効になります。'
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {hasUnsavedRoleConfig && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftRoleConfig(
                                normalizeRoleAccessConfig(roleAccessConfig || DEFAULT_ROLE_ACCESS_CONFIG)
                              )
                            }
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-bold transition"
                          >
                            {tr('Batalkan', 'Discard', '取り消し')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSaveRoleAccessConfig(normalizeRoleAccessConfig(draftRoleConfig))}
                          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow transition"
                        >
                          <Save className="w-4 h-4" />
                          <span>{tr('Simpan Hak Akses', 'Save Permissions', '権限を保存')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-4">
              {/* Filter Bar: Search, Module Category, Staff, Date Range & Quick Presets */}
              <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                {/* Row 1: Module Category Quick Pills */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1 mr-1">
                      <Filter className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{tr('Kategori Modul:', 'Module Category:', 'モジュール区分:')}</span>
                    </span>
                    {[
                      { id: 'ALL', label: tr('Semua', 'All', 'すべて') },
                      { id: 'Monitoring', label: tr('Monitoring', 'Monitoring', 'モニタリング') },
                      { id: 'Standart Part', label: tr('Standart Part', 'Standard Part', '標準部品') },
                      { id: 'KPI', label: 'KPI' },
                      { id: 'Staff & PIN', label: tr('Staff & PIN', 'Staff & PIN', 'スタッフ・PIN') }
                    ].map((cat) => {
                      const active = auditModuleFilter === cat.id;
                      const count = moduleLogCounts[cat.id] || 0;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setAuditModuleFilter(cat.id)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition flex items-center gap-1.5 ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-200'
                          }`}
                        >
                          <span>{cat.label}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono tabular-nums ${
                              active ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleExportAuditPdf}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center space-x-1.5 shrink-0 transition cursor-pointer"
                    >
                      <FileDown className="w-4 h-4" />
                      <span>
                        {tr('Cetak PDF', 'Print PDF', 'PDF印刷')} ({filteredLogs.length})
                      </span>
                    </button>
                    {isManager && (
                      <button
                        type="button"
                        onClick={handleExportAuditExcel}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center space-x-1.5 shrink-0 transition cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>
                          {tr('Ekspor Excel', 'Export Excel', 'Excel出力')} ({filteredLogs.length})
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 2: Search, Module Dropdown & Staff Dropdown */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                  <div className="relative lg:col-span-6">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder={tr(
                        'Cari nama staff, SPK, project, part name, nilai...',
                        'Search staff name, SPK, project, part name, value...',
                        'スタッフ名、SPK、案件、部品名、値で検索...'
                      )}
                      className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <select
                      value={auditModuleFilter}
                      onChange={(e) => setAuditModuleFilter(e.target.value)}
                      aria-label={tr('Filter kategori modul audit', 'Filter audit module category', '監査モジュール区分フィルター')}
                      className="w-full min-h-[40px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base sm:text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="ALL">
                        {tr('Semua Modul', 'All Modules', '全モジュール')} ({auditLogs.length})
                      </option>
                      <option value="Monitoring">
                        {tr('Monitoring SPK', 'SPK Monitoring', 'SPKモニタリング')} ({moduleLogCounts.Monitoring || 0})
                      </option>
                      <option value="Standart Part">
                        {tr('Standart Part', 'Standard Part', '標準部品')} ({moduleLogCounts['Standart Part'] || 0})
                      </option>
                      <option value="KPI">
                        {tr('KPI Engineering', 'Engineering KPI', 'エンジニアリングKPI')} ({moduleLogCounts.KPI || 0})
                      </option>
                      <option value="Staff & PIN">
                        {tr('Staff & PIN', 'Staff & PIN', 'スタッフ・PIN')} ({moduleLogCounts['Staff & PIN'] || 0})
                      </option>
                    </select>
                  </div>

                  <div className="lg:col-span-3">
                    <select
                      value={auditStaffFilter}
                      onChange={(e) => setAuditStaffFilter(e.target.value)}
                      aria-label={tr('Filter pelaku staff audit', 'Filter audit staff actor', '実行スタッフフィルター')}
                      className="w-full min-h-[40px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-base sm:text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="ALL">{tr('Semua Staff', 'All Staff', '全スタッフ')}</option>
                      {uniqueLogUsers.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Row 3: Date Range Filter & Quick Date Presets */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-600 inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{tr('Rentang Tanggal:', 'Date Range:', '期間:')}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={auditDateFrom}
                        max={auditDateTo || undefined}
                        onChange={(e) => setAuditDateFrom(e.target.value)}
                        aria-label={tr('Dari tanggal', 'From date', '開始日')}
                        title={tr('Dari tanggal', 'From date', '開始日')}
                        className="min-h-[36px] px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <span className="text-xs font-bold text-slate-400">
                        {tr('s/d', 'to', '〜')}
                      </span>
                      <input
                        type="date"
                        value={auditDateTo}
                        min={auditDateFrom || undefined}
                        onChange={(e) => setAuditDateTo(e.target.value)}
                        aria-label={tr('Sampai tanggal', 'To date', '終了日')}
                        title={tr('Sampai tanggal', 'To date', '終了日')}
                        className="min-h-[36px] px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    {/* Quick Date Presets */}
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => applyQuickDatePreset('today')}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 text-[10px] font-bold transition"
                      >
                        {tr('Hari Ini', 'Today', '今日')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickDatePreset('7days')}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 text-[10px] font-bold transition"
                      >
                        {tr('7 Hari Terakhir', 'Last 7 Days', '過去7日間')}
                      </button>
                      <button
                        type="button"
                        onClick={() => applyQuickDatePreset('thisMonth')}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 text-[10px] font-bold transition"
                      >
                        {tr('Bulan Ini', 'This Month', '今月')}
                      </button>
                      {(auditDateFrom || auditDateTo) && (
                        <button
                          type="button"
                          onClick={() => applyQuickDatePreset('all')}
                          className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold transition"
                        >
                          {tr('Hapus Tanggal', 'Clear Dates', '日付クリア')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Summary Count & Reset */}
                  <div className="flex items-center justify-between sm:justify-end gap-2 text-[11px]">
                    <span className="text-slate-600 font-medium">
                      {tr('Menampilkan', 'Showing', '表示中')}{' '}
                      <strong className="text-slate-900 tabular-nums">{filteredLogs.length}</strong>{' '}
                      {tr('dari', 'of', '/')}{' '}
                      <strong className="text-slate-900 tabular-nums">{auditLogs.length}</strong>{' '}
                      {tr('log', 'logs', '件')}
                    </span>
                    {hasActiveAuditFilters && (
                      <button
                        type="button"
                        onClick={resetAllAuditFilters}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold inline-flex items-center gap-1 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{tr('Reset Filter', 'Reset Filters', 'フィルター解除')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Audit Entries List */}
              {filteredLogs.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2.5">
                  <Users className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">
                    {tr(
                      'Belum ada catatan audit yang cocok dengan filter modul/tanggal yang dipilih.',
                      'No audit entries match the selected module/date filters.',
                      '選択したモジュール・日付の条件に一致する監査ログはありません。'
                    )}
                  </p>
                  {hasActiveAuditFilters && (
                    <button
                      type="button"
                      onClick={resetAllAuditFilters}
                      className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{tr('Tampilkan Semua Log', 'Show All Logs', 'すべてのログを表示')}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredLogs.slice(0, 150).map((log) => {
                    const mod = log.module || 'KPI';
                    return (
                      <div
                        key={log.id}
                        className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs hover:border-indigo-200 transition space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold">
                              {log.user}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                MODULE_BADGE_STYLES[mod] || 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {mod === 'Monitoring'
                                ? tr('Monitoring', 'Monitoring', 'モニタリング')
                                : mod === 'Standart Part'
                                ? tr('Standart Part', 'Standard Part', '標準部品')
                                : mod === 'Staff & PIN'
                                ? tr('Staff & PIN', 'Staff & PIN', 'スタッフ・PIN')
                                : mod}
                            </span>
                            {log.target && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold">
                                {log.target}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {log.timestamp}
                          </span>
                        </div>

                        <p className="text-xs font-bold text-slate-800">{log.activity}</p>

                        {(log.oldValue || log.newValue) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                            {log.oldValue && (
                              <>
                                <span className="text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded font-medium break-all">
                                  {tr('Lama:', 'Old:', '変更前:')} {log.oldValue}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              </>
                            )}
                            <span className="text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-bold break-all">
                              {log.oldValue
                                ? `${tr('Baru:', 'New:', '変更後:')} ${log.newValue}`
                                : log.newValue}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
