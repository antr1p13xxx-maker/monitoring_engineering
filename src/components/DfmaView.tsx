import React, { useEffect, useMemo, useState } from 'react';
import {
  DfmaAssessment,
  DfmaAssessmentStatus,
  DfmaCheckStatus,
  DfmaCriterionCheck,
  DfmaGuidelineRule,
  DfmaPillar,
  DfmaProcessCategory,
  DfmaWorkspace,
  EngineeringProject,
  ReviewCostItem,
  ReviewErrorItem,
  SerahTerimaStandartPartItem,
  UserRole
} from '../types/engineering';
import {
  DEFAULT_DFMA_CHECKS,
  DEFAULT_DFMA_GUIDELINES,
  DFMA_PROCESS_CATEGORIES,
  computeDfmaScores,
  normalizeDfmaAssessment,
  normalizeDfmaGuideline,
  scanProjectsToDfmaAssessments
} from '../utils/dfmaAnalysis';
import { useI18n } from '../utils/i18n';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  FileDown,
  Layers,
  Lock,
  PenSquare,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X
} from 'lucide-react';

interface DfmaViewProps {
  userRole: UserRole;
  actorLabel: string;
  canExportData?: boolean;
  projects: EngineeringProject[];
  standartPartList: SerahTerimaStandartPartItem[];
  reviewCostList: ReviewCostItem[];
  reviewErrorList: ReviewErrorItem[];
  workspace: DfmaWorkspace;
  onSaveWorkspace: (next: DfmaWorkspace, activityMessage?: string) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  defaultSubTab?: 'guidelines' | 'assessments';
  onJumpToSpk?: (spk: string) => void;
}

const SELF_CHECK_STORAGE_KEY = 'eng_dfma_selfcheck_v1';

function formatRupiah(num: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num || 0);
}

function getScoreBadgeClasses(score: number): string {
  if (score >= 80) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (score >= 60) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-rose-50 text-rose-700 border-rose-200';
}

function getScoreBarClasses(score: number): string {
  if (score >= 80) return 'bg-emerald-500';
  if (score >= 60) return 'bg-amber-500';
  return 'bg-rose-500';
}

function getAssessmentStatusMeta(
  status: DfmaAssessmentStatus,
  tr: (id: string, en: string, ja: string) => string
): { label: string; cls: string } {
  switch (status) {
    case 'approved':
      return {
        label: tr('Disetujui Siap Rilis', 'Approved for Release', 'リリース承認済み'),
        cls: 'bg-emerald-50 text-emerald-700 border-emerald-200'
      };
    case 'in_review':
      return {
        label: tr('Dalam Review', 'In Review', 'レビュー中'),
        cls: 'bg-sky-50 text-sky-700 border-sky-200'
      };
    case 'revision_needed':
      return {
        label: tr('Perlu Optimasi / Revisi', 'Needs Optimization', '最適化・修正が必要'),
        cls: 'bg-rose-50 text-rose-700 border-rose-200'
      };
    default:
      return {
        label: tr('Draft', 'Draft', '下書き'),
        cls: 'bg-slate-100 text-slate-700 border-slate-200'
      };
  }
}

export const DfmaView: React.FC<DfmaViewProps> = ({
  userRole,
  actorLabel,
  canExportData = true,
  projects,
  standartPartList,
  reviewCostList,
  reviewErrorList,
  workspace,
  onSaveWorkspace,
  showToast,
  defaultSubTab,
  onJumpToSpk
}) => {
  const { tr } = useI18n();
  const isManager = userRole === 'Manager';

  const [innerTab, setInnerTab] = useState<'guidelines' | 'assessments'>(() => {
    if (defaultSubTab) return defaultSubTab;
    return isManager ? 'assessments' : 'guidelines';
  });

  useEffect(() => {
    if (defaultSubTab) {
      setInnerTab(defaultSubTab);
    }
  }, [defaultSubTab]);

  // Guideline Filters
  const [guideSearch, setGuideSearch] = useState('');
  const [guidePillarFilter, setGuidePillarFilter] = useState<DfmaPillar | 'ALL'>('ALL');
  const [guideCategoryFilter, setGuideCategoryFilter] = useState<DfmaProcessCategory | 'ALL'>('ALL');

  // Designer Pre-Release Self-Checklist state (local aid per SPK)
  const [selfCheckSpk, setSelfCheckSpk] = useState<string>(() => {
    const firstActive = projects.find((p) => p.Status === 'In Progress' || p.Status === 'Revisi');
    return firstActive?.SPK || 'GENERAL-PRE-RELEASE';
  });
  const [selfCheckMap, setSelfCheckMap] = useState<Record<string, string[]>>(() => {
    try {
      const raw = localStorage.getItem(SELF_CHECK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem(SELF_CHECK_STORAGE_KEY, JSON.stringify(selfCheckMap));
    } catch {
      // ignore storage errors
    }
  }, [selfCheckMap]);

  // Assessment Filters
  const [assessSearch, setAssessSearch] = useState('');
  const [assessStatusFilter, setAssessStatusFilter] = useState<DfmaAssessmentStatus | 'ALL'>('ALL');
  const [assessCategoryFilter, setAssessCategoryFilter] = useState<DfmaProcessCategory | 'ALL'>('ALL');
  const [isScanning, setIsScanning] = useState(false);

  // Guideline Modal (Manager Only)
  const [isGuideModalOpen, setIsGuideModalOpen] = useState(false);
  const [editingGuideId, setEditingGuideId] = useState<string | null>(null);
  const [guideDraft, setGuideDraft] = useState<DfmaGuidelineRule | null>(null);

  // Assessment Modal (Manager Only)
  const [isAssessModalOpen, setIsAssessModalOpen] = useState(false);
  const [editingAssessId, setEditingAssessId] = useState<string | null>(null);
  const [assessDraft, setAssessDraft] = useState<DfmaAssessment | null>(null);

  const guidelines = workspace.guidelines || [];
  const assessments = workspace.assessments || [];

  const summary = useMemo(() => {
    const totalAssessments = assessments.length;
    const avgOverallScore =
      totalAssessments > 0
        ? Math.round(
            assessments.reduce((acc, a) => acc + (a.overallDfmaScore || 0), 0) / totalAssessments
          )
        : 0;
    const avgDfaEff =
      totalAssessments > 0
        ? Math.round(
            assessments.reduce((acc, a) => acc + (a.dfaEfficiencyPct || 0), 0) / totalAssessments
          )
        : 0;
    const totalCostSaved = assessments.reduce(
      (acc, a) => acc + Math.max(0, (a.estimatedUnitCostBefore || 0) - (a.estimatedUnitCostAfter || 0)),
      0
    );
    const avgPartReduction =
      totalAssessments > 0
        ? Number(
            (
              assessments.reduce((acc, a) => {
                const before = Math.max(1, a.partCountBefore || 1);
                const after = Math.max(1, a.partCountAfter || before);
                return acc + ((before - after) / before) * 100;
              }, 0) / totalAssessments
            ).toFixed(1)
          )
        : 0;
    const approvedCount = assessments.filter((a) => a.status === 'approved').length;

    return {
      totalAssessments,
      avgOverallScore,
      avgDfaEff,
      totalCostSaved,
      avgPartReduction,
      approvedCount,
      guidelinesCount: guidelines.length
    };
  }, [assessments, guidelines]);

  const filteredGuidelines = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    return guidelines.filter((g) => {
      if (guidePillarFilter !== 'ALL' && g.pillar !== guidePillarFilter) return false;
      if (guideCategoryFilter !== 'ALL' && g.category !== guideCategoryFilter) return false;
      if (!q) return true;
      return (
        g.code.toLowerCase().includes(q) ||
        g.title.toLowerCase().includes(q) ||
        g.ruleSummary.toLowerCase().includes(q) ||
        g.doExample.toLowerCase().includes(q) ||
        g.avoidExample.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      );
    });
  }, [guidelines, guideSearch, guidePillarFilter, guideCategoryFilter]);

  const filteredAssessments = useMemo(() => {
    const q = assessSearch.trim().toLowerCase();
    return assessments.filter((a) => {
      if (assessStatusFilter !== 'ALL' && a.status !== assessStatusFilter) return false;
      if (assessCategoryFilter !== 'ALL' && a.processCategory !== assessCategoryFilter) return false;
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        (a.relatedSpk || '').toLowerCase().includes(q) ||
        (a.projectName || '').toLowerCase().includes(q) ||
        (a.customer || '').toLowerCase().includes(q) ||
        (a.pic || '').toLowerCase().includes(q)
      );
    });
  }, [assessments, assessSearch, assessStatusFilter, assessCategoryFilter]);

  const currentSpkCheckedIds = selfCheckMap[selfCheckSpk] || [];
  const selfCheckCompletionPct =
    guidelines.length > 0
      ? Math.round((currentSpkCheckedIds.filter((id) => guidelines.some((g) => g.id === id)).length / guidelines.length) * 100)
      : 0;

  const toggleSelfCheckGuideline = (guidelineId: string) => {
    setSelfCheckMap((prev) => {
      const current = prev[selfCheckSpk] || [];
      const exists = current.includes(guidelineId);
      const nextList = exists
        ? current.filter((id) => id !== guidelineId)
        : [...current, guidelineId];
      return {
        ...prev,
        [selfCheckSpk]: nextList
      };
    });
  };

  const resetSelfCheckForSpk = () => {
    setSelfCheckMap((prev) => {
      const copy = { ...prev };
      delete copy[selfCheckSpk];
      return copy;
    });
    showToast(
      tr(
        `Checklist pra-rilis untuk ${selfCheckSpk} direset.`,
        `Pre-release checklist for ${selfCheckSpk} reset.`,
        `${selfCheckSpk} のリリース前チェックリストをリセットしました。`
      ),
      'info'
    );
  };

  // === MANAGER GUIDELINE HANDLERS ===
  const openCreateGuidelineModal = () => {
    if (!isManager) return;
    const nextNum = guidelines.length + 1;
    setEditingGuideId(null);
    setGuideDraft({
      id: `dfmg_${Date.now()}`,
      code: `DFMG-${String(nextNum).padStart(2, '0')}`,
      pillar: 'DFMA',
      category: 'Assembly & Jig',
      title: '',
      ruleSummary: '',
      doExample: '',
      avoidExample: '',
      targetMetric: 'Efisiensi ≥ 75%',
      priority: 'Tinggi',
      isDefault: false,
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString()
    });
    setIsGuideModalOpen(true);
  };

  const openEditGuidelineModal = (rule: DfmaGuidelineRule) => {
    if (!isManager) return;
    setEditingGuideId(rule.id);
    setGuideDraft({ ...rule });
    setIsGuideModalOpen(true);
  };

  const handleSaveGuideline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager || !guideDraft) return;
    if (!guideDraft.title.trim() || !guideDraft.ruleSummary.trim()) {
      showToast(
        tr(
          'Judul aturan dan ringkasan DFMA wajib diisi.',
          'Guideline title and summary are required.',
          'ガイドライン名と概要は必須です。'
        ),
        'error'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const normalized = normalizeDfmaGuideline(
      {
        ...guideDraft,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      guidelines.length
    );

    const nextGuidelines = editingGuideId
      ? guidelines.map((g) => (g.id === editingGuideId ? normalized : g))
      : [normalized, ...guidelines];

    onSaveWorkspace(
      {
        ...workspace,
        guidelines: nextGuidelines,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      editingGuideId
        ? `Edit Guideline DFMA ${normalized.code}: ${normalized.title}`
        : `Tambah Guideline DFMA ${normalized.code}: ${normalized.title}`
    );

    setIsGuideModalOpen(false);
    setGuideDraft(null);
    setEditingGuideId(null);
  };

  const handleDeleteGuideline = (rule: DfmaGuidelineRule) => {
    if (!isManager) return;
    const nextGuidelines = guidelines.filter((g) => g.id !== rule.id);
    const nowIso = new Date().toISOString();
    onSaveWorkspace(
      {
        ...workspace,
        guidelines: nextGuidelines,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      `Hapus Guideline DFMA ${rule.code}: ${rule.title}`
    );
  };

  const handleResetDefaultGuidelines = () => {
    if (!isManager) return;
    const nowIso = new Date().toISOString();
    onSaveWorkspace(
      {
        ...workspace,
        guidelines: DEFAULT_DFMA_GUIDELINES.map((g) => ({
          ...g,
          updatedBy: actorLabel,
          updatedAt: nowIso
        })),
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      'Reset 12 Panduan Desain DFMA ke standar awal'
    );
    showToast(
      tr(
        '12 Panduan Desain DFMA dipulihkan ke standar awal.',
        '12 DFMA Design Guidelines restored to defaults.',
        '12件のDFMA設計ガイドラインを初期標準に復元しました。'
      ),
      'success'
    );
  };

  // === MANAGER ASSESSMENT HANDLERS ===
  const openCreateAssessmentModal = () => {
    if (!isManager) return;
    const nextSeq = assessments.length + 1;
    const draft = normalizeDfmaAssessment(
      {
        id: `dfma_${Date.now()}`,
        code: `DFMA-${String(nextSeq).padStart(3, '0')}`,
        title: '',
        relatedSpk: '',
        projectName: '',
        customer: '',
        pic: '',
        processCategory: 'Assembly & Jig',
        status: 'in_review',
        partCountBefore: 16,
        partCountAfter: 12,
        theoreticalMinParts: 8,
        stdPartCount: 7,
        customPartCount: 5,
        assemblyTimeBeforeMin: 45,
        assemblyTimeAfterMin: 30,
        estimatedUnitCostBefore: 2500000,
        estimatedUnitCostAfter: 1950000,
        pokaYokeApplied: true,
        checks: DEFAULT_DFMA_CHECKS.map((c) => ({ ...c })),
        recommendations:
          'Konsolidasikan bracket pengikat & pastikan pin pengarah Poka-Yoke terpasang sebelum rilis 2D.',
        designNotes: '',
        createdBy: actorLabel,
        createdAt: new Date().toISOString(),
        updatedBy: actorLabel,
        updatedAt: new Date().toISOString()
      },
      nextSeq - 1
    );
    setEditingAssessId(null);
    setAssessDraft(draft);
    setIsAssessModalOpen(true);
  };

  const openEditAssessmentModal = (item: DfmaAssessment) => {
    if (!isManager) return;
    setEditingAssessId(item.id);
    setAssessDraft({
      ...item,
      checks: item.checks.map((c) => ({ ...c }))
    });
    setIsAssessModalOpen(true);
  };

  const handleSelectProjectForDraft = (spk: string) => {
    if (!assessDraft) return;
    if (!spk) {
      setAssessDraft({ ...assessDraft, relatedSpk: '' });
      return;
    }
    const proj = projects.find((p) => p.SPK === spk);
    if (!proj) return;

    const matchedHandovers = standartPartList.filter(
      (h) =>
        (h.spk && h.spk.trim() === spk.trim()) ||
        h.projectName.trim().toLowerCase() === String(proj['Nama Project'] || '').trim().toLowerCase()
    );
    const stdCount = matchedHandovers.reduce((s, h) => s + (h.partNames?.length || 0), 0);
    const qtyDraw = Math.max(1, Number(proj['Qty Drawing']) || 5);
    const matchedCost = reviewCostList.find(
      (c) =>
        c.projectName.trim().toLowerCase() === String(proj['Nama Project'] || '').trim().toLowerCase() &&
        c.customer.trim().toLowerCase() === String(proj.Customer || '').trim().toLowerCase()
    );
    const anggaran = matchedCost?.anggaran || 0;
    const realisasi = matchedCost
      ? matchedCost.pengeluaran.reduce((sum, x) => sum + (Number(x.amount) || 0), 0)
      : 0;

    const afterParts = Math.max(2, qtyDraw + (stdCount || 2));
    const beforeParts = Math.round(afterParts * 1.25);

    setAssessDraft({
      ...assessDraft,
      relatedSpk: proj.SPK,
      projectName: proj['Nama Project'] || proj.SPK,
      title: assessDraft.title.trim() ? assessDraft.title : `DFMA ${proj['Nama Project'] || proj.SPK}`,
      customer: proj.Customer || '-',
      pic: proj.PIC || '-',
      stdPartCount: stdCount > 0 ? stdCount : assessDraft.stdPartCount,
      customPartCount: qtyDraw,
      partCountBefore: beforeParts,
      partCountAfter: afterParts,
      theoreticalMinParts: Math.max(1, Math.round(afterParts * 0.65)),
      estimatedUnitCostBefore: anggaran > 0 ? anggaran : assessDraft.estimatedUnitCostBefore,
      estimatedUnitCostAfter:
        realisasi > 0
          ? realisasi
          : anggaran > 0
          ? Math.round(anggaran * 0.88)
          : assessDraft.estimatedUnitCostAfter
    });
  };

  const handleSaveAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager || !assessDraft) return;
    if (!assessDraft.title.trim() && !assessDraft.projectName.trim()) {
      showToast(
        tr(
          'Judul analisa DFMA atau Nama Proyek wajib diisi.',
          'DFMA Assessment title or Project Name is required.',
          'DFMA分析タイトルまたは案件名は必須です。'
        ),
        'error'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const normalized = normalizeDfmaAssessment(
      {
        ...assessDraft,
        title: assessDraft.title.trim() || `DFMA ${assessDraft.projectName.trim()}`,
        isAutoGenerated: false,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      assessments.length
    );

    const nextAssessments = editingAssessId
      ? assessments.map((a) => (a.id === editingAssessId ? normalized : a))
      : [normalized, ...assessments];

    onSaveWorkspace(
      {
        ...workspace,
        assessments: nextAssessments,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      editingAssessId
        ? `Update DFMA ${normalized.code} (Skor ${normalized.overallDfmaScore}%)`
        : `Buat DFMA Baru ${normalized.code}: ${normalized.title} (Skor ${normalized.overallDfmaScore}%)`
    );

    setIsAssessModalOpen(false);
    setAssessDraft(null);
    setEditingAssessId(null);
  };

  const handleDeleteAssessment = (item: DfmaAssessment) => {
    if (!isManager) return;
    const nowIso = new Date().toISOString();
    onSaveWorkspace(
      {
        ...workspace,
        assessments: assessments.filter((a) => a.id !== item.id),
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      `Hapus Analisa DFMA ${item.code}: ${item.title}`
    );
  };

  const handleQuickStatusChange = (item: DfmaAssessment, nextStatus: DfmaAssessmentStatus) => {
    if (!isManager) return;
    const nowIso = new Date().toISOString();
    const nextAssessments = assessments.map((a) =>
      a.id === item.id
        ? {
            ...a,
            status: nextStatus,
            updatedBy: actorLabel,
            updatedAt: nowIso
          }
        : a
    );
    onSaveWorkspace(
      {
        ...workspace,
        assessments: nextAssessments,
        updatedBy: actorLabel,
        updatedAt: nowIso
      },
      `Ubah status DFMA ${item.code} menjadi ${nextStatus}`
    );
  };

  const handleAutoScanProjects = () => {
    if (!isManager) return;
    setIsScanning(true);
    try {
      const result = scanProjectsToDfmaAssessments({
        projects,
        standartPartList,
        reviewCostList,
        reviewErrorList,
        existingAssessments: assessments,
        actorLabel
      });

      const nowIso = new Date().toISOString();
      onSaveWorkspace(
        {
          ...workspace,
          assessments: result.assessments,
          updatedBy: actorLabel,
          updatedAt: nowIso
        },
        `Auto-Scan DFMA SPK (+${result.addedCount} baru, ${result.updatedCount} diperbarui)`
      );

      showToast(
        tr(
          `Auto-Scan DFMA selesai: +${result.addedCount} proyek baru, ${result.updatedCount} diperbarui.`,
          `DFMA Auto-Scan complete: +${result.addedCount} added, ${result.updatedCount} updated.`,
          `DFMA自動スキャン完了：新規+${result.addedCount}件、更新${result.updatedCount}件。`
        ),
        'success'
      );
    } finally {
      setIsScanning(false);
    }
  };

  // Live computed preview inside Assessment modal
  const draftComputed = useMemo(() => {
    if (!assessDraft) return null;
    return computeDfmaScores({
      partCountBefore: assessDraft.partCountBefore,
      partCountAfter: assessDraft.partCountAfter,
      theoreticalMinParts: assessDraft.theoreticalMinParts,
      stdPartCount: assessDraft.stdPartCount,
      customPartCount: assessDraft.customPartCount,
      assemblyTimeBeforeMin: assessDraft.assemblyTimeBeforeMin,
      assemblyTimeAfterMin: assessDraft.assemblyTimeAfterMin,
      estimatedUnitCostBefore: assessDraft.estimatedUnitCostBefore,
      estimatedUnitCostAfter: assessDraft.estimatedUnitCostAfter,
      pokaYokeApplied: assessDraft.pokaYokeApplied,
      checks: assessDraft.checks
    });
  }, [assessDraft]);

  // PDF Export
  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(
      innerTab === 'guidelines'
        ? 'DFMA Engineering Design Guidelines (Design for Manufacturing & Assembly)'
        : 'DFMA Scorecard & Engineering Project Assessment Report',
      14,
      15
    );
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `Generated by: ${actorLabel} (${userRole}) | ${new Date().toLocaleString('id-ID')}`,
      14,
      21
    );

    if (innerTab === 'guidelines') {
      autoTable(doc, {
        startY: 26,
        head: [['Kode', 'Pilar', 'Kategori Proses', 'Judul Panduan', 'Anjuran (DO)', 'Hindari (AVOID)', 'Target']],
        body: filteredGuidelines.map((g) => [
          g.code,
          g.pillar,
          g.category,
          g.title,
          g.doExample,
          g.avoidExample,
          g.targetMetric
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [15, 23, 42] }
      });
    } else {
      autoTable(doc, {
        startY: 26,
        head: [
          [
            'Kode',
            'SPK / Proyek',
            'PIC',
            'Kategori',
            'Part (Before→After)',
            'DFA Eff',
            'DFM Score',
            'Overall',
            'Hemat Biaya',
            'Status'
          ]
        ],
        body: filteredAssessments.map((a) => [
          a.code,
          `${a.relatedSpk || '-'} / ${a.projectName || a.title}`,
          a.pic || '-',
          a.processCategory,
          `${a.partCountBefore} → ${a.partCountAfter}`,
          `${a.dfaEfficiencyPct}%`,
          `${a.dfmScore}%`,
          `${a.overallDfmaScore}%`,
          formatRupiah(Math.max(0, a.estimatedUnitCostBefore - a.estimatedUnitCostAfter)),
          a.status
        ]),
        styles: { fontSize: 7.5, cellPadding: 2 },
        headStyles: { fillColor: [15, 23, 42] }
      });
    }

    doc.save(`DFMA_${innerTab}_${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(
      tr('PDF DFMA berhasil diunduh.', 'DFMA PDF downloaded.', 'DFMA PDFをダウンロードしました。'),
      'success'
    );
  };

  const handleExportFullDfmaPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text('Laporan Lengkap DFMA Engineering (Panduan Desain & Scorecard Proyek)', 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(
      `Dibuat oleh: ${actorLabel} (${userRole}) | Panduan: ${guidelines.length} | Scorecard Proyek: ${assessments.length} | ${new Date().toLocaleString('id-ID')}`,
      14,
      21
    );

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('1. Ringkasan Panduan Desain DFMA (DFM + DFA)', 14, 29);

    autoTable(doc, {
      startY: 32,
      head: [['Kode', 'Pilar', 'Kategori Proses', 'Judul Panduan', 'Anjuran (DO)', 'Hindari (AVOID)', 'Target']],
      body: guidelines.map((g) => [
        g.code,
        g.pillar,
        g.category,
        g.title,
        g.doExample,
        g.avoidExample,
        g.targetMetric
      ]),
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [15, 118, 110] }
    });

    doc.addPage();
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('2. Scorecard & Evaluasi DFMA per Proyek SPK', 14, 15);

    autoTable(doc, {
      startY: 20,
      head: [
        [
          'Kode',
          'SPK / Proyek',
          'Customer',
          'PIC',
          'Proses',
          'Part (Before->After)',
          'DFA Eff',
          'DFM Score',
          'Overall',
          'Hemat Biaya',
          'Status'
        ]
      ],
      body: assessments.map((a) => [
        a.code,
        `${a.relatedSpk || '-'} / ${a.projectName || a.title}`,
        a.customer || '-',
        a.pic || '-',
        a.processCategory,
        `${a.partCountBefore} -> ${a.partCountAfter}`,
        `${a.dfaEfficiencyPct}%`,
        `${a.dfmScore}%`,
        `${a.overallDfmaScore}%`,
        formatRupiah(Math.max(0, a.estimatedUnitCostBefore - a.estimatedUnitCostAfter)),
        a.status
      ]),
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [30, 41, 59] }
    });

    doc.save(`DFMA_Lengkap_${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast(
      tr(
        'PDF Lengkap DFMA (Panduan + Scorecard) berhasil diunduh.',
        'Complete DFMA PDF (Guidelines + Scorecards) downloaded.',
        'DFMA完全版PDF（ガイド＋スコアカード）をダウンロードしました。'
      ),
      'success'
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold">
                <Wrench className="w-3.5 h-3.5" />
                {tr('DFMA Engineering Suite', 'DFMA Engineering Suite', 'DFMA設計・製造最適化')}
              </span>
              {!isManager ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                  <BookOpen className="w-3 h-3" />
                  {tr(
                    'Panduan Desain Aktif • Edit DFMA Khusus Manager',
                    'Design Guide Active • Manager-Only DFMA Authoring',
                    '設計ガイド利用可能 • DFMA作成・編集はマネージャー専用'
                  )}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  {tr(
                    'Akses Penuh Manager (Buat, Scan, Edit & Setujui DFMA)',
                    'Manager Full Access (Create, Scan, Edit & Approve DFMA)',
                    'マネージャー全権限（DFMA作成・スキャン・編集・承認）'
                  )}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {tr(
                'DFMA — Design for Manufacturing & Assembly (Panduan & Scorecard Proyek)',
                'DFMA — Design for Manufacturing & Assembly (Design Guide & Project Scorecard)',
                'DFMA — 製造容易性・組立容易性設計（設計ガイド＆案件スコアカード）'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-4xl">
              {tr(
                'Standar rekayasa desain sejak tahap Konsep 3D/2D hingga rilis 2D & List Standard Part untuk memangkas jumlah komponen, menghilangkan kesalahan rakit (Poka-Yoke), dan menekan biaya manufaktur.',
                'Design engineering standard from 3D/2D Concept to 2D release & Standard Parts List to reduce part count, embed Poka-Yoke error-proofing, and cut manufacturing cost.',
                '3D/2D構想段階から2D図面・標準部品表リリースまでの設計標準により、部品点数削減・ポカヨケ組込・製造コスト低減を実現します。'
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            {canExportData && (
              <>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-sm transition-colors cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span className="truncate">{tr('Export PDF Tab Ini', 'Export Tab PDF', '表示中タブPDF出力')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportFullDfmaPdf}
                  className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-slate-800 text-white hover:bg-slate-900 shadow-sm transition-colors cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                  <span className="truncate">{tr('PDF Lengkap', 'Full DFMA PDF', '完全版DFMA PDF')}</span>
                </button>
              </>
            )}

            {isManager && innerTab === 'assessments' && (
              <>
                <button
                  type="button"
                  onClick={handleAutoScanProjects}
                  disabled={isScanning}
                  className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className={`w-3.5 h-3.5 shrink-0 ${isScanning ? 'animate-spin' : ''}`} />
                  <span className="truncate">{tr('Scan Proyek SPK Otomatis', 'Auto-Scan SPK Projects', 'SPK案件を自動スキャン')}</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateAssessmentModal}
                  className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('Buat DFMA Baru', 'Create DFMA', 'DFMA新規作成')}</span>
                </button>
              </>
            )}

            {isManager && innerTab === 'guidelines' && (
              <>
                <button
                  type="button"
                  onClick={handleResetDefaultGuidelines}
                  className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-sm transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('Reset 12 Standar', 'Reset 12 Defaults', '標準12件に戻す')}</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateGuidelineModal}
                  className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tr('Tambah Panduan Desain', 'Add Design Guideline', '設計ガイドライン追加')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mt-4 pt-4 border-t border-slate-100">
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-teal-600" />
              {tr('Panduan Desain Aktif', 'Active Design Guidelines', '有効な設計ガイドライン')}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {summary.guidelinesCount} {tr('Aturan', 'Rules', '件')}
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <ClipboardCheck className="w-3.5 h-3.5 text-indigo-600" />
              {tr('Analisa DFMA Proyek', 'DFMA Assessments', 'DFMA案件評価数')}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {summary.totalAssessments}{' '}
              <span className="text-xs font-semibold text-emerald-600">
                ({summary.approvedCount} {tr('Siap Rilis', 'Approved', '承認済')})
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-amber-600" />
              {tr('Rata-rata Skor DFMA', 'Avg Overall DFMA Score', '平均DFMA総合スコア')}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {summary.avgOverallScore}%{' '}
              <span className="text-xs font-medium text-slate-500">
                (DFA {summary.avgDfaEff}%)
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-sky-600" />
              {tr('Rata-rata Reduksi Part', 'Avg Part Reduction', '平均部品削減率')}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-0.5">
              {summary.avgPartReduction > 0 ? `-${summary.avgPartReduction}%` : '0%'}
            </div>
          </div>

          <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-2.5 col-span-2 md:col-span-1">
            <div className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
              {tr('Estimasi Cost Saving', 'Estimated Cost Saving', '推定コスト削減額')}
            </div>
            <div className="text-base sm:text-lg font-bold text-emerald-800 mt-0.5 truncate">
              {formatRupiah(summary.totalCostSaved)}
            </div>
          </div>
        </div>

        {/* Inner Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setInnerTab('guidelines')}
              className={`min-h-[42px] w-full sm:w-auto inline-flex items-center justify-between sm:justify-start gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold text-left transition-all cursor-pointer ${
                innerTab === 'guidelines'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span className="min-w-0 leading-snug">
                  {tr(
                    'Panduan Desain DFMA (Design Guide & Pre-Release Check)',
                    'DFMA Design Guidelines & Pre-Release Check',
                    'DFMA設計ガイド＆リリース前チェック'
                  )}
                </span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                  innerTab === 'guidelines' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {guidelines.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setInnerTab('assessments')}
              className={`min-h-[42px] w-full sm:w-auto inline-flex items-center justify-between sm:justify-start gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold text-left transition-all cursor-pointer ${
                innerTab === 'assessments'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span className="min-w-0 leading-snug">
                  {isManager
                    ? tr(
                        'Scorecard & Analisa DFMA Proyek (Kelola Manager)',
                        'Project DFMA Scorecard & Analysis (Manager)',
                        '案件別DFMAスコアカード＆分析（マネージャー管理）'
                      )
                    : tr(
                        'Referensi Scorecard DFMA Proyek (Read-Only)',
                        'Project DFMA Scorecard Reference (Read-Only)',
                        '案件別DFMAスコアカード参照（閲覧専用）'
                      )}
                </span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                  innerTab === 'assessments' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {assessments.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* === TAB 1: PANDUAN DESAIN DFMA (DESIGN GUIDELINES & SELF-CHECK) === */}
      {innerTab === 'guidelines' && (
        <div className="space-y-4">
          {/* Interactive Designer Pre-Release Self-Check Banner */}
          <div className="bg-gradient-to-r from-teal-50 via-white to-sky-50 rounded-xl border border-teal-200 p-4 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-teal-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {tr(
                    'Ceklis Mandiri Pra-Rilis Desainer / Drafter (Stage Gate Checklist)',
                    'Designer / Drafter Pre-Release Self-Check (Stage Gate)',
                    '設計者・製図者向けリリース前セルフチェック'
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {tr(
                    'Pilih SPK yang sedang Anda kerjakan lalu centang setiap aturan DFMA di bawah sebelum submit stage Konsep 3D/2D, 3D, 2D, & List Standard Part.',
                    'Select your active SPK and tick each DFMA rule below before submitting 3D/2D Concept, 3D, 2D, and Standard Parts List stages.',
                    '担当中のSPKを選択し、3D/2D構想・3D・2D・標準部品表を提出する前に各DFMAルールをチェックしてください。'
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={selfCheckSpk}
                  onChange={(e) => setSelfCheckSpk(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-teal-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500 max-w-[260px]"
                >
                  <option value="GENERAL-PRE-RELEASE">
                    {tr('Umum / Template Pra-Rilis', 'General Pre-Release Check', '全般 / 汎用チェック')}
                  </option>
                  {projects
                    .filter((p) => p.Status !== 'Batal')
                    .slice(0, 60)
                    .map((p) => (
                      <option key={p.SPK} value={p.SPK}>
                        {p.SPK} — {p['Nama Project']}
                      </option>
                    ))}
                </select>

                <div className="flex items-center gap-2 bg-white border border-teal-200 rounded-lg px-3 py-1.5">
                  <span className="text-xs font-bold text-teal-800">
                    {selfCheckCompletionPct}%
                  </span>
                  <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-600 transition-all"
                      style={{ width: `${selfCheckCompletionPct}%` }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={resetSelfCheckForSpk}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Reset Ceklist', 'Reset Check', 'リセット')}
                </button>
              </div>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={guideSearch}
                onChange={(e) => setGuideSearch(e.target.value)}
                placeholder={tr(
                  'Cari kode panduan, kategori proses, toleransi, poka-yoke...',
                  'Search guideline code, process category, tolerance, poka-yoke...',
                  'ガイドラインコード・工程・公差・ポカヨケで検索...'
                )}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'DFM', 'DFA', 'DFMA'] as const).map((pillar) => (
                <button
                  key={pillar}
                  type="button"
                  onClick={() => setGuidePillarFilter(pillar)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    guidePillarFilter === pillar
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pillar === 'ALL' ? tr('Semua Pilar', 'All Pillars', '全ピラー') : pillar}
                </button>
              ))}

              <select
                value={guideCategoryFilter}
                onChange={(e) =>
                  setGuideCategoryFilter(e.target.value as DfmaProcessCategory | 'ALL')
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">
                  {tr('Semua Kategori Proses', 'All Process Categories', 'すべての加工・組立工程')}
                </option>
                {DFMA_PROCESS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Guidelines Grid */}
          {filteredGuidelines.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
              {tr(
                'Tidak ada panduan DFMA yang cocok dengan filter pencarian.',
                'No DFMA design guidelines match your filter.',
                '条件に一致するDFMA設計ガイドラインがありません。'
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredGuidelines.map((rule) => {
                const isChecked = currentSpkCheckedIds.includes(rule.id);
                return (
                  <div
                    key={rule.id}
                    className={`bg-white rounded-xl border p-4 shadow-sm transition-all flex flex-col justify-between gap-3 ${
                      isChecked ? 'border-teal-400 ring-1 ring-teal-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                            {rule.code}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                              rule.pillar === 'DFM'
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : rule.pillar === 'DFA'
                                ? 'bg-violet-50 text-violet-700 border-violet-200'
                                : 'bg-teal-50 text-teal-700 border-teal-200'
                            }`}
                          >
                            {rule.pillar}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                            {rule.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              rule.priority === 'Wajib'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : rule.priority === 'Tinggi'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            {rule.priority}
                          </span>
                        </div>

                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 cursor-pointer shrink-0 select-none">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelfCheckGuideline(rule.id)}
                            className="w-4 h-4 rounded accent-teal-600 cursor-pointer"
                          />
                          <span>{tr('Terpenuhi', 'Checked', '確認済')}</span>
                        </label>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{rule.title}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {rule.ruleSummary}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-emerald-700 mb-1">
                            ✓ {tr('Anjuran Desain (DO)', 'Recommended (DO)', '推奨設計 (DO)')}
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {rule.doExample || '-'}
                          </p>
                        </div>

                        <div className="rounded-lg bg-rose-50/70 border border-rose-200 p-2.5">
                          <div className="text-[10px] font-bold uppercase text-rose-700 mb-1">
                            ✕ {tr('Hindari (AVOID)', 'Avoid (AVOID)', '回避すべき設計 (AVOID)')}
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {rule.avoidExample || '-'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 text-xs">
                      <span className="font-semibold text-indigo-700">
                        {tr('Target:', 'Target:', '目標:')} {rule.targetMetric}
                      </span>

                      {isManager && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditGuidelineModal(rule)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
                          >
                            <PenSquare className="w-3 h-3" />
                            {tr('Edit', 'Edit', '編集')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGuideline(rule)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            {tr('Hapus', 'Delete', '削除')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* === TAB 2: SCORECARD & ANALISA DFMA PROYEK === */}
      {innerTab === 'assessments' && (
        <div className="space-y-4">
          {!isManager && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-amber-900">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {tr(
                  'Mode Referensi Read-Only: Pembuatan, auto-scan, pengeditan skor, dan persetujuan DFMA proyek hanya dapat dilakukan oleh Manager. Gunakan hasil di bawah sebagai acuan optimasi desain & drawing.',
                  'Read-Only Reference Mode: Creating, auto-scanning, editing scores, and approving DFMA assessments are restricted to Managers.',
                  '閲覧専用モード：DFMAの作成・自動スキャン・採点編集・承認はマネージャー専用です。下の目標値と推奨事項を設計の参考にしてください。'
                )}
              </span>
            </div>
          )}

          {/* Filters */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={assessSearch}
                onChange={(e) => setAssessSearch(e.target.value)}
                placeholder={tr(
                  'Cari kode DFMA, No. SPK, nama proyek, customer, PIC...',
                  'Search DFMA code, SPK, project name, customer, PIC...',
                  'DFMAコード・SPK番号・案件名・顧客・担当者で検索...'
                )}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={assessStatusFilter}
                onChange={(e) =>
                  setAssessStatusFilter(e.target.value as DfmaAssessmentStatus | 'ALL')
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ALL">{tr('Semua Status', 'All Status', '全ステータス')}</option>
                <option value="draft">{tr('Draft', 'Draft', '下書き')}</option>
                <option value="in_review">{tr('Dalam Review', 'In Review', 'レビュー中')}</option>
                <option value="approved">{tr('Disetujui', 'Approved', '承認済み')}</option>
                <option value="revision_needed">
                  {tr('Perlu Optimasi', 'Needs Optimization', '要修正')}
                </option>
              </select>

              <select
                value={assessCategoryFilter}
                onChange={(e) =>
                  setAssessCategoryFilter(e.target.value as DfmaProcessCategory | 'ALL')
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="ALL">
                  {tr('Semua Proses', 'All Processes', '全工程')}
                </option>
                {DFMA_PROCESS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredAssessments.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <Wrench className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-slate-800">
                {tr(
                  'Belum ada Analisa DFMA Proyek yang tersimpan.',
                  'No Project DFMA Assessments recorded yet.',
                  'まだ案件別DFMA分析が登録されていません。'
                )}
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {isManager
                  ? tr(
                      'Klik "Buat DFMA Baru" untuk input manual atau klik "Scan Proyek SPK Otomatis" agar sistem membuat scorecard DFMA awal dari data SPK, Standard Part, Review Cost & Error.',
                      'Click "Create DFMA" for manual entry or "Auto-Scan SPK Projects" to generate DFMA scorecards from SPK, Standard Parts, Cost, and Error data.',
                      '「DFMA新規作成」で手動入力するか、「SPK案件を自動スキャン」で既存データから自動生成できます。'
                    )
                  : tr(
                      'Manager belum mempublikasikan scorecard DFMA. Sementara itu Anda tetap dapat memakai tab Panduan Desain DFMA.',
                      'The Manager has not published DFMA project scorecards yet. You can still use the DFMA Design Guidelines tab.',
                      'マネージャーによる案件DFMAスコアカードはまだ登録されていません。設計ガイドタブをご活用ください。'
                    )}
              </p>
              {isManager && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAutoScanProjects}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {tr('Scan Proyek SPK Otomatis', 'Auto-Scan SPK Projects', 'SPK案件を自動スキャン')}
                  </button>
                  <button
                    type="button"
                    onClick={openCreateAssessmentModal}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {tr('Buat DFMA Baru', 'Create DFMA', 'DFMA新規作成')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAssessments.map((item) => {
                const statusMeta = getAssessmentStatusMeta(item.status, tr);
                const partRedPct =
                  item.partCountBefore > 0
                    ? Number(
                        (
                          ((item.partCountBefore - item.partCountAfter) / item.partCountBefore) *
                          100
                        ).toFixed(1)
                      )
                    : 0;
                const totalClassified = (item.stdPartCount || 0) + (item.customPartCount || 0);
                const stdRatio =
                  totalClassified > 0
                    ? Math.round(((item.stdPartCount || 0) / totalClassified) * 100)
                    : 0;
                const timeSaved = Number(
                  ((item.assemblyTimeBeforeMin || 0) - (item.assemblyTimeAfterMin || 0)).toFixed(1)
                );
                const costSaved = Math.max(
                  0,
                  (item.estimatedUnitCostBefore || 0) - (item.estimatedUnitCostAfter || 0)
                );

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3"
                  >
                    {/* Header Row */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold">
                            {item.code}
                          </span>
                          {item.relatedSpk &&
                            (onJumpToSpk ? (
                              <button
                                type="button"
                                onClick={() => onJumpToSpk(item.relatedSpk!)}
                                title={tr('Buka SPK di Monitoring Drawing', 'Open SPK in Drawing Monitor', '図面モニターでSPKを開く')}
                                className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                SPK: {item.relatedSpk} ↗
                              </button>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                                SPK: {item.relatedSpk}
                              </span>
                            ))}
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                            {item.processCategory}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${statusMeta.cls}`}>
                            {statusMeta.label}
                          </span>
                          {item.pokaYokeApplied && (
                            <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-semibold">
                              ✓ Poka-Yoke
                            </span>
                          )}
                          {item.isAutoGenerated && (
                            <span className="px-2 py-0.5 rounded bg-slate-50 text-slate-500 border border-slate-200 text-[10px] font-medium">
                              Auto-Scan
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm sm:text-base font-bold text-slate-900">
                          {item.title}
                        </h3>
                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            <strong>{tr('Proyek:', 'Project:', '案件:')}</strong>{' '}
                            {item.projectName || '-'}
                          </span>
                          <span>
                            <strong>{tr('Customer:', 'Customer:', '顧客:')}</strong>{' '}
                            {item.customer || '-'}
                          </span>
                          <span>
                            <strong>PIC:</strong> {item.pic || '-'}
                          </span>
                        </div>
                      </div>

                      {/* Overall Score + Actions */}
                      <div className="flex flex-wrap items-center gap-3">
                        <div
                          className={`px-3 py-2 rounded-xl border text-center min-w-[110px] ${getScoreBadgeClasses(
                            item.overallDfmaScore
                          )}`}
                        >
                          <div className="text-[10px] font-bold uppercase tracking-wide">
                            Overall DFMA
                          </div>
                          <div className="text-xl font-extrabold leading-tight">
                            {item.overallDfmaScore}%
                          </div>
                        </div>

                        {isManager && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatusChange(item, 'approved')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold cursor-pointer"
                              >
                                {tr('Setujui', 'Approve', '承認')}
                              </button>
                            )}
                            {item.status !== 'revision_needed' && (
                              <button
                                type="button"
                                onClick={() => handleQuickStatusChange(item, 'revision_needed')}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                              >
                                {tr('Revisi', 'Revise', '要修正')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditAssessmentModal(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                            >
                              <PenSquare className="w-3.5 h-3.5" />
                              {tr('Edit', 'Edit', '編集')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAssessment(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {tr('Hapus', 'Delete', '削除')}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Metrics Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <div className="text-[10px] font-semibold text-slate-500">
                          {tr('Part Count', 'Part Count', '部品点数')}
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {item.partCountBefore} → {item.partCountAfter}{' '}
                          <span className="text-emerald-600">
                            ({partRedPct >= 0 ? `-${partRedPct}%` : `+${Math.abs(partRedPct)}%`})
                          </span>
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <div className="text-[10px] font-semibold text-slate-500">
                          {tr('Rasio Std Part', 'Std Part Ratio', '標準部品比率')}
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {stdRatio}% ({item.stdPartCount} std / {item.customPartCount} custom)
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <div className="text-[10px] font-semibold text-slate-500">
                          {tr('Waktu Rakit', 'Assembly Time', '組立時間')}
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {item.assemblyTimeBeforeMin} → {item.assemblyTimeAfterMin} min{' '}
                          <span className="text-teal-700">
                            ({timeSaved >= 0 ? `-${timeSaved}m` : `+${Math.abs(timeSaved)}m`})
                          </span>
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <div className="text-[10px] font-semibold text-slate-500">DFM Score</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1.5">
                          <span>{item.dfmScore}%</span>
                          <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${getScoreBarClasses(item.dfmScore)}`}
                              style={{ width: `${item.dfmScore}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                        <div className="text-[10px] font-semibold text-slate-500">
                          DFA Efficiency
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1.5">
                          <span>{item.dfaEfficiencyPct}%</span>
                          <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${getScoreBarClasses(item.dfaEfficiencyPct)}`}
                              style={{ width: `${item.dfaEfficiencyPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 px-3 py-2">
                        <div className="text-[10px] font-semibold text-emerald-700">
                          {tr('Penghematan Biaya', 'Cost Saving', 'コスト削減')}
                        </div>
                        <div className="text-xs font-bold text-emerald-800 mt-0.5 truncate">
                          {formatRupiah(costSaved)}
                        </div>
                      </div>
                    </div>

                    {/* 8 Criterion Checks Pills */}
                    <div className="flex flex-wrap gap-1.5">
                      {item.checks.map((chk) => (
                        <span
                          key={chk.id}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium ${
                            chk.status === 'pass'
                              ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                              : chk.status === 'warning'
                              ? 'bg-amber-50/70 text-amber-800 border-amber-200'
                              : 'bg-rose-50/70 text-rose-800 border-rose-200'
                          }`}
                          title={chk.note || chk.label}
                        >
                          <span className="font-bold">{chk.pillar}:</span> {chk.label}
                        </span>
                      ))}
                    </div>

                    {/* Recommendations */}
                    {(item.recommendations || item.designNotes) && (
                      <div className="bg-slate-50 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 space-y-1">
                        {item.recommendations && (
                          <div>
                            <strong className="text-slate-900">
                              {tr('Rekomendasi DFMA:', 'DFMA Recommendation:', 'DFMA推奨事項:')}
                            </strong>{' '}
                            {item.recommendations}
                          </div>
                        )}
                        {item.designNotes && (
                          <div className="text-slate-500">
                            <strong>{tr('Catatan:', 'Notes:', 'メモ:')}</strong>{' '}
                            {item.designNotes}
                          </div>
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

      {/* === MODAL: TAMBAH / EDIT GUIDELINE DFMA (KHUSUS MANAGER) === */}
      {isManager && isGuideModalOpen && guideDraft && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingGuideId
                    ? tr('Edit Panduan Desain DFMA', 'Edit DFMA Design Guideline', 'DFMA設計ガイドライン編集')
                    : tr('Tambah Panduan Desain DFMA Baru', 'Add DFMA Design Guideline', 'DFMA設計ガイドライン追加')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGuideline} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Kode Aturan', 'Rule Code', 'ルールコード')}
                  </label>
                  <input
                    type="text"
                    value={guideDraft.code}
                    onChange={(e) => setGuideDraft({ ...guideDraft, code: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Pilar DFMA', 'DFMA Pillar', 'ピラー')}
                  </label>
                  <select
                    value={guideDraft.pillar}
                    onChange={(e) =>
                      setGuideDraft({ ...guideDraft, pillar: e.target.value as DfmaPillar })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="DFM">DFM (Manufacturing)</option>
                    <option value="DFA">DFA (Assembly)</option>
                    <option value="DFMA">DFMA (Combined)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Prioritas', 'Priority', '優先度')}
                  </label>
                  <select
                    value={guideDraft.priority}
                    onChange={(e) =>
                      setGuideDraft({
                        ...guideDraft,
                        priority: e.target.value as 'Wajib' | 'Tinggi' | 'Standar'
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Wajib">Wajib</option>
                    <option value="Tinggi">Tinggi</option>
                    <option value="Standar">Standar</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Kategori Proses', 'Process Category', '工程カテゴリ')}
                  </label>
                  <select
                    value={guideDraft.category}
                    onChange={(e) =>
                      setGuideDraft({
                        ...guideDraft,
                        category: e.target.value as DfmaProcessCategory
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {DFMA_PROCESS_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Target Metrik', 'Target Metric', '目標指標')}
                  </label>
                  <input
                    type="text"
                    value={guideDraft.targetMetric}
                    onChange={(e) =>
                      setGuideDraft({ ...guideDraft, targetMetric: e.target.value })
                    }
                    placeholder="cth. Rasio Std Part ≥ 60%"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Judul Panduan Desain *', 'Guideline Title *', 'ガイドラインタイトル *')}
                </label>
                <input
                  type="text"
                  value={guideDraft.title}
                  onChange={(e) => setGuideDraft({ ...guideDraft, title: e.target.value })}
                  placeholder="cth. Gunakan Radius Internal Sesuai Endmill Standar"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {tr('Penjelasan Aturan *', 'Rule Summary *', 'ルール概要 *')}
                </label>
                <textarea
                  rows={2}
                  value={guideDraft.ruleSummary}
                  onChange={(e) => setGuideDraft({ ...guideDraft, ruleSummary: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-700 mb-1">
                    ✓ {tr('Anjuran Desain (DO)', 'Recommended Practice (DO)', '推奨設計 (DO)')}
                  </label>
                  <textarea
                    rows={2}
                    value={guideDraft.doExample}
                    onChange={(e) => setGuideDraft({ ...guideDraft, doExample: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50/40"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-rose-700 mb-1">
                    ✕ {tr('Yang Harus Dihindari (AVOID)', 'Practice to Avoid (AVOID)', '回避すべき設計 (AVOID)')}
                  </label>
                  <textarea
                    rows={2}
                    value={guideDraft.avoidExample}
                    onChange={(e) =>
                      setGuideDraft({ ...guideDraft, avoidExample: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-rose-300 bg-rose-50/40"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsGuideModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {tr('Simpan Panduan', 'Save Guideline', '保存する')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === MODAL: BUAT / EDIT ANALISA DFMA PROYEK (KHUSUS MANAGER) === */}
      {isManager && isAssessModalOpen && assessDraft && draftComputed && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingAssessId
                    ? tr('Edit Analisa DFMA Proyek', 'Edit Project DFMA Assessment', '案件DFMA評価の編集')
                    : tr('Buat Analisa DFMA Proyek Baru', 'Create New DFMA Assessment', '新規DFMA評価の作成')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAssessModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAssessment} className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* Live Preview Banner */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div>
                  <div className="text-[10px] font-semibold text-indigo-700">Overall DFMA</div>
                  <div className="text-lg font-extrabold text-indigo-950">
                    {draftComputed.overallDfmaScore}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-indigo-700">DFM Score</div>
                  <div className="text-base font-bold text-slate-900">{draftComputed.dfmScore}%</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-indigo-700">DFA Efficiency</div>
                  <div className="text-base font-bold text-slate-900">
                    {draftComputed.dfaEfficiencyPct}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-indigo-700">
                    {tr('Reduksi Part', 'Part Reduction', '部品削減')}
                  </div>
                  <div className="text-base font-bold text-emerald-700">
                    -{draftComputed.partReductionPct}% ({draftComputed.stdPartRatioPct}% std)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-indigo-700">
                    {tr('Hemat Biaya', 'Cost Saving', 'コスト削減')}
                  </div>
                  <div className="text-sm font-bold text-emerald-800 truncate">
                    {formatRupiah(Math.max(0, draftComputed.costSavedRp))}
                  </div>
                </div>
              </div>

              {/* Project Link & Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Hubungkan ke SPK (Opsional)', 'Link to SPK (Optional)', 'SPK連携（任意）')}
                  </label>
                  <select
                    value={assessDraft.relatedSpk || ''}
                    onChange={(e) => handleSelectProjectForDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">
                      {tr('-- Pilih SPK untuk isi otomatis --', '-- Select SPK to auto-fill --', '-- SPKを選択して自動入力 --')}
                    </option>
                    {projects
                      .filter((p) => p.Status !== 'Batal')
                      .map((p) => (
                        <option key={p.SPK} value={p.SPK}>
                          {p.SPK} — {p['Nama Project']} ({p.Customer})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Kode DFMA', 'DFMA Code', 'DFMAコード')}
                  </label>
                  <input
                    type="text"
                    value={assessDraft.code}
                    onChange={(e) => setAssessDraft({ ...assessDraft, code: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Status Review DFMA', 'DFMA Review Status', 'レビュー状況')}
                  </label>
                  <select
                    value={assessDraft.status}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        status: e.target.value as DfmaAssessmentStatus
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="draft">{tr('Draft', 'Draft', '下書き')}</option>
                    <option value="in_review">{tr('Dalam Review', 'In Review', 'レビュー中')}</option>
                    <option value="approved">
                      {tr('Disetujui Siap Rilis', 'Approved for Release', 'リリース承認')}
                    </option>
                    <option value="revision_needed">
                      {tr('Perlu Optimasi / Revisi', 'Needs Optimization', '最適化・修正が必要')}
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="lg:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Judul Analisa DFMA *', 'DFMA Title *', 'DFMAタイトル *')}
                  </label>
                  <input
                    type="text"
                    value={assessDraft.title}
                    onChange={(e) => setAssessDraft({ ...assessDraft, title: e.target.value })}
                    placeholder="cth. Optimasi DFMA Jig Welding Bracket LH"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Kategori Proses Utama', 'Primary Process', '主要工程')}
                  </label>
                  <select
                    value={assessDraft.processCategory}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        processCategory: e.target.value as DfmaProcessCategory
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {DFMA_PROCESS_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">PIC</label>
                  <input
                    type="text"
                    value={assessDraft.pic}
                    onChange={(e) => setAssessDraft({ ...assessDraft, pic: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Nama Proyek', 'Project Name', '案件名')}
                  </label>
                  <input
                    type="text"
                    value={assessDraft.projectName}
                    onChange={(e) =>
                      setAssessDraft({ ...assessDraft, projectName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Customer</label>
                  <input
                    type="text"
                    value={assessDraft.customer}
                    onChange={(e) => setAssessDraft({ ...assessDraft, customer: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {/* Quantitative Metrics Inputs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Part Sebelum', 'Parts Before', '改善前部品数')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={assessDraft.partCountBefore}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        partCountBefore: Math.max(1, Number(e.target.value) || 1)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Part Sesudah', 'Parts After', '改善後部品数')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={assessDraft.partCountAfter}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        partCountAfter: Math.max(1, Number(e.target.value) || 1)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Min. Teoritis', 'Theoretical Min', '理論最小部品数')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={assessDraft.theoreticalMinParts}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        theoreticalMinParts: Math.max(1, Number(e.target.value) || 1)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Qty Std Part', 'Std Part Qty', '標準部品数')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={assessDraft.stdPartCount}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        stdPartCount: Math.max(0, Number(e.target.value) || 0)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Qty Custom Part', 'Custom Part Qty', '特注部品数')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={assessDraft.customPartCount}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        customPartCount: Math.max(0, Number(e.target.value) || 0)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Rakit Sebelum (m)', 'Asm Before (m)', '組立前時間(分)')}
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={assessDraft.assemblyTimeBeforeMin}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        assemblyTimeBeforeMin: Math.max(0.5, Number(e.target.value) || 1)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Rakit Sesudah (m)', 'Asm After (m)', '組立後時間(分)')}
                  </label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={assessDraft.assemblyTimeAfterMin}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        assemblyTimeAfterMin: Math.max(0.5, Number(e.target.value) || 1)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Biaya Sebelum (Rp)', 'Cost Before (Rp)', '改善前コスト')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={assessDraft.estimatedUnitCostBefore}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        estimatedUnitCostBefore: Math.max(0, Number(e.target.value) || 0)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Biaya Sesudah (Rp)', 'Cost After (Rp)', '改善後コスト')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={assessDraft.estimatedUnitCostAfter}
                    onChange={(e) =>
                      setAssessDraft({
                        ...assessDraft,
                        estimatedUnitCostAfter: Math.max(0, Number(e.target.value) || 0)
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 font-semibold text-teal-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assessDraft.pokaYokeApplied}
                      onChange={(e) =>
                        setAssessDraft({ ...assessDraft, pokaYokeApplied: e.target.checked })
                      }
                      className="w-4 h-4 accent-teal-600 rounded"
                    />
                    <span>{tr('Poka-Yoke Aktif', 'Poka-Yoke Applied', 'ポカヨケ実装')}</span>
                  </label>
                </div>
              </div>

              {/* 8 DFM/DFA Criteria Checks */}
              <div className="space-y-2">
                <div className="font-bold text-slate-800">
                  {tr(
                    'Evaluasi Kriteria DFM & DFA (Klik status Pass / Warning / Fail)',
                    'DFM & DFA Criteria Evaluation (Select Pass / Warning / Fail)',
                    'DFM・DFA基準チェック評価（適合 / 注意 / 不適合）'
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {assessDraft.checks.map((chk, idx) => (
                    <div
                      key={chk.id}
                      className="rounded-lg border border-slate-200 p-2.5 bg-white space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-medium text-slate-800">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold mr-1.5 ${
                              chk.pillar === 'DFM'
                                ? 'bg-sky-50 text-sky-700'
                                : 'bg-violet-50 text-violet-700'
                            }`}
                          >
                            {chk.pillar}
                          </span>
                          {chk.label}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {(['pass', 'warning', 'fail'] as DfmaCheckStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => {
                                const nextChecks = assessDraft.checks.map((c, i) =>
                                  i === idx ? { ...c, status: st } : c
                                );
                                setAssessDraft({ ...assessDraft, checks: nextChecks });
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                chk.status === st
                                  ? st === 'pass'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : st === 'warning'
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              {st === 'pass' ? 'OK' : st === 'warning' ? 'Warn' : 'Fail'}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={chk.note || ''}
                        onChange={(e) => {
                          const nextChecks = assessDraft.checks.map((c, i) =>
                            i === idx ? { ...c, note: e.target.value } : c
                          );
                          setAssessDraft({ ...assessDraft, checks: nextChecks });
                        }}
                        placeholder={tr(
                          'Catatan verifikasi kriteria (opsional)...',
                          'Criterion note (optional)...',
                          '確認メモ（任意）...'
                        )}
                        className="w-full px-2 py-1 rounded border border-slate-200 text-[11px]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Rekomendasi Optimasi DFMA', 'DFMA Optimization Recommendations', 'DFMA改善推奨事項')}
                  </label>
                  <textarea
                    rows={2}
                    value={assessDraft.recommendations}
                    onChange={(e) =>
                      setAssessDraft({ ...assessDraft, recommendations: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tr('Catatan Tambahan Desain', 'Additional Design Notes', '設計補足メモ')}
                  </label>
                  <textarea
                    rows={2}
                    value={assessDraft.designNotes || ''}
                    onChange={(e) =>
                      setAssessDraft({ ...assessDraft, designNotes: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAssessModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {tr('Simpan Analisa DFMA', 'Save DFMA Assessment', 'DFMAを保存')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
