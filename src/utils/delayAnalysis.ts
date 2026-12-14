import {
  DelayBranchOverride,
  DelayExecutiveActionItem,
  DelayFishboneCategory,
  DelaySpkRca,
  EngineeringProject
} from '../types/engineering';
import { getProjectRequiredChecklists } from '../data/initialData';
import { calculateProjectMilestoneOverdue, parseMilestoneLocalDate } from './milestoneOverdue';
import { getOpenPendingNotes, getProjectPendingNotes } from './pendingNotes';

export type FishboneClassificationKey = DelayFishboneCategory | 'Unclassified';

export interface FishboneBranchMeta {
  key: DelayFishboneCategory;
  shortTitle: string;
  title: string;
  sixMLabel: string;
  position: 'top' | 'bottom';
  description: string;
  keywords: string[];
  accentText: string;
  accentBg: string;
  accentBorder: string;
  barColor: string;
  fiveWhyChain: {
    why1: string;
    why2: string;
    rootCause: string;
    correctiveAction: string;
  };
}

export const FISHBONE_BRANCHES: FishboneBranchMeta[] = [
  {
    key: 'Customer',
    shortTitle: 'Customer',
    title: 'Customer & Approval',
    sixMLabel: 'External / Customer',
    position: 'top',
    description: 'Menunggu approval kastamer, perubahan spesifikasi dari klien, atau input data awal terlambat.',
    keywords: [
      'kastamer',
      'customer',
      'klien',
      'client',
      'approval',
      'acc',
      'konfirmasi',
      'approve',
      'revisi klien',
      'revisi kastamer',
      'hold',
      'tunggu jawaban',
      'persetujuan',
      'feedback kastamer'
    ],
    accentText: 'text-blue-800',
    accentBg: 'bg-blue-50',
    accentBorder: 'border-blue-200',
    barColor: '#2563EB',
    fiveWhyChain: {
      why1: 'Desain tertahan karena menunggu approval atau konfirmasi teknis dari pihak kastamer.',
      why2: 'Perubahan permintaan dan konfirmasi spek dari klien sering terjadi setelah konsep berjalan.',
      rootCause: 'Belum ada batas waktu approval (SLA) & checklist kelengkapan input awal sebelum SPK dimulai.',
      correctiveAction: 'Tetapkan freeze-spec di awal (Konsep 3D/2D), kirim reminder approval berkala, dan catat tanggal tunggu eksternal.'
    }
  },
  {
    key: 'Material',
    shortTitle: 'Material',
    title: 'Material & Data Part',
    sixMLabel: 'Material / Part',
    position: 'top',
    description: 'List material atau standard part tertunda, part di-pending PO, atau menunggu spek vendor/purchasing.',
    keywords: [
      'material',
      'part',
      'standard part',
      'list material',
      'purchasing',
      'vendor',
      'supplier',
      'indent',
      'stok',
      'kosong',
      'po ',
      'pesan',
      'komponen',
      'bearing',
      'motor',
      'sensor',
      'pneumatic',
      'silinder',
      'catalog'
    ],
    accentText: 'text-amber-800',
    accentBg: 'bg-amber-50',
    accentBorder: 'border-amber-200',
    barColor: '#D97706',
    fiveWhyChain: {
      why1: 'Penyelesaian BOM / List Material tertunda karena data komponen atau pemesanan part masih pending.',
      why2: 'Spesifikasi komponen vendor/purchasing atau ketersediaan stok baru dipastikan di tahap akhir.',
      rootCause: 'Validasi komponen kritis & lead time vendor tidak dilakukan paralel saat tahap konsep 3D.',
      correctiveAction: 'Lakukan review komponen long-lead lebih awal sebelum 2D detailing dan gunakan Catatan Pending untuk part yang di-split.'
    }
  },
  {
    key: 'Method',
    shortTitle: 'Method',
    title: 'Method & Revisi Proses',
    sixMLabel: 'Method / Process',
    position: 'top',
    description: 'Revisi desain internal, perubahan konsep di tengah jalan, atau alur pengecekan drawing berulang.',
    keywords: [
      'revisi',
      'ubah konsep',
      'ubah desain',
      'redesign',
      'ulang',
      'koreksi',
      'salah',
      'error',
      'toleransi',
      'produksi',
      'assembly',
      'cek',
      'validasi',
      'standar',
      'metode',
      'konsep'
    ],
    accentText: 'text-violet-800',
    accentBg: 'bg-violet-50',
    accentBorder: 'border-violet-200',
    barColor: '#7C3AED',
    fiveWhyChain: {
      why1: 'Jam kerja desain bertambah karena terjadi revisi atau pengerjaan ulang gambar kerja.',
      why2: 'Validasi desain & kesesuaian manufaktur baru ditemukan saat 2D atau review produksi.',
      rootCause: 'Design review sebelum rilis 2D/produksi belum menggunakan checklist verifikasi teknis baku.',
      correctiveAction: 'Wajibkan mini-review konsep 3D bersama Lead/Produksi sebelum masuk ke tahap 2D detailing.'
    }
  },
  {
    key: 'Man',
    shortTitle: 'Man',
    title: 'Man & Beban PIC',
    sixMLabel: 'Man / SDM',
    position: 'bottom',
    description: 'Beban SPK menumpuk pada PIC tertentu, overlap prioritas pekerjaan, atau keterbatasan kapasitas.',
    keywords: [
      'overload',
      'numpuk',
      'menumpuk',
      'antre',
      'antri',
      'pic',
      'drafter',
      'engineer',
      'kapasitas',
      'cuti',
      'izin',
      'sakit',
      'sibuk',
      'prioritas',
      'paralel',
      'double',
      'personil'
    ],
    accentText: 'text-rose-800',
    accentBg: 'bg-rose-50',
    accentBorder: 'border-rose-200',
    barColor: '#DC2626',
    fiveWhyChain: {
      why1: 'Pengerjaan drawing melewati target karena antrean SPK pada PIC yang sama menumpuk.',
      why2: 'Distribusi SPK baru belum menyeimbangkan jumlah Qty Drawing aktif tiap engineer.',
      rootCause: 'Tidak ada batas beban kerja paralel per PIC atau pembagian sub-assembly antar tim.',
      correctiveAction: 'Pantau distribusi Qty Drawing per PIC setiap minggu dan pecah proyek besar ke beberapa engineer.'
    }
  },
  {
    key: 'Tools',
    shortTitle: 'Tools',
    title: 'Tools & Teknis CAD',
    sixMLabel: 'Machine / Tools',
    position: 'bottom',
    description: 'Kendala software CAD, file assembly terlalu berat, error file, atau kendala perangkat/jaringan.',
    keywords: [
      'cad',
      'software',
      'solidworks',
      'inventor',
      'autocad',
      'crash',
      'hang',
      'lemot',
      'berat',
      'corrupt',
      'rusak',
      'pc',
      'laptop',
      'komputer',
      'jaringan',
      'server',
      'lisensi',
      'step',
      'format'
    ],
    accentText: 'text-cyan-800',
    accentBg: 'bg-cyan-50',
    accentBorder: 'border-cyan-200',
    barColor: '#0891B2',
    fiveWhyChain: {
      why1: 'Proses modeling/rendering terhambat oleh kendala perangkat lunak atau file CAD.',
      why2: 'Assembly besar atau konversi file membutuhkan waktu proses dan perbaikan teknis ekstra.',
      rootCause: 'Struktur sub-assembly belum terstandarisasi ringan dan belum ada template CAD baku.',
      correctiveAction: 'Gunakan konfigurasi lightweight/simplified assembly dan lakukan backup berkala di Drive/server.'
    }
  },
  {
    key: 'Schedule',
    shortTitle: 'Schedule',
    title: 'Schedule & Estimasi Target',
    sixMLabel: 'Measurement / Schedule',
    position: 'bottom',
    description: 'Target Design terlalu mepet sejak permintaan masuk, percepatan delivery, atau jadwal berubah mendadak.',
    keywords: [
      'mepet',
      'urgent',
      'dadakan',
      'mendadak',
      'buru',
      'cepet',
      'cepat',
      'percepatan',
      'target',
      'jadwal',
      'schedule',
      'deadline',
      'delivery',
      'mundur',
      'geser'
    ],
    accentText: 'text-emerald-800',
    accentBg: 'bg-emerald-50',
    accentBorder: 'border-emerald-200',
    barColor: '#059669',
    fiveWhyChain: {
      why1: 'Target Design terlewati karena durasi kerja yang dialokasikan tidak sebanding dengan jumlah drawing.',
      why2: 'Permintaan urgent / perubahan jadwal delivery tidak diikuti penyesuaian kapasitas atau cakupan checklist.',
      rootCause: 'Penentuan Target Design belum memakai standar estimasi jam kerja per kompleksitas & Qty Drawing.',
      correctiveAction: 'Gunakan rumus estimasi lead time berbasis Qty Drawing dan tandai proyek urgent sejak SPK terbit.'
    }
  },
  {
    key: 'Environment',
    shortTitle: 'Environment',
    title: 'Environment & Kondisi Kerja',
    sixMLabel: 'Environment / K3',
    position: 'bottom',
    description: 'Kondisi lingkungan kerja, pencahayaan, kebisingan, suhu/AC, ergonomi workstation, gangguan listrik/internet, atau faktor K3.',
    keywords: [
      'lingkungan',
      'environment',
      'k3',
      'safety',
      'listrik',
      'mati lampu',
      'padam',
      'internet',
      'wifi',
      'panas',
      'bising',
      'sempit',
      'ergonomi',
      'kecelakaan',
      'bahaya',
      'banjir',
      'suhu',
      'hse',
      '5r',
      'ruangan',
      'meja',
      'kursi',
      'ac ',
      'ventilasi'
    ],
    accentText: 'text-teal-800',
    accentBg: 'bg-teal-50',
    accentBorder: 'border-teal-200',
    barColor: '#0D9488',
    fiveWhyChain: {
      why1: 'Fokus dan produktivitas desain terganggu akibat kondisi lingkungan kerja, infrastruktur listrik/jaringan, atau aspek K3.',
      why2: 'Gangguan utilitas ruangan, ergonomi workstation, atau paparan kebisingan area produksi tidak segera dimitigasi.',
      rootCause: 'Belum ada standar inspeksi kesiapan lingkungan kerja & K3 (5R, ergonomi, utilitas CAD) secara berkala di area Engineering.',
      correctiveAction: 'Lakukan audit 5R & K3 workstation bulanan, sediakan backup UPS/jaringan, dan pisahkan area koordinasi bising dari zona fokus desain.'
    }
  }
];

export const FISHBONE_BRANCH_MAP: Record<DelayFishboneCategory, FishboneBranchMeta> =
  FISHBONE_BRANCHES.reduce((acc, branch) => {
    acc[branch.key] = branch;
    return acc;
  }, {} as Record<DelayFishboneCategory, FishboneBranchMeta>);

export interface EffectiveBranchAnalysis {
  key: DelayFishboneCategory;
  title: string;
  sixMLabel: string;
  why1: string;
  why2: string;
  why3: string;
  why4: string;
  why5: string;
  rootCause: string;
  correctiveAction: string;
  isCustomized: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export function getEffectiveBranchAnalysis(
  key: DelayFishboneCategory,
  branchOverrides?: Partial<Record<DelayFishboneCategory, DelayBranchOverride>>
): EffectiveBranchAnalysis {
  const base = FISHBONE_BRANCH_MAP[key];
  const ov = branchOverrides?.[key];
  const hasCustom = Boolean(
    ov &&
      (ov.title?.trim() ||
        ov.why1?.trim() ||
        ov.why2?.trim() ||
        ov.why3?.trim() ||
        ov.why4?.trim() ||
        ov.why5?.trim() ||
        ov.rootCause?.trim() ||
        ov.correctiveAction?.trim())
  );

  return {
    key,
    title: ov?.title?.trim() || base.title,
    sixMLabel: base.sixMLabel,
    why1: ov?.why1?.trim() || base.fiveWhyChain.why1,
    why2: ov?.why2?.trim() || base.fiveWhyChain.why2,
    why3: ov?.why3?.trim() || '',
    why4: ov?.why4?.trim() || '',
    why5: ov?.why5?.trim() || '',
    rootCause: ov?.rootCause?.trim() || base.fiveWhyChain.rootCause,
    correctiveAction: ov?.correctiveAction?.trim() || base.fiveWhyChain.correctiveAction,
    isCustomized: hasCustom,
    updatedBy: ov?.updatedBy,
    updatedAt: ov?.updatedAt
  };
}

export interface AnalyzedDelayItem {
  project: EngineeringProject;
  delayType: 'overdue' | 'late';
  delayDays: number;
  targetDate: string;
  actualOrRefDate: string;
  explanationText: string;
  hasExplanation: boolean;
  classification: FishboneClassificationKey;
  classificationSource: 'manual' | 'keyword' | 'heuristic' | 'none';
  matchedReasonHint: string;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function getDelayedProjectInfo(
  project: EngineeringProject,
  referenceDate: Date = new Date()
): {
  isDelayed: boolean;
  delayType: 'overdue' | 'late' | null;
  delayDays: number;
  targetDate: string;
  actualOrRefDate: string;
} {
  if (project.Status === 'Batal') {
    return { isDelayed: false, delayType: null, delayDays: 0, targetDate: '', actualOrRefDate: '' };
  }

  const targetStr = String(project['Target Design'] || '').trim();
  const targetDate = parseMilestoneLocalDate(targetStr);
  if (!targetDate) {
    return { isDelayed: false, delayType: null, delayDays: 0, targetDate: targetStr, actualOrRefDate: '' };
  }

  // Case 1: Completed after Target Design -> Late
  if (project.Status === 'Selesai') {
    const actualStr = String(project['Tanggal Penyelesaian'] || project['Aktual Engineering'] || '').trim();
    const actualDate = parseMilestoneLocalDate(actualStr);
    if (actualDate && actualDate.getTime() > targetDate.getTime()) {
      const delayDays = Math.max(1, Math.round((actualDate.getTime() - targetDate.getTime()) / MS_PER_DAY));
      return {
        isDelayed: true,
        delayType: 'late',
        delayDays,
        targetDate: targetStr,
        actualOrRefDate: actualStr
      };
    }
    return { isDelayed: false, delayType: null, delayDays: 0, targetDate: targetStr, actualOrRefDate: actualStr };
  }

  // Case 2: Active (In Progress / Revisi) past Target Design -> Overdue
  const milestone = calculateProjectMilestoneOverdue(targetStr, project.Status, referenceDate);
  if (milestone.isOverdue && milestone.daysOverdue > 0) {
    return {
      isDelayed: true,
      delayType: 'overdue',
      delayDays: milestone.daysOverdue,
      targetDate: targetStr,
      actualOrRefDate: 'Belum Selesai'
    };
  }

  return { isDelayed: false, delayType: null, delayDays: 0, targetDate: targetStr, actualOrRefDate: '' };
}

export function classifyDelayedProject(
  project: EngineeringProject,
  referenceDate: Date = new Date()
): AnalyzedDelayItem | null {
  const info = getDelayedProjectInfo(project, referenceDate);
  if (!info.isDelayed || !info.delayType) return null;

  const rawKeterangan = String(project.keterangan || '').trim();
  const pendingNotes = getProjectPendingNotes(project);
  const pendingText = pendingNotes
    .map((n) => `${n.category}: ${n.note}`)
    .join('; ');
  const combinedExplanation = [rawKeterangan, pendingText].filter(Boolean).join(' | ');
  const hasExplanation = Boolean(combinedExplanation || project.delayCategory);

  // 1. Explicit manual Fishbone category
  if (project.delayCategory && FISHBONE_BRANCH_MAP[project.delayCategory]) {
    return {
      project,
      delayType: info.delayType,
      delayDays: info.delayDays,
      targetDate: info.targetDate,
      actualOrRefDate: info.actualOrRefDate,
      explanationText: combinedExplanation,
      hasExplanation: true,
      classification: project.delayCategory,
      classificationSource: 'manual',
      matchedReasonHint: `Ditandai manual sebagai ${FISHBONE_BRANCH_MAP[project.delayCategory].shortTitle}`
    };
  }

  // 2. Keyword matching across keterangan + pendingNotes
  const lower = combinedExplanation.toLowerCase();
  if (lower) {
    let bestBranch: DelayFishboneCategory | null = null;
    let bestScore = 0;
    let bestKeyword = '';

    for (const branch of FISHBONE_BRANCHES) {
      let score = 0;
      let firstHit = '';
      for (const kw of branch.keywords) {
        if (lower.includes(kw)) {
          score += 1;
          if (!firstHit) firstHit = kw.trim();
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestBranch = branch.key;
        bestKeyword = firstHit;
      }
    }

    if (bestBranch && bestScore > 0) {
      return {
        project,
        delayType: info.delayType,
        delayDays: info.delayDays,
        targetDate: info.targetDate,
        actualOrRefDate: info.actualOrRefDate,
        explanationText: combinedExplanation,
        hasExplanation: true,
        classification: bestBranch,
        classificationSource: 'keyword',
        matchedReasonHint: `Terdeteksi kata kunci "${bestKeyword}"`
      };
    }
  }

  // 3. Structural heuristics from project fields (Status, lead time, pending checklists)
  const reqDate = parseMilestoneLocalDate(project['Permintaan Drawing/Design']);
  const tgtDate = parseMilestoneLocalDate(project['Target Design']);
  const leadTimeDays =
    reqDate && tgtDate ? Math.round((tgtDate.getTime() - reqDate.getTime()) / MS_PER_DAY) : null;

  if (project.Status === 'Revisi') {
    return {
      project,
      delayType: info.delayType,
      delayDays: info.delayDays,
      targetDate: info.targetDate,
      actualOrRefDate: info.actualOrRefDate,
      explanationText: combinedExplanation,
      hasExplanation,
      classification: 'Method',
      classificationSource: 'heuristic',
      matchedReasonHint: 'Status proyek sedang Revisi'
    };
  }

  if (project['Konsep 3D/2D'] && !project.APPROVAL && !rawKeterangan) {
    return {
      project,
      delayType: info.delayType,
      delayDays: info.delayDays,
      targetDate: info.targetDate,
      actualOrRefDate: info.actualOrRefDate,
      explanationText: combinedExplanation,
      hasExplanation,
      classification: 'Customer',
      classificationSource: 'heuristic',
      matchedReasonHint: 'Tahap Konsep selesai, APPROVAL masih kosong'
    };
  }

  if (project['3D'] && (!project['list material'] || !project['LIST STANDARD PART']) && !rawKeterangan) {
    return {
      project,
      delayType: info.delayType,
      delayDays: info.delayDays,
      targetDate: info.targetDate,
      actualOrRefDate: info.actualOrRefDate,
      explanationText: combinedExplanation,
      hasExplanation,
      classification: 'Material',
      classificationSource: 'heuristic',
      matchedReasonHint: '3D selesai, list material / standard part tertahan'
    };
  }

  if (leadTimeDays !== null && leadTimeDays >= 0 && leadTimeDays <= 2) {
    return {
      project,
      delayType: info.delayType,
      delayDays: info.delayDays,
      targetDate: info.targetDate,
      actualOrRefDate: info.actualOrRefDate,
      explanationText: combinedExplanation,
      hasExplanation,
      classification: 'Schedule',
      classificationSource: 'heuristic',
      matchedReasonHint: `Jarak Permintaan ke Target hanya ${leadTimeDays} hari`
    };
  }

  return {
    project,
    delayType: info.delayType,
    delayDays: info.delayDays,
    targetDate: info.targetDate,
    actualOrRefDate: info.actualOrRefDate,
    explanationText: combinedExplanation,
    hasExplanation,
    classification: 'Unclassified',
    classificationSource: 'none',
    matchedReasonHint: combinedExplanation
      ? 'Keterangan belum mengarah ke kategori spesifik — pilih kategori manual'
      : 'Belum ada keterangan / kategori keterlambatan'
  };
}

export interface ParetoBucket {
  key: FishboneClassificationKey;
  label: string;
  count: number;
  totalDelayDays: number;
  avgDelayDays: number;
  percent: number;
  cumulativePercent: number;
  barColor: string;
}

export function buildParetoSummary(items: AnalyzedDelayItem[]): ParetoBucket[] {
  if (items.length === 0) return [];
  const total = items.length;
  const groups = new Map<FishboneClassificationKey, AnalyzedDelayItem[]>();

  items.forEach((item) => {
    const arr = groups.get(item.classification) || [];
    arr.push(item);
    groups.set(item.classification, arr);
  });

  const sorted = Array.from(groups.entries())
    .map(([key, list]) => {
      const totalDelayDays = list.reduce((sum, i) => sum + i.delayDays, 0);
      const avgDelayDays = Number((totalDelayDays / list.length).toFixed(1));
      const meta = key === 'Unclassified' ? null : FISHBONE_BRANCH_MAP[key];
      return {
        key,
        label: meta ? meta.title : 'Belum Dikategorikan',
        count: list.length,
        totalDelayDays,
        avgDelayDays,
        percent: Number(((list.length / total) * 100).toFixed(1)),
        cumulativePercent: 0,
        barColor: meta ? meta.barColor : '#64748B'
      };
    })
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.totalDelayDays - a.totalDelayDays;
    });

  let running = 0;
  return sorted.map((bucket, idx) => {
    running += bucket.count;
    return {
      ...bucket,
      cumulativePercent: idx === sorted.length - 1 ? 100 : Number(((running / total) * 100).toFixed(1))
    };
  });
}

export interface SpkMilestoneStage {
  key: string;
  label: string;
  dateStr: string;
  isDone: boolean;
  gapDaysFromPrev: number | null;
}

export interface SpkBottleneckAnalysis {
  stages: SpkMilestoneStage[];
  completedRequired: number;
  totalRequired: number;
  stalledStage: string | null;
  longestGapLabel: string | null;
  longestGapDays: number;
  openPendingCount: number;
  leadTimePlannedDays: number | null;
}

export function analyzeSpkBottleneck(
  project: EngineeringProject,
  activeChecklistKeys?: string[]
): SpkBottleneckAnalysis {
  const requiredKeys = getProjectRequiredChecklists(project, activeChecklistKeys);
  const stages: SpkMilestoneStage[] = [];

  const reqStr = String(project['Permintaan Drawing/Design'] || '').trim();
  const reqDate = parseMilestoneLocalDate(reqStr);
  const tgtStr = String(project['Target Design'] || '').trim();
  const tgtDate = parseMilestoneLocalDate(tgtStr);

  stages.push({
    key: '__request__',
    label: 'Permintaan Masuk',
    dateStr: reqStr,
    isDone: Boolean(reqStr),
    gapDaysFromPrev: null
  });

  let prevDate = reqDate;
  let longestGapDays = 0;
  let longestGapLabel: string | null = null;
  let prevLabel = 'Permintaan Masuk';
  let completedRequired = 0;
  let stalledStage: string | null = null;

  requiredKeys.forEach((key) => {
    const val = String(project[key] || '').trim();
    const parsed = parseMilestoneLocalDate(val);
    const isDone = Boolean(val);
    if (isDone) {
      completedRequired += 1;
    } else if (!stalledStage) {
      stalledStage = key;
    }

    let gap: number | null = null;
    if (parsed && prevDate) {
      gap = Math.max(0, Math.round((parsed.getTime() - prevDate.getTime()) / MS_PER_DAY));
      if (gap > longestGapDays) {
        longestGapDays = gap;
        longestGapLabel = `${prevLabel} → ${key}`;
      }
    }
    if (parsed) {
      prevDate = parsed;
      prevLabel = key;
    }

    stages.push({
      key,
      label: key,
      dateStr: val,
      isDone,
      gapDaysFromPrev: gap
    });
  });

  const leadTimePlannedDays =
    reqDate && tgtDate
      ? Math.max(0, Math.round((tgtDate.getTime() - reqDate.getTime()) / MS_PER_DAY))
      : null;

  const openPendingCount = getOpenPendingNotes(project).length;

  return {
    stages,
    completedRequired,
    totalRequired: requiredKeys.length,
    stalledStage,
    longestGapLabel,
    longestGapDays,
    openPendingCount,
    leadTimePlannedDays
  };
}

export function normalizeDelaySpkRca(rca?: Partial<DelaySpkRca> | null): DelaySpkRca {
  const secondary = Array.isArray(rca?.secondaryCategories)
    ? Array.from(
        new Set(
          rca.secondaryCategories.filter(
            (c): c is DelayFishboneCategory => Boolean(c && FISHBONE_BRANCH_MAP[c])
          )
        )
      )
    : [];

  return {
    secondaryCategories: secondary,
    why1: String(rca?.why1 || '').trim(),
    why2: String(rca?.why2 || '').trim(),
    why3: String(rca?.why3 || '').trim(),
    why4: String(rca?.why4 || '').trim(),
    why5: String(rca?.why5 || '').trim(),
    rootCause: String(rca?.rootCause || '').trim(),
    correctiveAction: String(rca?.correctiveAction || '').trim(),
    preventiveAction: String(rca?.preventiveAction || '').trim(),
    conclusion: String(rca?.conclusion || '').trim(),
    actionPic: String(rca?.actionPic || '').trim(),
    actionDueDate: String(rca?.actionDueDate || '').trim(),
    actionStatus:
      rca?.actionStatus === 'in_progress' || rca?.actionStatus === 'closed'
        ? rca.actionStatus
        : 'open',
    updatedBy: String(rca?.updatedBy || '').trim(),
    updatedAt: String(rca?.updatedAt || '').trim()
  };
}

export function hasCustomSpkRca(project: EngineeringProject): boolean {
  const rca = project.delayRca;
  if (!rca) return false;
  return Boolean(
    (rca.secondaryCategories && rca.secondaryCategories.length > 0) ||
      rca.why1?.trim() ||
      rca.why2?.trim() ||
      rca.why3?.trim() ||
      rca.why4?.trim() ||
      rca.why5?.trim() ||
      rca.rootCause?.trim() ||
      rca.correctiveAction?.trim() ||
      rca.preventiveAction?.trim() ||
      rca.conclusion?.trim()
  );
}

export function buildAutoSpkRcaDraft(
  item: AnalyzedDelayItem,
  bottleneck: SpkBottleneckAnalysis
): DelaySpkRca {
  const branchMeta =
    item.classification !== 'Unclassified'
      ? FISHBONE_BRANCH_MAP[item.classification]
      : FISHBONE_BRANCH_MAP.Method;
  const delayLabel =
    item.delayType === 'overdue'
      ? `masih overdue ${item.delayDays} hari melewati Target Design (${item.targetDate})`
      : `selesai terlambat ${item.delayDays} hari dari Target Design (${item.targetDate}, aktual ${item.actualOrRefDate})`;
  const stageContext = bottleneck.stalledStage
    ? `Tahap checklist yang tertahan: ${bottleneck.stalledStage}.`
    : bottleneck.longestGapLabel
    ? `Durasi terlama terjadi pada transisi ${bottleneck.longestGapLabel} (${bottleneck.longestGapDays} hari).`
    : `Progres checklist ${bottleneck.completedRequired}/${bottleneck.totalRequired}.`;
  const reasonNote = item.explanationText
    ? `Keterangan tercatat: "${item.explanationText}".`
    : 'Belum ada keterangan spesifik tertulis di catatan proyek.';

  const why1 = `SPK ${item.project.SPK} (${item.project['Nama Project']}) ${delayLabel}. ${stageContext}`;
  const why2 = `${branchMeta.fiveWhyChain.why1} ${reasonNote}`;
  const why3 =
    bottleneck.openPendingCount > 0
      ? `Terdapat ${bottleneck.openPendingCount} catatan pending terbuka yang menghambat penutupan penuh. ${branchMeta.fiveWhyChain.why2}`
      : branchMeta.fiveWhyChain.why2;
  const rootCause = branchMeta.fiveWhyChain.rootCause;
  const correctiveAction =
    item.delayType === 'overdue'
      ? `Prioritaskan penyelesaian tahap ${bottleneck.stalledStage || 'akhir'} bersama PIC ${item.project.PIC || '-'} dan koordinasikan kendala ${branchMeta.shortTitle.toLowerCase()} segera.`
      : `Validasi seluruh dokumen/drawing rilis ${item.project.SPK} dan tutup item pending tersisa agar tidak mengganggu produksi.`;
  const preventiveAction = branchMeta.fiveWhyChain.correctiveAction;
  const conclusion = `Keterlambatan ${item.delayDays} hari pada SPK ${item.project.SPK} terutama dipicu faktor ${branchMeta.title}${
    bottleneck.stalledStage ? ` di tahap ${bottleneck.stalledStage}` : ''
  }. Fokus penyelesaian: ${correctiveAction}`;

  return {
    secondaryCategories: item.project.delayRca?.secondaryCategories || [],
    why1,
    why2,
    why3,
    rootCause,
    correctiveAction,
    preventiveAction,
    conclusion,
    actionPic: item.project.delayRca?.actionPic || item.project.PIC || '',
    actionDueDate: item.project.delayRca?.actionDueDate || '',
    actionStatus: item.project.delayRca?.actionStatus || (item.delayType === 'late' ? 'closed' : 'open')
  };
}

export function buildAutoExecutiveConclusion(
  scopeLabel: string,
  analyzedDelays: AnalyzedDelayItem[],
  paretoBuckets: ParetoBucket[],
  branchOverrides?: Partial<Record<DelayFishboneCategory, DelayBranchOverride>>
): {
  headline: string;
  summaryParagraph: string;
  nextSteps: string[];
} {
  if (analyzedDelays.length === 0) {
    return {
      headline: `Tidak ada keterlambatan pada cakupan ${scopeLabel}.`,
      summaryParagraph:
        'Seluruh SPK pada cakupan aktif berjalan sesuai Target Design atau telah diselesaikan tepat waktu.',
      nextSteps: [
        'Pertahankan monitoring rutin H-3 sebelum Target Design.',
        'Pastikan catatan pending di proyek selesai tetap dipantau sampai status Closed.'
      ]
    };
  }

  const total = analyzedDelays.length;
  const overdueCount = analyzedDelays.filter((i) => i.delayType === 'overdue').length;
  const lateCount = total - overdueCount;
  const avgDays = Number(
    (analyzedDelays.reduce((s, i) => s + i.delayDays, 0) / total).toFixed(1)
  );
  const missingReason = analyzedDelays.filter((i) => !i.hasExplanation).length;
  const classifiedBuckets = paretoBuckets.filter((b) => b.key !== 'Unclassified');
  const top1 = classifiedBuckets[0];
  const top2 = classifiedBuckets[1];

  const topSummary = top1
    ? top2
      ? `Faktor dominan Pareto adalah ${top1.label} (${top1.count} SPK / ${top1.percent}%) dan ${top2.label} (${top2.count} SPK / ${top2.percent}%), yang secara gabungan menyumbang ${Number((top1.percent + top2.percent).toFixed(1))}% dari seluruh kasus.`
      : `Faktor dominan Pareto adalah ${top1.label} dengan ${top1.count} SPK (${top1.percent}%).`
    : 'Sebagian besar kasus belum memiliki kategori penyebab spesifik.';

  const headline = top1
    ? `Prioritas Perbaikan Utama: ${top1.label} (${top1.percent}% dari ${total} SPK terlambat)`
    : `${total} SPK terlambat perlu dilengkapi kategori penyebabnya`;

  const summaryParagraph = `Pada cakupan ${scopeLabel}, tercatat ${total} SPK terlambat (${overdueCount} overdue aktif dan ${lateCount} selesai terlambat) dengan rata-rata keterlambatan ${avgDays} hari. ${topSummary}`;

  const nextSteps: string[] = [];
  if (missingReason > 0) {
    nextSteps.push(
      `Lengkapi keterangan & kategori Fishbone untuk ${missingReason} SPK yang belum jelas alasannya agar evaluasi akurat.`
    );
  }
  if (overdueCount > 0) {
    nextSteps.push(
      `Lakukan review harian (containment) terhadap ${overdueCount} SPK yang masih berstatus overdue aktif dan tetapkan target rilis baru.`
    );
  }
  if (top1 && top1.key !== 'Unclassified') {
    const branch = FISHBONE_BRANCH_MAP[top1.key];
    const eff1 = getEffectiveBranchAnalysis(top1.key, branchOverrides);
    nextSteps.push(`Terapkan langkah pencegahan cabang #1 (${branch.shortTitle}): ${eff1.correctiveAction}`);
  }
  if (top2 && top2.key !== 'Unclassified') {
    const branch2 = FISHBONE_BRANCH_MAP[top2.key];
    const eff2 = getEffectiveBranchAnalysis(top2.key, branchOverrides);
    nextSteps.push(`Tindak lanjuti cabang #2 (${branch2.shortTitle}): ${eff2.correctiveAction}`);
  }

  return { headline, summaryParagraph, nextSteps };
}

export function buildRecommendedExecutiveActions(
  paretoBuckets: ParetoBucket[],
  branchOverrides?: Partial<Record<DelayFishboneCategory, DelayBranchOverride>>
): DelayExecutiveActionItem[] {
  const topBranches = paretoBuckets
    .filter((b): b is ParetoBucket & { key: DelayFishboneCategory } => b.key !== 'Unclassified')
    .slice(0, 3);

  return topBranches.map((bucket, idx) => {
    const eff = getEffectiveBranchAnalysis(bucket.key, branchOverrides);
    return {
      id: `rec_${bucket.key}_${Date.now()}_${idx}`,
      branch: bucket.key,
      action: eff.correctiveAction,
      pic: bucket.key === 'Man' || bucket.key === 'Schedule' ? 'Manager / Lead' : 'PIC Engineering',
      dueDate: '',
      status: 'open'
    };
  });
}
