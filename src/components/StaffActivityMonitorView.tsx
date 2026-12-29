import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDown,
  FileText,
  Filter,
  History,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ActiveSessionPresence,
  AuditLog,
  ChecklistKey,
  Delegation4M1EWorkspace,
  EngineeringProject,
  ExecutiveCalibration,
  SerahTerimaStandartPartItem,
  StaffAccount,
  StaffDailyFocusNote,
  StaffDailyFocusWorkspace,
  UserRole,
} from '../types/engineering';
import {
  computeStaffActivitySummaries,
  getTodayIsoDate,
  StaffActivityStatusFlag,
  StaffActivitySummary,
} from '../utils/staffActivityMonitor';
import { useI18n } from '../utils/i18n';
import { StaffDailyRecapTab } from './StaffDailyRecapTab';
import { DailyFocusHistoryPanel } from './DailyFocusHistoryPanel';

interface StaffActivityMonitorViewProps {
  userRole: UserRole;
  staffAccounts: StaffAccount[];
  projects: EngineeringProject[];
  delegation4m1eWorkspace: Delegation4M1EWorkspace;
  standartPartItems: SerahTerimaStandartPartItem[];
  auditLogs: AuditLog[];
  onlineSessions: ActiveSessionPresence[];
  staffDailyFocusWorkspace: StaffDailyFocusWorkspace;
  availableChecklistKeys: ChecklistKey[];
  calibration?: Partial<ExecutiveCalibration>;
  canExportData?: boolean;
  actorLabel?: string;
  onSaveFocusFeedback?: (
    noteId: string,
    patch: { supervisorReply?: string; blockerResolved?: boolean }
  ) => Promise<void> | void;
  onDeleteFocusNote?: (noteId: string) => Promise<void> | void;
  onDelegateFromFocusNote?: (note: StaffDailyFocusNote) => void;
  onJumpToSpk?: (spk: string) => void;
  onJumpToDelegation?: () => void;
}

type DrilldownTab = 'spk' | 'delegation' | 'focus' | 'audit';
type MonitorMainTab = 'overview' | 'dailyRecap' | 'focusHistory';

export const StaffActivityMonitorView: React.FC<StaffActivityMonitorViewProps> = ({
  userRole,
  staffAccounts,
  projects,
  delegation4m1eWorkspace,
  standartPartItems,
  auditLogs,
  onlineSessions,
  staffDailyFocusWorkspace,
  availableChecklistKeys,
  calibration,
  canExportData = true,
  actorLabel,
  onSaveFocusFeedback,
  onDeleteFocusNote,
  onDelegateFromFocusNote,
  onJumpToSpk,
  onJumpToDelegation,
}) => {
  const { tr, formatRole, lang } = useI18n();
  const [mainTab, setMainTab] = useState<MonitorMainTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [flagFilter, setFlagFilter] = useState<'ALL' | StaffActivityStatusFlag>('ALL');
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [drilldownTab, setDrilldownTab] = useState<DrilldownTab>('spk');

  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const summaries = useMemo(
    () =>
      computeStaffActivitySummaries({
        staffAccounts,
        projects,
        delegationTasks: delegation4m1eWorkspace?.tasks || [],
        standartPartItems,
        auditLogs,
        onlineSessions,
        dailyFocusNotes: staffDailyFocusWorkspace?.notes || [],
        availableChecklistKeys,
        calibration,
      }),
    [
      staffAccounts,
      projects,
      delegation4m1eWorkspace,
      standartPartItems,
      auditLogs,
      onlineSessions,
      staffDailyFocusWorkspace,
      availableChecklistKeys,
      calibration,
    ]
  );

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summaries.filter((row) => {
      if (roleFilter !== 'ALL' && row.staff.role !== roleFilter) return false;
      if (flagFilter !== 'ALL' && row.statusFlag !== flagFilter) return false;
      if (!q) return true;
      const inName = row.staff.name.toLowerCase().includes(q);
      const inRole = row.staff.role.toLowerCase().includes(q);
      const inSpk = row.activeProjects.some(
        (m) =>
          (m.project.SPK || '').toLowerCase().includes(q) ||
          (m.project['Nama Project'] || '').toLowerCase().includes(q) ||
          (m.project.Kastamer || '').toLowerCase().includes(q)
      );
      const inFocus =
        (row.todayFocus?.focusTitle || '').toLowerCase().includes(q) ||
        (row.todayFocus?.blockerNote || '').toLowerCase().includes(q) ||
        (row.todayFocus?.relatedSpk || '').toLowerCase().includes(q);
      const inDelegation = row.delegations.some(
        (d) =>
          (d.title || '').toLowerCase().includes(q) ||
          (d.relatedSpk || '').toLowerCase().includes(q)
      );
      return inName || inRole || inSpk || inFocus || inDelegation;
    });
  }, [summaries, roleFilter, flagFilter, searchQuery]);

  const selectedSummary: StaffActivitySummary | null = useMemo(
    () => summaries.find((s) => s.staff.id === selectedStaffId) || null,
    [summaries, selectedStaffId]
  );

  const kpi = useMemo(() => {
    const totalStaff = summaries.length;
    const onlineCount = summaries.filter((s) => s.isOnline).length;
    const editingCount = summaries.filter((s) => s.isEditing).length;
    const totalActiveSpk = summaries.reduce((acc, s) => acc + s.activeProjectCount, 0);
    const totalOverdueSpk = summaries.reduce((acc, s) => acc + s.overdueProjectCount, 0);
    const totalOpenDelegations = summaries.reduce((acc, s) => acc + s.openDelegationCount, 0);
    const focusFilledCount = summaries.filter((s) => Boolean(s.todayFocus)).length;
    const blockerCount = summaries.filter((s) => s.statusFlag === 'Kendala').length;
    const overloadCount = summaries.filter((s) => s.statusFlag === 'Overload').length;
    const totalAuditToday = summaries.reduce((acc, s) => acc + s.auditTodayCount, 0);
    return {
      totalStaff,
      onlineCount,
      editingCount,
      totalActiveSpk,
      totalOverdueSpk,
      totalOpenDelegations,
      focusFilledCount,
      blockerCount,
      overloadCount,
      totalAuditToday,
    };
  }, [summaries]);

  const formatTimestamp = (iso?: string) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const locale = lang === 'en' ? 'en-US' : lang === 'ja' ? 'ja-JP' : 'id-ID';
    return d.toLocaleString(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusFlagMeta = (flag: StaffActivityStatusFlag) => {
    switch (flag) {
      case 'Kendala':
        return {
          label: tr('Kendala', 'Blocker', '課題あり'),
          badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
          borderClass: 'border-rose-200',
        };
      case 'Overload':
        return {
          label: tr('Overload', 'Overloaded', '過負荷'),
          badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
          borderClass: 'border-amber-200',
        };
      case 'Tinggi':
        return {
          label: tr('Beban Tinggi', 'High Load', '高負荷'),
          badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
          borderClass: 'border-slate-200',
        };
      case 'Optimal':
        return {
          label: tr('Optimal', 'Optimal', '適正'),
          badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          borderClass: 'border-slate-200',
        };
      default:
        return {
          label: tr('Belum Update Fokus', 'Pending Focus', '未更新'),
          badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
          borderClass: 'border-slate-200',
        };
    }
  };

  const getFocusStatusBadge = (note: StaffDailyFocusNote) => {
    if (note.status === 'kendala') {
      return {
        label: tr('Ada Kendala', 'Blocker Reported', '課題あり'),
        cls: 'bg-rose-100 text-rose-800 border-rose-200',
      };
    }
    if (note.status === 'selesai') {
      return {
        label: tr('Target Tercapai', 'Target Completed', '目標達成'),
        cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      };
    }
    return {
      label: tr('Sedang Fokus', 'Focused', '作業中'),
      cls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    };
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(
      tr(
        'Laporan Monitor Aktivitas & Beban Kerja Staff Engineering',
        'Engineering Staff Activity & Workload Report',
        '設計スタッフ活動・負荷モニタリング報告書'
      ),
      14,
      15
    );
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `${tr('Tanggal', 'Date', '日付')}: ${todayIso}  |  ${tr('Diakses oleh', 'Accessed by', '閲覧者')}: ${formatRole(userRole)}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [
        [
          tr('Nama Staff', 'Staff Name', 'スタッフ名'),
          tr('Role', 'Role', '役割'),
          tr('Kehadiran', 'Presence', '状態'),
          tr('SPK Aktif (Overdue)', 'Active SPK (Overdue)', '担当SPK(遅延)'),
          tr('Qty Dwg', 'Qty Dwg', '図面数'),
          tr('Delegasi 4M+1E', '4M+1E Tasks', '4M+1E指示'),
          tr('Audit Hari Ini / 7H', 'Audit Today / 7d', '監査(当日/7日)'),
          tr('Fokus Kerja Hari Ini', 'Today Work Focus', '本日の注力業務'),
          tr('Status', 'Status', '状況'),
        ],
      ],
      body: filteredSummaries.map((row) => [
        row.staff.name,
        formatRole(row.staff.role),
        row.isEditing
          ? tr('Sedang Edit', 'Editing', '編集中')
          : row.isOnline
          ? tr('Online', 'Online', 'オンライン')
          : tr('Offline', 'Offline', 'オフライン'),
        `${row.activeProjectCount} (${row.overdueProjectCount} overdue)`,
        String(row.activeQtyDrawing),
        `${row.openDelegationCount} ${tr('aktif', 'active', '進行中')}`,
        `${row.auditTodayCount} / ${row.audit7dCount}`,
        row.todayFocus
          ? `${row.todayFocus.focusTitle}${row.todayFocus.blockerNote ? ` [Kendala: ${row.todayFocus.blockerNote}]` : ''}`
          : tr('Belum diisi', 'Not filled', '未記入'),
        getStatusFlagMeta(row.statusFlag).label,
      ]),
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    });

    doc.save(`Monitor_Aktivitas_Staff_${todayIso}.pdf`);
  };

  const handleExportSingleStaffPdf = (summary: StaffActivitySummary) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const safeName = summary.staff.name.replace(/[^a-zA-Z0-9_-]/g, '_');

    doc.setFontSize(14);
    doc.text(
      tr(
        `Laporan Rincian Aktivitas & Beban Kerja — ${summary.staff.name}`,
        `Staff Activity & Workload Detail Report — ${summary.staff.name}`,
        `スタッフ別活動・負荷詳細レポート — ${summary.staff.name}`
      ),
      14,
      15
    );
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `Role: ${formatRole(summary.staff.role)} | Status: ${getStatusFlagMeta(summary.statusFlag).label} | ${tr('SPK Aktif', 'Active SPK', '進行SPK')}: ${summary.activeProjectCount} (${summary.overdueProjectCount} overdue) | ${tr('Delegasi 4M+1E', '4M+1E Tasks', '4M+1E')}: ${summary.openDelegationCount} | ${tr('Tanggal', 'Date', '日付')}: ${todayIso}`,
      14,
      21
    );

    let cursorY = 27;

    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(tr('1. Catatan Fokus Kerja Harian', '1. Daily Work Focus History', '1. 日次注力メモ履歴'), 14, cursorY);
    autoTable(doc, {
      startY: cursorY + 3,
      head: [[tr('Tanggal', 'Date', '日付'), 'SPK', tr('Fokus Kerja', 'Work Focus', '注力業務'), tr('Target', 'Target', '目標'), tr('Kendala', 'Blocker', '課題'), 'Status', 'Feedback Atasan']],
      body:
        summary.recentFocusHistory.length > 0
          ? summary.recentFocusHistory.map((n) => [
              n.date,
              n.relatedSpk || '-',
              n.focusTitle,
              n.targetToday || '-',
              n.blockerNote || '-',
              getFocusStatusBadge(n).label,
              n.supervisorReply ? `${n.supervisorReply}${n.supervisorReplyBy ? ` (${n.supervisorReplyBy})` : ''}` : '-',
            ])
          : [['-', '-', tr('Belum ada catatan fokus harian.', 'No daily focus notes yet.', '記録なし'), '-', '-', '-', '-']],
      styles: { fontSize: 7.2, cellPadding: 1.8 },
      headStyles: { fillColor: [13, 148, 136] }
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || cursorY + 20) + 8;
    doc.setFontSize(10.5);
    doc.text(tr('2. Daftar SPK Proyek Aktif', '2. Active SPK Projects', '2. 担当SPK案件一覧'), 14, cursorY);
    autoTable(doc, {
      startY: cursorY + 3,
      head: [['SPK', tr('Nama Proyek', 'Project Name', '案件名'), 'Customer', 'Status', tr('Target Design', 'Due Date', '期限'), tr('Progres', 'Progress', '進捗')]],
      body:
        summary.activeProjects.length > 0
          ? summary.activeProjects.map((item) => [
              item.project.SPK,
              item.project['Nama Project'] || '-',
              item.project.Kastamer || item.project.Customer || '-',
              item.project.Status,
              item.project['Target Design'] || '-',
              `${item.progressPct}% (${item.completedChecklist}/${item.totalChecklist})${item.isOverdue ? ' [OVERDUE]' : ''}`
            ])
          : [['-', tr('Tidak ada SPK aktif.', 'No active SPKs.', '担当SPKなし'), '-', '-', '-', '-']],
      styles: { fontSize: 7.5, cellPadding: 1.8 },
      headStyles: { fillColor: [30, 41, 59] }
    });

    cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || cursorY + 20) + 8;
    if (cursorY > 245) {
      doc.addPage();
      cursorY = 16;
    }
    doc.setFontSize(10.5);
    doc.text(tr('3. Tugas Delegasi 4M+1E & Riwayat Audit Terbaru', '3. 4M+1E Delegations & Recent Audit Trail', '3. 4M+1E委任・監査履歴'), 14, cursorY);
    autoTable(doc, {
      startY: cursorY + 3,
      head: [[tr('Tipe', 'Type', '種別'), tr('Kode / Modul', 'Code / Module', 'コード'), tr('Uraian / Aktivitas', 'Description / Activity', '内容'), tr('Target / Waktu', 'Due / Time', '期限・日時'), 'Status']],
      body: [
        ...summary.delegations.map((d) => [
          '4M+1E',
          `${d.code} (${d.factor})`,
          `${d.title}${d.relatedSpk ? ` [SPK ${d.relatedSpk}]` : ''}`,
          d.dueDate || '-',
          `${d.status} (${d.progressPct}%)`
        ]),
        ...summary.auditLogs.slice(0, 15).map((log) => [
          'Audit',
          log.module || 'Monitoring',
          `${log.activity}${log.target ? ` (${log.target})` : ''}`,
          formatTimestamp(log.timestamp),
          log.newValue || '-'
        ])
      ].length > 0
        ? [
            ...summary.delegations.map((d) => [
              '4M+1E',
              `${d.code} (${d.factor})`,
              `${d.title}${d.relatedSpk ? ` [SPK ${d.relatedSpk}]` : ''}`,
              d.dueDate || '-',
              `${d.status} (${d.progressPct}%)`
            ]),
            ...summary.auditLogs.slice(0, 15).map((log) => [
              'Audit',
              log.module || 'Monitoring',
              `${log.activity}${log.target ? ` (${log.target})` : ''}`,
              formatTimestamp(log.timestamp),
              log.newValue || '-'
            ])
          ]
        : [['-', '-', tr('Belum ada delegasi atau audit log.', 'No delegations or audit logs.', '記録なし'), '-', '-']],
      styles: { fontSize: 7.5, cellPadding: 1.8 },
      headStyles: { fillColor: [67, 56, 202] }
    });

    doc.save(`Rincian_Staff_${safeName}_${todayIso}.pdf`);
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 sm:p-5 shadow-md border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
                <Activity className="w-3.5 h-3.5" />
                {tr('Monitor Aktivitas & Beban Kerja Staff', 'Staff Activity & Workload Monitor', 'スタッフ活動・負荷モニター')}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                {userRole === 'Manager'
                  ? tr('Akses Penuh Manager', 'Manager Full Access', 'マネージャー全権限')
                  : tr('Akses Supervisor (Disetujui Manager)', 'Supervisor Access (Manager Approved)', 'スーパーバイザー閲覧許可済み')}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              {tr(
                'Kontrol Terpadu Beban Kerja, Fokus Harian & Jejak Aktivitas Tim Engineering',
                'Unified Engineering Workload, Daily Work Focus & Audit Trail Monitor',
                '設計チームの負荷・本日の注力・監査履歴の統合モニター'
              )}
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl">
              {tr(
                'Menggabungkan status online real-time, daftar SPK aktif & overdue per PIC, delegasi 4M+1E, serah terima standart part, jejak audit input, serta catatan fokus kerja harian setiap staff.',
                'Unifies real-time presence, active & overdue SPKs per PIC, 4M+1E delegations, standard part handovers, audit trail counts, and daily staff work focus notes.',
                'オンライン状況、担当SPK・遅延件数、4M+1E指示、標準部品引渡、監査ログ入力数、各スタッフの日次注力メモを一元管理します。'
              )}
            </p>
          </div>
          {canExportData && mainTab === 'overview' && (
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-indigo-50 text-xs font-extrabold shadow-sm transition shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-indigo-600" />
              {tr('Ekspor PDF Monitor Staff', 'Export Staff Monitor PDF', 'PDF出力')}
            </button>
          )}
        </div>
      </div>

      {/* Main View Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-xs grid grid-cols-1 sm:grid-cols-3 sm:inline-flex items-stretch sm:items-center gap-1.5 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setMainTab('overview')}
          className={`min-w-0 min-h-[42px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold text-center leading-tight transition cursor-pointer ${
            mainTab === 'overview'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="min-w-0">{tr('Ringkasan & Beban Kerja', 'Workload Overview', '負荷サマリー')}</span>
        </button>
        <button
          type="button"
          onClick={() => setMainTab('focusHistory')}
          className={`min-w-0 min-h-[42px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold text-center leading-tight transition cursor-pointer ${
            mainTab === 'focusHistory'
              ? 'bg-teal-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-teal-50 hover:text-teal-700'
          }`}
        >
          <Target className="w-4 h-4 shrink-0" />
          <span className="min-w-0">{tr('Fokus Harian Tim & PDF', 'Team Daily Focus & PDF', 'チーム日次注力')}</span>
        </button>
        <button
          type="button"
          onClick={() => setMainTab('dailyRecap')}
          className={`min-w-0 min-h-[42px] inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold text-center leading-tight transition cursor-pointer ${
            mainTab === 'dailyRecap'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
          }`}
        >
          <Calendar className="w-4 h-4 shrink-0" />
          <span className="min-w-0">{tr('Rekap Harian Pekerjaan', 'Daily Work Recap', '日次業務レポート')}</span>
        </button>
      </div>

      {mainTab === 'focusHistory' ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-5 shadow-xs">
          <DailyFocusHistoryPanel
            notes={staffDailyFocusWorkspace?.notes || []}
            isTeamMode={true}
            staffAccounts={staffAccounts}
            projects={projects}
            canExportData={canExportData}
            canGiveFeedback={userRole === 'Manager' || userRole === 'Supervisor'}
            actorLabel={actorLabel || userRole}
            onSaveFeedback={onSaveFocusFeedback}
            onDeleteNote={userRole === 'Manager' || userRole === 'Supervisor' ? onDeleteFocusNote : undefined}
            onDelegateBlocker={onDelegateFromFocusNote}
            onJumpToSpk={onJumpToSpk}
          />
        </div>
      ) : mainTab === 'dailyRecap' ? (
        <StaffDailyRecapTab
          userRole={userRole}
          staffAccounts={staffAccounts}
          projects={projects}
          auditLogs={auditLogs}
          dailyFocusNotes={staffDailyFocusWorkspace?.notes || []}
          canExportData={canExportData}
          onJumpToSpk={onJumpToSpk}
        />
      ) : (
        <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>{tr('Staff Aktif', 'Active Staff', '有効スタッフ')}</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{kpi.totalStaff}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tr('Akun terdaftar aktif', 'Registered active accounts', '登録済み有効アカウント')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-emerald-700 text-xs font-semibold">
            <span>{tr('Online Sekarang', 'Online Now', 'オンライン')}</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{kpi.onlineCount}</p>
          <p className="text-[11px] text-emerald-600 mt-0.5">
            {kpi.editingCount} {tr('sedang mengedit data', 'currently editing', '編集中')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-blue-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-blue-700 text-xs font-semibold">
            <span>{tr('SPK Aktif Tim', 'Team Active SPKs', '進行中SPK合計')}</span>
            <Layers className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{kpi.totalActiveSpk}</p>
          <p className={`text-[11px] mt-0.5 font-semibold ${kpi.totalOverdueSpk > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
            {kpi.totalOverdueSpk} {tr('SPK melewati target', 'overdue SPKs', '期限超過SPK')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-indigo-700 text-xs font-semibold">
            <span>{tr('Delegasi 4M+1E', '4M+1E Tasks', '4M+1E指示')}</span>
            <UserCheck className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{kpi.totalOpenDelegations}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tr('Tugas aktif berjalan', 'Open assigned tasks', '未完了タスク')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-teal-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-teal-700 text-xs font-semibold">
            <span>{tr('Isi Fokus Hari Ini', 'Focus Filled Today', '本日メモ記入')}</span>
            <Target className="w-4 h-4 text-teal-500" />
          </div>
          <p className="text-2xl font-extrabold text-teal-700 mt-1 tabular-nums">
            {kpi.focusFilledCount}
            <span className="text-sm font-bold text-slate-400">/{kpi.totalStaff}</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {kpi.totalAuditToday} {tr('input audit hari ini', 'audit updates today', '本日監査更新')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-rose-700 text-xs font-semibold">
            <span>{tr('Perlu Perhatian', 'Needs Attention', '要注意')}</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
            {kpi.blockerCount + kpi.overloadCount}
          </p>
          <p className="text-[11px] text-rose-600 mt-0.5">
            {kpi.blockerCount} {tr('kendala', 'blockers', '課題')} · {kpi.overloadCount} {tr('overload', 'overload', '過負荷')}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(
              'Cari nama staff, nomor SPK, customer, atau catatan fokus harian...',
              'Search staff name, SPK, customer, or daily focus note...',
              'スタッフ名、SPK、顧客、本日の注力で検索...'
            )}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>{tr('Role:', 'Role:', '役割:')}</span>
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
            className="text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 focus:outline-none focus:border-indigo-400"
          >
            <option value="ALL">{tr('Semua Role', 'All Roles', '全役割')}</option>
            <option value="Supervisor">{formatRole('Supervisor')}</option>
            <option value="Lead">{formatRole('Lead')}</option>
            <option value="Designer">{formatRole('Designer')}</option>
            <option value="Drafter">{formatRole('Drafter')}</option>
            <option value="Manager">{formatRole('Manager')}</option>
          </select>

          <select
            value={flagFilter}
            onChange={(e) => setFlagFilter(e.target.value as 'ALL' | StaffActivityStatusFlag)}
            className="text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 focus:outline-none focus:border-indigo-400"
          >
            <option value="ALL">{tr('Semua Kondisi', 'All Conditions', '全状態')}</option>
            <option value="Kendala">{tr('Ada Kendala', 'Blocker', '課題あり')}</option>
            <option value="Overload">{tr('Overload', 'Overloaded', '過負荷')}</option>
            <option value="Tinggi">{tr('Beban Tinggi', 'High Load', '高負荷')}</option>
            <option value="Optimal">{tr('Optimal', 'Optimal', '適正')}</option>
            <option value="Belum Update">{tr('Belum Update Fokus', 'Pending Focus', '未更新')}</option>
          </select>
        </div>
      </div>

      {/* Staff Cards Grid */}
      {filteredSummaries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">
            {tr('Tidak ada data staff yang sesuai filter.', 'No staff match the active filters.', '条件に一致するスタッフがいません。')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredSummaries.map((row) => {
            const flagMeta = getStatusFlagMeta(row.statusFlag);
            const focusBadge = row.todayFocus ? getFocusStatusBadge(row.todayFocus) : null;

            return (
              <div
                key={row.staff.id}
                className={`bg-white rounded-2xl border ${flagMeta.borderClass} p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-3.5`}
              >
                {/* Top Identity Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                        row.isEditing
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : row.isOnline
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {row.staff.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-extrabold text-slate-900 truncate">
                          {row.staff.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                          {formatRole(row.staff.role)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]">
                        {row.isEditing ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                            {tr('Sedang Edit', 'Editing', '編集中')}
                            {row.activePresence?.editingTarget ? `: ${row.activePresence.editingTarget}` : ''}
                          </span>
                        ) : row.isOnline ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            {tr('Online', 'Online', 'オンライン')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                            <span className="w-2 h-2 rounded-full bg-slate-300" />
                            {tr('Offline', 'Offline', 'オフライン')}
                          </span>
                        )}
                        <span className="text-slate-300">•</span>
                        <span className="text-slate-500">
                          {row.latestAudit
                            ? `${tr('Input terakhir', 'Last update', '最終更新')}: ${formatTimestamp(row.latestAudit.timestamp)}`
                            : tr('Belum ada log input', 'No audit log yet', '監査ログなし')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold shrink-0 ${flagMeta.badgeClass}`}>
                    {flagMeta.label}
                  </span>
                </div>

                {/* Metrics Row */}
                <div className="grid grid-cols-4 gap-2">
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">
                      {tr('SPK Aktif', 'Active SPK', '進行SPK')}
                    </div>
                    <div className="text-base font-extrabold text-slate-900 mt-0.5 tabular-nums flex items-baseline gap-1">
                      <span>{row.activeProjectCount}</span>
                      {row.overdueProjectCount > 0 && (
                        <span className="text-[10px] font-bold text-rose-600">
                          ({row.overdueProjectCount} {tr('telat', 'late', '遅延')})
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      {row.activeQtyDrawing} dwg · {row.avgChecklistProgressPct}%
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">
                      {tr('Delegasi 4M+1E', '4M+1E', '4M+1E')}
                    </div>
                    <div className="text-base font-extrabold text-indigo-700 mt-0.5 tabular-nums">
                      {row.openDelegationCount}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {row.revisionDelegationCount > 0
                        ? `${row.revisionDelegationCount} ${tr('revisi', 'rev', '修正')}`
                        : row.pendingVerifyDelegationCount > 0
                        ? `${row.pendingVerifyDelegationCount} ${tr('verifikasi', 'verify', '確認待ち')}`
                        : tr('Aktif / selesai', 'On track', '順調')}
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">
                      {tr('Std Part', 'Std Part', '標準部品')}
                    </div>
                    <div className="text-base font-extrabold text-slate-900 mt-0.5 tabular-nums">
                      {row.standartPartCount}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {tr('BAST terlibat', 'Handovers', '引渡件数')}
                    </div>
                  </div>

                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">
                      {tr('Audit Input', 'Audit Inputs', '監査入力')}
                    </div>
                    <div className="text-base font-extrabold text-teal-700 mt-0.5 tabular-nums">
                      {row.auditTodayCount}
                      <span className="text-[11px] text-slate-400 font-semibold"> / {row.audit7dCount}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {tr('Hari ini / 7H', 'Today / 7d', '本日 / 7日')}
                    </div>
                  </div>
                </div>

                {/* Today's Focus Box */}
                <div
                  className={`rounded-xl p-3 border ${
                    row.todayFocus
                      ? row.todayFocus.status === 'kendala'
                        ? 'bg-rose-50/70 border-rose-200'
                        : row.todayFocus.status === 'selesai'
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : 'bg-indigo-50/60 border-indigo-200'
                      : 'bg-slate-50 border-dashed border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
                      <Target className="w-3.5 h-3.5 text-indigo-600" />
                      {tr('Fokus Kerja Hari Ini', 'Today Work Focus', '本日の注力業務')}
                    </span>
                    {focusBadge ? (
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${focusBadge.cls}`}>
                        {focusBadge.label}
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400">
                        {tr('Belum diisi', 'Not filled yet', '未記入')}
                      </span>
                    )}
                  </div>

                  {row.todayFocus ? (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900 leading-snug">
                        {row.todayFocus.focusTitle}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        {row.todayFocus.relatedSpk && (
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] font-bold text-indigo-700">
                            SPK: {row.todayFocus.relatedSpk}
                          </span>
                        )}
                        {row.todayFocus.targetToday && (
                          <span>
                            <strong>{tr('Target:', 'Target:', '目標:')}</strong> {row.todayFocus.targetToday}
                          </span>
                        )}
                      </div>
                      {row.todayFocus.blockerNote && (
                        <p className="text-[11px] font-semibold text-rose-700 bg-white/80 rounded-lg px-2 py-1 border border-rose-200 mt-1">
                          {tr('Kendala:', 'Blocker:', '課題:')} {row.todayFocus.blockerNote}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">
                      {tr(
                        'Staff ini belum menuliskan catatan fokus kerja untuk hari ini.',
                        'This staff member has not submitted today work focus yet.',
                        'このスタッフは本日の注力業務をまだ入力していません。'
                      )}
                    </p>
                  )}
                </div>

                {/* Footer Action & Latest Audit */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <p className="text-[11px] text-slate-500 truncate flex-1">
                    {row.latestAudit
                      ? `${row.latestAudit.module || 'System'} · ${row.latestAudit.activity}`
                      : tr('Belum ada jejak aktivitas terbaru.', 'No recent activity log.', '最近の活動記録はありません。')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStaffId(row.staff.id);
                      setDrilldownTab('spk');
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold transition shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {tr('Lihat Rincian Kerja', 'Inspect Work Details', '作業詳細を見る')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Drill-down Detail Modal */}
      {selectedSummary && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center font-extrabold text-sm shrink-0">
                  {selectedSummary.staff.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold truncate">{selectedSummary.staff.name}</h3>
                    <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-bold">
                      {formatRole(selectedSummary.staff.role)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-extrabold ${
                        getStatusFlagMeta(selectedSummary.statusFlag).badgeClass
                      }`}
                    >
                      {getStatusFlagMeta(selectedSummary.statusFlag).label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {selectedSummary.activeProjectCount} {tr('SPK Aktif', 'Active SPKs', '進行SPK')} ·{' '}
                    {selectedSummary.completedProjectCount} {tr('Selesai', 'Completed', '完了')} ·{' '}
                    {selectedSummary.openDelegationCount} {tr('Delegasi 4M+1E', '4M+1E Tasks', '4M+1E')} ·{' '}
                    {selectedSummary.audit7dCount} {tr('Audit 7 Hari', '7d Audits', '7日監査')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedStaffId(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Inner Tabs */}
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDrilldownTab('spk')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  drilldownTab === 'spk'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {tr('SPK Proyek', 'SPK Projects', '担当SPK')} ({selectedSummary.activeProjectCount})
              </button>

              <button
                type="button"
                onClick={() => setDrilldownTab('delegation')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  drilldownTab === 'delegation'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                {tr('Delegasi 4M+1E & Std Part', '4M+1E & Std Part', '4M+1E・標準部品')} (
                {selectedSummary.delegations.length + selectedSummary.standartPartCount})
              </button>

              <button
                type="button"
                onClick={() => setDrilldownTab('focus')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  drilldownTab === 'focus'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                {tr('Catatan Fokus Harian', 'Daily Focus History', '日次注力履歴')} (
                {selectedSummary.recentFocusHistory.length})
              </button>

              <button
                type="button"
                onClick={() => setDrilldownTab('audit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  drilldownTab === 'audit'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                {tr('Timeline Audit Staff', 'Staff Audit Timeline', '監査履歴')} (
                {selectedSummary.auditLogs.length})
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1 bg-slate-50/40">
              {drilldownTab === 'spk' && (
                <div className="space-y-2.5">
                  {selectedSummary.activeProjects.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                      {tr('Tidak ada SPK aktif yang ditugaskan saat ini.', 'No active SPKs currently assigned.', '現在割り当てられている進行中SPKはありません。')}
                    </div>
                  ) : (
                    selectedSummary.activeProjects.map((item) => (
                      <div
                        key={item.project.SPK}
                        className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                              {item.project.SPK}
                            </span>
                            <span className="text-xs font-bold text-slate-800 truncate">
                              {item.project['Nama Project']}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">
                              — {item.project.Kastamer}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                            <span>
                              {tr('Status:', 'Status:', '状態:')} <strong>{item.project.Status}</strong>
                            </span>
                            <span>
                              {tr('Target:', 'Target:', '期限:')} <strong>{item.project['Target Design'] || '-'}</strong>
                            </span>
                            <span>
                              {tr('Qty Drawing:', 'Drawing Qty:', '図面数:')} <strong>{item.project['Qty Drawing'] || 0}</strong>
                            </span>
                            {item.isOverdue && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                                {tr('Overdue', 'Overdue', '期限超過')}
                              </span>
                            )}
                            {!item.isOverdue && item.isDueSoon && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                {tr('Mendekati Deadline', 'Due Soon', '期限間近')}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-xs font-extrabold text-slate-900 tabular-nums">
                              {item.progressPct}%
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {item.completedChecklist}/{item.totalChecklist} checklist
                            </div>
                          </div>
                          {onJumpToSpk && (
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToSpk(item.project.SPK);
                                setSelectedStaffId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-600 hover:text-white text-slate-700 text-xs font-bold transition cursor-pointer"
                            >
                              {tr('Buka SPK', 'Open SPK', 'SPKを開く')}
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {drilldownTab === 'delegation' && (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        {tr('Tugas Delegasi 4M+1E', '4M+1E Delegation Tasks', '4M+1E委任タスク')}
                      </h4>
                      {onJumpToDelegation && (
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToDelegation();
                            setSelectedStaffId(null);
                          }}
                          className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
                        >
                          {tr('Buka Panel Delegasi 4M+1E →', 'Open 4M+1E Delegation →', '4M+1Eパネルへ →')}
                        </button>
                      )}
                    </div>
                    {selectedSummary.delegations.length === 0 ? (
                      <div className="bg-white rounded-xl border border-slate-200 p-4 text-xs text-slate-500">
                        {tr('Belum ada tugas delegasi 4M+1E untuk staff ini.', 'No 4M+1E delegation tasks assigned.', '4M+1Eの委任タスクはありません。')}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedSummary.delegations.map((task) => (
                          <div key={task.id} className="bg-white rounded-xl border border-slate-200 p-3 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  {task.code}
                                </span>
                                <span className="text-xs font-extrabold text-slate-900">{task.title}</span>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                                {task.status} · {task.progressPct}%
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600">{task.instruction}</p>
                            <div className="flex flex-wrap gap-3 text-[10px] text-slate-500">
                              <span>{tr('Faktor:', 'Factor:', '要因:')} {task.factor}</span>
                              <span>{tr('Deadline:', 'Due:', '期限:')} {task.dueDate || '-'}</span>
                              {task.relatedSpk && <span>SPK: {task.relatedSpk}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                      {tr('Serah Terima Standart Part (BAST)', 'Standard Part Handovers', '標準部品引渡(BAST)')}
                    </h4>
                    {selectedSummary.standartPartItems.length === 0 ? (
                      <div className="bg-white rounded-xl border border-slate-200 p-4 text-xs text-slate-500">
                        {tr('Belum ada data BAST Standart Part yang melibatkan staff ini.', 'No Standard Part handovers recorded for this staff.', '該当する標準部品引渡記録はありません。')}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {selectedSummary.standartPartItems.slice(0, 10).map((sp) => (
                          <div key={sp.id} className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-slate-900">
                                {sp.projectName} ({sp.customer})
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {sp.partNames.join(', ')} · {sp.distributionDate} {sp.distributionTime}
                              </p>
                            </div>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              {sp.division}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {drilldownTab === 'focus' && (
                <div className="space-y-2.5">
                  {selectedSummary.recentFocusHistory.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                      {tr('Staff ini belum pernah mengisi catatan fokus kerja harian.', 'No daily work focus notes recorded yet.', '日次注力メモの履歴はまだありません。')}
                    </div>
                  ) : (
                    selectedSummary.recentFocusHistory.map((note) => {
                      const badge = getFocusStatusBadge(note);
                      return (
                        <div key={note.id} className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-800">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                {note.date}
                              </span>
                              {note.relatedSpk && (
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  SPK: {note.relatedSpk}
                                </span>
                              )}
                            </div>
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-900">{note.focusTitle}</p>
                          {note.targetToday && (
                            <p className="text-[11px] text-slate-600">
                              <strong>{tr('Target:', 'Target:', '目標:')}</strong> {note.targetToday}
                            </p>
                          )}
                          {note.blockerNote && (
                            <p className={`text-[11px] border rounded-lg px-2.5 py-1.5 font-semibold ${
                              note.blockerResolved
                                ? 'text-teal-800 bg-teal-50 border-teal-200'
                                : 'text-rose-700 bg-rose-50 border-rose-200'
                            }`}>
                              {note.blockerResolved ? 'Kendala (Selesai):' : tr('Kendala:', 'Blocker:', '課題:')} {note.blockerNote}
                            </p>
                          )}
                          {note.supervisorReply && (
                            <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                              <strong>Feedback Atasan{note.supervisorReplyBy ? ` (${note.supervisorReplyBy})` : ''}:</strong> {note.supervisorReply}
                            </p>
                          )}
                          <div className="text-[10px] text-slate-400">
                            {tr('Diperbarui:', 'Updated:', '更新:')} {formatTimestamp(note.updatedAt)}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {drilldownTab === 'audit' && (
                <div className="space-y-2">
                  {selectedSummary.auditLogs.length === 0 ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                      {tr('Belum ada riwayat Jejak Audit untuk staff ini.', 'No audit logs recorded for this staff member.', 'このスタッフの監査履歴はまだありません。')}
                    </div>
                  ) : (
                    selectedSummary.auditLogs.slice(0, 60).map((log) => (
                      <div key={log.id} className="bg-white rounded-xl border border-slate-200 p-3 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                              {log.module || 'Monitoring'}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900">{log.activity}</span>
                          </div>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {formatTimestamp(log.timestamp)}
                          </span>
                        </div>
                        {(log.target || log.newValue) && (
                          <p className="text-[11px] text-slate-600">
                            {log.target ? <strong>{log.target}: </strong> : null}
                            {log.oldValue ? <span className="line-through text-slate-400 mr-1">{log.oldValue}</span> : null}
                            <span className="text-emerald-700 font-semibold">{log.newValue}</span>
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-white border-t border-slate-200 px-5 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <FileText className="w-3.5 h-3.5" />
                <span>
                  {tr(
                    'Ringkasan aktivitas langsung tersinkron dari proyek, delegasi 4M+1E, fokus harian & audit log.',
                    'Activity summary is synced live from projects, 4M+1E delegations, daily focus & audit logs.',
                    'プロジェクト、4M+1E指示、日次注力、監査ログからリアルタイム同期されています。'
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {canExportData && (
                  <button
                    type="button"
                    onClick={() => handleExportSingleStaffPdf(selectedSummary)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 transition cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    {tr('Cetak PDF Staff Ini', 'Print Staff PDF', 'このスタッフをPDF印刷')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedStaffId(null)}
                  className="px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                  {tr('Tutup', 'Close', '閉じる')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
