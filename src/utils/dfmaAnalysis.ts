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
  SerahTerimaStandartPartItem
} from '../types/engineering';

export const DFMA_PROCESS_CATEGORIES: DfmaProcessCategory[] = [
  'Machining & CNC',
  'Sheet Metal & Bending',
  'Welding & Fabrication',
  'Assembly & Jig',
  'Material & Tolerance'
];

export const DEFAULT_DFMA_GUIDELINES: DfmaGuidelineRule[] = [
  {
    id: 'dfmg_01',
    code: 'DFMG-01',
    pillar: 'DFA',
    category: 'Assembly & Jig',
    title: 'Maksimalkan Penggunaan Komponen Standar (Standard Part Reuse)',
    ruleSummary:
      'Prioritaskan baut, pin, bearing, bushing, dan bracket standar katalog sebelum mendesain komponen custom baru.',
    doExample: 'Gunakan Dowel Pin & Socket Bolt JIS/DIN standar yang tercatat di List Standard Part.',
    avoidExample: 'Membuat pin/spacer custom dengan panjang ganjil yang harus dibubut khusus.',
    targetMetric: 'Rasio Std Part ≥ 60%',
    priority: 'Wajib',
    isDefault: true
  },
  {
    id: 'dfmg_02',
    code: 'DFMG-02',
    pillar: 'DFA',
    category: 'Assembly & Jig',
    title: 'Konsolidasi & Pengurangan Jumlah Komponen (Part Count Reduction)',
    ruleSummary:
      'Gabungkan beberapa part terpisah menjadi satu kesatuan apabila tidak ada gerakan relatif, perbedaan material mutlak, atau kebutuhan bongkar-pasang.',
    doExample: 'Cek 3 kriteria Boothroyd-Dewhurst: gerak relatif, beda material, atau akses servis.',
    avoidExample: 'Memecah bracket L menjadi 3 plat las terpisah tanpa alasan fungsional.',
    targetMetric: 'Reduksi Part ≥ 15%',
    priority: 'Wajib',
    isDefault: true
  },
  {
    id: 'dfmg_03',
    code: 'DFMG-03',
    pillar: 'DFA',
    category: 'Assembly & Jig',
    title: 'Desain Anti-Salah Pasang (Poka-Yoke / Asymmetric Pinning)',
    ruleSummary:
      'Tambahkan fitur asimetris, pin pengarah, atau chamfer pemandu agar komponen mustahil terpasang terbalik atau miring di lantai produksi.',
    doExample: 'Buat jarak lubang baut asimetris atau pasang 1 dowel pin offset sebagai kunci arah.',
    avoidExample: 'Pola lubang simetris penuh yang memungkinkan operator memasang terbalik 180°.',
    targetMetric: '0 Kesalahan Rakit',
    priority: 'Wajib',
    isDefault: true
  },
  {
    id: 'dfmg_04',
    code: 'DFMG-04',
    pillar: 'DFA',
    category: 'Assembly & Jig',
    title: 'Perakitan Satu Arah (Top-Down / Z-Axis) & Ruang Akses Tool',
    ruleSummary:
      'Susun urutan perakitan dari satu arah (atas ke bawah) dan sediakan ruang ayun kunci pas / hex key yang cukup tanpa membalik unit berat.',
    doExample: 'Pastikan clearance kunci L/socket ≥ 1.5× diameter kepala baut & bebas benturan.',
    avoidExample: 'Baut tersembunyi di balik rusuk yang tidak bisa dijangkau kunci standar.',
    targetMetric: 'Efisiensi DFA ≥ 65%',
    priority: 'Tinggi',
    isDefault: true
  },
  {
    id: 'dfmg_05',
    code: 'DFMG-05',
    pillar: 'DFM',
    category: 'Machining & CNC',
    title: 'Radius Internal Mengikuti Diameter Endmill Standar',
    ruleSummary:
      'Hindari sudut dalam 90° tajam pada pocket/slot CNC; gunakan radius dalam sedikit lebih besar dari radius cutter standar agar tidak perlu EDM.',
    doExample: 'Gunakan fillet R4 atau R6 pada pocket kedalaman 20 mm (R ≥ kedalaman / 6).',
    avoidExample: 'Sudut dalam R0.5 atau tajam di kantong dalam yang memaksa proses wire-cut/EDM.',
    targetMetric: 'R ≥ 3 mm / L/D ≤ 4',
    priority: 'Wajib',
    isDefault: true
  },
  {
    id: 'dfmg_06',
    code: 'DFMG-06',
    pillar: 'DFM',
    category: 'Material & Tolerance',
    title: 'Terapkan Toleransi Realistis Sesuai Kapabilitas Proses (Cpk)',
    ruleSummary:
      'Gunakan toleransi umum (ISO 2768-m) pada dimensi non-fungsional; batasi toleransi ketat (±0.01 / H7) hanya pada dudukan bearing/dowel agar biaya CNC tidak melonjak.',
    doExample: 'Beri toleransi H7/g6 khusus lubang dowel & shaft; dimensi luar pakai ISO 2768-m.',
    avoidExample: 'Menulis ±0.02 mm untuk seluruh panjang rangka las atau plat non-fungsional.',
    targetMetric: 'Cpk Proses ≥ 1.33',
    priority: 'Wajib',
    isDefault: true
  },
  {
    id: 'dfmg_07',
    code: 'DFMG-07',
    pillar: 'DFM',
    category: 'Sheet Metal & Bending',
    title: 'Jarak Lubang ke Garis Tekuk & Panjang Flange Minimum',
    ruleSummary:
      'Jaga jarak lubang/slot terhadap garis tekuk (bending line) agar lubang tidak berubah bentuk saat proses press brake.',
    doExample: 'Jarak tepi lubang ke garis tekuk ≥ 2.5×t + R_bend; panjang flange ≥ 4×t.',
    avoidExample: 'Lubang berjarak 2 mm dari garis tekuk plat 3 mm sehingga lonjong saat ditekuk.',
    targetMetric: 'Jarak ≥ 2.5t + R',
    priority: 'Tinggi',
    isDefault: true
  },
  {
    id: 'dfmg_08',
    code: 'DFMG-08',
    pillar: 'DFM',
    category: 'Welding & Fabrication',
    title: 'Akses Torch Las & Pengendalian Distorsi Termal',
    ruleSummary:
      'Pastikan celah las cukup untuk sudut torch (45°) dan gunakan las stitch (intermittent) untuk mengurangi warping/melengkung pada struktur plat/hollow.',
    doExample: 'Gunakan las stitch simetris dan sediakan relief / chamfer persiapan kampuh.',
    avoidExample: 'Las penuh berkeliling pada area sempit di dalam box tertutup yang sulit dijangkau.',
    targetMetric: 'Distorsi ≤ 0.5 mm/m',
    priority: 'Tinggi',
    isDefault: true
  },
  {
    id: 'dfmg_09',
    code: 'DFMG-09',
    pillar: 'DFM',
    category: 'Material & Tolerance',
    title: 'Sesuaikan Ukuran Bahan Baku dengan Stok Plat / As Standar',
    ruleSummary:
      'Rancang dimensi luar blok/plat mengikuti ukuran tebal material standar pasar (mis. plat 6, 8, 10, 12, 16 mm) untuk meminimalkan waktu skrap dan facing.',
    doExample: 'Pilih ketebalan jadi 19 mm dari plat 20 mm atau gunakan tebal raw standar jika non-kritis.',
    avoidExample: 'Menentukan tebal 13.5 mm yang memaksa pengurangan besar dari plat 16 mm.',
    targetMetric: 'Scrap Material ≤ 12%',
    priority: 'Standar',
    isDefault: true
  },
  {
    id: 'dfmg_10',
    code: 'DFMG-10',
    pillar: 'DFMA',
    category: 'Assembly & Jig',
    title: 'Standarisasi Jenis & Ukuran Pengikat (Fastener Consolidation)',
    ruleSummary:
      'Batasi variasi ukuran baut (misal cukup M6, M8, M12 dalam satu mesin/jig) agar teknisi tidak perlu sering ganti mata obeng/kunci dan menghindari salah baut.',
    doExample: 'Maksimal 2–3 ukuran baut standar per sub-assembly dengan panjang seragam.',
    avoidExample: 'Mencampur M5, M6, M7, M8, M10 dengan kepala baut berbeda dalam satu frame.',
    targetMetric: 'Maks 3 Varian Baut',
    priority: 'Tinggi',
    isDefault: true
  },
  {
    id: 'dfmg_11',
    code: 'DFMG-11',
    pillar: 'DFM',
    category: 'Machining & CNC',
    title: 'Minimalkan Setup Cekam Mesin (Reduce Machining Setups)',
    ruleSummary:
      'Kelompokkan lubang, ulir, dan pocket pada bidang sesedikit mungkin (idealnya 1–2 sisi) agar pengerjaan CNC tidak memerlukan banyak jig/balik benda kerja.',
    doExample: 'Desain akses lubang dan pocket pada 1 sisi utama atau ortogonal yang jelas datum-nya.',
    avoidExample: 'Lubang miring 23° & 47° yang memaksa 5 kali ganti setup mesin manual/5-axis.',
    targetMetric: 'Setup ≤ 2 Sisi',
    priority: 'Tinggi',
    isDefault: true
  },
  {
    id: 'dfmg_12',
    code: 'DFMG-12',
    pillar: 'DFMA',
    category: 'Welding & Fabrication',
    title: 'Keselamatan Penanganan (K3), Chamfer & Fitur Angkat (Lifting)',
    ruleSummary:
      'Cantumkan catatan chamfer/deburring untuk menghilangkan sisi tajam (K3 operator) serta eyebolt / lifting lug untuk komponen/rakitan > 20 kg.',
    doExample: 'Tambahkan ulir lifting M16 & instruksi "Break all sharp edges 0.5×45°" di 2D drawing.',
    avoidExample: 'Komponen plat baja berat tanpa titik angkat atau tepi tajam tanpa chamfer.',
    targetMetric: '100% K3 Compliant',
    priority: 'Wajib',
    isDefault: true
  }
];

export const DEFAULT_DFMA_CHECKS: DfmaCriterionCheck[] = [
  {
    id: 'chk_dfm_tol',
    pillar: 'DFM',
    label: 'Toleransi gambar realistis & selaras kapabilitas mesin (Cpk)',
    status: 'pass',
    note: ''
  },
  {
    id: 'chk_dfm_mat',
    pillar: 'DFM',
    label: 'Ketebalan & dimensi material sesuai ukuran stok standar',
    status: 'pass',
    note: ''
  },
  {
    id: 'chk_dfm_mach',
    pillar: 'DFM',
    label: 'Radius/fitur machining mengikuti tooling standar & setup minimal',
    status: 'pass',
    note: ''
  },
  {
    id: 'chk_dfm_k3',
    pillar: 'DFM',
    label: 'Chamfer/deburr tepi tajam & akses las/fabrikasi aman (K3)',
    status: 'pass',
    note: ''
  },
  {
    id: 'chk_dfa_std',
    pillar: 'DFA',
    label: 'Maksimalkan komponen standar (List Standard Part)',
    status: 'pass',
    note: ''
  },
  {
    id: 'chk_dfa_part',
    pillar: 'DFA',
    label: 'Jumlah komponen sudah dikonsolidasikan (part count minimal)',
    status: 'pass',
    note: ''
  },
  {
    id: 'chk_dfa_poka',
    pillar: 'DFA',
    label: 'Fitur Poka-Yoke / pin pengarah tersedia agar tidak salah pasang',
    status: 'warning',
    note: ''
  },
  {
    id: 'chk_dfa_tool',
    pillar: 'DFA',
    label: 'Clearance alat & arah perakitan top-down memadai',
    status: 'pass',
    note: ''
  }
];

export function computeDfmaScores(params: {
  partCountBefore: number;
  partCountAfter: number;
  theoreticalMinParts: number;
  stdPartCount: number;
  customPartCount: number;
  assemblyTimeBeforeMin: number;
  assemblyTimeAfterMin: number;
  estimatedUnitCostBefore: number;
  estimatedUnitCostAfter: number;
  pokaYokeApplied: boolean;
  checks: DfmaCriterionCheck[];
}): {
  partReductionPct: number;
  stdPartRatioPct: number;
  assemblyTimeSavedMin: number;
  assemblyTimeSavedPct: number;
  costSavedRp: number;
  costSavedPct: number;
  dfmScore: number;
  dfaEfficiencyPct: number;
  overallDfmaScore: number;
  readinessLabel: 'Optimal (Siap Rilis)' | 'Perlu Optimasi' | 'Perlu Re-Design';
} {
  const beforeParts = Math.max(1, Number(params.partCountBefore) || 1);
  const afterParts = Math.max(1, Number(params.partCountAfter) || beforeParts);
  const minParts = Math.max(1, Math.min(afterParts, Number(params.theoreticalMinParts) || 1));

  const partReductionPct =
    beforeParts > 0
      ? Number((((beforeParts - afterParts) / beforeParts) * 100).toFixed(1))
      : 0;

  const stdCnt = Math.max(0, Number(params.stdPartCount) || 0);
  const custCnt = Math.max(0, Number(params.customPartCount) || 0);
  const totalClassified = stdCnt + custCnt;
  const stdPartRatioPct =
    totalClassified > 0
      ? Number(((stdCnt / totalClassified) * 100).toFixed(1))
      : 0;

  const tBefore = Math.max(0.1, Number(params.assemblyTimeBeforeMin) || 1);
  const tAfter = Math.max(0.1, Number(params.assemblyTimeAfterMin) || tBefore);
  const assemblyTimeSavedMin = Number((tBefore - tAfter).toFixed(1));
  const assemblyTimeSavedPct = Number((((tBefore - tAfter) / tBefore) * 100).toFixed(1));

  const cBefore = Math.max(0, Number(params.estimatedUnitCostBefore) || 0);
  const cAfter = Math.max(0, Number(params.estimatedUnitCostAfter) || cBefore);
  const costSavedRp = Math.round(cBefore - cAfter);
  const costSavedPct = cBefore > 0 ? Number((((cBefore - cAfter) / cBefore) * 100).toFixed(1)) : 0;

  // DFM checklist score (0..100)
  const dfmChecks = (params.checks || []).filter((c) => c.pillar === 'DFM');
  const dfaChecks = (params.checks || []).filter((c) => c.pillar === 'DFA');

  const scoreChecks = (list: DfmaCriterionCheck[]): number => {
    if (list.length === 0) return 75;
    const sum = list.reduce((acc, item) => {
      if (item.status === 'pass') return acc + 100;
      if (item.status === 'warning') return acc + 60;
      return acc + 20;
    }, 0);
    return Math.round(sum / list.length);
  };

  const dfmScore = scoreChecks(dfmChecks);
  const dfaChecklistScore = scoreChecks(dfaChecks);

  // Practical Boothroyd-Dewhurst inspired DFA Efficiency:
  // Combines part ratio (minParts / afterParts), time improvement, poka-yoke bonus, and DFA checklist score
  const structuralPartEfficiency = Math.min(100, (minParts / afterParts) * 100);
  const timeEfficiencyRatio = tBefore > 0 ? Math.min(100, (tBefore / Math.max(tAfter, tBefore * 0.5)) * 65) : 65;
  const pokaBonus = params.pokaYokeApplied ? 6 : 0;
  const rawDfaEff =
    structuralPartEfficiency * 0.4 +
    dfaChecklistScore * 0.35 +
    Math.min(100, timeEfficiencyRatio) * 0.25 +
    pokaBonus;
  const dfaEfficiencyPct = Math.max(10, Math.min(100, Math.round(rawDfaEff)));

  // Overall DFMA Score: 45% DFM + 40% DFA + 15% Standard Part Ratio (capped)
  const stdScoreComponent = totalClassified > 0 ? Math.min(100, stdPartRatioPct * 1.15) : 65;
  const overallDfmaScore = Math.max(
    10,
    Math.min(100, Math.round(dfmScore * 0.45 + dfaEfficiencyPct * 0.4 + stdScoreComponent * 0.15))
  );

  const readinessLabel: 'Optimal (Siap Rilis)' | 'Perlu Optimasi' | 'Perlu Re-Design' =
    overallDfmaScore >= 80
      ? 'Optimal (Siap Rilis)'
      : overallDfmaScore >= 60
      ? 'Perlu Optimasi'
      : 'Perlu Re-Design';

  return {
    partReductionPct,
    stdPartRatioPct,
    assemblyTimeSavedMin,
    assemblyTimeSavedPct,
    costSavedRp,
    costSavedPct,
    dfmScore,
    dfaEfficiencyPct,
    overallDfmaScore,
    readinessLabel
  };
}

export function normalizeDfmaGuideline(raw: Partial<DfmaGuidelineRule>, idx = 0): DfmaGuidelineRule {
  const pillar: DfmaPillar =
    raw.pillar === 'DFM' || raw.pillar === 'DFA' || raw.pillar === 'DFMA' ? raw.pillar : 'DFMA';
  const category: DfmaProcessCategory = DFMA_PROCESS_CATEGORIES.includes(
    raw.category as DfmaProcessCategory
  )
    ? (raw.category as DfmaProcessCategory)
    : 'Assembly & Jig';
  const priority: 'Wajib' | 'Tinggi' | 'Standar' =
    raw.priority === 'Wajib' || raw.priority === 'Tinggi' || raw.priority === 'Standar'
      ? raw.priority
      : 'Tinggi';

  return {
    id: String(raw.id || `dfmg_${Date.now()}_${idx}`),
    code: String(raw.code || `DFMG-${String(idx + 1).padStart(2, '0')}`).trim(),
    pillar,
    category,
    title: String(raw.title || 'Aturan Desain DFMA').trim(),
    ruleSummary: String(raw.ruleSummary || '').trim(),
    doExample: String(raw.doExample || '').trim(),
    avoidExample: String(raw.avoidExample || '').trim(),
    targetMetric: String(raw.targetMetric || '-').trim(),
    priority,
    isDefault: Boolean(raw.isDefault),
    updatedBy: raw.updatedBy ? String(raw.updatedBy) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined
  };
}

export function normalizeDfmaAssessment(raw: Partial<DfmaAssessment>, idx = 0): DfmaAssessment {
  const processCategory: DfmaProcessCategory = DFMA_PROCESS_CATEGORIES.includes(
    raw.processCategory as DfmaProcessCategory
  )
    ? (raw.processCategory as DfmaProcessCategory)
    : 'Assembly & Jig';

  const status: DfmaAssessmentStatus =
    raw.status === 'in_review' || raw.status === 'approved' || raw.status === 'revision_needed'
      ? raw.status
      : 'draft';

  const checks: DfmaCriterionCheck[] = Array.isArray(raw.checks) && raw.checks.length > 0
    ? raw.checks.map((c, cIdx) => {
        const st: DfmaCheckStatus =
          c.status === 'warning' || c.status === 'fail' ? c.status : 'pass';
        return {
          id: String(c.id || `chk_${cIdx}`),
          pillar: c.pillar === 'DFA' ? 'DFA' : 'DFM',
          label: String(c.label || ''),
          status: st,
          note: c.note ? String(c.note) : ''
        };
      })
    : DEFAULT_DFMA_CHECKS.map((c) => ({ ...c }));

  const partCountBefore = Math.max(1, Number(raw.partCountBefore) || 12);
  const partCountAfter = Math.max(1, Number(raw.partCountAfter) || partCountBefore);
  const theoreticalMinParts = Math.max(
    1,
    Math.min(partCountAfter, Number(raw.theoreticalMinParts) || Math.max(1, Math.round(partCountAfter * 0.6)))
  );
  const stdPartCount = Math.max(0, Number(raw.stdPartCount) || 0);
  const customPartCount = Math.max(0, Number(raw.customPartCount) || 0);
  const assemblyTimeBeforeMin = Math.max(0.5, Number(raw.assemblyTimeBeforeMin) || 30);
  const assemblyTimeAfterMin = Math.max(0.5, Number(raw.assemblyTimeAfterMin) || assemblyTimeBeforeMin);
  const estimatedUnitCostBefore = Math.max(0, Number(raw.estimatedUnitCostBefore) || 0);
  const estimatedUnitCostAfter = Math.max(0, Number(raw.estimatedUnitCostAfter) || estimatedUnitCostBefore);
  const pokaYokeApplied = Boolean(raw.pokaYokeApplied);

  const computed = computeDfmaScores({
    partCountBefore,
    partCountAfter,
    theoreticalMinParts,
    stdPartCount,
    customPartCount,
    assemblyTimeBeforeMin,
    assemblyTimeAfterMin,
    estimatedUnitCostBefore,
    estimatedUnitCostAfter,
    pokaYokeApplied,
    checks
  });

  return {
    id: String(raw.id || `dfma_${Date.now()}_${idx}`),
    code: String(raw.code || `DFMA-${String(idx + 1).padStart(3, '0')}`).trim(),
    title: String(raw.title || 'Analisa DFMA Proyek').trim(),
    relatedSpk: raw.relatedSpk ? String(raw.relatedSpk).trim() : '',
    projectName: String(raw.projectName || '').trim(),
    customer: String(raw.customer || '').trim(),
    pic: String(raw.pic || '').trim(),
    processCategory,
    status,
    partCountBefore,
    partCountAfter,
    theoreticalMinParts,
    stdPartCount,
    customPartCount,
    assemblyTimeBeforeMin,
    assemblyTimeAfterMin,
    estimatedUnitCostBefore,
    estimatedUnitCostAfter,
    dfmScore: computed.dfmScore,
    dfaEfficiencyPct: computed.dfaEfficiencyPct,
    overallDfmaScore: computed.overallDfmaScore,
    pokaYokeApplied,
    checks,
    recommendations: String(raw.recommendations || '').trim(),
    designNotes: raw.designNotes ? String(raw.designNotes).trim() : '',
    isAutoGenerated: Boolean(raw.isAutoGenerated),
    autoSourceKey: raw.autoSourceKey ? String(raw.autoSourceKey) : undefined,
    createdBy: raw.createdBy ? String(raw.createdBy) : undefined,
    createdAt: raw.createdAt ? String(raw.createdAt) : undefined,
    updatedBy: raw.updatedBy ? String(raw.updatedBy) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined
  };
}

export function normalizeDfmaWorkspace(raw?: unknown): DfmaWorkspace {
  if (!raw || typeof raw !== 'object') {
    return {
      guidelines: DEFAULT_DFMA_GUIDELINES.map((g) => ({ ...g })),
      assessments: []
    };
  }
  const obj = raw as Partial<DfmaWorkspace>;
  const guidelines =
    Array.isArray(obj.guidelines) && obj.guidelines.length > 0
      ? obj.guidelines.map((g, i) => normalizeDfmaGuideline(g, i))
      : DEFAULT_DFMA_GUIDELINES.map((g) => ({ ...g }));

  const assessments = Array.isArray(obj.assessments)
    ? obj.assessments.map((a, i) => normalizeDfmaAssessment(a, i))
    : [];

  return {
    guidelines,
    assessments,
    updatedBy: obj.updatedBy ? String(obj.updatedBy) : undefined,
    updatedAt: obj.updatedAt ? String(obj.updatedAt) : undefined
  };
}

export function scanProjectsToDfmaAssessments(params: {
  projects: EngineeringProject[];
  standartPartList: SerahTerimaStandartPartItem[];
  reviewCostList: ReviewCostItem[];
  reviewErrorList: ReviewErrorItem[];
  existingAssessments: DfmaAssessment[];
  actorLabel: string;
}): {
  assessments: DfmaAssessment[];
  addedCount: number;
  updatedCount: number;
} {
  const existing = [...params.existingAssessments];
  const byAutoKey = new Map<string, number>();
  existing.forEach((a, idx) => {
    if (a.autoSourceKey) byAutoKey.set(a.autoSourceKey, idx);
  });

  let nextSeq = existing.length + 1;
  let addedCount = 0;
  let updatedCount = 0;
  const nowIso = new Date().toISOString();

  // Scan active projects or projects with errors / revisions / standard part records
  params.projects.forEach((p) => {
    if (p.Status === 'Batal') return;
    const spk = String(p.SPK || '').trim();
    if (!spk) return;
    const autoKey = `spk_dfma:${spk}`;

    const matchedHandovers = params.standartPartList.filter(
      (h) =>
        (h.spk && h.spk.trim() === spk) ||
        h.projectName.trim().toLowerCase() === String(p['Nama Project'] || '').trim().toLowerCase()
    );
    const stdPartCount = matchedHandovers.reduce((acc, h) => acc + (h.partNames?.length || 0), 0);
    const qtyDrawing = Math.max(1, Number(p['Qty Drawing']) || 4);

    const matchedErrors = params.reviewErrorList.filter(
      (e) =>
        e.projectName.trim().toLowerCase() === String(p['Nama Project'] || '').trim().toLowerCase() &&
        e.customer.trim().toLowerCase() === String(p.Customer || '').trim().toLowerCase()
    );
    const errCount = matchedErrors.reduce((acc, e) => acc + (e.errors?.length || 0), 0);

    const matchedCost = params.reviewCostList.find(
      (c) =>
        c.projectName.trim().toLowerCase() === String(p['Nama Project'] || '').trim().toLowerCase() &&
        c.customer.trim().toLowerCase() === String(p.Customer || '').trim().toLowerCase()
    );
    const budget = matchedCost?.anggaran || 0;
    const realisasi = matchedCost
      ? matchedCost.pengeluaran.reduce((s, x) => s + (Number(x.amount) || 0), 0)
      : 0;

    // Only auto-create for In Progress / Revisi projects or projects with errors/std parts (limit to meaningful ones)
    const isRelevant =
      p.Status === 'In Progress' ||
      p.Status === 'Revisi' ||
      errCount > 0 ||
      stdPartCount > 0 ||
      Boolean(p['Konsep 3D/2D']);

    if (!isRelevant) return;

    const checks: DfmaCriterionCheck[] = DEFAULT_DFMA_CHECKS.map((base) => {
      if (base.id === 'chk_dfa_std') {
        return {
          ...base,
          status: stdPartCount > 0 || Boolean(p['LIST STANDARD PART']) ? 'pass' : 'warning',
          note: stdPartCount > 0 ? `${stdPartCount} standard part tercatat` : ''
        };
      }
      if (base.id === 'chk_dfm_tol') {
        return {
          ...base,
          status: errCount > 0 || p.Status === 'Revisi' ? 'warning' : 'pass',
          note: errCount > 0 ? `${errCount} temuan error drawing` : ''
        };
      }
      if (base.id === 'chk_dfa_poka') {
        return {
          ...base,
          status: p.Status === 'Selesai' && errCount === 0 ? 'pass' : 'warning'
        };
      }
      return { ...base };
    });

    const customPartCount = qtyDrawing;
    const effectiveStdCount = stdPartCount > 0 ? stdPartCount : Boolean(p['LIST STANDARD PART']) ? Math.max(2, Math.round(qtyDrawing * 0.6)) : 1;
    const totalAfter = Math.max(2, customPartCount + effectiveStdCount);
    const totalBefore = Math.round(totalAfter * (errCount > 0 || p.Status === 'Revisi' ? 1.15 : 1.22));
    const minParts = Math.max(1, Math.round(totalAfter * 0.65));

    const unitCostBefore = budget > 0 ? budget : totalBefore * 150000;
    const unitCostAfter = realisasi > 0 ? realisasi : Math.round(unitCostBefore * 0.88);

    const status: DfmaAssessmentStatus =
      p.Status === 'Selesai' && errCount === 0
        ? 'approved'
        : p.Status === 'Revisi' || errCount > 0
        ? 'revision_needed'
        : 'in_review';

    const existingIdx = byAutoKey.get(autoKey);
    if (existingIdx !== undefined) {
      // Preserve Manager's manual overrides unless untouched; only refresh operational reference links gently
      const prev = existing[existingIdx];
      if (!prev.updatedBy || prev.updatedBy === 'Auto-Scan DFMA') {
        existing[existingIdx] = normalizeDfmaAssessment(
          {
            ...prev,
            stdPartCount: effectiveStdCount,
            customPartCount,
            status: prev.status === 'approved' ? 'approved' : status,
            updatedAt: nowIso
          },
          existingIdx
        );
        updatedCount += 1;
      }
      return;
    }

    const created = normalizeDfmaAssessment(
      {
        id: `dfma_auto_${Date.now()}_${nextSeq}`,
        code: `DFMA-${String(nextSeq).padStart(3, '0')}`,
        title: `DFMA ${p['Nama Project'] || spk}`,
        relatedSpk: spk,
        projectName: p['Nama Project'] || spk,
        customer: p.Customer || '-',
        pic: p.PIC || '-',
        processCategory: 'Assembly & Jig',
        status,
        partCountBefore: totalBefore,
        partCountAfter: totalAfter,
        theoreticalMinParts: minParts,
        stdPartCount: effectiveStdCount,
        customPartCount,
        assemblyTimeBeforeMin: Math.max(10, totalBefore * 3),
        assemblyTimeAfterMin: Math.max(8, Math.round(totalAfter * 2.4)),
        estimatedUnitCostBefore: unitCostBefore,
        estimatedUnitCostAfter: unitCostAfter,
        pokaYokeApplied: p.Status === 'Selesai' && errCount === 0,
        checks,
        recommendations:
          errCount > 0
            ? `Review ulang ${errCount} error drawing, optimalkan toleransi & tambah fitur Poka-Yoke sebelum rilis final.`
            : 'Pertahankan penggunaan komponen standar pada List Standard Part dan validasi clearance perakitan 3D.',
        designNotes: `Auto-scan dari SPK ${spk} (${p.Status})`,
        isAutoGenerated: true,
        autoSourceKey: autoKey,
        createdBy: params.actorLabel || 'Auto-Scan DFMA',
        createdAt: nowIso,
        updatedBy: 'Auto-Scan DFMA',
        updatedAt: nowIso
      },
      nextSeq - 1
    );

    existing.unshift(created);
    byAutoKey.set(autoKey, 0);
    nextSeq += 1;
    addedCount += 1;
  });

  return {
    assessments: existing,
    addedCount,
    updatedCount
  };
}
