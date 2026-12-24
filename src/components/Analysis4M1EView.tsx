import React, { useMemo, useState } from 'react';
import {
  Analysis4M1ECase,
  Analysis4M1EWorkspace,
  DelayRcaActionStatus,
  DfmaAssessment,
  EngineeringProject,
  FourM1ECategory,
  FourM1EDelegationTask,
  FourM1EDomain,
  FourM1ESeverity,
  KPIItem,
  ReviewErrorItem,
  SerahTerimaStandartPartItem,
  UserRole
} from '../types/engineering';
import {
  FOUR_M_ONE_E_BRANCHES,
  FOUR_M_ONE_E_MAP,
  autoAnalyze4M1EText,
  build4M1EParetoSummary,
  buildAuto4M1EConclusion,
  createEmptyBranchesRecord,
  scanOperationalDataTo4M1ECases
} from '../utils/analysis4m1e';
import { Fishbone4M1EDiagram } from './Fishbone4M1EDiagram';
import { useI18n } from '../utils/i18n';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AlertTriangle,
  BarChart2,
  CheckCircle2,
  FileDown,
  FileText,
  Lock,
  PenSquare,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';

interface Analysis4M1EViewProps {
  userRole: UserRole;
  actorLabel: string;
  projects: EngineeringProject[];
  standartPartList: SerahTerimaStandartPartItem[];
  reviewErrorList: ReviewErrorItem[];
  kpiItems: KPIItem[];
  dfmaAssessments?: DfmaAssessment[];
  delegationTasks?: FourM1EDelegationTask[];
  workspace: Analysis4M1EWorkspace;
  onSaveWorkspace: (next: Analysis4M1EWorkspace, activityMessage?: string) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onDelegateFromCase?: (item: Analysis4M1ECase) => void;
}

const STATUS_LABELS: Record<DelayRcaActionStatus, string> = {
  open: 'Open',
  in_progress: 'Proses',
  closed: 'Selesai'
};

const DOMAINS: FourM1EDomain[] = [
  'Proses Kerja',
  'Produksi',
  'K3 / Keselamatan',
  'Kualitas Engineering'
];

const SEVERITIES: FourM1ESeverity[] = ['Rendah', 'Sedang', 'Tinggi', 'Kritis'];

export const Analysis4M1EView: React.FC<Analysis4M1EViewProps> = ({
  userRole,
  actorLabel,
  projects,
  standartPartList,
  reviewErrorList,
  kpiItems,
  dfmaAssessments = [],
  delegationTasks = [],
  workspace,
  onSaveWorkspace,
  showToast,
  onDelegateFromCase
}) => {
  const { lang, tr, formatStatus } = useI18n();

  const [selectedBranch, setSelectedBranch] = useState<FourM1ECategory | 'ALL'>('ALL');
  const [domainFilter, setDomainFilter] = useState<FourM1EDomain | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<DelayRcaActionStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Editable Problem Head & Executive Conclusion
  const [isEditingHead, setIsEditingHead] = useState(false);
  const [headDraft, setHeadDraft] = useState(workspace.problemHeadLabel);
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(workspace.executiveConclusion);
  const [decisionDraft, setDecisionDraft] = useState(workspace.meetingDecision);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);

  // Create / Edit Case Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCaseId, setEditingCaseId] = useState<string | null>(null);
  const [caseDraft, setCaseDraft] = useState<Analysis4M1ECase | null>(null);

  const cases = workspace.cases || [];

  const paretoBuckets = useMemo(() => build4M1EParetoSummary(cases), [cases]);
  const autoConclusion = useMemo(
    () => buildAuto4M1EConclusion(cases, paretoBuckets),
    [cases, paretoBuckets]
  );

  const effectiveConclusion =
    workspace.executiveConclusion?.trim() || autoConclusion;

  const metrics = useMemo(() => {
    const total = cases.length;
    const k3Count = cases.filter((c) => c.domain === 'K3 / Keselamatan').length;
    const highRiskActive = cases.filter(
      (c) => (c.severity === 'Tinggi' || c.severity === 'Kritis') && c.status !== 'closed'
    ).length;
    const closedCount = cases.filter((c) => c.status === 'closed').length;
    const openOrProgressCount = total - closedCount;
    return { total, k3Count, highRiskActive, closedCount, openOrProgressCount };
  }, [cases]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cases.filter((c) => {
      if (
        selectedBranch !== 'ALL' &&
        c.primaryFactor !== selectedBranch &&
        !(c.secondaryFactors || []).includes(selectedBranch) &&
        (c.causesByBranch?.[selectedBranch]?.length || 0) === 0
      ) {
        return false;
      }
      if (domainFilter !== 'ALL' && c.domain !== domainFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (q) {
        const hay = [
          c.code,
          c.title,
          c.domain,
          c.location,
          c.pic,
          c.relatedSpk || '',
          c.description,
          c.rootCause,
          c.correctiveAction
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, selectedBranch, domainFilter, statusFilter, searchQuery]);

  const openCreateModal = () => {
    const nextNum = cases.length + 1;
    const today = new Date().toISOString().slice(0, 10);
    setEditingCaseId(null);
    setCaseDraft({
      id: `4m1e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: `4M1E-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
      title: '',
      domain: 'Proses Kerja',
      location: 'Plant CDR & BTG',
      incidentDate: today,
      relatedSpk: '',
      pic: '',
      severity: 'Sedang',
      status: 'open',
      description: '',
      primaryFactor: 'Method',
      secondaryFactors: [],
      causesByBranch: createEmptyBranchesRecord(),
      why1: '',
      why2: '',
      why3: '',
      why4: '',
      why5: '',
      rootCause: '',
      correctiveAction: '',
      preventiveAction: '',
      dueDate: '',
      conclusion: '',
      isAutoGenerated: false
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: Analysis4M1ECase) => {
    setEditingCaseId(item.id);
    setCaseDraft({
      ...item,
      secondaryFactors: [...(item.secondaryFactors || [])],
      causesByBranch: {
        Man: [...(item.causesByBranch?.Man || [])],
        Machine: [...(item.causesByBranch?.Machine || [])],
        Material: [...(item.causesByBranch?.Material || [])],
        Method: [...(item.causesByBranch?.Method || [])],
        Environment: [...(item.causesByBranch?.Environment || [])]
      }
    });
    setIsModalOpen(true);
  };

  const handleRunAutoScan = () => {
    const res = scanOperationalDataTo4M1ECases({
      projects,
      standartPartList,
      reviewErrorList,
      kpiItems,
      dfmaAssessments,
      delegationTasks,
      existingCases: cases,
      actorLabel
    });

    onSaveWorkspace(
      {
        ...workspace,
        cases: res.mergedCases
      },
      `Analisa otomatis 4M+1E (${res.addedCount} temuan baru, ${res.updatedAutoCount} diperbarui)`
    );

    if (res.addedCount > 0 || res.updatedAutoCount > 0) {
      showToast(
        `Analisa otomatis selesai: ${res.addedCount} kasus baru ditambahkan & ${res.updatedAutoCount} diperbarui.`
      );
    } else {
      showToast('Data 4M + 1E sudah sinkron dengan kondisi operasional terbaru.', 'info');
    }
  };

  const handleGenerateAISynthesis = async () => {
    setIsGeneratingAI(true);
    try {
      const response = await fetch('/api/ai-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contextType: 'monitoring',
          period: `Analisa 4M + 1E (${new Date().toLocaleDateString('id-ID')})`,
          role: 'Manager',
          lang,
          dataSummary: {
            fokusAnalisa: '4M + 1E (Man, Machine, Material, Method, Environment / K3)',
            totalKasus4M1E: metrics.total,
            kasusK3Keselamatan: metrics.k3Count,
            risikoTinggiKritisAktif: metrics.highRiskActive,
            distribusiPareto4M1E: paretoBuckets.map((b) => ({
              pilar: b.label,
              kasusUtama: b.primaryCount,
              faktorPendukung: b.contributingCount,
              persen: `${b.percent}%`
            })),
            daftarTemuanAktif: cases.slice(0, 8).map((c) => ({
              kode: c.code,
              judul: c.title,
              area: c.domain,
              pilarUtama: c.primaryFactor,
              risiko: c.severity,
              status: STATUS_LABELS[c.status],
              rootCause: c.rootCause
            }))
          }
        })
      });

      const raw = await response.text();
      const parsed = raw ? JSON.parse(raw) : {};
      if (!response.ok) {
        throw new Error(parsed?.error || `Server error (${response.status})`);
      }

      const formattedConclusion = [
        parsed.executiveSummary || autoConclusion,
        Array.isArray(parsed.keyFindings) && parsed.keyFindings.length > 0
          ? `\nTemuan Kunci:\n${parsed.keyFindings.map((f: string, idx: number) => `${idx + 1}. ${f}`).join('\n')}`
          : '',
        Array.isArray(parsed.strategicRecommendations) && parsed.strategicRecommendations.length > 0
          ? `\nRekomendasi Manajerial:\n${parsed.strategicRecommendations.map((r: string, idx: number) => `${idx + 1}. ${r}`).join('\n')}`
          : ''
      ]
        .filter(Boolean)
        .join('\n');

      const formattedDecision = [
        parsed.riskAssessment ? `Evaluasi Risiko: ${parsed.riskAssessment}` : '',
        Array.isArray(parsed.actionPlan) && parsed.actionPlan.length > 0
          ? `Fokus 7-14 Hari: ${parsed.actionPlan.join(' | ')}`
          : ''
      ]
        .filter(Boolean)
        .join('\n');

      onSaveWorkspace(
        {
          ...workspace,
          executiveConclusion: formattedConclusion,
          meetingDecision: formattedDecision || workspace.meetingDecision
        },
        'Perbarui kesimpulan cerdas AI 4M + 1E'
      );
      setSummaryDraft(formattedConclusion);
      setDecisionDraft(formattedDecision || workspace.meetingDecision);
      showToast(
        tr(
          'Ringkasan & rekomendasi 4M + 1E berhasil dianalisa otomatis.',
          '4M + 1E summary & recommendations analyzed automatically.',
          '4M + 1Eの総括と提言を自動分析しました。'
        )
      );
    } catch (err: any) {
      showToast(
        err?.message ||
          tr(
            'Gagal menjalankan analisa AI 4M + 1E.',
            'Failed to run AI 4M + 1E analysis.',
            '4M + 1E AI分析の実行に失敗しました。'
          ),
        'error'
      );
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleAutoAnalyzeDraftInModal = () => {
    if (!caseDraft) return;
    if (!caseDraft.title.trim() && !caseDraft.description.trim()) {
      showToast('Isi Judul Masalah atau Kronologi terlebih dahulu agar sistem bisa menganalisa otomatis.', 'error');
      return;
    }
    const auto = autoAnalyze4M1EText({
      title: caseDraft.title,
      domain: caseDraft.domain,
      description: caseDraft.description,
      location: caseDraft.location,
      pic: caseDraft.pic,
      relatedSpk: caseDraft.relatedSpk
    });
    setCaseDraft({
      ...caseDraft,
      primaryFactor: auto.primaryFactor,
      secondaryFactors: auto.secondaryFactors,
      causesByBranch: auto.causesByBranch,
      severity: auto.severity,
      why1: auto.why1,
      why2: auto.why2,
      why3: auto.why3,
      why4: auto.why4,
      why5: auto.why5,
      rootCause: auto.rootCause,
      correctiveAction: auto.correctiveAction,
      preventiveAction: auto.preventiveAction,
      conclusion: auto.conclusion
    });
    showToast('Draft 4M + 1E, 5-Why, Root Cause & CAPA berhasil diisi otomatis. Silakan edit bila perlu.');
  };

  const handleSaveCaseModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseDraft || !caseDraft.title.trim()) {
      showToast('Judul masalah wajib diisi.', 'error');
      return;
    }
    const nowStr = new Date().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const cleanedCase: Analysis4M1ECase = {
      ...caseDraft,
      title: caseDraft.title.trim(),
      location: caseDraft.location.trim() || 'Plant CDR & BTG',
      pic: caseDraft.pic.trim() || 'PIC Terkait',
      relatedSpk: caseDraft.relatedSpk?.trim() || undefined,
      updatedBy: actorLabel,
      updatedAt: nowStr,
      createdBy: caseDraft.createdBy || actorLabel,
      createdAt: caseDraft.createdAt || nowStr
    };

    const exists = editingCaseId && cases.some((c) => c.id === editingCaseId);
    const nextCases = exists
      ? cases.map((c) => (c.id === editingCaseId ? cleanedCase : c))
      : [cleanedCase, ...cases];

    onSaveWorkspace(
      {
        ...workspace,
        cases: nextCases
      },
      exists
        ? `Edit kasus 4M+1E ${cleanedCase.code}`
        : `Buat kasus baru 4M+1E ${cleanedCase.code}`
    );
    setIsModalOpen(false);
    setCaseDraft(null);
    setEditingCaseId(null);
    showToast(
      exists
        ? `Analisa ${cleanedCase.code} berhasil diperbarui.`
        : `Analisa baru ${cleanedCase.code} berhasil dibuat.`
    );
  };

  const handleDeleteCase = (item: Analysis4M1ECase) => {
    const nextCases = cases.filter((c) => c.id !== item.id);
    onSaveWorkspace(
      {
        ...workspace,
        cases: nextCases
      },
      `Hapus kasus 4M+1E ${item.code}`
    );
    showToast(`Kasus ${item.code} dihapus.`);
  };

  const handleInlineCaseUpdate = (
    caseId: string,
    patch: Partial<Analysis4M1ECase>
  ) => {
    const nowStr = new Date().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const nextCases = cases.map((c) =>
      c.id === caseId
        ? { ...c, ...patch, updatedBy: actorLabel, updatedAt: nowStr }
        : c
    );
    onSaveWorkspace({ ...workspace, cases: nextCases });
  };

  const handleSaveHeadLabel = () => {
    onSaveWorkspace(
      {
        ...workspace,
        problemHeadLabel: headDraft.trim() || 'Masalah Proses Kerja, Produksi & K3'
      },
      'Ubah judul masalah kepala Fishbone 4M+1E'
    );
    setIsEditingHead(false);
  };

  const handleSaveSummary = () => {
    onSaveWorkspace(
      {
        ...workspace,
        executiveConclusion: summaryDraft.trim(),
        meetingDecision: decisionDraft.trim()
      },
      'Simpan kesimpulan & keputusan rapat 4M+1E'
    );
    setIsEditingSummary(false);
    showToast('Kesimpulan & keputusan Analisa 4M + 1E disimpan.');
  };

  const handleResetSummary = () => {
    onSaveWorkspace(
      {
        ...workspace,
        executiveConclusion: ''
      },
      'Reset kesimpulan 4M+1E ke otomatis'
    );
    setSummaryDraft(autoConclusion);
    setIsEditingSummary(false);
  };

  const handleExportPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('LAPORAN ANALISA AKAR MASALAH 4M + 1E (PROSES KERJA, PRODUKSI & K3)', 14, 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(
        `Masalah Utama: ${workspace.problemHeadLabel} | Total Kasus: ${metrics.total} | K3/Safety: ${metrics.k3Count} | Risiko Tinggi/Kritis Aktif: ${metrics.highRiskActive} | Dicetak oleh: ${actorLabel} (${new Date().toLocaleDateString('id-ID')})`,
        14,
        19
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Kesimpulan Eksekutif & Keputusan Manager:', 14, 25);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const wrappedSummary = doc.splitTextToSize(effectiveConclusion, 268);
      doc.text(wrappedSummary.slice(0, 5), 14, 30);

      let nextY = 30 + Math.min(wrappedSummary.length, 5) * 3.8 + 3;
      if (workspace.meetingDecision?.trim()) {
        doc.setFont('helvetica', 'bold');
        doc.text('Arahan / Keputusan:', 14, nextY);
        doc.setFont('helvetica', 'normal');
        const decWrapped = doc.splitTextToSize(workspace.meetingDecision.trim(), 240);
        doc.text(decWrapped.slice(0, 3), 46, nextY);
        nextY += Math.min(decWrapped.length, 3) * 3.8 + 4;
      }

      autoTable(doc, {
        startY: nextY,
        head: [['Pilar 4M + 1E', 'Kasus Utama', 'Faktor Pendukung', 'Total Terkait', 'Porsi (%)', 'Kumulatif (%)']],
        body: paretoBuckets.map((b) => [
          b.label,
          b.primaryCount,
          b.contributingCount,
          b.totalHits,
          `${b.percent}%`,
          `${b.cumulativePercent}%`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
        bodyStyles: { fontSize: 7.5 },
        margin: { left: 14, right: 14 }
      });

      const afterParetoY = ((doc as any).lastAutoTable?.finalY || 75) + 6;
      autoTable(doc, {
        startY: afterParetoY,
        head: [['Kode', 'Judul & Lokasi', 'Area', 'Pilar Utama', 'Risiko', 'Root Cause & 5-Why', 'Tindakan CAPA', 'PIC / Target', 'Status']],
        body: filteredCases.map((c) => [
          c.code,
          `${c.title}\n(${c.location}${c.relatedSpk ? ` · ${c.relatedSpk}` : ''})`,
          c.domain,
          FOUR_M_ONE_E_MAP[c.primaryFactor]?.shortTitle || c.primaryFactor,
          c.severity,
          c.rootCause || c.why1 || '-',
          [c.correctiveAction, c.preventiveAction].filter(Boolean).join(' | ') || '-',
          `${c.pic}\n${c.dueDate || '-'}`,
          STATUS_LABELS[c.status]
        ]),
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7.5 },
        bodyStyles: { fontSize: 7 },
        margin: { left: 14, right: 14 }
      });

      doc.save(`Analisa_4M1E_Manager_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('Failed to export 4M+1E PDF:', err);
      showToast('Gagal mengekspor PDF Analisa 4M + 1E.', 'error');
    }
  };

  if (userRole !== 'Manager') {
    return null;
  }

  const domainLabel = (d: FourM1EDomain) => {
    if (d === 'Proses Kerja') return tr('Proses Kerja', 'Work Process', '作業工程');
    if (d === 'Produksi') return tr('Produksi', 'Production', '製造');
    if (d === 'K3 / Keselamatan') return tr('K3 / Keselamatan', 'HSE / Safety', '安全衛生 (K3)');
    return tr('Kualitas Engineering', 'Engineering Quality', '技術品質');
  };

  const severityLabel = (s: FourM1ESeverity) => {
    if (s === 'Kritis') return tr('Kritis', 'Critical', '重大');
    if (s === 'Tinggi') return tr('Tinggi', 'High', '高');
    if (s === 'Sedang') return tr('Sedang', 'Medium', '中');
    return tr('Rendah', 'Low', '低');
  };

  const branchTitle = (k: FourM1ECategory) => {
    if (k === 'Man') return tr('Man (SDM)', 'Man (Staff)', 'Man（人）');
    if (k === 'Machine') return tr('Machine (Mesin/CAD)', 'Machine (Equip/CAD)', 'Machine（設備）');
    if (k === 'Material') return tr('Material (Bahan/Part)', 'Material (Part/Data)', 'Material（材料）');
    if (k === 'Method') return tr('Method (Metode/SOP)', 'Method (SOP/Flow)', 'Method（方法）');
    return tr('Environment (Lingkungan)', 'Environment (5S/HSE)', 'Environment（環境）');
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Manager-Only Control Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-slate-900 text-amber-300 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                {tr(
                  'Analisa 4M + 1E (Man, Machine, Material, Method & Environment)',
                  '4M + 1E Analysis (Man, Machine, Material, Method & Environment)',
                  '4M + 1E 要因分析（人・設備・材料・方法・環境）'
                )}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[10px] font-bold">
                <Lock className="w-3 h-3" />
                <span>{tr('Khusus Manager', 'Manager Only', 'マネージャー専用')}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                'Analisa akar masalah proses kerja, produksi, kualitas drawing, dan keselamatan kerja (K3 / 5R) — otomatis dari data operasional maupun input manual.',
                'Root cause analysis for work processes, production, drawing quality, and occupational safety (HSE / 5S) — auto-scanned from operations or entered manually.',
                '作業工程・製造・図面品質・労働安全衛生（K3 / 5S）の根本原因分析。運用データからの自動抽出および手動登録が可能です。'
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleRunAutoScan}
            className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            <RotateCw className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="truncate">{tr('Analisa Otomatis Data', 'Auto-Scan Data', 'データ自動分析')}</span>
          </button>

          <button
            type="button"
            disabled={isGeneratingAI}
            onClick={handleGenerateAISynthesis}
            className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-900 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            <Sparkles className={`w-3.5 h-3.5 text-amber-600 shrink-0 ${isGeneratingAI ? 'animate-spin' : ''}`} />
            <span className="truncate">
              {isGeneratingAI
                ? tr('Menganalisa...', 'Analyzing...', '分析中...')
                : tr('Analisa Cerdas AI', 'AI Smart Analysis', 'AI 高度分析')}
            </span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">{tr('Buat Analisa Baru', 'Create Analysis', '新規分析作成')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={cases.length === 0}
            className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span className="truncate">{tr('Cetak PDF 4M+1E', 'Print 4M+1E PDF', '4M+1E PDF出力')}</span>
          </button>
        </div>
      </div>

      {/* 4-Metric Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {tr('Total Kasus 4M + 1E', 'Total 4M + 1E Cases', '4M + 1E 総案件数')}
          </p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {metrics.total}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            <span className="text-amber-700 font-semibold">
              {metrics.openOrProgressCount} {tr('Aktif/Proses', 'Active', '対応中')}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="text-emerald-700 font-semibold">
              {metrics.closedCount} {tr('Selesai', 'Closed', '完了')}
            </span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {tr('Fokus K3 & Keselamatan', 'HSE & Safety Focus', '安全衛生 (K3) 案件')}
          </p>
          <p className="text-2xl font-extrabold text-teal-700 mt-1 tabular-nums">
            {metrics.k3Count}
          </p>
          <p className="text-[11px] text-slate-600 mt-1">
            {tr('Temuan area kerja, 5R & keselamatan', 'Workspace, 5S & safety findings', '職場環境・5S・安全検知')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {tr('Risiko Tinggi / Kritis Aktif', 'Active High / Critical Risk', '高・重大リスク稼働中')}
          </p>
          <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
            {metrics.highRiskActive}
          </p>
          <p className="text-[11px] text-slate-600 mt-1">
            {tr('Butuh prioritas penanganan segera', 'Requires immediate priority action', '最優先対応が必要')}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            {tr('Pilar Dominan (Pareto #1)', 'Dominant Pillar (Pareto #1)', '最多要因（パレート1位）')}
          </p>
          <p className="text-sm sm:text-base font-extrabold text-slate-900 mt-1.5 truncate">
            {metrics.total > 0 && paretoBuckets[0] ? branchTitle(paretoBuckets[0].key) : '-'}
          </p>
          <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
            {metrics.total > 0
              ? `${paretoBuckets[0]?.primaryCount || 0} ${tr('kasus utama', 'primary cases', '件の主因')} (${paretoBuckets[0]?.percent || 0}%)`
              : tr('Klik Analisa Otomatis atau Buat Baru', 'Click Auto-Scan or Create New', '自動分析または新規作成をクリック')}
          </p>
        </div>
      </div>

      {/* Interactive Fishbone 4M + 1E Diagram */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {tr(
                'Diagram Fishbone 4M + 1E (Man, Machine, Material, Method & Environment)',
                '4M + 1E Fishbone Diagram (Man, Machine, Material, Method & Environment)',
                '4M + 1E 特性要因図（人・設備・材料・方法・環境）'
              )}
            </h3>
            <p className="text-xs text-slate-500">
              {tr(
                'Klik pilar untuk memfilter kasus di bawah, atau klik langsung sub-temuan untuk mengedit detail analisa & 5-Why.',
                'Click any pillar to filter cases below, or click a sub-finding directly to edit its analysis & 5-Why.',
                '要因をクリックして下の案件を絞り込むか、各項目をクリックして詳細分析と5-Whyを編集できます。'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setHeadDraft(workspace.problemHeadLabel);
                setIsEditingHead((v) => !v);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>
                {isEditingHead
                  ? tr('Tutup Editor Judul', 'Close Title Editor', 'タイトル編集を閉じる')
                  : tr('Edit Judul Masalah', 'Edit Problem Title', '課題タイトルを編集')}
              </span>
            </button>
            {selectedBranch !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedBranch('ALL')}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
              >
                {tr('Tampilkan Semua Pilar', 'Show All Pillars', 'すべての要因を表示')}
              </button>
            )}
          </div>
        </div>

        {isEditingHead && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
            <span className="font-bold text-slate-700 shrink-0">
              {tr('Judul Masalah Utama (Kepala Ikan 4M + 1E):', 'Main Problem Title (Fishbone Head):', '主要課題タイトル（フィッシュボーン頭）:')}
            </span>
            <input
              type="text"
              value={headDraft}
              onChange={(e) => setHeadDraft(e.target.value)}
              placeholder={tr('Masalah Proses Kerja, Produksi & K3', 'Work Process, Production & HSE Issues', '作業工程・製造・安全衛生の課題')}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <button
              type="button"
              onClick={handleSaveHeadLabel}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1 self-end sm:self-auto"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{tr('Simpan', 'Save', '保存')}</span>
            </button>
          </div>
        )}

        <Fishbone4M1EDiagram
          cases={cases}
          selectedBranch={selectedBranch}
          onSelectBranch={setSelectedBranch}
          onEditCase={openEditModal}
          problemHeadLabel={workspace.problemHeadLabel}
        />
      </div>

      {/* Pareto 4M+1E Distribution + Editable Executive Conclusion */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <BarChart2 className="w-4 h-4 text-slate-700" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {tr('Peringkat Pilar 4M + 1E', '4M + 1E Pillar Ranking', '4M + 1E 要因別ランキング')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr('Klik baris untuk memfilter kasus berdasarkan pilar.', 'Click a row to filter cases by pillar.', '行をクリックすると該当要因の案件を絞り込みます。')}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {paretoBuckets.map((b) => {
              const isSelected = selectedBranch === b.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setSelectedBranch(isSelected ? 'ALL' : b.key)}
                  className={`w-full text-left p-2.5 rounded-xl border transition ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold mb-1.5">
                    <span className="truncate">{branchTitle(b.key)}</span>
                    <span className="tabular-nums shrink-0">
                      {b.primaryCount} {tr('utama', 'primary', '主因')} ({b.percent}%)
                    </span>
                  </div>
                  <div className={`w-full h-2 rounded-full overflow-hidden ${isSelected ? 'bg-white/20' : 'bg-slate-200'}`}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(b.percent, b.totalHits > 0 ? 6 : 0)}%`,
                        backgroundColor: b.barColor
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-start gap-2">
              <FileText className="w-4 h-4 text-slate-800 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {tr('Kesimpulan Analisa 4M + 1E & Keputusan Manager', '4M + 1E Analysis Conclusion & Manager Decision', '4M + 1E 分析総括・マネージャー決定')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Ringkasan manajerial proses kerja, produksi & K3 (dapat diedit langsung atau diisi lewat Analisa Cerdas AI).',
                    'Managerial summary for work processes, production & HSE (directly editable or populated via AI Smart Analysis).',
                    '作業工程・製造・安全衛生の経営サマリー（直接編集またはAI高度分析で自動入力可能）。'
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {workspace.executiveConclusion?.trim() && (
                <button
                  type="button"
                  onClick={handleResetSummary}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{tr('Reset', 'Reset', 'リセット')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSummaryDraft(effectiveConclusion);
                  setDecisionDraft(workspace.meetingDecision || '');
                  setIsEditingSummary((v) => !v);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <PenSquare className="w-3.5 h-3.5" />
                <span>
                  {isEditingSummary
                    ? tr('Tutup', 'Close', '閉じる')
                    : tr('Edit Kesimpulan', 'Edit Conclusion', '総括を編集')}
                </span>
              </button>
            </div>
          </div>

          {isEditingSummary ? (
            <div className="space-y-3 text-xs flex-1">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tr('Kesimpulan & Rekomendasi Manajerial 4M + 1E', '4M + 1E Managerial Conclusion & Recommendations', '4M + 1E 経営総括・改善提言')}
                </label>
                <textarea
                  rows={5}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tr('Keputusan Rapat / Instruksi Resmi Manager', 'Meeting Decision / Official Manager Instruction', '会議決定・マネージャー公式指示')}
                </label>
                <textarea
                  rows={2}
                  value={decisionDraft}
                  onChange={(e) => setDecisionDraft(e.target.value)}
                  placeholder={tr('Contoh: Wajib inspeksi 5R & K3 tiap Jumat pagi dan peer review drawing sebelum rilis...', 'Example: Mandatory 5S & HSE inspection every Friday morning and peer review before drawing release...', '例：毎週金曜朝の5S・安全点検および出図前ピアレビューを義務化...')}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingSummary(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="button"
                  onClick={handleSaveSummary}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{tr('Simpan', 'Save', '保存')}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs flex-1 flex flex-col justify-between">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 whitespace-pre-line text-slate-800 leading-relaxed">
                {effectiveConclusion}
              </div>
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
                <span className="font-bold text-amber-950 block mb-1">
                  {tr('Keputusan & Arahan Manager', 'Manager Decisions & Directives', 'マネージャー決定・指示事項')}
                </span>
                <p className={`whitespace-pre-line leading-relaxed ${workspace.meetingDecision?.trim() ? 'text-amber-900' : 'text-amber-800/75 italic'}`}>
                  {workspace.meetingDecision?.trim() ||
                    tr(
                      'Belum ada arahan tertulis. Klik "Edit Kesimpulan" atau "Analisa Cerdas AI" untuk mengisi.',
                      'No written directive yet. Click "Edit Conclusion" or "AI Smart Analysis" to populate.',
                      '指示事項は未記入です。「総括を編集」または「AI高度分析」から入力してください。'
                    )}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Case Register Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {tr('Daftar Kasus & Tindakan Perbaikan 4M + 1E', '4M + 1E Case & Corrective Action Register', '4M + 1E 案件・是正措置一覧')} ({filteredCases.length})
            </h3>
            <p className="text-xs text-slate-500">
              {tr(
                'Semua kasus hasil analisa otomatis maupun input baru dapat diedit, diubah status/risikonya, atau dihapus.',
                'All auto-scanned or manually created cases can be edited, updated for status/risk, or deleted.',
                '自動抽出および手動登録のすべての案件について、編集・ステータス/リスク変更・削除が可能です。'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr('Cari kode, judul, PIC, SPK...', 'Search code, title, PIC, SPK...', 'コード・件名・担当者・SPKで検索...')}
                className="text-xs bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-3 py-2 w-48 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as FourM1EDomain | 'ALL')}
              className="text-xs bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-semibold text-slate-700"
            >
              <option value="ALL">{tr('Semua Area', 'All Areas', '全領域')}</option>
              {DOMAINS.map((d) => (
                <option key={d} value={d}>{domainLabel(d)}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as DelayRcaActionStatus | 'ALL')}
              className="text-xs bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-semibold text-slate-700"
            >
              <option value="ALL">{tr('Semua Status', 'All Statuses', '全ステータス')}</option>
              <option value="open">{formatStatus('open')}</option>
              <option value="in_progress">{formatStatus('in_progress')}</option>
              <option value="closed">{formatStatus('closed')}</option>
            </select>
          </div>
        </div>

        {filteredCases.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <CheckCircle2 className="w-9 h-9 text-slate-400 mx-auto" />
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                {tr('Belum Ada Kasus 4M + 1E yang Ditampilkan', 'No 4M + 1E Cases Displayed', '表示対象の 4M + 1E 案件がありません')}
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                {tr(
                  'Klik Analisa Otomatis Data untuk memindai data proyek, error produksi, BAST part, & K3 saat ini, atau klik Buat Analisa Baru untuk menginput kasus baru.',
                  'Click Auto-Scan Data to scan current projects, production errors, standard part handovers & HSE findings, or click Create Analysis to add a case manually.',
                  '「データ自動分析」をクリックして設計・製造エラー・標準部品・K3データをスキャンするか、「新規分析作成」から手動入力してください。'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleRunAutoScan}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5 text-blue-600" />
                <span>{tr('Analisa Otomatis Data', 'Auto-Scan Data', 'データ自動分析')}</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{tr('Buat Analisa Baru', 'Create Analysis', '新規分析作成')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-3 text-left font-bold">{tr('Kode & Tanggal', 'Code & Date', 'コード・日付')}</th>
                  <th className="p-3 text-left font-bold">{tr('Masalah & Area', 'Issue & Area', '問題・領域')}</th>
                  <th className="p-3 text-left font-bold">{tr('Pilar 4M + 1E', '4M + 1E Pillar', '4M + 1E 要因')}</th>
                  <th className="p-3 text-left font-bold">{tr('Akar Masalah & CAPA', 'Root Cause & CAPA', '根本原因・CAPA')}</th>
                  <th className="p-3 text-center font-bold">{tr('Risiko', 'Risk', 'リスク')}</th>
                  <th className="p-3 text-center font-bold">{tr('Status', 'Status', '状態')}</th>
                  <th className="p-3 text-center font-bold">{tr('Aksi', 'Action', '操作')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCases.map((item) => {
                  const meta = FOUR_M_ONE_E_MAP[item.primaryFactor];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="p-3 align-top whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="font-mono font-bold text-blue-700 hover:underline block text-left"
                        >
                          {item.code}
                        </button>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums block">
                          {item.incidentDate}
                        </span>
                        {item.isAutoGenerated && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            {tr('Otomatis', 'Auto', '自動抽出')}
                          </span>
                        )}
                      </td>

                      <td className="p-3 align-top max-w-[260px]">
                        <p className="font-extrabold text-slate-900">{item.title}</p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-600">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-800">
                            {domainLabel(item.domain)}
                          </span>
                          <span>· {item.location}</span>
                          {item.relatedSpk && (
                            <span className="font-mono font-bold text-blue-700">
                              · {item.relatedSpk}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          PIC: <strong className="text-slate-700">{item.pic}</strong>
                          {item.dueDate ? ` · ${tr('Target', 'Due', '期限')}: ${item.dueDate}` : ''}
                        </p>
                      </td>

                      <td className="p-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.accentBg} ${meta.accentText} ${meta.accentBorder}`}
                        >
                          {branchTitle(item.primaryFactor)} ({tr('Utama', 'Primary', '主因')})
                        </span>
                        {(item.secondaryFactors || []).length > 0 && (
                          <span className="block text-[10px] text-slate-500 mt-1">
                            {tr('Pendukung', 'Contributing', '副因')}: {item.secondaryFactors.join(', ')}
                          </span>
                        )}
                      </td>

                      <td className="p-3 align-top max-w-[300px] space-y-1">
                        <p className="text-slate-800">
                          <strong className="text-amber-900">{tr('Akar:', 'Root:', '原因:')}</strong>{' '}
                          {item.rootCause || item.description || '-'}
                        </p>
                        {item.correctiveAction && (
                          <p className="text-emerald-900 text-[11px]">
                            <strong>CAPA:</strong> {item.correctiveAction}
                          </p>
                        )}
                      </td>

                      <td className="p-3 align-top text-center whitespace-nowrap">
                        <select
                          aria-label={`${tr('Risiko', 'Risk', 'リスク')} ${item.code}`}
                          value={item.severity}
                          onChange={(e) =>
                            handleInlineCaseUpdate(item.id, {
                              severity: e.target.value as FourM1ESeverity
                            })
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer focus:outline-none ${
                            item.severity === 'Kritis'
                              ? 'bg-rose-100 border-rose-300 text-rose-900'
                              : item.severity === 'Tinggi'
                              ? 'bg-amber-100 border-amber-300 text-amber-900'
                              : item.severity === 'Sedang'
                              ? 'bg-sky-50 border-sky-200 text-sky-900'
                              : 'bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          {SEVERITIES.map((s) => (
                            <option key={s} value={s}>{severityLabel(s)}</option>
                          ))}
                        </select>
                      </td>

                      <td className="p-3 align-top text-center whitespace-nowrap">
                        <select
                          aria-label={`Status ${item.code}`}
                          value={item.status}
                          onChange={(e) =>
                            handleInlineCaseUpdate(item.id, {
                              status: e.target.value as DelayRcaActionStatus
                            })
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer focus:outline-none ${
                            item.status === 'closed'
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                              : item.status === 'in_progress'
                              ? 'bg-amber-50 border-amber-200 text-amber-800'
                              : 'bg-slate-100 border-slate-300 text-slate-800'
                          }`}
                        >
                          <option value="open">{formatStatus('open')}</option>
                          <option value="in_progress">{formatStatus('in_progress')}</option>
                          <option value="closed">{formatStatus('closed')}</option>
                        </select>
                      </td>

                      <td className="p-3 align-top text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {onDelegateFromCase && (
                            <button
                              type="button"
                              onClick={() => onDelegateFromCase(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1"
                              title={tr('Delegasikan tindak lanjut 4M+1E ke staff', 'Delegate 4M+1E follow-up to staff', 'スタッフへ4M+1E改善タスクを委任')}
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>{tr('Delegasi', 'Delegate', '委任')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1"
                            title={tr('Edit lengkap Fishbone 4M+1E & 5-Why', 'Edit full 4M+1E Fishbone & 5-Why', '4M+1Eフィッシュボーンと5-Whyを詳細編集')}
                          >
                            <PenSquare className="w-3 h-3" />
                            <span>{tr('Edit', 'Edit', '編集')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCase(item)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700"
                            title={tr('Hapus kasus', 'Delete case', '案件を削除')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit 4M + 1E Case Modal */}
      {isModalOpen && caseDraft && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-900 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold truncate">
                    {editingCaseId
                      ? `${tr('Edit Analisa 4M + 1E', 'Edit 4M + 1E Analysis', '4M + 1E 分析を編集')} — ${caseDraft.code}`
                      : `${tr('Buat Analisa 4M + 1E Baru', 'Create New 4M + 1E Analysis', '新規 4M + 1E 分析を作成')} (${caseDraft.code})`}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {tr(
                      'Isi kronologi lalu klik "Analisa Otomatis dari Deskripsi" atau lengkapi setiap cabang & 5-Why secara manual.',
                      'Fill in the chronology and click "Auto-Analyze Description" or complete each branch & 5-Why manually.',
                      '経緯を入力して「説明文から自動分析」をクリックするか、各要因と5-Whyを手動入力してください。'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCaseModal} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
              {/* Row 1: Title, Domain, Date, Location */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block font-bold text-slate-700 mb-1">
                    {tr('Judul Masalah / Temuan *', 'Problem / Finding Title *', '課題・検知事項タイトル *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={caseDraft.title}
                    onChange={(e) => setCaseDraft({ ...caseDraft, title: e.target.value })}
                    placeholder={tr('Contoh: Kabel area las berantakan & baut jig kendor di line assembly', 'e.g., Untidy welding cables & loose jig bolts on assembly line', '例：溶接エリアの配線乱れと組立ライン治具ボルト緩み')}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">{tr('Area / Konteks', 'Area / Context', '領域・コンテキスト')}</label>
                  <select
                    value={caseDraft.domain}
                    onChange={(e) =>
                      setCaseDraft({ ...caseDraft, domain: e.target.value as FourM1EDomain })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold text-slate-800"
                  >
                    {DOMAINS.map((d) => (
                      <option key={d} value={d}>{domainLabel(d)}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">{tr('Tanggal Kejadian', 'Incident Date', '発生日')}</label>
                  <input
                    type="date"
                    value={caseDraft.incidentDate}
                    onChange={(e) =>
                      setCaseDraft({ ...caseDraft, incidentDate: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-slate-900"
                  />
                </div>
              </div>

              {/* Row 2: Location, Related SPK, PIC, Severity, Status, Due Date */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">{tr('Lokasi / Plant', 'Location / Plant', '場所・工場')}</label>
                  <input
                    type="text"
                    value={caseDraft.location}
                    onChange={(e) => setCaseDraft({ ...caseDraft, location: e.target.value })}
                    placeholder="Workshop CDR / Office"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">{tr('SPK Terkait (Opsional)', 'Related SPK (Optional)', '関連SPK（任意）')}</label>
                  <select
                    value={caseDraft.relatedSpk || ''}
                    onChange={(e) => setCaseDraft({ ...caseDraft, relatedSpk: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-slate-800"
                  >
                    <option value="">{tr('-- Umum (Non-SPK) --', '-- General (Non-SPK) --', '-- 一般（SPK外） --')}</option>
                    {projects.map((p) => (
                      <option key={p.SPK} value={p.SPK}>
                        {p.SPK} · {p['Nama Project']}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">PIC</label>
                  <input
                    type="text"
                    value={caseDraft.pic}
                    onChange={(e) => setCaseDraft({ ...caseDraft, pic: e.target.value })}
                    placeholder={tr('Nama PIC', 'PIC Name', '担当者名')}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">{tr('Risiko', 'Risk', 'リスク')}</label>
                  <select
                    value={caseDraft.severity}
                    onChange={(e) =>
                      setCaseDraft({ ...caseDraft, severity: e.target.value as FourM1ESeverity })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold text-slate-800"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>{severityLabel(s)}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">{tr('Status', 'Status', '状態')}</label>
                  <select
                    value={caseDraft.status}
                    onChange={(e) =>
                      setCaseDraft({ ...caseDraft, status: e.target.value as DelayRcaActionStatus })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold text-slate-800"
                  >
                    <option value="open">{formatStatus('open')}</option>
                    <option value="in_progress">{formatStatus('in_progress')}</option>
                    <option value="closed">{formatStatus('closed')}</option>
                  </select>
                </div>
              </div>

              {/* Description + Auto-Analyze Button */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-slate-800">
                    {tr('Kronologi / Detail Masalah di Lapangan', 'Chronology / Field Issue Details', '経緯・現場状況の詳細')}
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoAnalyzeDraftInModal}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-[11px] font-bold flex items-center gap-1.5 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{tr('Analisa Otomatis dari Deskripsi', 'Auto-Analyze Description', '説明文から自動分析')}</span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={caseDraft.description}
                  onChange={(e) => setCaseDraft({ ...caseDraft, description: e.target.value })}
                  placeholder={tr('Jelaskan kondisi yang terjadi...', 'Describe what happened...', '発生状況の詳細を入力...')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              {/* 4M + 1E Branch Factors & Sub-Cause Editor */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-slate-900">
                      {tr('Pemetaan Cabang Fishbone 4M + 1E', '4M + 1E Fishbone Branch Mapping', '4M + 1E フィッシュボーン要因マッピング')}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {tr('Pilih 1 faktor utama & faktor pendukung, lalu tulis poin penyebab tiap cabang (1 poin per baris).', 'Pick 1 primary factor & contributing factors, then list causes per branch (1 per line).', '主因1つと副因を選択し、各要因の詳細を1行に1項目ずつ入力してください。')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-700">{tr('Faktor Utama:', 'Primary Factor:', '主因:')}</span>
                    <select
                      value={caseDraft.primaryFactor}
                      onChange={(e) => {
                        const nextPrimary = e.target.value as FourM1ECategory;
                        setCaseDraft({
                          ...caseDraft,
                          primaryFactor: nextPrimary,
                          secondaryFactors: caseDraft.secondaryFactors.filter((f) => f !== nextPrimary)
                        });
                      }}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-bold text-slate-900"
                    >
                      {FOUR_M_ONE_E_BRANCHES.map((b) => (
                        <option key={b.key} value={b.key}>{branchTitle(b.key)}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {FOUR_M_ONE_E_BRANCHES.map((branch) => {
                    const isPrimary = caseDraft.primaryFactor === branch.key;
                    const isSec = caseDraft.secondaryFactors.includes(branch.key);
                    return (
                      <div
                        key={branch.key}
                        className={`rounded-xl border p-2.5 space-y-1.5 ${
                          isPrimary
                            ? 'border-slate-900 bg-slate-50'
                            : isSec
                            ? 'border-amber-300 bg-amber-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-slate-900">{branchTitle(branch.key)}</span>
                          {isPrimary ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                              {tr('Utama', 'Primary', '主因')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setCaseDraft({
                                  ...caseDraft,
                                  secondaryFactors: isSec
                                    ? caseDraft.secondaryFactors.filter((f) => f !== branch.key)
                                    : [...caseDraft.secondaryFactors, branch.key]
                                })
                              }
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                isSec
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {isSec
                                ? tr('Pendukung ✓', 'Contributing ✓', '副因 ✓')
                                : tr('+ Pendukung', '+ Contributing', '+ 副因')}
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={(caseDraft.causesByBranch?.[branch.key] || []).join('\n')}
                          onChange={(e) =>
                            setCaseDraft({
                              ...caseDraft,
                              causesByBranch: {
                                ...caseDraft.causesByBranch,
                                [branch.key]: e.target.value.split('\n')
                              }
                            })
                          }
                          placeholder={`${branchTitle(branch.key)}...`}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:outline-none focus:ring-1 focus:ring-slate-900"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5-Why & CAPA */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="space-y-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{tr('Why 1 — Gejala Awal', 'Why 1 — Initial Symptom', 'Why 1 — 初期事象')}</label>
                    <input
                      type="text"
                      value={caseDraft.why1}
                      onChange={(e) => setCaseDraft({ ...caseDraft, why1: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{tr('Why 2 — Penyebab Langsung', 'Why 2 — Direct Cause', 'Why 2 — 直接原因')}</label>
                    <input
                      type="text"
                      value={caseDraft.why2}
                      onChange={(e) => setCaseDraft({ ...caseDraft, why2: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{tr('Why 3 — Faktor Proses', 'Why 3 — Process Factor', 'Why 3 — プロセス要因')}</label>
                    <input
                      type="text"
                      value={caseDraft.why3}
                      onChange={(e) => setCaseDraft({ ...caseDraft, why3: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">{tr('Why 4 (Opsional)', 'Why 4 (Optional)', 'Why 4（任意）')}</label>
                      <input
                        type="text"
                        value={caseDraft.why4}
                        onChange={(e) => setCaseDraft({ ...caseDraft, why4: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">{tr('Why 5 (Opsional)', 'Why 5 (Optional)', 'Why 5（任意）')}</label>
                      <input
                        type="text"
                        value={caseDraft.why5}
                        onChange={(e) => setCaseDraft({ ...caseDraft, why5: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-slate-900"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block font-bold text-amber-900 mb-1">
                      {tr('Akar Masalah Utama (Root Cause)', 'Primary Root Cause', '真因 (Root Cause)')}
                    </label>
                    <textarea
                      rows={2}
                      value={caseDraft.rootCause}
                      onChange={(e) => setCaseDraft({ ...caseDraft, rootCause: e.target.value })}
                      className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-1.5 text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-emerald-900 mb-1">
                      {tr('Tindakan Koreksi Cepat (Containment)', 'Containment / Corrective Action', '応急是正処置')}
                    </label>
                    <textarea
                      rows={2}
                      value={caseDraft.correctiveAction}
                      onChange={(e) => setCaseDraft({ ...caseDraft, correctiveAction: e.target.value })}
                      className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 py-1.5 text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-700 mb-1">
                        {tr('Tindakan Pencegahan (Preventive)', 'Preventive Action', '再発防止策')}
                      </label>
                      <input
                        type="text"
                        value={caseDraft.preventiveAction}
                        onChange={(e) => setCaseDraft({ ...caseDraft, preventiveAction: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">{tr('Target Selesai', 'Target Date', '完了目標日')}</label>
                      <input
                        type="date"
                        value={caseDraft.dueDate}
                        onChange={(e) => setCaseDraft({ ...caseDraft, dueDate: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{tr('Simpan Analisa 4M + 1E', 'Save 4M + 1E Analysis', '4M + 1E 分析を保存')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
