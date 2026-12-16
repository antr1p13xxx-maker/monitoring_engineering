import React, { useMemo, useState } from 'react';
import {
  Analysis4M1ECase,
  Delegation4M1EWorkspace,
  EngineeringProject,
  FourM1ECategory,
  FourM1EDelegationStatus,
  FourM1EDelegationTask,
  FourM1EDomain,
  FourM1ESeverity,
  StaffAccount,
  UserRole
} from '../types/engineering';
import {
  FOUR_M_ONE_E_BRANCHES,
  FOUR_M_ONE_E_MAP,
  isDelegationAssignedToUser,
  isDelegationOverdue,
  normalizeDelegationTask
} from '../utils/analysis4m1e';
import { useI18n } from '../utils/i18n';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileDown,
  Lock,
  MessageSquare,
  PenSquare,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';

interface Delegation4M1EViewProps {
  userRole: UserRole;
  activeStaff: StaffAccount | null;
  actorLabel: string;
  canExportData?: boolean;
  staffAccounts: StaffAccount[];
  projects: EngineeringProject[];
  analysis4m1eCases?: Analysis4M1ECase[];
  workspace: Delegation4M1EWorkspace;
  onSaveWorkspace: (next: Delegation4M1EWorkspace, activityMessage?: string) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onJumpToSpk?: (spk: string) => void;
}

const DOMAINS: FourM1EDomain[] = [
  'Proses Kerja',
  'Produksi',
  'K3 / Keselamatan',
  'Kualitas Engineering'
];

const PRIORITIES: FourM1ESeverity[] = ['Rendah', 'Sedang', 'Tinggi', 'Kritis'];

function getStatusMeta(
  status: FourM1EDelegationStatus,
  tr: (id: string, en: string, ja: string) => string
): { label: string; badgeCls: string } {
  switch (status) {
    case 'in_progress':
      return {
        label: tr('Sedang Dikerjakan', 'In Progress', '対応中'),
        badgeCls: 'bg-sky-50 text-sky-700 border-sky-200'
      };
    case 'pending_verification':
      return {
        label: tr('Menunggu Verifikasi Manager', 'Pending Manager Verification', 'マネージャー承認待ち'),
        badgeCls: 'bg-amber-50 text-amber-800 border-amber-200'
      };
    case 'revision_needed':
      return {
        label: tr('Perlu Revisi', 'Revision Needed', '差し戻し・要修正'),
        badgeCls: 'bg-rose-50 text-rose-700 border-rose-200'
      };
    case 'closed':
      return {
        label: tr('Selesai & Terverifikasi', 'Verified & Closed', '承認完了'),
        badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
      };
    default:
      return {
        label: tr('Open (Baru)', 'Open', '未着手'),
        badgeCls: 'bg-slate-100 text-slate-700 border-slate-300'
      };
  }
}

function getPriorityBadgeCls(priority: FourM1ESeverity): string {
  switch (priority) {
    case 'Kritis':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    case 'Tinggi':
      return 'bg-amber-100 text-amber-800 border-amber-300';
    case 'Sedang':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export const Delegation4M1EView: React.FC<Delegation4M1EViewProps> = ({
  userRole,
  activeStaff,
  actorLabel,
  canExportData = true,
  staffAccounts,
  projects,
  analysis4m1eCases = [],
  workspace,
  onSaveWorkspace,
  showToast,
  onJumpToSpk
}) => {
  const { tr, formatRole } = useI18n();

  const isManager = userRole === 'Manager';
  const isSupervisor = userRole === 'Supervisor';
  const canMonitorAll = isManager || isSupervisor;

  const allTasks = workspace.tasks || [];

  // Role-filtered baseline tasks:
  // - Manager & Supervisor see ALL team delegations
  // - Lead, Designer, Drafter see ONLY tasks delegated to them
  const scopedTasks = useMemo(() => {
    if (canMonitorAll) return allTasks;
    return allTasks.filter((t) => isDelegationAssignedToUser(t, activeStaff));
  }, [allTasks, canMonitorAll, activeStaff]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [factorFilter, setFactorFilter] = useState<FourM1ECategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<FourM1EDelegationStatus | 'ALL'>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');

  // Manager Create/Edit Modal
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState<FourM1EDelegationTask | null>(null);

  // Staff / Assignee Progress Execution Modal
  const [executingTask, setExecutingTask] = useState<FourM1EDelegationTask | null>(null);
  const [execStatus, setExecStatus] = useState<FourM1EDelegationStatus>('in_progress');
  const [execProgress, setExecProgress] = useState<number>(50);
  const [execNote, setExecNote] = useState<string>('');

  // Supervisor Monitoring Note Modal
  const [monitoringTask, setMonitoringTask] = useState<FourM1EDelegationTask | null>(null);
  const [supervisorNoteDraft, setSupervisorNoteDraft] = useState<string>('');

  // Manager Verification Modal
  const [verifyingTask, setVerifyingTask] = useState<FourM1EDelegationTask | null>(null);
  const [verificationNoteDraft, setVerificationNoteDraft] = useState<string>('');

  const assignableStaff = useMemo(
    () =>
      staffAccounts.filter(
        (s) => s.isActive && s.role !== 'Tamu'
      ),
    [staffAccounts]
  );

  const uniqueAssigneeNames = useMemo(() => {
    const names = new Set<string>();
    scopedTasks.forEach((t) => {
      if (t.assigneeName) names.add(t.assigneeName);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [scopedTasks]);

  const metrics = useMemo(() => {
    const total = scopedTasks.length;
    const openCount = scopedTasks.filter((t) => t.status === 'open').length;
    const inProgressCount = scopedTasks.filter(
      (t) => t.status === 'in_progress' || t.status === 'revision_needed'
    ).length;
    const pendingVerifyCount = scopedTasks.filter(
      (t) => t.status === 'pending_verification'
    ).length;
    const closedCount = scopedTasks.filter((t) => t.status === 'closed').length;
    const overdueCount = scopedTasks.filter((t) => isDelegationOverdue(t)).length;

    const byFactor: Record<FourM1ECategory, { total: number; active: number }> = {
      Man: { total: 0, active: 0 },
      Machine: { total: 0, active: 0 },
      Material: { total: 0, active: 0 },
      Method: { total: 0, active: 0 },
      Environment: { total: 0, active: 0 }
    };

    scopedTasks.forEach((t) => {
      if (!byFactor[t.factor]) return;
      byFactor[t.factor].total += 1;
      if (t.status !== 'closed') byFactor[t.factor].active += 1;
    });

    return {
      total,
      openCount,
      inProgressCount,
      pendingVerifyCount,
      closedCount,
      overdueCount,
      byFactor
    };
  }, [scopedTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (factorFilter !== 'ALL' && t.factor !== factorFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (canMonitorAll && assigneeFilter !== 'ALL' && t.assigneeName !== assigneeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.code.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.instruction.toLowerCase().includes(q) ||
        t.assigneeName.toLowerCase().includes(q) ||
        (t.relatedSpk || '').toLowerCase().includes(q) ||
        (t.sourceCaseCode || '').toLowerCase().includes(q)
      );
    });
  }, [scopedTasks, searchQuery, factorFilter, statusFilter, assigneeFilter, canMonitorAll]);

  // === MANAGER: CREATE / EDIT / SYNC / VERIFY / DELETE ===
  const openCreateModal = () => {
    if (!isManager) return;
    const nextNum = allTasks.length + 1;
    const defaultStaff =
      assignableStaff.find((s) => s.role !== 'Manager') || assignableStaff[0] || null;
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

    setEditingTaskId(null);
    setTaskDraft(
      normalizeDelegationTask(
        {
          id: `del4m_${Date.now()}`,
          code: `DEL-4M-${String(nextNum).padStart(3, '0')}`,
          title: '',
          factor: 'Method',
          domain: 'Proses Kerja',
          priority: 'Sedang',
          relatedSpk: '',
          instruction: '',
          assigneeStaffId: defaultStaff?.id || '',
          assigneeName: defaultStaff?.name || '',
          assigneeRole: defaultStaff?.role || 'Designer',
          assignedBy: actorLabel,
          assignedAt: new Date().toISOString().slice(0, 10),
          dueDate: nextWeek,
          status: 'open',
          progressPct: 0
        },
        nextNum - 1
      )
    );
    setIsTaskModalOpen(true);
  };

  const openEditModal = (task: FourM1EDelegationTask) => {
    if (!isManager) return;
    setEditingTaskId(task.id);
    setTaskDraft({ ...task });
    setIsTaskModalOpen(true);
  };

  const handleLinkSourceCase = (caseId: string) => {
    if (!taskDraft) return;
    if (!caseId) {
      setTaskDraft({ ...taskDraft, sourceCaseId: undefined, sourceCaseCode: undefined });
      return;
    }
    const found = analysis4m1eCases.find((c) => c.id === caseId);
    if (!found) return;

    setTaskDraft({
      ...taskDraft,
      sourceCaseId: found.id,
      sourceCaseCode: found.code,
      title: taskDraft.title.trim() ? taskDraft.title : `Tindak Lanjut ${found.title}`,
      factor: found.primaryFactor,
      domain: found.domain,
      priority: found.severity,
      relatedSpk: found.relatedSpk || taskDraft.relatedSpk || '',
      instruction:
        taskDraft.instruction.trim() ||
        [found.correctiveAction, found.preventiveAction].filter(Boolean).join(' | '),
      dueDate: found.dueDate || taskDraft.dueDate
    });
  };

  const handleSelectStaffForDraft = (staffId: string) => {
    if (!taskDraft) return;
    const found = assignableStaff.find((s) => s.id === staffId);
    if (!found) return;
    setTaskDraft({
      ...taskDraft,
      assigneeStaffId: found.id,
      assigneeName: found.name,
      assigneeRole: found.role
    });
  };

  const handleSaveTaskModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager || !taskDraft) return;
    if (!taskDraft.title.trim() || !taskDraft.instruction.trim() || !taskDraft.assigneeName.trim()) {
      showToast(
        tr(
          'Judul tugas, instruksi tindakan, dan penerima delegasi wajib diisi.',
          'Task title, instruction, and assignee are required.',
          '件名・指示内容・担当者は必須です。'
        ),
        'error'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const normalized = normalizeDelegationTask(
      {
        ...taskDraft,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      allTasks.length
    );

    const nextTasks = editingTaskId
      ? allTasks.map((t) => (t.id === editingTaskId ? normalized : t))
      : [normalized, ...allTasks];

    onSaveWorkspace(
      {
        ...workspace,
        tasks: nextTasks,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      editingTaskId
        ? `Update Delegasi 4M+1E ${normalized.code} (${normalized.factor} → ${normalized.assigneeName})`
        : `Buat Delegasi 4M+1E ${normalized.code} (${normalized.factor} → ${normalized.assigneeName})`
    );

    setIsTaskModalOpen(false);
    setTaskDraft(null);
    setEditingTaskId(null);
  };

  const handleGenerateFrom4M1ECases = () => {
    if (!isManager) return;
    const activeCases = analysis4m1eCases.filter((c) => c.status !== 'closed');
    if (activeCases.length === 0) {
      showToast(
        tr(
          'Belum ada kasus Analisa 4M + 1E yang aktif untuk didelegasikan.',
          'No active 4M + 1E cases available to delegate.',
          '委任可能なアクティブな4M+1E案件がありません。'
        ),
        'info'
      );
      return;
    }

    const existingCaseIds = new Set(allTasks.map((t) => t.sourceCaseId).filter(Boolean));
    const defaultStaff =
      assignableStaff.find((s) => s.role === 'Supervisor') ||
      assignableStaff.find((s) => s.role !== 'Manager') ||
      assignableStaff[0];

    const nowIso = new Date().toISOString();
    const defaultDue = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    let nextNum = allTasks.length + 1;
    const generated: FourM1EDelegationTask[] = [];

    activeCases.forEach((c) => {
      if (existingCaseIds.has(c.id)) return;
      // Match PIC text to active staff if possible
      const picLower = (c.pic || '').toLowerCase();
      const matchedStaff =
        assignableStaff.find((s) => picLower.includes(s.name.toLowerCase())) ||
        assignableStaff.find((s) => picLower.includes(s.role.toLowerCase())) ||
        defaultStaff;

      generated.push(
        normalizeDelegationTask(
          {
            id: `del4m_auto_${Date.now()}_${nextNum}`,
            code: `DEL-4M-${String(nextNum).padStart(3, '0')}`,
            sourceCaseId: c.id,
            sourceCaseCode: c.code,
            title: `Tindak Lanjut ${c.code}: ${c.title}`,
            factor: c.primaryFactor,
            domain: c.domain,
            priority: c.severity,
            relatedSpk: c.relatedSpk || '',
            instruction:
              [c.correctiveAction, c.preventiveAction].filter(Boolean).join(' | ') ||
              c.description ||
              'Lakukan tindak lanjut perbaikan sesuai akar masalah 4M+1E.',
            assigneeStaffId: matchedStaff?.id || '',
            assigneeName: matchedStaff?.name || c.pic || 'PIC Engineering',
            assigneeRole: matchedStaff?.role || 'Supervisor',
            assignedBy: actorLabel,
            assignedAt: nowIso.slice(0, 10),
            dueDate: c.dueDate || defaultDue,
            status: 'open',
            progressPct: 0,
            updatedBy: actorLabel,
            updatedAt: nowIso
          },
          nextNum - 1
        )
      );
      nextNum += 1;
    });

    if (generated.length === 0) {
      showToast(
        tr(
          'Semua kasus aktif Analisa 4M + 1E sudah memiliki tugas delegasi.',
          'All active 4M + 1E cases already have delegation tasks.',
          'すべてのアクティブな4M+1E案件には既に委任タスクが存在します。'
        ),
        'info'
      );
      return;
    }

    onSaveWorkspace(
      {
        ...workspace,
        tasks: [...generated, ...allTasks],
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      `Generate ${generated.length} Delegasi 4M+1E dari Kasus Analisa 4M+1E`
    );

    showToast(
      tr(
        `${generated.length} tugas delegasi 4M+1E berhasil dibuat dari kasus aktif.`,
        `${generated.length} 4M+1E delegation tasks created from active cases.`,
        `${generated.length}件の4M+1E委任タスクを作成しました。`
      ),
      'success'
    );
  };

  const handleDeleteTask = (task: FourM1EDelegationTask) => {
    if (!isManager) return;
    const nowIso = new Date().toISOString();
    onSaveWorkspace(
      {
        ...workspace,
        tasks: allTasks.filter((t) => t.id !== task.id),
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      `Hapus Delegasi 4M+1E ${task.code}`
    );
  };

  // === ASSIGNEE EXECUTION UPDATE ===
  const openExecutionModal = (task: FourM1EDelegationTask) => {
    setExecutingTask(task);
    setExecStatus(
      task.status === 'open' || task.status === 'revision_needed' ? 'in_progress' : task.status
    );
    setExecProgress(task.progressPct > 0 ? task.progressPct : 50);
    setExecNote(task.executionNote || '');
  };

  const handleSaveExecutionUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!executingTask) return;
    const nowIso = new Date().toISOString();
    const isSubmitting = execStatus === 'pending_verification';

    const nextTasks = allTasks.map((t) =>
      t.id === executingTask.id
        ? normalizeDelegationTask({
            ...t,
            status: execStatus,
            progressPct: isSubmitting ? 100 : execProgress,
            executionNote: execNote.trim(),
            submittedAt: isSubmitting ? nowIso : t.submittedAt,
            updatedBy: actorLabel,
            updatedAt: nowIso
          })
        : t
    );

    onSaveWorkspace(
      {
        ...workspace,
        tasks: nextTasks,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      `Update progres Delegasi ${executingTask.code} (${execStatus}, ${
        isSubmitting ? 100 : execProgress
      }%) oleh ${actorLabel}`
    );

    setExecutingTask(null);
  };

  // === SUPERVISOR MONITORING NOTE ===
  const openMonitoringNoteModal = (task: FourM1EDelegationTask) => {
    if (!canMonitorAll) return;
    setMonitoringTask(task);
    setSupervisorNoteDraft(task.supervisorNote || '');
  };

  const handleSaveSupervisorNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMonitorAll || !monitoringTask) return;
    const nowIso = new Date().toISOString();
    const nextTasks = allTasks.map((t) =>
      t.id === monitoringTask.id
        ? {
            ...t,
            supervisorNote: supervisorNoteDraft.trim(),
            updatedBy: actorLabel,
            updatedAt: nowIso
          }
        : t
    );

    onSaveWorkspace(
      {
        ...workspace,
        tasks: nextTasks,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      `Catatan monitoring Supervisor pada ${monitoringTask.code}`
    );

    setMonitoringTask(null);
  };

  // === MANAGER VERIFY / REVISION ===
  const openVerificationModal = (task: FourM1EDelegationTask) => {
    if (!isManager) return;
    setVerifyingTask(task);
    setVerificationNoteDraft(task.verificationNote || '');
  };

  const handleManagerVerifyDecision = (decision: 'closed' | 'revision_needed') => {
    if (!isManager || !verifyingTask) return;
    const nowIso = new Date().toISOString();
    const nextTasks = allTasks.map((t) =>
      t.id === verifyingTask.id
        ? normalizeDelegationTask({
            ...t,
            status: decision,
            progressPct: decision === 'closed' ? 100 : Math.min(t.progressPct, 75),
            verificationNote:
              verificationNoteDraft.trim() ||
              (decision === 'closed'
                ? `Diverifikasi selesai oleh ${actorLabel}`
                : `Diminta revisi oleh ${actorLabel}`),
            verifiedBy: actorLabel,
            verifiedAt: nowIso,
            updatedBy: actorLabel,
            updatedAt: nowIso
          })
        : t
    );

    onSaveWorkspace(
      {
        ...workspace,
        tasks: nextTasks,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      decision === 'closed'
        ? `Verifikasi & Tutup Delegasi ${verifyingTask.code}`
        : `Minta Revisi Delegasi ${verifyingTask.code}`
    );

    setVerifyingTask(null);
  };

  // === EXPORT PDF ===
  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text('Laporan Delegasi Tindak Lanjut 4M + 1E Engineering', 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `Role: ${actorLabel} (${userRole}) | Total: ${filteredTasks.length} tugas | ${new Date().toLocaleString('id-ID')}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [
        [
          'Kode',
          'Faktor 4M+1E',
          'Prioritas',
          'Judul & Instruksi',
          'Penerima',
          'SPK',
          'Target',
          'Progres',
          'Status'
        ]
      ],
      body: filteredTasks.map((t) => [
        t.code,
        t.factor,
        t.priority,
        `${t.title}\n${t.instruction}`,
        `${t.assigneeName} (${t.assigneeRole})`,
        t.relatedSpk || '-',
        t.dueDate || '-',
        `${t.progressPct}%`,
        getStatusMeta(t.status, tr).label
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42] }
    });

    doc.save(`Delegasi_4M1E_${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(
      tr(
        'PDF Delegasi 4M+1E berhasil diunduh.',
        '4M+1E Delegation PDF downloaded.',
        '4M+1E委任タスクPDFをダウンロードしました。'
      ),
      'success'
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Role-Aware Header */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold">
                <UserCheck className="w-3.5 h-3.5" />
                {tr('Delegasi 4M + 1E', '4M + 1E Delegation', '4M + 1E タスク委任')}
              </span>
              {isManager ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900 text-amber-300 text-[11px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  {tr(
                    'Manager: Buat, Tugaskan & Verifikasi Penutupan',
                    'Manager: Create, Assign & Verify Closure',
                    'マネージャー：作成・割当・完了承認'
                  )}
                </span>
              ) : isSupervisor ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-semibold">
                  <Eye className="w-3 h-3" />
                  {tr(
                    'Supervisor: Monitoring Progres Tim & Update Tugas Sendiri',
                    'Supervisor: Team Progress Monitoring & Own Task Updates',
                    'スーパーバイザー：チーム進捗監視＆担当タスク更新'
                  )}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-semibold">
                  <Lock className="w-3 h-3" />
                  {tr(
                    'Pelaksana: Hanya Menampilkan Tugas Delegasi Anda',
                    'Assignee: Showing Only Tasks Delegated to You',
                    '担当者：あなたに委任されたタスクのみ表示'
                  )}
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {canMonitorAll
                ? tr(
                    'Delegasi & Monitoring Tindak Lanjut 4M + 1E (Man, Machine, Material, Method, Environment)',
                    '4M + 1E Action Delegation & Monitoring Board',
                    '4M + 1E 是正・改善タスク委任＆進捗モニター'
                  )
                : tr(
                    'Daftar Tugas Delegasi 4M + 1E Saya',
                    'My 4M + 1E Delegated Tasks',
                    '自分の 4M + 1E 委任タスクリスト'
                  )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-4xl">
              {isManager
                ? tr(
                    'Tugaskan perbaikan spesifik per pilar 4M+1E kepada Supervisor, Lead, Designer, atau Drafter lengkap dengan tenggat waktu, pemantauan real-time, dan verifikasi penutupan.',
                    'Delegate specific 4M+1E corrective actions to Supervisors, Leads, Designers, or Drafters with due dates, real-time tracking, and closure verification.',
                    '4M+1Eの各要因ごとに具体的な改善タスクをチームへ委任し、期限と完了承認を一元管理します。'
                  )
                : isSupervisor
                ? tr(
                    'Pantau seluruh progres tindak lanjut tim lintas 5 faktor (Man, Machine, Material, Method, Environment), tambahkan catatan pengawasan, serta laporkan progres tugas Anda.',
                    'Monitor all team corrective progress across 5 factors (4M+1E), leave supervision notes, and update tasks assigned to you.',
                    '5要因全体のチーム改善進捗を監視し、監督メモの記入や自身の担当タスク更新を行えます。'
                  )
                : tr(
                    'Kerjakan instruksi perbaikan yang didelegasikan kepada Anda, perbarui progres persentase & catatan bukti, lalu ajukan verifikasi ke Manager.',
                    'Execute corrective instructions assigned to you, update progress & execution notes, and submit for Manager verification.',
                    '割り当てられた改善指示を実行し、進捗と実施記録を更新してマネージャーへ承認申請してください。'
                  )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canExportData && (
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-sm cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-rose-600" />
                {tr('Export PDF', 'Export PDF', 'PDF出力')}
              </button>
            )}

            {isManager && (
              <>
                <button
                  type="button"
                  onClick={handleGenerateFrom4M1ECases}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {tr('Tarik dari Kasus 4M+1E', 'Import from 4M+1E Cases', '4M+1E案件から生成')}
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {tr('Buat Delegasi 4M+1E', 'New 4M+1E Delegation', '4M+1E委任を作成')}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-4 pt-4 border-t border-slate-100">
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">
              {tr('Total Tugas', 'Total Tasks', '総タスク数')}
            </div>
            <div className="text-lg font-bold text-slate-900">{metrics.total}</div>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">
              {tr('Open / Baru', 'Open', '未着手')}
            </div>
            <div className="text-lg font-bold text-slate-800">{metrics.openCount}</div>
          </div>
          <div className="rounded-lg bg-sky-50/70 border border-sky-200 px-3 py-2">
            <div className="text-[11px] font-medium text-sky-700">
              {tr('Dikerjakan / Revisi', 'Active / Revision', '対応中・修正')}
            </div>
            <div className="text-lg font-bold text-sky-800">{metrics.inProgressCount}</div>
          </div>
          <div className="rounded-lg bg-amber-50/70 border border-amber-200 px-3 py-2">
            <div className="text-[11px] font-medium text-amber-800">
              {tr('Tunggu Verifikasi', 'Pending Verify', '承認待ち')}
            </div>
            <div className="text-lg font-bold text-amber-900">{metrics.pendingVerifyCount}</div>
          </div>
          <div className="rounded-lg bg-rose-50/70 border border-rose-200 px-3 py-2">
            <div className="text-[11px] font-medium text-rose-700">
              {tr('Melewati Target', 'Overdue', '期限超過')}
            </div>
            <div className="text-lg font-bold text-rose-800">{metrics.overdueCount}</div>
          </div>
          <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-2">
            <div className="text-[11px] font-medium text-emerald-700">
              {tr('Terverifikasi Tutup', 'Verified Closed', '完了承認済')}
            </div>
            <div className="text-lg font-bold text-emerald-800">{metrics.closedCount}</div>
          </div>
        </div>

        {/* 5-Factor Breakdown Chips */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3">
          {FOUR_M_ONE_E_BRANCHES.map((branch) => {
            const counts = metrics.byFactor[branch.key];
            const isSelected = factorFilter === branch.key;
            return (
              <button
                key={branch.key}
                type="button"
                onClick={() =>
                  setFactorFilter((prev) => (prev === branch.key ? 'ALL' : branch.key))
                }
                className={`text-left rounded-lg border px-3 py-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : `${branch.accentBg} ${branch.accentBorder} ${branch.accentText} hover:opacity-90`
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{branch.shortTitle}</span>
                  <span className="font-mono">{counts.total}</span>
                </div>
                <div
                  className={`text-[10px] mt-0.5 ${
                    isSelected ? 'text-slate-300' : 'text-slate-600'
                  }`}
                >
                  {counts.active} {tr('aktif', 'active', '進行中')}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(
              'Cari kode delegasi, SPK, instruksi, atau nama penerima...',
              'Search code, SPK, instruction, or assignee...',
              'コード・SPK・指示内容・担当者で検索...'
            )}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={factorFilter}
            onChange={(e) => setFactorFilter(e.target.value as FourM1ECategory | 'ALL')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="ALL">{tr('Semua Faktor 4M+1E', 'All 4M+1E Factors', '全4M+1E要因')}</option>
            {FOUR_M_ONE_E_BRANCHES.map((b) => (
              <option key={b.key} value={b.key}>
                {b.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as FourM1EDelegationStatus | 'ALL')}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="ALL">{tr('Semua Status', 'All Status', '全ステータス')}</option>
            <option value="open">{tr('Open (Baru)', 'Open', '未着手')}</option>
            <option value="in_progress">{tr('Sedang Dikerjakan', 'In Progress', '対応中')}</option>
            <option value="pending_verification">
              {tr('Menunggu Verifikasi', 'Pending Verification', '承認待ち')}
            </option>
            <option value="revision_needed">{tr('Perlu Revisi', 'Revision Needed', '要修正')}</option>
            <option value="closed">{tr('Selesai & Terverifikasi', 'Verified & Closed', '承認完了')}</option>
          </select>

          {canMonitorAll && (
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="ALL">{tr('Semua Penerima', 'All Assignees', '全担当者')}</option>
              {uniqueAssigneeNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Delegation Cards List */}
      {filteredTasks.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <ClipboardList className="w-6 h-6" />
          </div>
          <div className="text-sm font-bold text-slate-800">
            {canMonitorAll
              ? tr(
                  'Belum ada tugas Delegasi 4M + 1E pada filter ini.',
                  'No 4M + 1E delegation tasks match the current filter.',
                  '現在の条件に一致する4M+1E委任タスクがありません。'
                )
              : tr(
                  'Belum ada tugas Delegasi 4M + 1E yang ditugaskan kepada Anda.',
                  'No 4M + 1E delegation tasks are currently assigned to you.',
                  '現在、あなたに委任された4M+1Eタスクはありません。'
                )}
          </div>
          {isManager && allTasks.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleGenerateFrom4M1ECases}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {tr('Tarik dari Kasus 4M+1E', 'Import from 4M+1E Cases', '4M+1E案件から生成')}
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {tr('Buat Delegasi 4M+1E', 'New 4M+1E Delegation', '4M+1E委任を作成')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const branchMeta = FOUR_M_ONE_E_MAP[task.factor];
            const statusMeta = getStatusMeta(task.status, tr);
            const overdue = isDelegationOverdue(task);
            const isAssignedToMe = isDelegationAssignedToUser(task, activeStaff);
            const canExecuteThisTask =
              task.status !== 'closed' && (isAssignedToMe || isManager);

            return (
              <div
                key={task.id}
                className={`bg-white rounded-xl border p-4 shadow-sm space-y-3 ${
                  overdue ? 'border-rose-300 ring-1 ring-rose-100' : 'border-slate-200'
                }`}
              >
                {/* Header row */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                        {task.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold ${branchMeta.accentBg} ${branchMeta.accentText} ${branchMeta.accentBorder}`}
                      >
                        {task.factor}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold ${getPriorityBadgeCls(
                          task.priority
                        )}`}
                      >
                        {task.priority}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.badgeCls}`}
                      >
                        {statusMeta.label}
                      </span>
                      {overdue && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          {tr('Overdue', 'Overdue', '期限超過')}
                        </span>
                      )}
                      {task.relatedSpk &&
                        (onJumpToSpk ? (
                          <button
                            type="button"
                            onClick={() => onJumpToSpk(task.relatedSpk!)}
                            title={tr('Buka SPK di Monitoring Drawing', 'Open SPK in Drawing Monitor', '図面モニターでSPKを開く')}
                            className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-bold cursor-pointer transition-colors"
                          >
                            SPK: {task.relatedSpk} ↗
                          </button>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                            SPK: {task.relatedSpk}
                          </span>
                        ))}
                      {task.sourceCaseCode && isManager && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                          Ref: {task.sourceCaseCode}
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-slate-900">{task.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {task.instruction}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {canExecuteThisTask && (
                      <button
                        type="button"
                        onClick={() => openExecutionModal(task)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 text-white hover:bg-teal-700 text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {tr('Update Progres', 'Update Progress', '進捗更新')}
                      </button>
                    )}

                    {canMonitorAll && (
                      <button
                        type="button"
                        onClick={() => openMonitoringNoteModal(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-semibold cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {tr('Catatan Pantauan', 'Monitor Note', '監視メモ')}
                      </button>
                    )}

                    {isManager && task.status !== 'closed' && (
                      <button
                        type="button"
                        onClick={() => openVerificationModal(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {tr('Verifikasi', 'Verify', '承認確認')}
                      </button>
                    )}

                    {isManager && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                        >
                          <PenSquare className="w-3.5 h-3.5" />
                          {tr('Edit', 'Edit', '編集')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                          title={tr('Hapus tugas', 'Delete task', '削除')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Assignee, Dates & Progress Bar */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 rounded-lg border border-slate-200 p-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        {tr('Penerima Delegasi', 'Assigned To', '担当者')}
                      </div>
                      <div className="font-bold text-slate-900">
                        {task.assigneeName}{' '}
                        <span className="text-indigo-700 font-semibold">
                          ({formatRole(task.assigneeRole)})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <CalendarClock
                      className={`w-4 h-4 shrink-0 ${
                        overdue ? 'text-rose-600' : 'text-amber-600'
                      }`}
                    />
                    <div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        {tr('Target & Pemberi Tugas', 'Due Date & Assigned By', '期限・指示者')}
                      </div>
                      <div className="font-semibold text-slate-800">
                        <span className={overdue ? 'text-rose-700 font-bold' : ''}>
                          {task.dueDate || tr('Tanpa Batas', 'No Due Date', '期限なし')}
                        </span>{' '}
                        <span className="text-slate-400">•</span>{' '}
                        <span className="text-slate-600">{task.assignedBy}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col justify-center">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 mb-1">
                      <span>{tr('Progres Pelaksanaan', 'Progress', '進捗率')}</span>
                      <span>{task.progressPct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          task.status === 'closed'
                            ? 'bg-emerald-500'
                            : overdue
                            ? 'bg-rose-500'
                            : 'bg-teal-600'
                        }`}
                        style={{ width: `${task.progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Notes Trail: Execution, Supervisor Monitoring, Manager Verification */}
                {(task.executionNote || task.supervisorNote || task.verificationNote) && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                    {task.executionNote && (
                      <div className="rounded-lg bg-teal-50/70 border border-teal-200 px-3 py-2 text-slate-800">
                        <div className="text-[10px] font-bold uppercase text-teal-800 mb-0.5">
                          {tr('Laporan Pelaksana', 'Assignee Execution Note', '担当者実施報告')}
                        </div>
                        <p>{task.executionNote}</p>
                      </div>
                    )}
                    {task.supervisorNote && (
                      <div className="rounded-lg bg-sky-50/70 border border-sky-200 px-3 py-2 text-slate-800">
                        <div className="text-[10px] font-bold uppercase text-sky-800 mb-0.5">
                          {tr('Catatan Monitoring Supervisor', 'Supervisor Monitoring Note', '監督者モニタリングメモ')}
                        </div>
                        <p>{task.supervisorNote}</p>
                      </div>
                    )}
                    {task.verificationNote && (
                      <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-2 text-slate-800">
                        <div className="text-[10px] font-bold uppercase text-emerald-800 mb-0.5">
                          {tr('Verifikasi Manager', 'Manager Verification', 'マネージャー確認結果')}
                        </div>
                        <p>{task.verificationNote}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* === MODAL 1: BUAT / EDIT DELEGASI 4M + 1E (KHUSUS MANAGER) === */}
      {isManager && isTaskModalOpen && taskDraft && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingTaskId
                    ? tr('Edit Delegasi 4M + 1E', 'Edit 4M + 1E Delegation', '4M + 1E 委任タスク編集')
                    : tr('Buat Delegasi 4M + 1E Baru', 'Create New 4M + 1E Delegation', '新規 4M + 1E 委任タスク作成')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTaskModal} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              {analysis4m1eCases.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr(
                      'Ambil Referensi dari Kasus Analisa 4M + 1E (Opsional)',
                      'Link to 4M + 1E Case (Optional)',
                      '4M+1E分析案件を参照（任意）'
                    )}
                  </label>
                  <select
                    value={taskDraft.sourceCaseId || ''}
                    onChange={(e) => handleLinkSourceCase(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">
                      {tr('-- Delegasi Baru / Mandiri --', '-- Standalone Delegation --', '-- 独立した委任タスク --')}
                    </option>
                    {analysis4m1eCases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} [{c.primaryFactor}] — {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Kode Tugas', 'Task Code', 'タスクコード')}
                  </label>
                  <input
                    type="text"
                    value={taskDraft.code}
                    onChange={(e) => setTaskDraft({ ...taskDraft, code: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Faktor 4M + 1E *', '4M + 1E Factor *', '4M + 1E 要因 *')}
                  </label>
                  <select
                    value={taskDraft.factor}
                    onChange={(e) =>
                      setTaskDraft({ ...taskDraft, factor: e.target.value as FourM1ECategory })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    {FOUR_M_ONE_E_BRANCHES.map((b) => (
                      <option key={b.key} value={b.key}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Prioritas', 'Priority', '優先度')}
                  </label>
                  <select
                    value={taskDraft.priority}
                    onChange={(e) =>
                      setTaskDraft({ ...taskDraft, priority: e.target.value as FourM1ESeverity })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Tugaskan Kepada (Akun Staff) *', 'Assign To (Staff Account) *', '担当者を選択 *')}
                  </label>
                  <select
                    value={taskDraft.assigneeStaffId || ''}
                    onChange={(e) => handleSelectStaffForDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="">
                      {tr('-- Pilih Staff Penerima --', '-- Select Staff --', '-- スタッフを選択 --')}
                    </option>
                    {assignableStaff.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Target Selesai (Due Date) *', 'Due Date *', '期限日 *')}
                  </label>
                  <input
                    type="date"
                    value={taskDraft.dueDate}
                    onChange={(e) => setTaskDraft({ ...taskDraft, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Area / Domain', 'Area / Domain', '領域')}
                  </label>
                  <select
                    value={taskDraft.domain}
                    onChange={(e) =>
                      setTaskDraft({ ...taskDraft, domain: e.target.value as FourM1EDomain })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Terkait SPK (Opsional)', 'Related SPK (Optional)', '関連SPK（任意）')}
                  </label>
                  <select
                    value={taskDraft.relatedSpk || ''}
                    onChange={(e) => setTaskDraft({ ...taskDraft, relatedSpk: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">{tr('-- Umum --', '-- General --', '-- 全般 --')}</option>
                    {projects
                      .filter((p) => p.Status !== 'Batal')
                      .map((p) => (
                        <option key={p.SPK} value={p.SPK}>
                          {p.SPK} — {p['Nama Project']}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Judul Tugas Delegasi *', 'Delegation Title *', '委任タスク名 *')}
                </label>
                <input
                  type="text"
                  value={taskDraft.title}
                  onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })}
                  placeholder="cth. Revisi Standar Chamfer & Cek Akses Torch Las pada SPK-012"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Instruksi Tindakan Perbaikan *', 'Action Instructions *', '改善実施指示 *')}
                </label>
                <textarea
                  rows={3}
                  value={taskDraft.instruction}
                  onChange={(e) => setTaskDraft({ ...taskDraft, instruction: e.target.value })}
                  placeholder="Jelaskan langkah tindakan yang harus dilakukan oleh pelaksana..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {tr('Kirim & Simpan Delegasi', 'Save & Assign', '保存して委任する')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === MODAL 2: UPDATE PROGRES PELAKSANA === */}
      {executingTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Update Progres Pelaksanaan', 'Update Execution Progress', '実施進捗の更新')} —{' '}
                  {executingTask.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExecutingTask(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExecutionUpdate} className="p-5 space-y-3.5 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="font-bold text-slate-900">{executingTask.title}</div>
                <div className="text-slate-600 mt-1">{executingTask.instruction}</div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Status Pelaksanaan', 'Execution Status', '実施状況')}
                </label>
                <select
                  value={execStatus}
                  onChange={(e) => {
                    const next = e.target.value as FourM1EDelegationStatus;
                    setExecStatus(next);
                    if (next === 'pending_verification') setExecProgress(100);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="in_progress">
                    {tr('Sedang Dikerjakan', 'In Progress', '対応中')}
                  </option>
                  <option value="pending_verification">
                    {tr('Selesai — Ajukan Verifikasi Manager', 'Done — Submit for Verification', '完了 — マネージャーへ確認依頼')}
                  </option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                  <span>{tr('Persentase Progres', 'Progress %', '進捗率')}</span>
                  <span className="font-bold text-teal-700">{execProgress}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={execProgress}
                  onChange={(e) => setExecProgress(Number(e.target.value))}
                  className="w-full accent-teal-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Laporan Tindakan / Bukti Penyelesaian *', 'Execution Report / Evidence *', '実施報告・対策内容 *')}
                </label>
                <textarea
                  rows={3}
                  value={execNote}
                  onChange={(e) => setExecNote(e.target.value)}
                  placeholder="Tulis tindakan yang telah dijalankan, nomor revisi gambar, atau hasil pengecekan..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setExecutingTask(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white font-semibold hover:bg-teal-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {tr('Simpan Progres', 'Save Progress', '進捗を保存')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === MODAL 3: CATATAN MONITORING SUPERVISOR === */}
      {canMonitorAll && monitoringTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-sky-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Catatan Monitoring Supervisor', 'Supervisor Monitoring Note', '監督者モニタリングメモ')} —{' '}
                  {monitoringTask.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMonitoringTask(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSupervisorNote} className="p-5 space-y-3.5 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="font-bold text-slate-900">{monitoringTask.title}</div>
                <div className="text-slate-600 mt-1">
                  PIC: <strong>{monitoringTask.assigneeName}</strong> ({monitoringTask.assigneeRole})
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Catatan Pengawasan / Eskalasi Lapangan', 'Supervision / Follow-up Note', '現場監視・フォローメモ')}
                </label>
                <textarea
                  rows={3}
                  value={supervisorNoteDraft}
                  onChange={(e) => setSupervisorNoteDraft(e.target.value)}
                  placeholder="Tulis status hasil pengecekan lapangan, hambatan yang ditemukan, atau catatan koordinasi..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setMonitoringTask(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 text-white font-semibold hover:bg-sky-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {tr('Simpan Catatan', 'Save Note', 'メモを保存')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === MODAL 4: VERIFIKASI MANAGER === */}
      {isManager && verifyingTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {tr('Verifikasi Penutupan Delegasi', 'Verify Delegation Closure', '委任タスク完了確認')} —{' '}
                  {verifyingTask.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVerifyingTask(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1">
                <div className="font-bold text-slate-900">{verifyingTask.title}</div>
                <div className="text-slate-600">
                  PIC: <strong>{verifyingTask.assigneeName}</strong> | Progres:{' '}
                  <strong>{verifyingTask.progressPct}%</strong>
                </div>
                {verifyingTask.executionNote && (
                  <div className="mt-2 pt-2 border-t border-slate-200 text-teal-800">
                    <strong>{tr('Laporan Pelaksana:', 'Execution Report:', '実施報告:')}</strong>{' '}
                    {verifyingTask.executionNote}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Catatan Verifikasi Manager', 'Manager Verification Note', 'マネージャー確認メモ')}
                </label>
                <textarea
                  rows={2}
                  value={verificationNoteDraft}
                  onChange={(e) => setVerificationNoteDraft(e.target.value)}
                  placeholder="Isi catatan persetujuan atau alasan jika perlu revisi..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setVerifyingTask(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="button"
                  onClick={() => handleManagerVerifyDecision('revision_needed')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {tr('Minta Revisi', 'Request Revision', '修正依頼')}
                </button>
                <button
                  type="button"
                  onClick={() => handleManagerVerifyDecision('closed')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {tr('Verifikasi & Tutup', 'Verify & Close', '承認して完了')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
