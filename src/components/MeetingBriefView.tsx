import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  FileText,
  Lock,
  Plus,
  Copy,
  Trash2,
  Save,
  Printer,
  RefreshCw,
  CheckSquare,
  Square,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Calendar,
  MapPin,
  Users,
  ShieldAlert,
  ClipboardList,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import {
  Analysis4M1EWorkspace,
  CrossModuleDelegationInput,
  DelayExecutiveSummary,
  Delegation4M1EWorkspace,
  DesignFeedbackItem,
  DfmaWorkspace,
  EngineeringProject,
  ExecutiveAnalyticsWorkspace,
  FmeaWorkspace,
  KPIItem,
  MeetingBriefActionItem,
  MeetingBriefPriority,
  MeetingBriefProblemItem,
  MeetingBriefRecord,
  MeetingBriefSectionKey,
  MeetingBriefWorkspace,
  ReviewCostItem,
  ReviewErrorItem,
  SerahTerimaStandartPartItem,
  StaffAccount,
  StaffDailyFocusWorkspace,
  UserRole
} from '../types/engineering';
import { FULL_MONTH_NAMES } from '../data/initialData';
import {
  MEETING_BRIEF_SECTION_DEFS,
  computeMeetingSnapshot,
  createEmptyMeetingBriefRecord,
  formatPeriodLabel,
  formatRupiahShort,
  generateDraftActionsFromProblems,
  generateDraftProblemsFromSnapshot,
  generateExecutiveSummaryNarrative,
  getMeetingSectionLabel
} from '../utils/meetingBrief';
import { useI18n } from '../utils/i18n';

interface MeetingBriefViewProps {
  userRole: UserRole;
  actorLabel: string;
  workspace: MeetingBriefWorkspace;
  onSaveWorkspace: (next: MeetingBriefWorkspace, activityMessage?: string) => void;
  projects: EngineeringProject[];
  activeChecklistKeys: string[];
  standartPartList: SerahTerimaStandartPartItem[];
  kpiItems: KPIItem[];
  reviewCostList: ReviewCostItem[];
  reviewErrorList: ReviewErrorItem[];
  feedbackList: DesignFeedbackItem[];
  delaySummaries?: Record<string, DelayExecutiveSummary>;
  dfmaWorkspace?: DfmaWorkspace;
  analysis4m1eWorkspace?: Analysis4M1EWorkspace;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  fmeaWorkspace?: FmeaWorkspace;
  executiveWorkspace?: ExecutiveAnalyticsWorkspace;
  staffAccounts: StaffAccount[];
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onDelegateAction?: (input: CrossModuleDelegationInput) => void;
  onJumpToSpk?: (spk: string) => void;
}

const PRIORITY_BADGE_MAP: Record<MeetingBriefPriority, string> = {
  Kritis: 'bg-rose-100 text-rose-800 border-rose-200',
  Tinggi: 'bg-amber-100 text-amber-800 border-amber-200',
  Sedang: 'bg-blue-100 text-blue-800 border-blue-200',
  Rendah: 'bg-slate-100 text-slate-700 border-slate-200'
};

const YEAR_OPTIONS = ['2024', '2025', '2026', '2027', '2028', '2029', '2030'];

function formatDateId(iso?: string): string {
  if (!iso) return '-';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const MeetingBriefView: React.FC<MeetingBriefViewProps> = ({
  userRole,
  actorLabel,
  workspace,
  onSaveWorkspace,
  projects,
  activeChecklistKeys,
  standartPartList,
  kpiItems,
  reviewCostList,
  reviewErrorList,
  feedbackList,
  delaySummaries,
  dfmaWorkspace,
  analysis4m1eWorkspace,
  delegation4m1eWorkspace,
  fmeaWorkspace,
  executiveWorkspace,
  staffAccounts,
  staffDailyFocusWorkspace,
  showToast,
  onDelegateAction,
  onJumpToSpk
}) => {
  const { tx } = useI18n();
  const savedRecords = workspace.records || [];

  const [selectedRecordId, setSelectedRecordId] = useState<string>(() => savedRecords[0]?.id || '__new__');
  const [draft, setDraft] = useState<MeetingBriefRecord>(() => {
    if (savedRecords[0]) return { ...savedRecords[0] };
    return createEmptyMeetingBriefRecord(actorLabel || 'Manager');
  });
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAutoGenChoice, setShowAutoGenChoice] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const snapshot = useMemo(
    () =>
      computeMeetingSnapshot({
        periodMonth: draft.periodMonth,
        periodYear: draft.periodYear,
        projects,
        activeChecklistKeys,
        standartPartList,
        kpiItems,
        reviewCostList,
        reviewErrorList,
        feedbackList,
        delaySummaries,
        dfmaWorkspace,
        analysis4m1eWorkspace,
        delegation4m1eWorkspace,
        fmeaWorkspace,
        executiveWorkspace,
        staffAccounts,
        staffDailyFocusWorkspace
      }),
    [
      draft.periodMonth,
      draft.periodYear,
      projects,
      activeChecklistKeys,
      standartPartList,
      kpiItems,
      reviewCostList,
      reviewErrorList,
      feedbackList,
      delaySummaries,
      dfmaWorkspace,
      analysis4m1eWorkspace,
      delegation4m1eWorkspace,
      fmeaWorkspace,
      executiveWorkspace,
      staffAccounts,
      staffDailyFocusWorkspace
    ]
  );

  // Strict Manager-only security gate
  if (userRole !== 'Manager') {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 shadow-sm p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6 text-rose-600" />
        </div>
        <h3 className="text-lg font-extrabold text-slate-900">
          {tx('Akses Khusus Manager')}
        </h3>
        <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
          {tx('Fitur Ringkasan Meeting dan cetak PDF eksekutif hanya dapat diakses oleh role Manager.')}
        </p>
      </div>
    );
  }

  const checkedCount = MEETING_BRIEF_SECTION_DEFS.filter(
    (def) => draft.selectedSections[def.key]
  ).length;

  const updateDraft = (patch: Partial<MeetingBriefRecord>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setHasUnsavedChanges(true);
  };

  const toggleSection = (key: MeetingBriefSectionKey) => {
    setDraft((prev) => ({
      ...prev,
      selectedSections: {
        ...prev.selectedSections,
        [key]: !prev.selectedSections[key]
      }
    }));
    setHasUnsavedChanges(true);
  };

  const setAllSections = (value: boolean) => {
    const next: Record<MeetingBriefSectionKey, boolean> = {
      monitoring: value,
      delayDiagram: value,
      standartPart: value,
      kpi: value,
      costAndError: value,
      dfma: value,
      analysis4m1e: value,
      executiveAnalytics: value,
      staffWorkload: value
    };
    updateDraft({ selectedSections: next });
  };

  const setMinimalSections = () => {
    updateDraft({
      selectedSections: {
        monitoring: true,
        delayDiagram: true,
        standartPart: false,
        kpi: true,
        costAndError: false,
        dfma: false,
        analysis4m1e: false,
        executiveAnalytics: false,
        staffWorkload: false
      }
    });
  };

  const selectRecord = (rec: MeetingBriefRecord) => {
    setSelectedRecordId(rec.id);
    setDraft({
      ...rec,
      selectedSections: { ...rec.selectedSections },
      problems: rec.problems.map((p) => ({ ...p })),
      actionItems: rec.actionItems.map((a) => ({ ...a }))
    });
    setHasUnsavedChanges(false);
    setConfirmDeleteId(null);
    setShowAutoGenChoice(false);
  };

  const handleCreateNew = () => {
    const fresh = createEmptyMeetingBriefRecord(actorLabel || 'Manager');
    setSelectedRecordId('__new__');
    setDraft(fresh);
    setHasUnsavedChanges(true);
    setConfirmDeleteId(null);
    setShowAutoGenChoice(false);
    showToast('Draft ringkasan meeting baru siap diisi.', 'info');
  };

  const handleDuplicate = () => {
    const nowIso = new Date().toISOString();
    const copy: MeetingBriefRecord = {
      ...draft,
      id: `mb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: `${draft.title} (Salinan)`,
      status: 'draft',
      createdBy: actorLabel || 'Manager',
      createdAt: nowIso,
      updatedBy: actorLabel || 'Manager',
      updatedAt: nowIso,
      selectedSections: { ...draft.selectedSections },
      problems: draft.problems.map((p, i) => ({ ...p, id: `mb_prob_${Date.now()}_${i}` })),
      actionItems: draft.actionItems.map((a, i) => ({ ...a, id: `mb_act_${Date.now()}_${i}` }))
    };
    const nextRecords = [copy, ...savedRecords];
    onSaveWorkspace(
      { records: nextRecords, updatedBy: actorLabel, updatedAt: nowIso },
      `Duplikat Ringkasan Meeting: ${copy.title}`
    );
    setSelectedRecordId(copy.id);
    setDraft(copy);
    setHasUnsavedChanges(false);
    showToast('Arsip meeting berhasil diduplikasi.', 'success');
  };

  const handleSave = () => {
    const cleanTitle = draft.title.trim() || `Meeting Evaluasi Engineering - ${snapshot.periodLabel}`;
    const nowIso = new Date().toISOString();
    const stamped: MeetingBriefRecord = {
      ...draft,
      title: cleanTitle,
      updatedBy: actorLabel || 'Manager',
      updatedAt: nowIso
    };
    const exists = savedRecords.some((r) => r.id === stamped.id);
    const nextRecords = exists
      ? savedRecords.map((r) => (r.id === stamped.id ? stamped : r))
      : [stamped, ...savedRecords];
    onSaveWorkspace(
      { records: nextRecords, updatedBy: actorLabel, updatedAt: nowIso },
      `Simpan Ringkasan Meeting: ${stamped.title}`
    );
    setSelectedRecordId(stamped.id);
    setDraft(stamped);
    setHasUnsavedChanges(false);
    showToast('Ringkasan meeting berhasil disimpan.', 'success');
  };

  const handleDeleteRecord = (recordId: string) => {
    const nowIso = new Date().toISOString();
    const target = savedRecords.find((r) => r.id === recordId);
    const nextRecords = savedRecords.filter((r) => r.id !== recordId);
    onSaveWorkspace(
      { records: nextRecords, updatedBy: actorLabel, updatedAt: nowIso },
      `Hapus Ringkasan Meeting: ${target?.title || recordId}`
    );
    setConfirmDeleteId(null);
    if (nextRecords[0]) {
      selectRecord(nextRecords[0]);
    } else {
      handleCreateNew();
    }
    showToast('Arsip meeting berhasil dihapus.', 'success');
  };

  const runAutoGenerate = (mode: 'replace' | 'append') => {
    const generatedProblems = generateDraftProblemsFromSnapshot(snapshot, draft.selectedSections);
    const generatedActions = generateDraftActionsFromProblems(generatedProblems);
    const narrative = generateExecutiveSummaryNarrative(snapshot, draft.selectedSections);
    const nowIso = new Date().toISOString();

    if (mode === 'replace') {
      updateDraft({
        executiveSummary: narrative,
        problems: generatedProblems,
        actionItems: generatedActions,
        lastAutoGeneratedAt: nowIso
      });
      showToast(
        `Berhasil menarik data & merangkum ${generatedProblems.length} problem serta ${generatedActions.length} action item.`,
        'success'
      );
    } else {
      updateDraft({
        executiveSummary: draft.executiveSummary.trim()
          ? `${draft.executiveSummary.trim()}\n\n${narrative}`
          : narrative,
        problems: [...draft.problems, ...generatedProblems],
        actionItems: [...draft.actionItems, ...generatedActions],
        lastAutoGeneratedAt: nowIso
      });
      showToast(
        `Berhasil menambahkan ${generatedProblems.length} problem baru dari kondisi data terkini.`,
        'success'
      );
    }
    setShowAutoGenChoice(false);
  };

  const handleClickAutoGenerate = () => {
    if (checkedCount === 0) {
      showToast('Pilih minimal 1 modul terlebih dahulu sebelum merangkum otomatis.', 'error');
      return;
    }
    const hasExistingContent =
      draft.problems.length > 0 ||
      draft.actionItems.length > 0 ||
      draft.executiveSummary.trim().length > 0;
    if (hasExistingContent) {
      setShowAutoGenChoice(true);
    } else {
      runAutoGenerate('replace');
    }
  };

  const handleAddProblem = () => {
    const newItem: MeetingBriefProblemItem = {
      id: `mb_prob_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      source: 'lainnya',
      priority: 'Sedang',
      relatedSpk: '',
      problem: '',
      rootCause: '',
      diagramInsight: '',
      status: 'open'
    };
    updateDraft({ problems: [...draft.problems, newItem] });
  };

  const handleUpdateProblem = (id: string, patch: Partial<MeetingBriefProblemItem>) => {
    updateDraft({
      problems: draft.problems.map((p) => (p.id === id ? { ...p, ...patch } : p))
    });
  };

  const handleDeleteProblem = (id: string) => {
    updateDraft({
      problems: draft.problems.filter((p) => p.id !== id)
    });
  };

  const handleAddAction = () => {
    const dueDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const newItem: MeetingBriefActionItem = {
      id: `mb_act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      action: '',
      pic: '',
      dueDate,
      priority: 'Sedang',
      relatedSpk: '',
      status: 'open'
    };
    updateDraft({ actionItems: [...draft.actionItems, newItem] });
  };

  const handleUpdateAction = (id: string, patch: Partial<MeetingBriefActionItem>) => {
    updateDraft({
      actionItems: draft.actionItems.map((a) => (a.id === id ? { ...a, ...patch } : a))
    });
  };

  const handleDeleteAction = (id: string) => {
    updateDraft({
      actionItems: draft.actionItems.filter((a) => a.id !== id)
    });
  };

  const handleSendToDelegation = (item: MeetingBriefActionItem) => {
    if (!onDelegateAction) return;
    onDelegateAction({
      title: item.action || 'Tindak Lanjut Meeting Engineering',
      factor: 'Method',
      domain: 'Proses Kerja',
      priority: item.priority,
      relatedSpk: item.relatedSpk || '',
      instruction: `Action item dari Ringkasan Meeting "${draft.title}" (${formatDateId(draft.meetingDate)}): ${item.action}`,
      picHint: item.pic || undefined,
      dueDate: item.dueDate || undefined,
      sourceCaseCode: 'MEETING'
    });
  };

  const handleExportPDF = () => {
    if (checkedCount === 0 && draft.problems.length === 0 && draft.actionItems.length === 0) {
      showToast('Tidak ada bagian yang dipilih untuk dicetak ke PDF.', 'error');
      return;
    }
    setIsExporting(true);
    try {
      const orientation = draft.pdfOrientation === 'landscape' ? 'landscape' : 'portrait';
      const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 14;
      const contentW = pageW - margin * 2;
      let y = 14;

      const ensureSpace = (needed: number) => {
        if (y + needed > pageH - 18) {
          doc.addPage();
          y = 16;
        }
      };

      const drawSectionHeader = (title: string, accentRgb: [number, number, number] = [30, 64, 175]) => {
        ensureSpace(16);
        doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
        doc.rect(margin, y, 2.5, 6.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(15, 23, 42);
        doc.text(title, margin + 5, y + 4.8);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.3);
        doc.line(margin, y + 8, pageW - margin, y + 8);
        y += 11;
      };

      const drawVectorBars = (
        rows: Array<{ label: string; value: number; rightText: string }>,
        barColor: [number, number, number]
      ) => {
        if (rows.length === 0) return;
        const maxVal = Math.max(...rows.map((r) => r.value), 1);
        const labelW = 42;
        const rightW = 28;
        const trackW = contentW - labelW - rightW - 6;
        rows.forEach((row) => {
          ensureSpace(8);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.2);
          doc.setTextColor(51, 65, 85);
          doc.text(String(row.label).slice(0, 24), margin, y + 4);
          doc.setFillColor(241, 245, 249);
          doc.roundedRect(margin + labelW, y + 1, trackW, 4, 1, 1, 'F');
          const fillW = Math.max(2, (row.value / maxVal) * trackW);
          doc.setFillColor(barColor[0], barColor[1], barColor[2]);
          doc.roundedRect(margin + labelW, y + 1, fillW, 4, 1, 1, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(30, 41, 59);
          doc.text(row.rightText, margin + labelW + trackW + 3, y + 4);
          y += 6.8;
        });
        y += 2;
      };

      // Top Executive Header Banner
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageW, 30, 'F');
      doc.setFillColor(59, 130, 246);
      doc.rect(0, 30, pageW, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(147, 197, 253);
      doc.text('DEPARTEMEN ENGINEERING • RINGKASAN MEETING EKSEKUTIF', margin, 9);

      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      const titleLines = doc.splitTextToSize(draft.title || 'Ringkasan Meeting Engineering', contentW - 55);
      doc.text(titleLines[0], margin, 17);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(203, 213, 225);
      doc.text(
        `Periode: ${formatPeriodLabel(draft.periodMonth, draft.periodYear)}  |  Tanggal: ${formatDateId(draft.meetingDate)}  |  Status: ${draft.status.toUpperCase()}`,
        margin,
        24.5
      );

      if (draft.confidentialBadge) {
        const badgeW = 48;
        const badgeX = pageW - margin - badgeW;
        doc.setFillColor(185, 28, 28);
        doc.roundedRect(badgeX, 7, badgeW, 7.5, 1.2, 1.2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.7);
        doc.setTextColor(255, 255, 255);
        doc.text('INTERNAL / RAHASIA MANAGER', badgeX + badgeW / 2, 11.8, { align: 'center' });
      }

      y = 37;

      // Metadata Box
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, y, contentW, 18, 2, 2, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text('Pimpinan Meeting:', margin + 4, y + 6);
      doc.text('Lokasi:', margin + contentW / 2, y + 6);
      doc.text('Peserta:', margin + 4, y + 12.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(draft.chairperson || '-', margin + 32, y + 6);
      doc.text(draft.location || '-', margin + contentW / 2 + 14, y + 6);
      const partText = doc.splitTextToSize(draft.participants || '-', contentW - 24);
      doc.text(partText[0] || '-', margin + 20, y + 12.5);
      y += 23;

      // Selected Modules Tag Summary
      const selectedLabels = MEETING_BRIEF_SECTION_DEFS
        .filter((d) => draft.selectedSections[d.key])
        .map((d) => d.shortLabel);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.6);
      doc.setTextColor(100, 116, 139);
      doc.text(`Modul ditampilkan (${selectedLabels.length}): ${selectedLabels.join(', ') || '-'}`, margin, y);
      y += 6;

      // Executive Summary
      if (draft.executiveSummary.trim()) {
        drawSectionHeader('Ringkasan Eksekutif', [30, 64, 175]);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(30, 41, 59);
        const lines = doc.splitTextToSize(draft.executiveSummary.trim(), contentW);
        ensureSpace(lines.length * 4.5 + 4);
        doc.text(lines, margin, y);
        y += lines.length * 4.3 + 5;
      }

      // 1. Monitoring
      if (draft.selectedSections.monitoring) {
        drawSectionHeader('Monitoring Drawing SPK', [37, 99, 235]);
        const m = snapshot.monitoring;
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 2.2, halign: 'center' },
          headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
          head: [['Total SPK', 'Selesai', 'In Progress', 'Revisi', 'Overdue', 'Pending Note', 'Checklist <100%']],
          body: [[m.totalProjects, m.done, m.inProgress, m.revisi, m.overdueCount, `${m.openPendingItemsCount} (${m.pendingNotesProjectCount} SPK)`, m.incompleteChecklistCount]]
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;

        if (m.topOverdue.length > 0) {
          ensureSpace(20);
          autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            theme: 'striped',
            styles: { fontSize: 7.5, cellPadding: 2 },
            headStyles: { fillColor: [185, 28, 28], textColor: 255 },
            head: [['SPK Overdue', 'Nama Project', 'Customer', 'PIC', 'Telat (Hari)']],
            body: m.topOverdue.map((r) => [r.spk, r.projectName, r.customer, r.pic, `${r.daysOverdue} hr`])
          });
          y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
        }
      }

      // 2. Delay Diagram (Fishbone / Pareto)
      if (draft.selectedSections.delayDiagram) {
        drawSectionHeader('Analisa Keterlambatan & Diagram (Fishbone / Pareto)', [217, 119, 6]);
        const dd = snapshot.delayDiagram;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(51, 65, 85);
        ensureSpace(10);
        doc.text(`Total proyek terlambat: ${dd.totalDelayed}  |  Faktor dominan: ${dd.topCategory}`, margin, y);
        y += 5;
        drawVectorBars(
          dd.paretoBreakdown.map((b) => ({
            label: b.category,
            value: b.count,
            rightText: `${b.count} (${b.pct}%)`
          })),
          [217, 119, 6]
        );
        if (dd.summaryConclusion) {
          const lines = doc.splitTextToSize(`Catatan RCA: ${dd.summaryConclusion}`, contentW);
          ensureSpace(lines.length * 4 + 4);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(8);
          doc.text(lines, margin, y);
          y += lines.length * 4 + 4;
        }
      }

      // 3. Standart Part
      if (draft.selectedSections.standartPart) {
        drawSectionHeader('Serah Terima Standart Part', [225, 29, 72]);
        const sp = snapshot.standartPart;
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 2.2, halign: 'center' },
          headStyles: { fillColor: [225, 29, 72], textColor: 255 },
          head: [['Total BAST', 'Sudah Distribusi', 'Belum Distribusi']],
          body: [[sp.totalHandovers, sp.completedHandovers, sp.pendingHandovers]]
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
      }

      // 4. KPI CDR
      if (draft.selectedSections.kpi) {
        drawSectionHeader('Dashboard KPI CDR', [5, 150, 105]);
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'striped',
          styles: { fontSize: 7.4, cellPadding: 1.9 },
          headStyles: { fillColor: [5, 150, 105], textColor: 255 },
          head: [['No', 'Indikator KPI', 'Target', 'Aktual', 'Status']],
          body: snapshot.kpi.rows.map((r) => [
            r.no,
            r.kpi,
            r.target,
            r.actualLabel,
            r.status === 'ok' ? 'Tercapai' : r.status === 'miss' ? 'Perlu Perbaikan' : 'Belum Ada Data'
          ]),
          didParseCell: (data) => {
            if (data.section === 'body' && data.column.index === 4) {
              const txt = String(data.cell.raw);
              if (txt === 'Tercapai') data.cell.styles.textColor = [5, 150, 105];
              else if (txt === 'Perlu Perbaikan') data.cell.styles.textColor = [185, 28, 28];
            }
          }
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
      }

      // 5. Cost & Error
      if (draft.selectedSections.costAndError) {
        drawSectionHeader('Review Cost & Error Desain', [124, 58, 237]);
        const ce = snapshot.costAndError;
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 2.2, halign: 'center' },
          headStyles: { fillColor: [124, 58, 237], textColor: 255 },
          head: [['Total Anggaran', 'Realisasi Biaya', 'Selisih', 'Total Error', 'Feedback Revisi']],
          body: [[formatRupiahShort(ce.totalBudget), formatRupiahShort(ce.totalActualCost), formatRupiahShort(ce.variance), ce.totalErrors, ce.revisionFeedbackCount]]
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
      }

      // 6. DFMA
      if (draft.selectedSections.dfma) {
        drawSectionHeader('DFMA & Guide Desain', [13, 148, 136]);
        const df = snapshot.dfma;
        ensureSpace(8);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(51, 65, 85);
        doc.text(`Total Assesmen: ${df.totalAssessments}  |  Rata-rata Skor: ${df.avgScore}%  |  Perlu Optimasi (<80%): ${df.lowScoreCount}`, margin, y);
        y += 4.5;
        if (df.lowScoreItems.length > 0) {
          autoTable(doc, {
            startY: y,
            margin: { left: margin, right: margin },
            theme: 'striped',
            styles: { fontSize: 7.5, cellPadding: 2 },
            headStyles: { fillColor: [13, 148, 136], textColor: 255 },
            head: [['Kode', 'Judul Proyek', 'SPK', 'Skor', 'Status']],
            body: df.lowScoreItems.map((it) => [it.code, it.title, it.spk, `${it.score}%`, it.status])
          });
          y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
        }
      }

      // 7. 4M+1E & Delegation
      if (draft.selectedSections.analysis4m1e) {
        drawSectionHeader('Analisa 4M+1E & Delegasi', [79, 70, 229]);
        const a4 = snapshot.analysis4m1e;
        ensureSpace(8);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
        doc.setTextColor(51, 65, 85);
        doc.text(`Kasus Aktif: ${a4.openCases}/${a4.totalCases}  |  Delegasi Open: ${a4.openDelegations}  |  Overdue: ${a4.overdueDelegations}  |  Selesai: ${a4.closedDelegations}`, margin, y);
        y += 5;
        drawVectorBars(
          a4.factorBreakdown.map((f) => ({
            label: f.factor,
            value: f.count,
            rightText: `${f.count} (${f.pct}%)`
          })),
          [79, 70, 229]
        );
      }

      // 8. Executive Analytics (FMEA / 8D / SPC)
      if (draft.selectedSections.executiveAnalytics) {
        drawSectionHeader('Analisa Eksekutif (FMEA / 8D / SPC)', [15, 23, 42]);
        const ex = snapshot.executiveAnalytics;
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 2.2, halign: 'center' },
          headStyles: { fillColor: [15, 23, 42], textColor: 255 },
          head: [['Total FMEA', `RPN Tinggi (>=${ex.rpnThreshold})`, '8D Terbuka', 'Dataset SPC']],
          body: [[ex.totalFmea, ex.highRiskFmea.length, ex.openEightD.length, ex.spcDatasetsCount]]
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
      }

      // 9. Staff Workload (optional)
      if (draft.selectedSections.staffWorkload) {
        drawSectionHeader('Beban Kerja & Fokus Harian Staff', [71, 85, 105]);
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'striped',
          styles: { fontSize: 7.4, cellPadding: 1.9 },
          headStyles: { fillColor: [71, 85, 105], textColor: 255 },
          head: [['Nama Staff', 'Role', 'SPK Aktif', 'Delegasi Open', 'Fokus Hari Ini', 'Kendala']],
          body: snapshot.staffWorkload.rows.map((r) => [
            r.name,
            r.role,
            r.activeSpk,
            r.openDelegations,
            r.focusToday,
            r.hasBlocker ? r.blockerNote || 'Ada Kendala' : '-'
          ])
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
      }

      // Problems Table
      if (draft.problems.length > 0) {
        drawSectionHeader('Daftar Problem & Hasil Analisa Diagram', [185, 28, 28]);
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'grid',
          styles: { fontSize: 7.3, cellPadding: 2, overflow: 'linebreak' },
          headStyles: { fillColor: [185, 28, 28], textColor: 255 },
          head: [['No', 'Sumber', 'Prioritas', 'Problem / Isu', 'Akar Masalah', 'Insight Diagram']],
          body: draft.problems.map((p, idx) => [
            idx + 1,
            getMeetingSectionLabel(p.source),
            p.priority,
            p.relatedSpk ? `[${p.relatedSpk}] ${p.problem}` : p.problem,
            p.rootCause,
            p.diagramInsight || '-'
          ])
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
      }

      // Action Plan Table
      if (draft.actionItems.length > 0) {
        drawSectionHeader('Action Plan & Tindak Lanjut', [30, 64, 175]);
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'grid',
          styles: { fontSize: 7.4, cellPadding: 2, overflow: 'linebreak' },
          headStyles: { fillColor: [30, 64, 175], textColor: 255 },
          head: [['No', 'Tindakan / Action Item', 'PIC', 'Target', 'Prioritas', 'Status']],
          body: draft.actionItems.map((a, idx) => [
            idx + 1,
            a.relatedSpk ? `[${a.relatedSpk}] ${a.action}` : a.action,
            a.pic || '-',
            formatDateId(a.dueDate),
            a.priority,
            a.status === 'done' ? 'Selesai' : a.status === 'in_progress' ? 'Proses' : 'Open'
          ])
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
      }

      // Meeting Decision Box
      if (draft.meetingDecision.trim()) {
        drawSectionHeader('Keputusan & Catatan Akhir Meeting', [15, 23, 42]);
        const decLines = doc.splitTextToSize(draft.meetingDecision.trim(), contentW - 8);
        ensureSpace(decLines.length * 4.5 + 10);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(148, 163, 184);
        doc.roundedRect(margin, y, contentW, decLines.length * 4.3 + 8, 2, 2, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(decLines, margin + 4, y + 6);
        y += decLines.length * 4.3 + 13;
      }

      // Optional Attendance Signature Grid
      if (draft.includeAttendanceSheet) {
        const attendees = (draft.participants || '')
          .split(/[,;\n]/)
          .map((s) => s.trim())
          .filter(Boolean);
        const rows = attendees.length > 0 ? attendees : ['Manager Engineering', 'Supervisor', 'Lead Engineer', 'PIC Terkait'];
        drawSectionHeader('Daftar Hadir & Tanda Tangan Peserta', [71, 85, 105]);
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 3.5 },
          headStyles: { fillColor: [71, 85, 105], textColor: 255 },
          head: [['No', 'Nama / Jabatan', 'Tanda Tangan', 'Catatan']],
          body: rows.map((name, i) => [i + 1, name, '', ''])
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
      }

      // Manager Signature Block
      ensureSpace(28);
      const sigX = pageW - margin - 62;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(`Disahkan oleh Manager Engineering,`, sigX, y);
      doc.text(`Tanggal: ${formatDateId(draft.meetingDate)}`, sigX, y + 4.5);
      doc.setDrawColor(100, 116, 139);
      doc.line(sigX, y + 20, sigX + 55, y + 20);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(draft.chairperson || actorLabel || 'Manager', sigX, y + 24.5);

      // Footer page numbers
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `${draft.title} • ${draft.confidentialBadge ? 'Rahasia Internal Manager • ' : ''}Halaman ${i} / ${pageCount}`,
          pageW / 2,
          pageH - 7,
          { align: 'center' }
        );
      }

      const safeFile = (draft.title || 'ringkasan-meeting')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);
      doc.save(`${safeFile || 'ringkasan-meeting'}-${draft.meetingDate || 'pdf'}.pdf`);
      showToast('PDF Ringkasan Meeting berhasil dibuat dan diunduh.', 'success');
    } catch (err) {
      console.error('Error exporting meeting brief PDF:', err);
      showToast('Gagal membuat PDF. Periksa kembali data meeting.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-2xl bg-slate-900 text-amber-300 shadow-md shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  {tx('Ringkasan Meeting (Executive Brief)')}
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-900 text-amber-300">
                  <Lock className="w-3 h-3" />
                  Khusus Manager
                </span>
                {hasUnsavedChanges && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                    Belum Disimpan
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                {tx('Pilih modul yang ingin ditampilkan, tarik rangkuman kondisi & diagram otomatis, edit hasil meeting, lalu cetak PDF sesuai pilihan Anda.')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleCreateNew}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Baru</span>
            </button>
            <button
              type="button"
              onClick={handleDuplicate}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Copy className="w-4 h-4 shrink-0" />
              <span className="truncate">Duplikat</span>
            </button>
            {savedRecords.some((r) => r.id === draft.id) && (
              confirmDeleteId === draft.id ? (
                <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-start gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5 min-h-[40px]">
                  <span className="text-[11px] font-bold text-rose-700">Hapus?</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(draft.id)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700"
                    >
                      Ya
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-bold hover:bg-slate-50"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(draft.id)}
                  className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">Hapus</span>
                </button>
              )
            )}
            <button
              type="button"
              onClick={handleSave}
              className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span className="truncate">Simpan</span>
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isExporting}
              className="col-span-2 sm:col-span-1 min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-60"
            >
              <Printer className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">{isExporting ? 'Membuat PDF...' : 'Cetak PDF'}</span>
            </button>
          </div>
        </div>

        {/* Saved Archive Selector Strip */}
        {savedRecords.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
              Arsip ({savedRecords.length}):
            </span>
            {savedRecords.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => selectRecord(rec)}
                className={`shrink-0 px-3 py-1.5 rounded-xl border text-left transition-all ${
                  selectedRecordId === rec.id
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold max-w-[200px] truncate">{rec.title}</span>
                  <span
                    className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full ${
                      rec.status === 'final'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {rec.status}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {formatDateId(rec.meetingDate)} • {formatPeriodLabel(rec.periodMonth, rec.periodYear)}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Metadata & Options Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Meeting Info */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600" />
            Informasi & Pengaturan Dokumen Meeting
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Judul Meeting</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => updateDraft({ title: e.target.value })}
                placeholder="Contoh: Meeting Evaluasi Engineering - Desember 2026"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Tanggal Meeting</label>
              <input
                type="date"
                value={draft.meetingDate}
                onChange={(e) => updateDraft({ meetingDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Periode Data</label>
                <select
                  value={draft.periodMonth}
                  onChange={(e) => updateDraft({ periodMonth: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">Semua Bulan</option>
                  <option value="Q1">Kuartal Q1</option>
                  <option value="Q2">Kuartal Q2</option>
                  <option value="Q3">Kuartal Q3</option>
                  <option value="Q4">Kuartal Q4</option>
                  {FULL_MONTH_NAMES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Tahun</label>
                <select
                  value={draft.periodYear}
                  onChange={(e) => updateDraft({ periodYear: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Semua</option>
                  {YEAR_OPTIONS.map((yr) => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Pimpinan Meeting</label>
              <input
                type="text"
                value={draft.chairperson}
                onChange={(e) => updateDraft({ chairperson: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-slate-400" /> Lokasi
              </label>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => updateDraft({ location: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
                <Users className="w-3 h-3 text-slate-400" /> Peserta (pisahkan dengan koma untuk daftar hadir PDF)
              </label>
              <input
                type="text"
                value={draft.participants}
                onChange={(e) => updateDraft({ participants: e.target.value })}
                placeholder="Manager, Supervisor, Lead Engineer, ..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-600">Status:</span>
                <select
                  value={draft.status}
                  onChange={(e) => updateDraft({ status: e.target.value === 'final' ? 'final' : 'draft' })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                >
                  <option value="draft">Draft</option>
                  <option value="final">Final</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-600">PDF:</span>
                <select
                  value={draft.pdfOrientation}
                  onChange={(e) => updateDraft({ pdfOrientation: e.target.value === 'landscape' ? 'landscape' : 'portrait' })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.confidentialBadge}
                  onChange={(e) => updateDraft({ confidentialBadge: e.target.checked })}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                Badge Rahasia Manager
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.includeAttendanceSheet}
                  onChange={(e) => updateDraft({ includeAttendanceSheet: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Lampiran Daftar Hadir
              </label>
            </div>
          </div>
        </div>

        {/* Right: Modular Section Checkboxes */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-emerald-600" />
                Pilih Modul Ditampilkan ({checkedCount}/{MEETING_BRIEF_SECTION_DEFS.length})
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllSections(true)}
                  className="text-[11px] font-bold px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={setMinimalSections}
                  className="text-[11px] font-bold px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  Minimal
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
              {MEETING_BRIEF_SECTION_DEFS.map((def) => {
                const checked = draft.selectedSections[def.key];
                return (
                  <button
                    key={def.key}
                    type="button"
                    onClick={() => toggleSection(def.key)}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-all flex items-start gap-2.5 ${
                      checked
                        ? 'bg-indigo-50/70 border-indigo-300 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-tight">{def.label}</div>
                      <div className="text-[10px] text-slate-500 leading-snug mt-0.5">{def.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            {showAutoGenChoice ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <p className="text-xs font-bold text-amber-900">
                  Sudah ada isi draft saat ini. Pilih cara penarikan data:
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => runAutoGenerate('replace')}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                  >
                    Ganti Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => runAutoGenerate('append')}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    Tambahkan Saja
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAutoGenChoice(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-bold"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleClickAutoGenerate}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                Tarik Data & Rangkum Otomatis ({snapshot.periodLabel})
              </button>
            )}
            <p className="text-[10px] text-slate-500 text-center">
              Preview di bawah & hasil cetak PDF otomatis mengikuti modul yang dicentang.
            </p>
          </div>
        </div>
      </div>

      {/* Live Preview of Selected Modules */}
      <div className="space-y-4">
        {checkedCount === 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center text-sm text-amber-900 font-semibold">
            Belum ada modul yang dicentang. Centang minimal satu modul di atas untuk melihat ringkasan data & diagram.
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Monitoring SPK */}
          {draft.selectedSections.monitoring && (
            <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900">Monitoring Drawing SPK</h4>
                <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg">
                  {snapshot.periodLabel}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">Total SPK</div>
                  <div className="text-lg font-extrabold text-slate-900 tabular-nums">{snapshot.monitoring.totalProjects}</div>
                </div>
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold text-emerald-700">Selesai</div>
                  <div className="text-lg font-extrabold text-emerald-700 tabular-nums">{snapshot.monitoring.done}</div>
                </div>
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold text-rose-700">Overdue</div>
                  <div className="text-lg font-extrabold text-rose-700 tabular-nums">{snapshot.monitoring.overdueCount}</div>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold text-amber-700">Checklist &lt;100%</div>
                  <div className="text-lg font-extrabold text-amber-700 tabular-nums">{snapshot.monitoring.incompleteChecklistCount}</div>
                </div>
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                <span>In Progress: <strong>{snapshot.monitoring.inProgress}</strong></span>
                <span>Revisi: <strong>{snapshot.monitoring.revisi}</strong></span>
                <span>Pending Note: <strong>{snapshot.monitoring.openPendingItemsCount}</strong> item ({snapshot.monitoring.pendingNotesProjectCount} SPK)</span>
              </div>
              {snapshot.monitoring.topOverdue.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-2.5 py-1.5 text-left font-bold">SPK Overdue</th>
                        <th className="px-2.5 py-1.5 text-left font-bold">Project</th>
                        <th className="px-2.5 py-1.5 text-right font-bold">Telat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {snapshot.monitoring.topOverdue.map((r) => (
                        <tr key={r.spk}>
                          <td className="px-2.5 py-1.5 font-mono font-bold text-blue-700">
                            {onJumpToSpk ? (
                              <button type="button" onClick={() => onJumpToSpk(r.spk)} className="hover:underline flex items-center gap-1">
                                {r.spk} <ExternalLink className="w-3 h-3" />
                              </button>
                            ) : r.spk}
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-700 truncate max-w-[180px]">{r.projectName}</td>
                          <td className="px-2.5 py-1.5 text-right font-bold text-rose-700">{r.daysOverdue} hr</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Delay Diagram (Fishbone / Pareto) */}
          {draft.selectedSections.delayDiagram && (
            <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900">Analisa Keterlambatan & Diagram</h4>
                <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg">
                  {snapshot.delayDiagram.totalDelayed} Terlambat
                </span>
              </div>
              {snapshot.delayDiagram.paretoBreakdown.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Tidak ada data proyek terlambat pada periode ini.</p>
              ) : (
                <div className="space-y-2">
                  {snapshot.delayDiagram.paretoBreakdown.map((item) => (
                    <div key={item.category} className="space-y-0.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">{item.category}</span>
                        <span className="text-slate-600 tabular-nums">
                          {item.count} kasus ({item.pct}%)
                        </span>
                      </div>
                      <svg viewBox="0 0 100 4" className="w-full h-2.5 rounded-full overflow-hidden bg-slate-100">
                        <rect x="0" y="0" width={Math.max(3, item.pct)} height="4" rx="2" className="fill-amber-500" />
                      </svg>
                    </div>
                  ))}
                </div>
              )}
              {snapshot.delayDiagram.summaryConclusion && (
                <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100 text-xs text-amber-900">
                  <strong>Catatan RCA:</strong> {snapshot.delayDiagram.summaryConclusion}
                </div>
              )}
            </div>
          )}

          {/* Standart Part */}
          {draft.selectedSections.standartPart && (
            <div className="bg-white rounded-2xl border border-rose-200 shadow-sm p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900">Serah Terima Standart Part</h4>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">Total BAST</div>
                  <div className="text-lg font-extrabold text-slate-900 tabular-nums">{snapshot.standartPart.totalHandovers}</div>
                </div>
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold text-emerald-700">Selesai</div>
                  <div className="text-lg font-extrabold text-emerald-700 tabular-nums">{snapshot.standartPart.completedHandovers}</div>
                </div>
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold text-rose-700">Pending</div>
                  <div className="text-lg font-extrabold text-rose-700 tabular-nums">{snapshot.standartPart.pendingHandovers}</div>
                </div>
              </div>
              {snapshot.standartPart.pendingSamples.length > 0 && (
                <ul className="text-xs text-slate-700 space-y-1">
                  {snapshot.standartPart.pendingSamples.map((s, idx) => (
                    <li key={`${s.spk}_${idx}`} className="flex justify-between border-b border-slate-100 pb-1">
                      <span className="truncate pr-2"><strong>{s.spk}</strong> — {s.projectName}</span>
                      <span className="text-slate-500 shrink-0">{s.month}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* KPI CDR */}
          {draft.selectedSections.kpi && (
            <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900">Dashboard KPI CDR</h4>
                <div className="flex gap-1.5 text-[10px] font-bold">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800">{snapshot.kpi.achievedCount} OK</span>
                  <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-800">{snapshot.kpi.missedCount} Miss</span>
                </div>
              </div>
              <div className="overflow-x-auto max-h-[210px] overflow-y-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0">
                    <tr>
                      <th className="px-2 py-1.5 text-left font-bold">KPI</th>
                      <th className="px-2 py-1.5 text-center font-bold">Target</th>
                      <th className="px-2 py-1.5 text-center font-bold">Aktual</th>
                      <th className="px-2 py-1.5 text-center font-bold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot.kpi.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="px-2 py-1.5 text-slate-800 font-medium">{r.no}. {r.kpi}</td>
                        <td className="px-2 py-1.5 text-center text-slate-600 whitespace-nowrap">{r.target}</td>
                        <td className="px-2 py-1.5 text-center font-bold text-slate-900 whitespace-nowrap">{r.actualLabel}</td>
                        <td className="px-2 py-1.5 text-center">
                          {r.status === 'ok' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                          ) : r.status === 'miss' ? (
                            <AlertTriangle className="w-4 h-4 text-rose-600 mx-auto" />
                          ) : (
                            <span className="text-[10px] text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Cost & Error */}
          {draft.selectedSections.costAndError && (
            <div className="bg-white rounded-2xl border border-violet-200 shadow-sm p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900">Review Cost & Error Desain</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">Anggaran</div>
                  <div className="text-xs font-extrabold text-slate-900 mt-0.5">{formatRupiahShort(snapshot.costAndError.totalBudget)}</div>
                </div>
                <div className="p-2 rounded-xl bg-violet-50 border border-violet-200">
                  <div className="text-[10px] font-bold text-violet-700">Realisasi</div>
                  <div className="text-xs font-extrabold text-violet-800 mt-0.5">{formatRupiahShort(snapshot.costAndError.totalActualCost)}</div>
                </div>
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold text-rose-700">Error Desain</div>
                  <div className="text-base font-extrabold text-rose-700 tabular-nums">{snapshot.costAndError.totalErrors}</div>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold text-amber-700">Revisi FB</div>
                  <div className="text-base font-extrabold text-amber-700 tabular-nums">{snapshot.costAndError.revisionFeedbackCount}</div>
                </div>
              </div>
              {snapshot.costAndError.overBudgetProjects.length > 0 && (
                <div className="text-xs text-rose-800 bg-rose-50 border border-rose-100 rounded-xl p-2.5">
                  <strong>Over Budget:</strong>{' '}
                  {snapshot.costAndError.overBudgetProjects.map((o) => `${o.projectName} (+${formatRupiahShort(o.diff)})`).join(', ')}
                </div>
              )}
            </div>
          )}

          {/* DFMA */}
          {draft.selectedSections.dfma && (
            <div className="bg-white rounded-2xl border border-teal-200 shadow-sm p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900">DFMA & Guide Desain</h4>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">Assesmen</div>
                  <div className="text-lg font-extrabold text-slate-900 tabular-nums">{snapshot.dfma.totalAssessments}</div>
                </div>
                <div className="p-2 rounded-xl bg-teal-50 border border-teal-200">
                  <div className="text-[10px] font-bold text-teal-700">Rata-rata</div>
                  <div className="text-lg font-extrabold text-teal-700 tabular-nums">{snapshot.dfma.avgScore}%</div>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold text-amber-700">Skor &lt;80%</div>
                  <div className="text-lg font-extrabold text-amber-700 tabular-nums">{snapshot.dfma.lowScoreCount}</div>
                </div>
              </div>
              {snapshot.dfma.lowScoreItems.length > 0 && (
                <ul className="text-xs text-slate-700 space-y-1">
                  {snapshot.dfma.lowScoreItems.map((it) => (
                    <li key={it.code} className="flex justify-between border-b border-slate-100 pb-1">
                      <span className="truncate pr-2"><strong>{it.code}</strong> — {it.title}</span>
                      <span className="font-bold text-amber-700 shrink-0">{it.score}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* 4M+1E & Delegation */}
          {draft.selectedSections.analysis4m1e && (
            <div className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900">Analisa 4M+1E & Delegasi</h4>
                <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg">
                  {snapshot.analysis4m1e.openCases} Kasus Open
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500">Delegasi Open</div>
                  <div className="text-base font-extrabold text-slate-900">{snapshot.analysis4m1e.openDelegations}</div>
                </div>
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold text-rose-700">Overdue</div>
                  <div className="text-base font-extrabold text-rose-700">{snapshot.analysis4m1e.overdueDelegations}</div>
                </div>
                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] font-bold text-emerald-700">Selesai</div>
                  <div className="text-base font-extrabold text-emerald-700">{snapshot.analysis4m1e.closedDelegations}</div>
                </div>
              </div>
              {snapshot.analysis4m1e.factorBreakdown.length > 0 && (
                <div className="space-y-1.5">
                  {snapshot.analysis4m1e.factorBreakdown.map((f) => (
                    <div key={f.factor} className="space-y-0.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-slate-700">{f.factor}</span>
                        <span className="text-slate-600 tabular-nums">{f.count} ({f.pct}%)</span>
                      </div>
                      <svg viewBox="0 0 100 4" className="w-full h-2 rounded-full overflow-hidden bg-slate-100">
                        <rect x="0" y="0" width={Math.max(3, f.pct)} height="4" rx="2" className="fill-indigo-600" />
                      </svg>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Executive Analytics (FMEA / 8D / SPC) */}
          {draft.selectedSections.executiveAnalytics && (
            <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900">Analisa Eksekutif (FMEA / 8D / SPC)</h4>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
                  <div className="text-[10px] font-bold text-rose-700">RPN Tinggi</div>
                  <div className="text-lg font-extrabold text-rose-700">{snapshot.executiveAnalytics.highRiskFmea.length}</div>
                </div>
                <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-[10px] font-bold text-amber-700">8D Open</div>
                  <div className="text-lg font-extrabold text-amber-700">{snapshot.executiveAnalytics.openEightD.length}</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-600">Dataset SPC</div>
                  <div className="text-lg font-extrabold text-slate-900">{snapshot.executiveAnalytics.spcDatasetsCount}</div>
                </div>
              </div>
              {snapshot.executiveAnalytics.highRiskFmea.length > 0 && (
                <ul className="text-xs text-slate-700 space-y-1">
                  {snapshot.executiveAnalytics.highRiskFmea.map((f) => (
                    <li key={f.code} className="flex justify-between border-b border-slate-100 pb-1">
                      <span className="truncate pr-2"><strong>{f.code}</strong>: {f.failureMode}</span>
                      <span className="font-bold text-rose-700 shrink-0">RPN {f.rpn}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Staff Workload (optional full-width when selected) */}
          {draft.selectedSections.staffWorkload && (
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-300 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900">Beban Kerja & Fokus Harian Staff</h4>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  Opsional Internal Manager
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold">Nama Staff</th>
                      <th className="px-3 py-2 text-left font-bold">Role</th>
                      <th className="px-3 py-2 text-center font-bold">SPK Aktif</th>
                      <th className="px-3 py-2 text-center font-bold">Delegasi Open</th>
                      <th className="px-3 py-2 text-left font-bold">Fokus Hari Ini</th>
                      <th className="px-3 py-2 text-left font-bold">Kendala</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot.staffWorkload.rows.map((r) => (
                      <tr key={r.name}>
                        <td className="px-3 py-1.5 font-bold text-slate-800">{r.name}</td>
                        <td className="px-3 py-1.5 text-slate-600">{r.role}</td>
                        <td className="px-3 py-1.5 text-center font-bold tabular-nums">{r.activeSpk}</td>
                        <td className="px-3 py-1.5 text-center font-bold tabular-nums">{r.openDelegations}</td>
                        <td className="px-3 py-1.5 text-slate-700">{r.focusToday}</td>
                        <td className="px-3 py-1.5">
                          {r.hasBlocker ? (
                            <span className="text-rose-700 font-semibold">{r.blockerNote || 'Ada kendala'}</span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Editable Executive Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">Ringkasan Eksekutif (Bisa Diedit)</h3>
          <button
            type="button"
            onClick={() =>
              updateDraft({
                executiveSummary: generateExecutiveSummaryNarrative(snapshot, draft.selectedSections)
              })
            }
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Perbarui Narasi Otomatis
          </button>
        </div>
        <textarea
          rows={3}
          value={draft.executiveSummary}
          onChange={(e) => updateDraft({ executiveSummary: e.target.value })}
          placeholder="Ringkasan kondisi umum departemen untuk bahan pembuka meeting..."
          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {/* Editable Problems & Diagram Insights */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            Daftar Problem & Hasil Analisa Diagram ({draft.problems.length})
          </h3>
          <button
            type="button"
            onClick={handleAddProblem}
            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Problem
          </button>
        </div>

        {draft.problems.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
            Belum ada daftar problem. Klik <strong>Tarik Data & Rangkum Otomatis</strong> atau <strong>Tambah Problem</strong>.
          </div>
        ) : (
          <div className="space-y-3">
            {draft.problems.map((p, idx) => (
              <div key={p.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-700">#{idx + 1}</span>
                    <select
                      value={p.source}
                      onChange={(e) => handleUpdateProblem(p.id, { source: e.target.value as MeetingBriefSectionKey | 'lainnya' })}
                      className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      {MEETING_BRIEF_SECTION_DEFS.map((d) => (
                        <option key={d.key} value={d.key}>{d.shortLabel}</option>
                      ))}
                      <option value="lainnya">Lainnya / Manual</option>
                    </select>
                    <select
                      value={p.priority}
                      onChange={(e) => handleUpdateProblem(p.id, { priority: e.target.value as MeetingBriefPriority })}
                      className={`px-2 py-1 rounded-lg border text-xs font-bold ${PRIORITY_BADGE_MAP[p.priority]}`}
                    >
                      <option value="Kritis">Kritis</option>
                      <option value="Tinggi">Tinggi</option>
                      <option value="Sedang">Sedang</option>
                      <option value="Rendah">Rendah</option>
                    </select>
                    <input
                      type="text"
                      value={p.relatedSpk || ''}
                      onChange={(e) => handleUpdateProblem(p.id, { relatedSpk: e.target.value })}
                      placeholder="No. SPK (opsional)"
                      className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono w-32"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={p.status}
                      onChange={(e) => handleUpdateProblem(p.id, { status: e.target.value as MeetingBriefProblemItem['status'] })}
                      className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">Proses</option>
                      <option value="closed">Selesai</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteProblem(p.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100"
                      title="Hapus Problem"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Uraian Problem</label>
                    <textarea
                      rows={2}
                      value={p.problem}
                      onChange={(e) => handleUpdateProblem(p.id, { problem: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Akar Masalah / Kondisi</label>
                    <textarea
                      rows={2}
                      value={p.rootCause}
                      onChange={(e) => handleUpdateProblem(p.id, { rootCause: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Insight Diagram / Data</label>
                    <textarea
                      rows={2}
                      value={p.diagramInsight || ''}
                      onChange={(e) => handleUpdateProblem(p.id, { diagramInsight: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Editable Action Plan */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">Action Plan & Tindak Lanjut ({draft.actionItems.length})</h3>
          <button
            type="button"
            onClick={handleAddAction}
            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Action Item
          </button>
        </div>

        {draft.actionItems.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl">
            Belum ada action item. Tambahkan manual atau tarik otomatis dari daftar problem.
          </div>
        ) : (
          <div className="space-y-2.5">
            {draft.actionItems.map((a, idx) => (
              <div key={a.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
                  <div className="lg:col-span-5">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">#{idx + 1} Tindakan</label>
                    <input
                      type="text"
                      value={a.action}
                      onChange={(e) => handleUpdateAction(a.id, { action: e.target.value })}
                      placeholder="Uraian tindakan tindak lanjut..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">PIC</label>
                    <input
                      type="text"
                      value={a.pic}
                      onChange={(e) => handleUpdateAction(a.id, { pic: e.target.value })}
                      placeholder="Nama PIC"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Target Selesai</label>
                    <input
                      type="date"
                      value={a.dueDate}
                      onChange={(e) => handleUpdateAction(a.id, { dueDate: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="lg:col-span-1">
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Prioritas</label>
                    <select
                      value={a.priority}
                      onChange={(e) => handleUpdateAction(a.id, { priority: e.target.value as MeetingBriefPriority })}
                      className="w-full px-1.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      <option value="Kritis">Kritis</option>
                      <option value="Tinggi">Tinggi</option>
                      <option value="Sedang">Sedang</option>
                      <option value="Rendah">Rendah</option>
                    </select>
                  </div>
                  <div className="lg:col-span-2 flex items-end justify-end gap-1.5 pt-3 lg:pt-4">
                    <select
                      value={a.status}
                      onChange={(e) => handleUpdateAction(a.id, { status: e.target.value as MeetingBriefActionItem['status'] })}
                      className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">Proses</option>
                      <option value="done">Selesai</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleDeleteAction(a.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100"
                      title="Hapus Action Item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                  <input
                    type="text"
                    value={a.relatedSpk || ''}
                    onChange={(e) => handleUpdateAction(a.id, { relatedSpk: e.target.value })}
                    placeholder="No. SPK terkait (opsional)"
                    className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-mono w-44"
                  />
                  {onDelegateAction && (
                    <button
                      type="button"
                      onClick={() => handleSendToDelegation(a)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      Delegasi 4M+1E
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Editable Meeting Decision */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-2">
        <h3 className="text-sm font-extrabold text-slate-900">Keputusan & Catatan Akhir Meeting</h3>
        <textarea
          rows={3}
          value={draft.meetingDecision}
          onChange={(e) => updateDraft({ meetingDecision: e.target.value })}
          placeholder="Catat keputusan final meeting, kesepakatan jadwal, atau arahan Manager..."
          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>
    </div>
  );
};
