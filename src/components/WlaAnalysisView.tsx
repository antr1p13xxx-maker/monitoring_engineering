import React, { useEffect, useMemo, useState } from 'react';
import {
  ChecklistKey,
  EngineeringProject,
  ExecutiveCalibration,
  FourM1EDelegationTask,
  StaffAccount,
  UserRole,
  WlaConfig,
  WlaLoadStatus,
  WlaNormSettings,
  WlaPeriodMode,
  WlaRoutineCategory,
  WlaRoutineFrequency,
  WlaRoutineTask,
} from '../types/engineering';
import {
  computeWlaAnalysis,
  DEFAULT_WLA_NORMS,
  getEffectiveMonthlyHoursPerPerson,
  getRoutineTaskHoursForPeriod,
  normalizeWlaConfig,
  WLA_ROUTINE_CATEGORIES,
  WLA_ROUTINE_FREQUENCIES,
  WlaStaffRow,
} from '../utils/wlaAnalysis';
import { useI18n } from '../utils/i18n';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';

interface WlaAnalysisViewProps {
  userRole: UserRole;
  actorLabel: string;
  periodLabel: string;
  projects: EngineeringProject[];
  staffAccounts: StaffAccount[];
  delegationTasks: FourM1EDelegationTask[];
  activeChecklistKeys: ChecklistKey[];
  calibration: ExecutiveCalibration;
  wlaConfig?: WlaConfig;
  onSaveWlaConfig: (next: WlaConfig, activityMessage?: string) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onJumpToSpk?: (spk: string) => void;
}

type WlaSubTab = 'staff' | 'routine' | 'simulation';

function statusBadgeClass(status: WlaLoadStatus): string {
  switch (status) {
    case 'Overload':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'Tinggi':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Optimal':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'Underload':
    default:
      return 'bg-sky-100 text-sky-800 border-sky-200';
  }
}

export const WlaAnalysisView: React.FC<WlaAnalysisViewProps> = ({
  userRole,
  actorLabel,
  periodLabel,
  projects,
  staffAccounts,
  delegationTasks,
  activeChecklistKeys,
  calibration,
  wlaConfig,
  onSaveWlaConfig,
  showToast,
  onJumpToSpk,
}) => {
  const { tr } = useI18n();
  const isManager = userRole === 'Manager';
  const normalizedConfig = useMemo(() => normalizeWlaConfig(wlaConfig), [wlaConfig]);

  const [periodMode, setPeriodMode] = useState<WlaPeriodMode>('monthly');
  const [subTab, setSubTab] = useState<WlaSubTab>('staff');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WlaLoadStatus>('ALL');
  const [showNormPanel, setShowNormPanel] = useState(false);
  const [showRebalance, setShowRebalance] = useState(true);
  const [selectedStaffKey, setSelectedStaffKey] = useState<string | null>(null);

  // Norms draft state
  const [normsDraft, setNormsDraft] = useState<WlaNormSettings>(normalizedConfig.norms);
  useEffect(() => {
    setNormsDraft(normalizedConfig.norms);
  }, [normalizedConfig.norms]);

  // Routine task modal state
  const [isRoutineModalOpen, setIsRoutineModalOpen] = useState(false);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [pendingDeleteRoutineId, setPendingDeleteRoutineId] = useState<string | null>(null);
  const [routineDraft, setRoutineDraft] = useState<WlaRoutineTask>({
    id: '',
    title: '',
    category: 'Meeting',
    assigneeName: 'ALL',
    hoursPerOccurrence: 1,
    frequency: 'mingguan',
    isActive: true,
    notes: '',
  });

  // Simulation (What-if) state
  const [simExtraSpk, setSimExtraSpk] = useState<string>('2');
  const [simExtraRev, setSimExtraRev] = useState<string>('0');
  const [simExtraQty, setSimExtraQty] = useState<string>('40');
  const [simExtraDelegations, setSimExtraDelegations] = useState<string>('1');
  const [simExtraRoutineHrs, setSimExtraRoutineHrs] = useState<string>('0');
  const [simTargetUtilPct, setSimTargetUtilPct] = useState<string>('85');

  const analysis = useMemo(
    () =>
      computeWlaAnalysis({
        projects,
        staffAccounts,
        delegationTasks,
        activeChecklistKeys,
        config: normalizedConfig,
        calibration,
        period: periodMode,
      }),
    [
      projects,
      staffAccounts,
      delegationTasks,
      activeChecklistKeys,
      normalizedConfig,
      calibration,
      periodMode,
    ]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analysis.rows.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.role.toLowerCase().includes(q) ||
        row.projectContributions.some(
          (p) =>
            p.spk.toLowerCase().includes(q) ||
            p.projectName.toLowerCase().includes(q) ||
            p.customer.toLowerCase().includes(q)
        )
      );
    });
  }, [analysis.rows, searchQuery, statusFilter]);

  const selectedStaffRow: WlaStaffRow | null = useMemo(
    () => analysis.rows.find((r) => r.key === selectedStaffKey) || null,
    [analysis.rows, selectedStaffKey]
  );

  const staffNameOptions = useMemo(() => {
    const set = new Set<string>();
    staffAccounts
      .filter((a) => a.isActive && a.role !== 'Tamu')
      .forEach((a) => set.add(a.name.trim()));
    analysis.rows
      .filter((r) => r.key !== 'belum ditugaskan')
      .forEach((r) => set.add(r.name));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [staffAccounts, analysis.rows]);

  const periodModeLabel = (mode: WlaPeriodMode) => {
    switch (mode) {
      case 'weekly':
        return tr('Mingguan', 'Weekly', '週次');
      case 'quarterly':
        return tr('Kuartalan', 'Quarterly', '四半期');
      case 'yearly':
        return tr('Tahunan', 'Yearly', '年次');
      case 'monthly':
      default:
        return tr('Bulanan', 'Monthly', '月次');
    }
  };

  const frequencyLabel = (freq: WlaRoutineFrequency) => {
    switch (freq) {
      case 'harian':
        return tr('Harian', 'Daily', '毎日');
      case 'mingguan':
        return tr('Mingguan', 'Weekly', '毎週');
      case 'kuartalan':
        return tr('Kuartalan', 'Quarterly', '四半期毎');
      case 'bulanan':
      default:
        return tr('Bulanan', 'Monthly', '毎月');
    }
  };

  const statusText = (s: WlaLoadStatus) => {
    switch (s) {
      case 'Overload':
        return tr('Overload', 'Overload', '過負荷');
      case 'Tinggi':
        return tr('Tinggi', 'High', '高負荷');
      case 'Optimal':
        return tr('Optimal', 'Optimal', '適正');
      case 'Underload':
      default:
        return tr('Underload', 'Underload', '余力あり');
    }
  };

  const draftEffectiveMonthly = useMemo(
    () => getEffectiveMonthlyHoursPerPerson(normsDraft),
    [normsDraft]
  );

  const handleSaveNorms = () => {
    if (!isManager) return;
    const next: WlaConfig = {
      ...normalizedConfig,
      norms: {
        ...normsDraft,
        workingDaysPerMonth: Math.max(1, Math.min(31, Math.round(normsDraft.workingDaysPerMonth || 22))),
        hoursPerDay: Math.max(1, Math.min(16, Number(normsDraft.hoursPerDay) || 8)),
        allowancePct: Math.max(0, Math.min(50, Math.round(normsDraft.allowancePct || 0))),
        hoursPerActiveSpk: Math.max(0, Math.min(80, Number(normsDraft.hoursPerActiveSpk) || 0)),
        hoursPerRevisionSpk: Math.max(0, Math.min(80, Number(normsDraft.hoursPerRevisionSpk) || 0)),
        hoursPerDrawingSheet: Math.max(0, Math.min(20, Number(normsDraft.hoursPerDrawingSheet) || 0)),
        hoursPerDelegationTask: Math.max(0, Math.min(40, Number(normsDraft.hoursPerDelegationTask) || 0)),
      },
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString(),
    };
    onSaveWlaConfig(next, `Memperbarui norma waktu & kapasitas WLA (${draftEffectiveMonthly} jam efektif/org/bln).`);
    showToast(
      tr(
        'Pengaturan norma WLA berhasil disimpan & disinkronkan.',
        'WLA standard norms saved and synced.',
        'WLA基準時間を保存・同期しました。'
      ),
      'success'
    );
  };

  const handleResetNorms = () => {
    setNormsDraft({ ...DEFAULT_WLA_NORMS });
  };

  const handleQuickToggle = (field: 'useRemainingChecklistWeight' | 'includeManagers') => {
    if (!isManager) return;
    const nextNorms = {
      ...normalizedConfig.norms,
      [field]: !normalizedConfig.norms[field],
    };
    onSaveWlaConfig(
      {
        ...normalizedConfig,
        norms: nextNorms,
        updatedBy: actorLabel,
        updatedAt: new Date().toISOString(),
      },
      field === 'useRemainingChecklistWeight'
        ? `Mengubah mode bobot sisa checklist WLA: ${nextNorms[field] ? 'Aktif' : 'Penuh'}.`
        : `Mengubah opsi sertakan Manager di WLA: ${nextNorms[field] ? 'Ya' : 'Tidak'}.`
    );
  };

  const openAddRoutine = () => {
    setEditingRoutineId(null);
    setRoutineDraft({
      id: `wla_rt_${Date.now()}`,
      title: '',
      category: 'Meeting',
      assigneeName: 'ALL',
      hoursPerOccurrence: 1,
      frequency: 'mingguan',
      isActive: true,
      notes: '',
    });
    setIsRoutineModalOpen(true);
  };

  const openEditRoutine = (task: WlaRoutineTask) => {
    setEditingRoutineId(task.id);
    setRoutineDraft({ ...task });
    setIsRoutineModalOpen(true);
  };

  const handleSaveRoutine = () => {
    if (!isManager) return;
    const title = routineDraft.title.trim();
    if (!title) {
      showToast(tr('Nama aktivitas wajib diisi.', 'Activity title is required.', '活動名を入力してください。'), 'error');
      return;
    }
    const hrs = Number(routineDraft.hoursPerOccurrence);
    if (!Number.isFinite(hrs) || hrs <= 0) {
      showToast(tr('Durasi jam harus lebih dari 0.', 'Hours must be greater than 0.', '時間は0より大きくしてください。'), 'error');
      return;
    }
    const cleaned: WlaRoutineTask = {
      ...routineDraft,
      id: editingRoutineId || routineDraft.id || `wla_rt_${Date.now()}`,
      title,
      hoursPerOccurrence: Math.round(hrs * 100) / 100,
      notes: (routineDraft.notes || '').trim(),
    };
    const nextTasks = editingRoutineId
      ? normalizedConfig.routineTasks.map((t) => (t.id === editingRoutineId ? cleaned : t))
      : [...normalizedConfig.routineTasks, cleaned];

    onSaveWlaConfig(
      {
        ...normalizedConfig,
        routineTasks: nextTasks,
        updatedBy: actorLabel,
        updatedAt: new Date().toISOString(),
      },
      editingRoutineId
        ? `Memperbarui aktivitas rutin WLA: ${cleaned.title}.`
        : `Menambah aktivitas rutin WLA: ${cleaned.title}.`
    );
    setIsRoutineModalOpen(false);
    showToast(
      tr('Aktivitas rutin WLA tersimpan.', 'Routine activity saved.', '定常業務を保存しました。'),
      'success'
    );
  };

  const handleToggleRoutineActive = (task: WlaRoutineTask) => {
    if (!isManager) return;
    const nextTasks = normalizedConfig.routineTasks.map((t) =>
      t.id === task.id ? { ...t, isActive: !t.isActive } : t
    );
    onSaveWlaConfig(
      {
        ...normalizedConfig,
        routineTasks: nextTasks,
        updatedBy: actorLabel,
        updatedAt: new Date().toISOString(),
      },
      `${task.isActive ? 'Menonaktifkan' : 'Mengaktifkan'} aktivitas rutin WLA: ${task.title}.`
    );
  };

  const handleConfirmDeleteRoutine = (taskId: string) => {
    if (!isManager) return;
    const target = normalizedConfig.routineTasks.find((t) => t.id === taskId);
    const nextTasks = normalizedConfig.routineTasks.filter((t) => t.id !== taskId);
    onSaveWlaConfig(
      {
        ...normalizedConfig,
        routineTasks: nextTasks,
        updatedBy: actorLabel,
        updatedAt: new Date().toISOString(),
      },
      `Menghapus aktivitas rutin WLA: ${target?.title || taskId}.`
    );
    setPendingDeleteRoutineId(null);
    showToast(
      tr('Aktivitas rutin dihapus.', 'Routine activity deleted.', '定常業務を削除しました。'),
      'info'
    );
  };

  // Simulation math
  const simulation = useMemo(() => {
    const norms = normalizedConfig.norms;
    const extraSpk = Math.max(0, Number(simExtraSpk) || 0);
    const extraRev = Math.max(0, Number(simExtraRev) || 0);
    const extraQty = Math.max(0, Number(simExtraQty) || 0);
    const extraDel = Math.max(0, Number(simExtraDelegations) || 0);
    const extraRoutine = Math.max(0, Number(simExtraRoutineHrs) || 0);
    const targetUtil = Math.max(40, Math.min(100, Number(simTargetUtilPct) || 85));

    const addedHours =
      extraSpk * norms.hoursPerActiveSpk +
      extraRev * norms.hoursPerRevisionSpk +
      extraQty * norms.hoursPerDrawingSheet +
      extraDel * norms.hoursPerDelegationTask +
      extraRoutine;

    const projectedLoad = analysis.summary.totalLoadHours + addedHours;
    const projectedUtil =
      analysis.summary.totalAvailableHours > 0
        ? Math.round((projectedLoad / analysis.summary.totalAvailableHours) * 100)
        : 0;

    const targetHoursPerFte = analysis.effectivePeriodHours * (targetUtil / 100);
    const neededFteAtTarget =
      targetHoursPerFte > 0 ? Math.ceil((projectedLoad / targetHoursPerFte) * 100) / 100 : 0;
    const extraFteNeeded = Math.max(0, neededFteAtTarget - analysis.summary.totalStaff);
    const extraHeadcountRecommended = Math.ceil(extraFteNeeded);
    const deficitHoursVsTarget = Math.max(
      0,
      Math.round((projectedLoad - analysis.summary.totalAvailableHours * (targetUtil / 100)) * 10) / 10
    );

    return {
      addedHours: Math.round(addedHours * 10) / 10,
      projectedLoad: Math.round(projectedLoad * 10) / 10,
      projectedUtil,
      targetUtil,
      neededFteAtTarget,
      extraFteNeeded: Math.round(extraFteNeeded * 100) / 100,
      extraHeadcountRecommended,
      deficitHoursVsTarget,
    };
  }, [
    normalizedConfig.norms,
    analysis.summary,
    analysis.effectivePeriodHours,
    simExtraSpk,
    simExtraRev,
    simExtraQty,
    simExtraDelegations,
    simExtraRoutineHrs,
    simTargetUtilPct,
  ]);

  const handleExportExcel = () => {
    try {
      const wb = XLSX.utils.book_new();
      const summarySheet = XLSX.utils.json_to_sheet(
        analysis.rows.map((r) => ({
          Staff: r.name,
          Role: r.role,
          'SPK Aktif': r.activeSpkCount,
          'In Progress': r.inProgressCount,
          Revisi: r.revisiCount,
          Overdue: r.overdueSpkCount,
          'Qty Drawing Aktif': r.activeQtyDrawing,
          'Delegasi Terbuka': r.openDelegationCount,
          'Jam SPK': r.spkLoadHours,
          'Jam Drawing': r.drawingLoadHours,
          'Jam Delegasi': r.delegationLoadHours,
          'Jam Rutin': r.routineLoadHours,
          'Total Beban (Jam)': r.totalLoadHours,
          'Kapasitas Efektif (Jam)': r.availableHours,
          'Selisih / Gap (Jam)': r.gapHours,
          'Utilisasi (%)': r.utilizationPct,
          'Kebutuhan FTE': r.fteRequired,
          Status: r.status,
          'Overload Kalibrasi SPK/Qty': r.isCalibratedOverload ? 'Ya' : 'Tidak',
        }))
      );
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan WLA');

      const spkRows: Array<Record<string, unknown>> = [];
      analysis.rows.forEach((r) => {
        r.projectContributions.forEach((c) => {
          spkRows.push({
            Staff: r.name,
            SPK: c.spk,
            'Nama Project': c.projectName,
            Customer: c.customer,
            Status: c.status,
            'Qty Drawing': c.qtyDrawing,
            'Progres Checklist (%)': c.progressPct,
            'Faktor Sisa': c.remainingFactor,
            'Split PIC': c.splitCount,
            'Jam SPK': c.spkHours,
            'Jam Drawing': c.drawingHours,
            'Total Jam': c.totalHours,
            Overdue: c.isOverdue ? 'Ya' : 'Tidak',
          });
        });
      });
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(spkRows.length ? spkRows : [{ Info: 'Tidak ada SPK aktif' }]),
        'Rincian SPK'
      );

      const rtRows = normalizedConfig.routineTasks.map((t) => ({
        Aktivitas: t.title,
        Kategori: t.category,
        Staff: t.assigneeName === 'ALL' ? 'Semua Staff' : t.assigneeName,
        'Durasi/Kejadian (Jam)': t.hoursPerOccurrence,
        Frekuensi: t.frequency,
        [`Total Jam (${periodModeLabel(periodMode)})`]: getRoutineTaskHoursForPeriod(
          t,
          normalizedConfig.norms,
          periodMode
        ),
        Status: t.isActive ? 'Aktif' : 'Nonaktif',
        Catatan: t.notes || '',
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(rtRows.length ? rtRows : [{ Info: 'Belum ada aktivitas rutin' }]),
        'Aktivitas Rutin'
      );

      const normSheet = XLSX.utils.json_to_sheet([
        { Parameter: 'Mode Periode', Nilai: periodModeLabel(periodMode) },
        { Parameter: 'Hari Kerja / Bulan', Nilai: normalizedConfig.norms.workingDaysPerMonth },
        { Parameter: 'Jam Kerja / Hari', Nilai: normalizedConfig.norms.hoursPerDay },
        { Parameter: 'Allowance / Kelonggaran (%)', Nilai: normalizedConfig.norms.allowancePct },
        { Parameter: 'Jam Efektif / Orang / Bulan', Nilai: analysis.effectiveMonthlyHours },
        { Parameter: 'Jam Efektif / Orang / Periode', Nilai: analysis.effectivePeriodHours },
        { Parameter: 'Norma Jam / SPK Aktif', Nilai: normalizedConfig.norms.hoursPerActiveSpk },
        { Parameter: 'Norma Jam / SPK Revisi', Nilai: normalizedConfig.norms.hoursPerRevisionSpk },
        { Parameter: 'Norma Jam / Lembar Drawing', Nilai: normalizedConfig.norms.hoursPerDrawingSheet },
        { Parameter: 'Norma Jam / Delegasi 4M+1E', Nilai: normalizedConfig.norms.hoursPerDelegationTask },
        {
          Parameter: 'Bobot Sisa Progres Checklist',
          Nilai: normalizedConfig.norms.useRemainingChecklistWeight ? 'Aktif' : 'Penuh (100%)',
        },
        { Parameter: 'Sertakan Manager', Nilai: normalizedConfig.norms.includeManagers ? 'Ya' : 'Tidak' },
        { Parameter: 'Total Beban Tim (Jam)', Nilai: analysis.summary.totalLoadHours },
        { Parameter: 'Total Kapasitas Tim (Jam)', Nilai: analysis.summary.totalAvailableHours },
        { Parameter: 'Rata-rata Utilisasi Tim (%)', Nilai: analysis.summary.avgUtilizationPct },
        { Parameter: 'Total Kebutuhan FTE', Nilai: analysis.summary.totalFteRequired },
        { Parameter: 'Selisih / Gap FTE', Nilai: analysis.summary.fteGap },
      ]);
      XLSX.utils.book_append_sheet(wb, normSheet, 'Parameter Norma');

      XLSX.writeFile(wb, `WLA_Engineering_${periodMode}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      showToast(
        tr('File Excel WLA berhasil diunduh.', 'WLA Excel exported.', 'WLA Excelをエクスポートしました。'),
        'success'
      );
    } catch (err) {
      console.error('Failed to export WLA Excel:', err);
      showToast(tr('Gagal mengekspor Excel WLA.', 'Failed to export WLA Excel.', 'Excel出力に失敗しました。'), 'error');
    }
  };

  const handleExportPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('LAPORAN ANALISIS BEBAN KERJA (WORKLOAD ANALYSIS / WLA)', 14, 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `Periode Filter: ${periodLabel} | Skala: ${periodModeLabel(periodMode)} | Jam Efektif/Org: ${analysis.effectivePeriodHours} jam | Tanggal: ${new Date().toLocaleDateString('id-ID')}`,
        14,
        19
      );
      doc.text(
        `Ringkasan Tim: ${analysis.summary.totalStaff} Staff | Beban: ${analysis.summary.totalLoadHours} jam | Kapasitas: ${analysis.summary.totalAvailableHours} jam | Utilisasi: ${analysis.summary.avgUtilizationPct}% | FTE Butuh: ${analysis.summary.totalFteRequired} (Gap: ${analysis.summary.fteGap >= 0 ? '+' : ''}${analysis.summary.fteGap})`,
        14,
        24
      );

      autoTable(doc, {
        startY: 29,
        head: [[
          'Staff',
          'Role',
          'SPK',
          'Qty Dwg',
          'Del.',
          'Jam SPK',
          'Jam Dwg',
          'Jam Del.',
          'Jam Rutin',
          'Total Jam',
          'Kapasitas',
          'Utilisasi',
          'FTE',
          'Status',
        ]],
        body: analysis.rows.map((r) => [
          r.name,
          r.role,
          r.activeSpkCount,
          r.activeQtyDrawing,
          r.openDelegationCount,
          r.spkLoadHours,
          r.drawingLoadHours,
          r.delegationLoadHours,
          r.routineLoadHours,
          r.totalLoadHours,
          r.availableHours,
          `${r.utilizationPct}%`,
          r.fteRequired.toFixed(2),
          r.status,
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.5 },
        bodyStyles: { fontSize: 7.2 },
        margin: { left: 14, right: 14 },
      });

      if (normalizedConfig.routineTasks.length > 0) {
        doc.addPage();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text('DAFTAR AKTIVITAS RUTIN / NON-SPK (WLA)', 14, 13);
        autoTable(doc, {
          startY: 19,
          head: [['Aktivitas', 'Kategori', 'Staff', 'Jam / Kejadian', 'Frekuensi', `Jam / ${periodModeLabel(periodMode)}`, 'Status']],
          body: normalizedConfig.routineTasks.map((t) => [
            t.title,
            t.category,
            t.assigneeName === 'ALL' ? 'Semua Staff' : t.assigneeName,
            t.hoursPerOccurrence,
            t.frequency,
            getRoutineTaskHoursForPeriod(t, normalizedConfig.norms, periodMode),
            t.isActive ? 'Aktif' : 'Nonaktif',
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 },
        });
      }

      doc.save(`WLA_Engineering_${periodMode}_${new Date().toISOString().slice(0, 10)}.pdf`);
      showToast(
        tr('File PDF WLA berhasil diunduh.', 'WLA PDF exported.', 'WLA PDFをエクスポートしました。'),
        'success'
      );
    } catch (err) {
      console.error('Failed to export WLA PDF:', err);
      showToast(tr('Gagal mengekspor PDF WLA.', 'Failed to export WLA PDF.', 'PDF出力に失敗しました。'), 'error');
    }
  };

  const { summary } = analysis;
  const maxBarPct = Math.max(
    120,
    ...analysis.rows.map((r) => r.utilizationPct)
  );
  const capacityLinePos = Math.min(100, (100 / maxBarPct) * 100);

  return (
    <div className="space-y-4">
      {/* Header Controls Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                {tr(
                  'Workload Analysis (WLA) — Kapasitas & Kebutuhan FTE',
                  'Workload Analysis (WLA) — Capacity & FTE Requirements',
                  '業務量分析（WLA）— キャパシティ・必要FTE算出'
                )}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                `Basis kapasitas: ${normalizedConfig.norms.workingDaysPerMonth} hari × ${normalizedConfig.norms.hoursPerDay} jam × (1 − ${normalizedConfig.norms.allowancePct}% allowance) = ${analysis.effectiveMonthlyHours} jam efektif/org/bulan.`,
                `Capacity basis: ${normalizedConfig.norms.workingDaysPerMonth} days × ${normalizedConfig.norms.hoursPerDay} hrs × (1 − ${normalizedConfig.norms.allowancePct}% allowance) = ${analysis.effectiveMonthlyHours} eff. hrs/person/mo.`,
                `稼働基準: ${normalizedConfig.norms.workingDaysPerMonth}日 × ${normalizedConfig.norms.hoursPerDay}時間 × (1 − ${normalizedConfig.norms.allowancePct}% 余裕率) = ${analysis.effectiveMonthlyHours}時間/人・月`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period scale selector */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 overflow-x-auto no-scrollbar">
              {(['weekly', 'monthly', 'quarterly', 'yearly'] as WlaPeriodMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPeriodMode(mode)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                    periodMode === mode
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {periodModeLabel(mode)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Toggle Pills & Settings Trigger */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleQuickToggle('useRemainingChecklistWeight')}
              disabled={!isManager}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                normalizedConfig.norms.useRemainingChecklistWeight
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              } disabled:opacity-60`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>
                {normalizedConfig.norms.useRemainingChecklistWeight
                  ? tr('Bobot Sisa Checklist: Aktif', 'Remaining Checklist Weight: On', '残チェックリスト加重: ON')
                  : tr('Bobot Drawing: 100% Penuh', 'Drawing Weight: Full 100%', '図面負荷: 100%計算')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickToggle('includeManagers')}
              disabled={!isManager}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                normalizedConfig.norms.includeManagers
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              } disabled:opacity-60`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {normalizedConfig.norms.includeManagers
                  ? tr('Manager Disertakan', 'Managers Included', 'マネージャー含む')
                  : tr('Staff Pelaksana Saja', 'Operational Staff Only', '実務スタッフのみ')}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowNormPanel((v) => !v)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{tr('Atur Norma & Kapasitas', 'Configure Norms & Capacity', '基準時間・稼働設定')}</span>
            {showNormPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Collapsible Norm Settings Panel */}
        {showNormPanel && (
          <div className="p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              <label className="text-[11px] font-semibold text-slate-600 space-y-1">
                <span>{tr('Hari Kerja/Bln', 'Work Days/Mo', '稼働日/月')}</span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={normsDraft.workingDaysPerMonth}
                  onChange={(e) =>
                    setNormsDraft((prev) => ({
                      ...prev,
                      workingDaysPerMonth: Number(e.target.value),
                    }))
                  }
                  disabled={!isManager}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 space-y-1">
                <span>{tr('Jam/Hari', 'Hrs/Day', '時間/日')}</span>
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={16}
                  value={normsDraft.hoursPerDay}
                  onChange={(e) =>
                    setNormsDraft((prev) => ({ ...prev, hoursPerDay: Number(e.target.value) }))
                  }
                  disabled={!isManager}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 space-y-1">
                <span>{tr('Allowance (%)', 'Allowance (%)', '余裕率 (%)')}</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={normsDraft.allowancePct}
                  onChange={(e) =>
                    setNormsDraft((prev) => ({ ...prev, allowancePct: Number(e.target.value) }))
                  }
                  disabled={!isManager}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 space-y-1">
                <span>{tr('Jam/SPK Aktif', 'Hrs/Active SPK', '時間/稼働SPK')}</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={80}
                  value={normsDraft.hoursPerActiveSpk}
                  onChange={(e) =>
                    setNormsDraft((prev) => ({
                      ...prev,
                      hoursPerActiveSpk: Number(e.target.value),
                    }))
                  }
                  disabled={!isManager}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 space-y-1">
                <span>{tr('Jam/SPK Revisi', 'Hrs/Rev SPK', '時間/改訂SPK')}</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={80}
                  value={normsDraft.hoursPerRevisionSpk}
                  onChange={(e) =>
                    setNormsDraft((prev) => ({
                      ...prev,
                      hoursPerRevisionSpk: Number(e.target.value),
                    }))
                  }
                  disabled={!isManager}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 space-y-1">
                <span>{tr('Jam/Lembar Dwg', 'Hrs/Sheet Dwg', '時間/図面枚')}</span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={20}
                  value={normsDraft.hoursPerDrawingSheet}
                  onChange={(e) =>
                    setNormsDraft((prev) => ({
                      ...prev,
                      hoursPerDrawingSheet: Number(e.target.value),
                    }))
                  }
                  disabled={!isManager}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
              </label>
              <label className="text-[11px] font-semibold text-slate-600 space-y-1">
                <span>{tr('Jam/Delegasi', 'Hrs/Delegation', '時間/委任業務')}</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={40}
                  value={normsDraft.hoursPerDelegationTask}
                  onChange={(e) =>
                    setNormsDraft((prev) => ({
                      ...prev,
                      hoursPerDelegationTask: Number(e.target.value),
                    }))
                  }
                  disabled={!isManager}
                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <div className="text-xs text-slate-600 font-medium">
                {tr('Pratinjau Jam Efektif:', 'Effective Hours Preview:', '有効稼働時間プレビュー:')}{' '}
                <span className="font-mono font-bold text-slate-900">
                  {draftEffectiveMonthly} {tr('jam/orang/bulan', 'hrs/person/mo', '時間/人・月')}
                </span>
              </div>
              {isManager && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetNorms}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{tr('Reset Default', 'Reset Default', '初期値に戻す')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveNorms}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{tr('Simpan Norma WLA', 'Save WLA Norms', 'WLA基準を保存')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">
            {tr('Total Beban Kerja', 'Total Workload', '総業務負荷')} ({periodModeLabel(periodMode)})
          </p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {summary.totalLoadHours.toLocaleString('id-ID')}{' '}
            <span className="text-xs font-semibold text-slate-500">{tr('jam', 'hrs', 'h')}</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1 leading-snug">
            SPK {summary.totalSpkHours}h · Dwg {summary.totalDrawingHours}h · Del {summary.totalDelegationHours}h · Rutin {summary.totalRoutineHours}h
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">
            {tr('Kapasitas Tersedia', 'Available Capacity', '有効キャパシティ')}
          </p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {summary.totalAvailableHours.toLocaleString('id-ID')}{' '}
            <span className="text-xs font-semibold text-slate-500">{tr('jam', 'hrs', 'h')}</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.totalStaff} {tr('personil', 'staff', '名')} × {analysis.effectivePeriodHours}h
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">
            {tr('Utilisasi Rata-rata Tim', 'Team Avg Utilization', 'チーム平均稼働率')}
          </p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              summary.avgUtilizationPct > 100
                ? 'text-rose-600'
                : summary.avgUtilizationPct > 85
                ? 'text-amber-600'
                : summary.avgUtilizationPct >= 60
                ? 'text-emerald-600'
                : 'text-sky-600'
            }`}
          >
            {summary.avgUtilizationPct}%
          </p>
          <div className="w-full h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                summary.avgUtilizationPct > 100
                  ? 'bg-rose-500'
                  : summary.avgUtilizationPct > 85
                  ? 'bg-amber-500'
                  : summary.avgUtilizationPct >= 60
                  ? 'bg-emerald-500'
                  : 'bg-sky-500'
              }`}
              style={{ width: `${Math.min(100, summary.avgUtilizationPct)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.overloadCount} {tr('overload', 'overload', '過負荷')} · {summary.optimalCount} {tr('optimal', 'optimal', '適正')} · {summary.underloadCount} {tr('underload', 'underload', '余力')}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">
            {tr('Kebutuhan FTE vs Tersedia', 'FTE Required vs Available', '必要FTE / 現在人員')}
          </p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {summary.totalFteRequired.toFixed(2)}{' '}
            <span className="text-sm font-semibold text-slate-400">/ {summary.totalStaff}</span>
          </p>
          <p
            className={`text-[11px] font-semibold mt-1 ${
              summary.fteGap > 0.25
                ? 'text-rose-600'
                : summary.fteGap < -0.5
                ? 'text-sky-600'
                : 'text-emerald-700'
            }`}
          >
            {summary.fteGap > 0
              ? tr(
                  `Defisit +${summary.fteGap.toFixed(2)} FTE (+${summary.hoursGap} jam)`,
                  `Deficit +${summary.fteGap.toFixed(2)} FTE (+${summary.hoursGap} hrs)`,
                  `不足 +${summary.fteGap.toFixed(2)} FTE (+${summary.hoursGap}h)`
                )
              : tr(
                  `Surplus ${Math.abs(summary.fteGap).toFixed(2)} FTE (${Math.abs(summary.hoursGap)} jam luang)`,
                  `Surplus ${Math.abs(summary.fteGap).toFixed(2)} FTE (${Math.abs(summary.hoursGap)} spare hrs)`,
                  `余力 ${Math.abs(summary.fteGap).toFixed(2)} FTE (余裕 ${Math.abs(summary.hoursGap)}h)`
                )}
          </p>
        </div>
      </div>

      {/* Recommendation Banner */}
      <div
        className={`rounded-xl border p-3.5 sm:p-4 ${
          summary.recommendation === 'need_hiring_or_ot'
            ? 'bg-rose-50 border-rose-200 text-rose-900'
            : summary.recommendation === 'rebalance'
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : summary.recommendation === 'excess_capacity'
            ? 'bg-sky-50 border-sky-200 text-sky-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            {summary.recommendation === 'optimal' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <div className="text-xs leading-relaxed">
              <p className="font-bold">
                {summary.recommendation === 'need_hiring_or_ot' &&
                  tr(
                    'Rekomendasi: Pertimbangkan Lembur Terjadwal / Tambah Personil',
                    'Recommendation: Consider Overtime / Additional Headcount',
                    '推奨対応: 計画残業または増員をご検討ください'
                  )}
                {summary.recommendation === 'rebalance' &&
                  tr(
                    'Rekomendasi: Redistribusi SPK untuk Meratakan Beban Kerja',
                    'Recommendation: Rebalance SPKs Across Available Staff',
                    '推奨対応: 余力のある担当者へSPKを再配分してください'
                  )}
                {summary.recommendation === 'excess_capacity' &&
                  tr(
                    'Rekomendasi: Kapasitas Tim Longgar — Siap Terima Order Baru / Kaizen',
                    'Recommendation: Team Has Spare Capacity — Ready for New Orders / Kaizen',
                    '推奨対応: チーム余力あり — 新規案件や改善活動に活用可能'
                  )}
                {summary.recommendation === 'optimal' &&
                  tr(
                    'Status Kapasitas Ideal — Distribusi Beban Kerja Seimbang',
                    'Ideal Capacity Status — Balanced Workload Distribution',
                    '理想的な稼働状態 — 負荷配分は良好です'
                  )}
              </p>
              <p className="opacity-85 mt-0.5">
                {tr(
                  `Terdapat ${summary.calibratedOverloadCount} staff yang juga melampaui batas kalibrasi cepat (≥${calibration.maxActiveSpkPerPic} SPK / ≥${calibration.maxActiveQtyPerPic} dwg / ≥2 overdue).`,
                  `${summary.calibratedOverloadCount} staff also exceed quick calibration caps (≥${calibration.maxActiveSpkPerPic} SPK / ≥${calibration.maxActiveQtyPerPic} dwg / ≥2 overdue).`,
                  `簡易基準（≥${calibration.maxActiveSpkPerPic} SPK / ≥${calibration.maxActiveQtyPerPic} 枚 / 遅延≥2）を超過している担当者: ${summary.calibratedOverloadCount}名。`
                )}
              </p>
            </div>
          </div>

          {analysis.rebalanceSuggestions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRebalance((v) => !v)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/80 hover:bg-white border border-current/20 text-xs font-semibold flex items-center gap-1 shrink-0 self-start sm:self-center"
            >
              <span>
                {analysis.rebalanceSuggestions.length} {tr('saran pindah SPK', 'transfer suggestions', '件の移管提案')}
              </span>
              {showRebalance ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {showRebalance && analysis.rebalanceSuggestions.length > 0 && (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
            {analysis.rebalanceSuggestions.map((sug) => (
              <div
                key={sug.id}
                className="bg-white/90 rounded-lg border border-slate-200/80 p-2.5 text-xs text-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                    <span className="truncate max-w-[110px]">{sug.fromStaff}</span>
                    <span className="text-[11px] font-mono text-rose-600">
                      ({sug.fromUtilPct}%→{sug.fromNewUtilPct}%)
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate max-w-[110px]">{sug.toStaff}</span>
                    <span className="text-[11px] font-mono text-emerald-700">
                      ({sug.toUtilPct}%→{sug.toNewUtilPct}%)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {sug.spk} · {sug.projectName} ({sug.qtyDrawing} dwg, ~{sug.estimatedHours} jam)
                  </p>
                </div>
                {onJumpToSpk && sug.spk && sug.spk !== '-' && (
                  <button
                    type="button"
                    onClick={() => onJumpToSpk(sug.spk)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 shrink-0"
                    title={tr('Buka SPK', 'Open SPK', 'SPKを開く')}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Internal Sub-Tabs */}
      <div className="flex sm:flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setSubTab('staff')}
          className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            subTab === 'staff' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>{tr('Analisis per Staff', 'Staff Breakdown', '担当者別WLA')} ({analysis.rows.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('routine')}
          className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            subTab === 'routine' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>
            {tr('Aktivitas Rutin / Non-SPK', 'Routine / Non-SPK Tasks', '定常・間接業務')} ({normalizedConfig.routineTasks.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('simulation')}
          className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            subTab === 'simulation' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{tr('Simulasi Kapasitas & FTE', 'Capacity & FTE Simulator', '人員シミュレーション')}</span>
        </button>
      </div>

      {/* ==================== SUB-TAB 1: STAFF BREAKDOWN ==================== */}
      {subTab === 'staff' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" /> SPK
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" /> Drawing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Delegasi 4M+1E
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Rutin
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-rose-500" /> 100% {tr('Kapasitas', 'Capacity', '上限')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-none min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('Cari staff / SPK...', 'Search staff / SPK...', '担当者・SPK検索...')}
                  className="w-full min-h-[36px] pl-8 pr-3 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | WlaLoadStatus)}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
              >
                <option value="ALL">{tr('Semua Status', 'All Status', '全ステータス')}</option>
                <option value="Overload">{statusText('Overload')}</option>
                <option value="Tinggi">{statusText('Tinggi')}</option>
                <option value="Optimal">{statusText('Optimal')}</option>
                <option value="Underload">{statusText('Underload')}</option>
              </select>
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {tr('Tidak ada data staff sesuai filter.', 'No staff data matches the filter.', '条件に一致する担当者がありません。')}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">{tr('Staff / Role', 'Staff / Role', '担当者 / 役職')}</th>
                      <th className="py-2.5 px-2 text-center font-semibold">SPK</th>
                      <th className="py-2.5 px-2 text-center font-semibold">Qty Dwg</th>
                      <th className="py-2.5 px-2 text-center font-semibold">Del.</th>
                      <th className="py-2.5 px-3 font-semibold min-w-[230px]">
                        {tr('Komposisi Jam vs Kapasitas', 'Hours Composition vs Capacity', '負荷構成 vs キャパシティ')}
                      </th>
                      <th className="py-2.5 px-2 text-right font-semibold">{tr('Beban / Kapasitas', 'Load / Cap.', '負荷 / 上限')}</th>
                      <th className="py-2.5 px-2 text-right font-semibold">Util.</th>
                      <th className="py-2.5 px-2 text-right font-semibold">FTE</th>
                      <th className="py-2.5 px-3 text-center font-semibold">{tr('Status', 'Status', '状態')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredRows.map((row) => {
                      const denom = Math.max(row.availableHours, 1);
                      const spkW = (row.spkLoadHours / denom / (maxBarPct / 100)) * 100;
                      const dwgW = (row.drawingLoadHours / denom / (maxBarPct / 100)) * 100;
                      const delW = (row.delegationLoadHours / denom / (maxBarPct / 100)) * 100;
                      const rtW = (row.routineLoadHours / denom / (maxBarPct / 100)) * 100;
                      return (
                        <tr
                          key={row.key}
                          onClick={() => setSelectedStaffKey(row.key)}
                          className="hover:bg-indigo-50/40 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <span>{row.name}</span>
                              {row.overdueSpkCount > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                                  {row.overdueSpkCount} late
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {row.role}
                              {!row.isRegisteredAccount && row.key !== 'belum ditugaskan' && (
                                <span className="ml-1 text-amber-600">({tr('PIC non-akun', 'unregistered PIC', '未登録PIC')})</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                            {row.activeSpkCount}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                            {row.activeQtyDrawing}
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700">
                            {row.openDelegationCount}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="relative w-full h-4 bg-slate-100 rounded-md overflow-hidden flex">
                              {spkW > 0 && (
                                <div
                                  className="h-full bg-indigo-500"
                                  style={{ width: `${spkW}%` }}
                                  title={`SPK: ${row.spkLoadHours}h`}
                                />
                              )}
                              {dwgW > 0 && (
                                <div
                                  className="h-full bg-sky-500"
                                  style={{ width: `${dwgW}%` }}
                                  title={`Drawing: ${row.drawingLoadHours}h`}
                                />
                              )}
                              {delW > 0 && (
                                <div
                                  className="h-full bg-amber-500"
                                  style={{ width: `${delW}%` }}
                                  title={`Delegasi: ${row.delegationLoadHours}h`}
                                />
                              )}
                              {rtW > 0 && (
                                <div
                                  className="h-full bg-emerald-500"
                                  style={{ width: `${rtW}%` }}
                                  title={`Rutin: ${row.routineLoadHours}h`}
                                />
                              )}
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-rose-600/80"
                                style={{ left: `${capacityLinePos}%` }}
                              />
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                              SPK {row.spkLoadHours} · Dwg {row.drawingLoadHours} · Del {row.delegationLoadHours} · Rt {row.routineLoadHours}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className="font-semibold text-slate-900">{row.totalLoadHours}h</span>
                            <span className="text-slate-400"> / {row.availableHours}h</span>
                          </td>
                          <td
                            className={`py-2.5 px-2 text-right font-mono font-bold tabular-nums ${
                              row.utilizationPct > 100
                                ? 'text-rose-600'
                                : row.utilizationPct > 85
                                ? 'text-amber-600'
                                : row.utilizationPct >= 60
                                ? 'text-emerald-700'
                                : 'text-sky-700'
                            }`}
                          >
                            {row.utilizationPct}%
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">
                            {row.fteRequired.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${statusBadgeClass(row.status)}`}
                            >
                              {statusText(row.status)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="lg:hidden divide-y divide-slate-100">
                {filteredRows.map((row) => {
                  const denom = Math.max(row.availableHours, 1);
                  const spkW = (row.spkLoadHours / denom / (maxBarPct / 100)) * 100;
                  const dwgW = (row.drawingLoadHours / denom / (maxBarPct / 100)) * 100;
                  const delW = (row.delegationLoadHours / denom / (maxBarPct / 100)) * 100;
                  const rtW = (row.routineLoadHours / denom / (maxBarPct / 100)) * 100;
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => setSelectedStaffKey(row.key)}
                      className="w-full text-left p-3.5 hover:bg-slate-50 active:bg-slate-100 transition-colors space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">{row.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {row.role} · {row.activeSpkCount} SPK · {row.activeQtyDrawing} dwg · {row.openDelegationCount} del
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${statusBadgeClass(row.status)}`}
                        >
                          {statusText(row.status)}
                        </span>
                      </div>

                      <div className="relative w-full h-3.5 bg-slate-100 rounded-md overflow-hidden flex">
                        {spkW > 0 && <div className="h-full bg-indigo-500" style={{ width: `${spkW}%` }} />}
                        {dwgW > 0 && <div className="h-full bg-sky-500" style={{ width: `${dwgW}%` }} />}
                        {delW > 0 && <div className="h-full bg-amber-500" style={{ width: `${delW}%` }} />}
                        {rtW > 0 && <div className="h-full bg-emerald-500" style={{ width: `${rtW}%` }} />}
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-rose-600/80"
                          style={{ left: `${capacityLinePos}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-600">
                        <span>
                          {row.totalLoadHours}h / {row.availableHours}h
                        </span>
                        <span className="font-bold text-slate-900">
                          {row.utilizationPct}% · {row.fteRequired.toFixed(2)} FTE
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 2: ROUTINE / NON-SPK TASKS ==================== */}
      {subTab === 'routine' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                {tr('Daftar Aktivitas Rutin & Non-SPK', 'Routine & Non-SPK Activities', '定常・間接業務リスト')}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  'Aktivitas seperti briefing, administrasi, 5R/Kaizen, atau support produksi otomatis dihitung ke beban kerja WLA.',
                  'Activities such as briefings, admin, 5R/Kaizen, or production support are automatically included in WLA workload.',
                  '朝礼、管理業務、5S/改善、製造支援などをWLA負荷に自動加算します。'
                )}
              </p>
            </div>
            {isManager && (
              <button
                type="button"
                onClick={openAddRoutine}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{tr('Tambah Aktivitas', 'Add Activity', '活動を追加')}</span>
              </button>
            )}
          </div>

          {normalizedConfig.routineTasks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {tr('Belum ada aktivitas rutin tercatat.', 'No routine activities recorded yet.', '定常業務はまだ登録されていません。')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {normalizedConfig.routineTasks.map((task) => {
                const hrsPeriod = getRoutineTaskHoursForPeriod(
                  task,
                  normalizedConfig.norms,
                  periodMode
                );
                const isDeleting = pendingDeleteRoutineId === task.id;
                return (
                  <div
                    key={task.id}
                    className={`p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      task.isActive ? '' : 'opacity-60 bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-slate-900">{task.title}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                          {task.category}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                          {task.assigneeName === 'ALL'
                            ? tr('Semua Staff', 'All Staff', '全員')
                            : task.assigneeName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {task.hoursPerOccurrence} {tr('jam', 'hrs', 'h')} · {frequencyLabel(task.frequency)} ·{' '}
                        <span className="font-mono font-semibold text-slate-700">
                          {hrsPeriod} {tr('jam', 'hrs', 'h')}/{periodModeLabel(periodMode)}
                        </span>
                        {task.notes ? ` — ${task.notes}` : ''}
                      </p>
                    </div>

                    {isManager && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleRoutineActive(task)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            task.isActive
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                          }`}
                        >
                          {task.isActive ? tr('Aktif', 'Active', '有効') : tr('Nonaktif', 'Inactive', '無効')}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditRoutine(task)}
                          className="min-h-[34px] min-w-[34px] p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center"
                          title={tr('Edit', 'Edit', '編集')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {isDeleting ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteRoutine(task.id)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                            >
                              {tr('Hapus', 'Delete', '削除')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteRoutineId(null)}
                              className="min-h-[34px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-600"
                            >
                              {tr('Batal', 'Cancel', '取消')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteRoutineId(task.id)}
                            className="min-h-[34px] min-w-[34px] p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 flex items-center justify-center"
                            title={tr('Hapus', 'Delete', '削除')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 3: CAPACITY & FTE SIMULATOR ==================== */}
      {subTab === 'simulation' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                {tr('Input Skenario Tambahan Beban', 'Additional Workload Scenario', '追加負荷シナリオ入力')}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr(
                  'Uji dampak order baru atau target utilisasi terhadap kebutuhan personil (FTE) tim saat ini.',
                  'Test the impact of incoming orders or target utilization on team FTE requirements.',
                  '新規受注や目標稼働率が現在の必要人員（FTE）に与える影響を試算します。'
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                <span>{tr('Tambahan SPK Baru', 'Extra New SPKs', '追加新規SPK')}</span>
                <input
                  type="number"
                  min={0}
                  value={simExtraSpk}
                  onChange={(e) => setSimExtraSpk(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                <span>{tr('Tambahan SPK Revisi', 'Extra Rev. SPKs', '追加改訂SPK')}</span>
                <input
                  type="number"
                  min={0}
                  value={simExtraRev}
                  onChange={(e) => setSimExtraRev(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                <span>{tr('Tambahan Qty Drawing', 'Extra Drawing Qty', '追加図面枚数')}</span>
                <input
                  type="number"
                  min={0}
                  value={simExtraQty}
                  onChange={(e) => setSimExtraQty(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                <span>{tr('Tambahan Delegasi', 'Extra Delegations', '追加委任業務')}</span>
                <input
                  type="number"
                  min={0}
                  value={simExtraDelegations}
                  onChange={(e) => setSimExtraDelegations(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                <span>{tr('Jam Rutin Tambahan', 'Extra Routine Hrs', '追加定常時間')}</span>
                <input
                  type="number"
                  min={0}
                  value={simExtraRoutineHrs}
                  onChange={(e) => setSimExtraRoutineHrs(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                <span>{tr('Target Utilisasi Maks (%)', 'Target Max Util. (%)', '目標稼働率上限 (%)')}</span>
                <input
                  type="number"
                  min={40}
                  max={100}
                  value={simTargetUtilPct}
                  onChange={(e) => setSimTargetUtilPct(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 font-mono text-sm text-slate-900"
                />
              </label>
            </div>
          </div>

          <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-4 sm:p-5 space-y-4">
            <h4 className="text-sm font-bold text-white">
              {tr('Hasil Proyeksi Kapasitas Tim', 'Projected Team Capacity Result', '試算結果サマリー')}
            </h4>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                <p className="text-[11px] text-slate-400">{tr('Beban Tambahan', 'Added Load', '追加負荷')}</p>
                <p className="text-xl font-bold font-mono text-amber-300 mt-0.5">+{simulation.addedHours}h</p>
              </div>
              <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                <p className="text-[11px] text-slate-400">{tr('Total Proyeksi Beban', 'Projected Total Load', '予測総負荷')}</p>
                <p className="text-xl font-bold font-mono text-white mt-0.5">{simulation.projectedLoad}h</p>
              </div>
              <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                <p className="text-[11px] text-slate-400">{tr('Utilisasi Proyeksi', 'Projected Utilization', '予測稼働率')}</p>
                <p
                  className={`text-xl font-bold font-mono mt-0.5 ${
                    simulation.projectedUtil > 100
                      ? 'text-rose-400'
                      : simulation.projectedUtil > simulation.targetUtil
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {simulation.projectedUtil}%
                </p>
              </div>
              <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                <p className="text-[11px] text-slate-400">
                  {tr(`Kebutuhan FTE (@${simulation.targetUtil}%)`, `FTE Needed (@${simulation.targetUtil}%)`, `必要FTE (@${simulation.targetUtil}%)`)}
                </p>
                <p className="text-xl font-bold font-mono text-sky-300 mt-0.5">
                  {simulation.neededFteAtTarget.toFixed(2)}
                </p>
              </div>
            </div>

            <div
              className={`p-3 rounded-lg border text-xs leading-relaxed ${
                simulation.extraFteNeeded > 0
                  ? 'bg-rose-500/15 border-rose-400/30 text-rose-100'
                  : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-100'
              }`}
            >
              {simulation.extraFteNeeded > 0
                ? tr(
                    `Dengan target utilisasi ${simulation.targetUtil}%, tim membutuhkan tambahan sekitar ${simulation.extraFteNeeded.toFixed(2)} FTE (≈ ${simulation.extraHeadcountRecommended} personil baru) atau ${simulation.deficitHoursVsTarget} jam lembur/periode.`,
                    `At ${simulation.targetUtil}% target utilization, the team needs ~${simulation.extraFteNeeded.toFixed(2)} extra FTE (≈ ${simulation.extraHeadcountRecommended} hire(s)) or ${simulation.deficitHoursVsTarget} overtime hrs/period.`,
                    `目標稼働率${simulation.targetUtil}%を維持するには、約${simulation.extraFteNeeded.toFixed(2)} FTE（約${simulation.extraHeadcountRecommended}名の増員）または期間あたり${simulation.deficitHoursVsTarget}時間の残業が必要です。`
                  )
                : tr(
                    `Tim saat ini (${summary.totalStaff} personil) mampu menyerap tambahan beban tersebut tanpa melewati target utilisasi ${simulation.targetUtil}%.`,
                    `The current team (${summary.totalStaff} staff) can absorb this additional workload within the ${simulation.targetUtil}% utilization target.`,
                    `現在の人員（${summary.totalStaff}名）で、目標稼働率${simulation.targetUtil}%以内に追加負荷を吸収できます。`
                  )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== STAFF DRILL-DOWN MODAL ==================== */}
      {selectedStaffRow && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedStaffKey(null)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold truncate">{selectedStaffRow.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${statusBadgeClass(selectedStaffRow.status)}`}
                  >
                    {statusText(selectedStaffRow.status)}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5 font-mono">
                  {selectedStaffRow.totalLoadHours}h / {selectedStaffRow.availableHours}h ({selectedStaffRow.utilizationPct}%) · {selectedStaffRow.fteRequired.toFixed(2)} FTE
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStaffKey(null)}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              {/* Breakdown Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-100">
                  <div className="text-[11px] text-indigo-700">SPK Base</div>
                  <div className="text-base font-bold font-mono text-indigo-900">{selectedStaffRow.spkLoadHours}h</div>
                </div>
                <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-100">
                  <div className="text-[11px] text-sky-700">Drawing Qty</div>
                  <div className="text-base font-bold font-mono text-sky-900">{selectedStaffRow.drawingLoadHours}h</div>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-100">
                  <div className="text-[11px] text-amber-700">Delegasi 4M+1E</div>
                  <div className="text-base font-bold font-mono text-amber-900">{selectedStaffRow.delegationLoadHours}h</div>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-100">
                  <div className="text-[11px] text-emerald-700">Rutin / Non-SPK</div>
                  <div className="text-base font-bold font-mono text-emerald-900">{selectedStaffRow.routineLoadHours}h</div>
                </div>
              </div>

              {/* SPK Contributions */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  {tr('Kontribusi SPK Aktif', 'Active SPK Contributions', '稼働SPK内訳')} ({selectedStaffRow.projectContributions.length})
                </h4>
                {selectedStaffRow.projectContributions.length === 0 ? (
                  <p className="text-slate-500">{tr('Tidak ada SPK aktif.', 'No active SPKs.', '稼働SPKなし。')}</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {selectedStaffRow.projectContributions.map((c, idx) => (
                      <div key={`${c.spk}_${idx}`} className="p-2.5 flex items-center justify-between gap-2 bg-white">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span>{c.spk}</span>
                            <span className="text-slate-400">·</span>
                            <span className="truncate max-w-[260px]">{c.projectName}</span>
                            {c.isOverdue && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                Overdue
                              </span>
                            )}
                            {c.splitCount > 1 && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                1/{c.splitCount} split
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.customer} · {c.status} · {c.qtyDrawing} dwg · Checklist {c.progressPct}% (sisa {Math.round(c.remainingFactor * 100)}%)
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right font-mono">
                            <div className="font-bold text-slate-900">{c.totalHours}h</div>
                            <div className="text-[10px] text-slate-400">{c.spkHours}+{c.drawingHours}</div>
                          </div>
                          {onJumpToSpk && c.spk && c.spk !== '-' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStaffKey(null);
                                onJumpToSpk(c.spk);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                              title={tr('Buka SPK', 'Open SPK', 'SPKを開く')}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Delegation Contributions */}
              {selectedStaffRow.delegationContributions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">
                    {tr('Delegasi 4M+1E Terbuka', 'Open 4M+1E Delegations', '未完了4M+1E委任業務')} ({selectedStaffRow.delegationContributions.length})
                  </h4>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {selectedStaffRow.delegationContributions.map((d) => (
                      <div key={d.task.id} className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{d.task.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {d.task.sourceCaseCode || '4M+1E'} {d.task.dueDate ? `· Due ${d.task.dueDate}` : ''}
                            {d.isOverdue && <span className="ml-1 text-rose-600 font-semibold">(Overdue)</span>}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-amber-700 shrink-0">{d.hours}h</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Routine Contributions */}
              {selectedStaffRow.routineContributions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900">
                    {tr('Aktivitas Rutin / Non-SPK', 'Routine / Non-SPK Activities', '定常・間接業務')} ({selectedStaffRow.routineContributions.length})
                  </h4>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {selectedStaffRow.routineContributions.map((rc) => (
                      <div key={rc.task.id} className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{rc.task.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {rc.task.category} · {rc.task.hoursPerOccurrence}h / {frequencyLabel(rc.task.frequency)}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-emerald-700 shrink-0">{rc.hours}h</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== ROUTINE TASK CREATE / EDIT MODAL ==================== */}
      {isRoutineModalOpen && (
        <div
          className="fixed inset-0 z-[185] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsRoutineModalOpen(false)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingRoutineId
                  ? tr('Edit Aktivitas Rutin WLA', 'Edit Routine Activity', '定常業務を編集')
                  : tr('Tambah Aktivitas Rutin WLA', 'Add Routine Activity', '定常業務を追加')}
              </h3>
              <button
                type="button"
                onClick={() => setIsRoutineModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">
                  {tr('Nama Aktivitas *', 'Activity Title *', '活動名 *')}
                </span>
                <input
                  type="text"
                  value={routineDraft.title}
                  onChange={(e) => setRoutineDraft((p) => ({ ...p, title: e.target.value }))}
                  placeholder={tr('Contoh: Survey Lapangan / Gemba', 'e.g., Floor Survey / Gemba', '例: 現場調査・ゲンバ')}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">{tr('Kategori', 'Category', 'カテゴリ')}</span>
                  <select
                    value={routineDraft.category}
                    onChange={(e) =>
                      setRoutineDraft((p) => ({ ...p, category: e.target.value as WlaRoutineCategory }))
                    }
                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {WLA_ROUTINE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">{tr('Berlaku Untuk', 'Applies To', '対象担当者')}</span>
                  <select
                    value={routineDraft.assigneeName}
                    onChange={(e) => setRoutineDraft((p) => ({ ...p, assigneeName: e.target.value }))}
                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="ALL">{tr('Semua Staff', 'All Staff', '全スタッフ')}</option>
                    {staffNameOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">
                    {tr('Durasi per Kejadian (Jam)', 'Hours per Occurrence', '1回あたり時間')}
                  </span>
                  <input
                    type="number"
                    step="0.25"
                    min="0.1"
                    value={routineDraft.hoursPerOccurrence}
                    onChange={(e) =>
                      setRoutineDraft((p) => ({ ...p, hoursPerOccurrence: Number(e.target.value) }))
                    }
                    className="w-full min-h-[38px] px-3 rounded-lg border border-slate-300 font-mono text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">{tr('Frekuensi', 'Frequency', '頻度')}</span>
                  <select
                    value={routineDraft.frequency}
                    onChange={(e) =>
                      setRoutineDraft((p) => ({ ...p, frequency: e.target.value as WlaRoutineFrequency }))
                    }
                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {WLA_ROUTINE_FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>
                        {frequencyLabel(freq)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">{tr('Catatan', 'Notes', '備考')}</span>
                <textarea
                  rows={2}
                  value={routineDraft.notes || ''}
                  onChange={(e) => setRoutineDraft((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </label>

              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
                {tr('Estimasi beban:', 'Estimated load:', '換算負荷:')}{' '}
                <span className="font-mono font-bold text-slate-900">
                  {getRoutineTaskHoursForPeriod(
                    { ...routineDraft, isActive: true },
                    normalizedConfig.norms,
                    periodMode
                  )}{' '}
                  {tr('jam', 'hrs', 'h')} / {periodModeLabel(periodMode)}
                </span>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRoutineModalOpen(false)}
                className="min-h-[38px] px-3.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
              >
                {tr('Batal', 'Cancel', 'キャンセル')}
              </button>
              <button
                type="button"
                onClick={handleSaveRoutine}
                className="min-h-[38px] px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{tr('Simpan', 'Save', '保存')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
