import {
  Analysis4M1ECase,
  ChecklistKey,
  DelayRcaActionStatus,
  DesignFeedbackItem,
  EightDDiscipline,
  EightDReport,
  EightDSeverity,
  EightDSourceType,
  EngineeringProject,
  ExecutiveAnalyticsWorkspace,
  ExecutiveCalibration,
  ReviewErrorItem,
  SpcChartType,
  SpcDataset,
  SpcSamplePoint
} from '../types/engineering';
import { getDelayedProjectInfo } from './delayAnalysis';
import { parseMilestoneLocalDate } from './milestoneOverdue';
import { DEFAULT_WLA_CONFIG, normalizeWlaConfig } from './wlaAnalysis';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

// ==================== CALIBRATION & NORMALIZATION ====================

export const DEFAULT_EXECUTIVE_CALIBRATION: ExecutiveCalibration = {
  maxActiveSpkPerPic: 5,
  maxActiveQtyPerPic: 120,
  targetLeadTimeDays: 14,
  targetApprovalWaitDays: 7,
  minCustomerOnTimePct: 70,
  spcLeadTimeUslDays: 14,
  spcApprovalUslDays: 7
};

export const EIGHT_D_DISCIPLINES: ReadonlyArray<{
  code: EightDDiscipline;
  shortLabel: string;
  fullTitle: string;
  hint: string;
}> = [
  { code: 'D1', shortLabel: 'D1 Tim', fullTitle: 'D1 — Pembentukan Tim & PIC', hint: 'Susunan tim lintas fungsi & sponsor Manager' },
  { code: 'D2', shortLabel: 'D2 Masalah', fullTitle: 'D2 — Deskripsi Masalah (5W2H)', hint: 'Apa, di mana, kapan, seberapa besar dampaknya' },
  { code: 'D3', shortLabel: 'D3 Containment', fullTitle: 'D3 — Penanggulangan Sementara', hint: 'Tindakan isolasi cepat agar masalah tidak meluas' },
  { code: 'D4', shortLabel: 'D4 Akar Masalah', fullTitle: 'D4 — Analisa Akar Penyebab (RCA)', hint: 'Akar masalah sistemik dari 5-Why / 4M+1E' },
  { code: 'D5', shortLabel: 'D5 Rencana Perbaikan', fullTitle: 'D5 — Rencana Perbaikan Permanen', hint: 'Pilihan solusi permanen & target PIC' },
  { code: 'D6', shortLabel: 'D6 Verifikasi', fullTitle: 'D6 — Implementasi & Validasi', hint: 'Bukti efektivitas perbaikan setelah dijalankan' },
  { code: 'D7', shortLabel: 'D7 Pencegahan', fullTitle: 'D7 — Pencegahan Berulang (SOP/FMEA)', hint: 'Standarisasi SOP, checklist, atau update FMEA' },
  { code: 'D8', shortLabel: 'D8 Penutupan', fullTitle: 'D8 — Penutupan & Lesson Learned', hint: 'Apresiasi tim & dokumentasi pembelajaran' }
];

const DISCIPLINE_ORDER: EightDDiscipline[] = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'];

export function getDisciplineIndex(code: EightDDiscipline): number {
  const idx = DISCIPLINE_ORDER.indexOf(code);
  return idx >= 0 ? idx : 0;
}

export function normalizeCalibration(raw?: unknown): ExecutiveCalibration {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_EXECUTIVE_CALIBRATION };
  }
  const obj = raw as Partial<ExecutiveCalibration>;
  const clampNum = (v: unknown, def: number, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  return {
    maxActiveSpkPerPic: clampNum(obj.maxActiveSpkPerPic, 5, 2, 30),
    maxActiveQtyPerPic: clampNum(obj.maxActiveQtyPerPic, 120, 20, 1000),
    targetLeadTimeDays: clampNum(obj.targetLeadTimeDays, 14, 1, 120),
    targetApprovalWaitDays: clampNum(obj.targetApprovalWaitDays, 7, 1, 60),
    minCustomerOnTimePct: clampNum(obj.minCustomerOnTimePct, 70, 20, 99),
    spcLeadTimeUslDays: clampNum(obj.spcLeadTimeUslDays, 14, 1, 120),
    spcApprovalUslDays: clampNum(obj.spcApprovalUslDays, 7, 1, 60)
  };
}

export function normalizeEightDReport(raw: Partial<EightDReport>, idx = 0): EightDReport {
  const severity: EightDSeverity =
    raw.severity === 'Kritis' || raw.severity === 'Tinggi' || raw.severity === 'Sedang' || raw.severity === 'Rendah'
      ? raw.severity
      : 'Tinggi';

  const status: DelayRcaActionStatus =
    raw.status === 'in_progress' || raw.status === 'closed' ? raw.status : 'open';

  const currentDiscipline: EightDDiscipline = DISCIPLINE_ORDER.includes(
    raw.currentDiscipline as EightDDiscipline
  )
    ? (raw.currentDiscipline as EightDDiscipline)
    : 'D2';

  const validSourceTypes: EightDSourceType[] = [
    'Keterlambatan SPK',
    'Review Error',
    'Revisi Desain',
    'K3 / Keselamatan',
    'Proses Kerja / Produksi',
    'Manual / Lainnya'
  ];
  const sourceType: EightDSourceType = validSourceTypes.includes(raw.sourceType as EightDSourceType)
    ? (raw.sourceType as EightDSourceType)
    : 'Manual / Lainnya';

  return {
    id: String(raw.id || `8d_${Date.now()}_${idx}`),
    code: String(raw.code || `8D-${String(idx + 1).padStart(3, '0')}`).trim(),
    title: String(raw.title || 'Laporan 8D Tanpa Judul').trim(),
    sourceType,
    relatedSpk: raw.relatedSpk ? String(raw.relatedSpk).trim() : '',
    customer: raw.customer ? String(raw.customer).trim() : '',
    severity,
    status,
    currentDiscipline,
    targetDate: raw.targetDate ? String(raw.targetDate).trim() : '',
    d1Team: String(raw.d1Team || '').trim(),
    d2Problem: String(raw.d2Problem || '').trim(),
    d3Containment: String(raw.d3Containment || '').trim(),
    d4RootCause: String(raw.d4RootCause || '').trim(),
    d5CorrectivePlan: String(raw.d5CorrectivePlan || '').trim(),
    d6Verification: String(raw.d6Verification || '').trim(),
    d7Prevention: String(raw.d7Prevention || '').trim(),
    d8Closure: String(raw.d8Closure || '').trim(),
    isAutoGenerated: Boolean(raw.isAutoGenerated),
    autoSourceKey: raw.autoSourceKey ? String(raw.autoSourceKey) : undefined,
    createdBy: raw.createdBy,
    createdAt: raw.createdAt,
    updatedBy: raw.updatedBy,
    updatedAt: raw.updatedAt
  };
}

export function normalizeSpcDataset(raw: Partial<SpcDataset>, idx = 0): SpcDataset {
  const chartType: SpcChartType = raw.chartType === 'Xbar-R' ? 'Xbar-R' : 'I-MR';
  const rawSub = Number(raw.subgroupSize);
  const subgroupSize =
    chartType === 'I-MR'
      ? 1
      : Number.isFinite(rawSub)
      ? Math.min(5, Math.max(2, Math.round(rawSub)))
      : 3;

  const parseOptNum = (v: unknown): number | undefined => {
    if (v === '' || v === null || v === undefined) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };

  const samples: SpcSamplePoint[] = Array.isArray(raw.samples)
    ? raw.samples
        .filter((s): s is SpcSamplePoint => Boolean(s && typeof s === 'object'))
        .map((s, sIdx) => ({
          id: String(s.id || `pt_${Date.now()}_${sIdx}`),
          label: String(s.label || `#${sIdx + 1}`).trim(),
          timestamp: String(s.timestamp || new Date().toISOString().slice(0, 10)),
          values: Array.isArray(s.values)
            ? s.values.map((x) => Number(x)).filter((x) => Number.isFinite(x))
            : [],
          operator: s.operator ? String(s.operator).trim() : '',
          note: s.note ? String(s.note).trim() : ''
        }))
        .filter((s) => s.values.length > 0)
    : [];

  return {
    id: String(raw.id || `spc_${Date.now()}_${idx}`),
    code: String(raw.code || `SPC-${String(idx + 1).padStart(3, '0')}`).trim(),
    name: String(raw.name || 'Parameter Kontrol Kualitas').trim(),
    partOrProcess: String(raw.partOrProcess || '-').trim(),
    chartType,
    unit: String(raw.unit || 'mm').trim(),
    nominal: parseOptNum(raw.nominal),
    lsl: parseOptNum(raw.lsl),
    usl: parseOptNum(raw.usl),
    subgroupSize,
    samples,
    notes: raw.notes ? String(raw.notes).trim() : '',
    createdBy: raw.createdBy,
    createdAt: raw.createdAt,
    updatedBy: raw.updatedBy,
    updatedAt: raw.updatedAt
  };
}

export const DEFAULT_EXECUTIVE_WORKSPACE: ExecutiveAnalyticsWorkspace = {
  calibration: { ...DEFAULT_EXECUTIVE_CALIBRATION },
  eightDReports: [],
  spcDatasets: [],
  copqNotes: {},
  wlaConfig: {
    norms: { ...DEFAULT_WLA_CONFIG.norms },
    routineTasks: DEFAULT_WLA_CONFIG.routineTasks.map((t) => ({ ...t }))
  }
};

export function normalizeExecutiveWorkspace(raw?: unknown): ExecutiveAnalyticsWorkspace {
  if (!raw || typeof raw !== 'object') {
    return {
      calibration: { ...DEFAULT_EXECUTIVE_CALIBRATION },
      eightDReports: [],
      spcDatasets: [],
      copqNotes: {},
      wlaConfig: normalizeWlaConfig(undefined)
    };
  }
  const obj = raw as Partial<ExecutiveAnalyticsWorkspace>;
  const eightDReports = Array.isArray(obj.eightDReports)
    ? (obj.eightDReports as unknown[])
        .filter((it): it is Partial<EightDReport> => Boolean(it && typeof it === 'object'))
        .map((it, idx) => normalizeEightDReport(it, idx))
    : [];
  const spcDatasets = Array.isArray(obj.spcDatasets)
    ? (obj.spcDatasets as unknown[])
        .filter((it): it is Partial<SpcDataset> => Boolean(it && typeof it === 'object'))
        .map((it, idx) => normalizeSpcDataset(it, idx))
    : [];
  const copqNotes: Record<string, string> = {};
  if (obj.copqNotes && typeof obj.copqNotes === 'object') {
    Object.entries(obj.copqNotes).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) {
        copqNotes[k] = v.trim();
      }
    });
  }

  return {
    calibration: normalizeCalibration(obj.calibration),
    eightDReports,
    spcDatasets,
    copqNotes,
    wlaConfig: normalizeWlaConfig(obj.wlaConfig),
    updatedBy: obj.updatedBy,
    updatedAt: obj.updatedAt
  };
}

// ==================== RCA 8D AUTO-SCAN ====================

export function scanOperationalDataToEightD(params: {
  projects: EngineeringProject[];
  reviewErrorList: ReviewErrorItem[];
  feedbackList: DesignFeedbackItem[];
  analysis4m1eCases: Analysis4M1ECase[];
  existingReports: EightDReport[];
  actorLabel: string;
}): {
  mergedReports: EightDReport[];
  addedCount: number;
  updatedAutoCount: number;
} {
  const {
    projects,
    reviewErrorList,
    feedbackList,
    analysis4m1eCases,
    existingReports,
    actorLabel
  } = params;

  const nowIso = new Date().toISOString();
  const candidates: Array<Omit<EightDReport, 'id' | 'code'>> = [];

  // 1. Overdue / Late Critical SPKs
  const delayedProjects = projects
    .map((p) => ({ project: p, info: getDelayedProjectInfo(p) }))
    .filter((x) => x.info.isDelayed);

  delayedProjects.slice(0, 4).forEach(({ project, info }) => {
    const severity: EightDSeverity =
      info.delayDays >= 7 ? 'Kritis' : info.delayDays >= 3 ? 'Tinggi' : 'Sedang';
    candidates.push({
      title: `Keterlambatan SPK ${project.SPK} (${project['Nama Project']}) — +${info.delayDays} hari`,
      sourceType: 'Keterlambatan SPK',
      relatedSpk: project.SPK,
      customer: project.Customer,
      severity,
      status: project.Status === 'Selesai' ? 'closed' : 'open',
      currentDiscipline: project.Status === 'Selesai' ? 'D6' : 'D3',
      targetDate: project['Target Design'] || '',
      d1Team: `Lead: ${project.PIC || 'PIC Engineering'} · Review: Manager Engineering`,
      d2Problem: `SPK ${project.SPK} (${project.Customer}) melewati Target Design (${project['Target Design'] || '-'}) sebesar ${info.delayDays} hari. Qty Drawing: ${project['Qty Drawing']} lembar.`,
      d3Containment:
        project.delayRca?.correctiveAction ||
        'Prioritaskan penyelesaian drawing kritis dan koordinasikan jadwal rilis parsial ke workshop.',
      d4RootCause:
        project.delayRca?.why1 ||
        project.delayCategory ||
        'Perlu pendalaman akar penyebab (5-Why / 4M+1E) pada hambatan milestone SPK.',
      d5CorrectivePlan:
        project.delayRca?.preventiveAction ||
        'Re-balancing kapasitas PIC dan kunci timeline verifikasi konsep sebelum detailing 2D.',
      d6Verification:
        project.Status === 'Selesai'
          ? `SPK selesai pada ${project['Tanggal Penyelesaian'] || '-'}.`
          : 'Menunggu penyelesaian dan verifikasi rilis drawing.',
      d7Prevention: 'Update kontrol jadwal H-3 Target Design & review mingguan beban PIC.',
      d8Closure:
        project.Status === 'Selesai'
          ? 'Lesson learned dicatat untuk proyek customer sejenis.'
          : '',
      isAutoGenerated: true,
      autoSourceKey: `auto_8d_delay_${project.SPK}`,
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  });

  // 2. Projects with High Review Errors
  const errRecords = [...reviewErrorList]
    .filter((r) => (r.errors?.length || 0) > 0)
    .sort((a, b) => b.errors.length - a.errors.length);

  errRecords.slice(0, 3).forEach((rec) => {
    const errSummary = rec.errors
      .slice(0, 4)
      .map((e) => `${e.partName}: ${e.feedback}`)
      .join('; ');
    candidates.push({
      title: `Temuan Error Drawing: ${rec.projectName} (${rec.errors.length} error)`,
      sourceType: 'Review Error',
      customer: rec.customer,
      severity: rec.errors.length >= 4 ? 'Kritis' : 'Tinggi',
      status: 'open',
      currentDiscipline: 'D4',
      targetDate: '',
      d1Team: 'Lead Engineer · Drafter Terkait · QC/Checker',
      d2Problem: `Ditemukan ${rec.errors.length} temuan error pada proyek ${rec.projectName} (${rec.customer}, bulan ${rec.month}): ${errSummary}.`,
      d3Containment: 'Tahan rilis gambar revisi lama, keluarkan red-mark & revisi drawing ke produksi.',
      d4RootCause: 'Validasi dimensi toleransi, interferensi 3D, dan kelengkapan part list belum terjaring di self-check.',
      d5CorrectivePlan: 'Terapkan peer-review wajib dan checklist GD&T sebelum dokumen diserahkan.',
      d6Verification: '',
      d7Prevention: 'Masukkan pola kesalahan part ke daftar periksa wajib FMEA & standar template CAD.',
      d8Closure: '',
      isAutoGenerated: true,
      autoSourceKey: `auto_8d_err_${rec.month}_${rec.customer}_${rec.projectName}`,
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  });

  // 3. Feedback Design Revisions (Produksi / Kastamer)
  const revFeedbacks = feedbackList.filter(
    (f) => !f.isNoRevision && (Boolean(f.fbProduksi?.trim()) || Boolean(f.fbKastamer?.trim()))
  );
  revFeedbacks.slice(0, 2).forEach((fb) => {
    candidates.push({
      title: `Revisi Desain Pasca-Rilis: ${fb.projectName} (${fb.customer})`,
      sourceType: 'Revisi Desain',
      customer: fb.customer,
      severity: fb.fbKastamer?.trim() ? 'Tinggi' : 'Sedang',
      status: 'in_progress',
      currentDiscipline: 'D4',
      targetDate: '',
      d1Team: 'Designer · Produksi / Marketing · Manager',
      d2Problem: `Feedback revisi pada ${fb.projectName} (${fb.month}): Produksi [${fb.fbProduksi || '-'}], Kastamer [${fb.fbKastamer || '-'}].`,
      d3Containment: 'Stop sementara proses part terdampak dan konfirmasi perubahan desain terbaru.',
      d4RootCause: 'Belum dilakukan design freeze & DFM check komprehensif bersama pihak terkait sebelum rilis.',
      d5CorrectivePlan: 'Wajibkan sign-off konsep 3D & daftar pertanyaan klarifikasi sebelum 2D detailing.',
      d6Verification: '',
      d7Prevention: 'Simpan checklist validasi konsep sebagai standar proyek customer terkait.',
      d8Closure: '',
      isAutoGenerated: true,
      autoSourceKey: `auto_8d_fb_${fb.month}_${fb.customer}_${fb.projectName}`,
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  });

  // 4. Critical / K3 4M+1E Cases
  const critical4m1e = analysis4m1eCases.filter(
    (c) => c.domain === 'K3 / Keselamatan' || c.severity === 'Kritis'
  );
  critical4m1e.slice(0, 2).forEach((c) => {
    candidates.push({
      title: `Tindak Lanjut 8D (${c.domain}): ${c.title}`,
      sourceType: c.domain === 'K3 / Keselamatan' ? 'K3 / Keselamatan' : 'Proses Kerja / Produksi',
      relatedSpk: c.relatedSpk,
      severity: c.severity === 'Kritis' ? 'Kritis' : 'Tinggi',
      status: c.status,
      currentDiscipline: c.status === 'closed' ? 'D8' : 'D5',
      targetDate: c.dueDate || '',
      d1Team: `PIC: ${c.pic || 'Tim Engineering & HSE'} · Lokasi: ${c.location}`,
      d2Problem: c.description || c.title,
      d3Containment: c.correctiveAction || 'Amankan area kerja & isolasi potensi risiko sementara.',
      d4RootCause: [c.rootCause, c.why1, c.why2, c.why3].filter(Boolean).join(' -> ') || 'Analisa 4M+1E.',
      d5CorrectivePlan: c.preventiveAction || 'Lakukan perbaikan permanen pada metode/alat/lingkungan.',
      d6Verification: c.status === 'closed' ? 'Verifikasi lapangan telah ditutup.' : '',
      d7Prevention: 'Update SOP kerja aman dan sosialisasi briefing pagi.',
      d8Closure: c.status === 'closed' ? 'Ditutup melalui verifikasi Manager.' : '',
      isAutoGenerated: true,
      autoSourceKey: `auto_8d_4m1e_${c.id}`,
      createdBy: 'Analisa Otomatis',
      createdAt: nowIso
    });
  });

  const byAutoKey = new Map<string, EightDReport>();
  existingReports.forEach((r) => {
    if (r.autoSourceKey) byAutoKey.set(r.autoSourceKey, r);
  });

  let addedCount = 0;
  let updatedAutoCount = 0;
  const nextList = [...existingReports];
  let nextNum = existingReports.length + 1;

  candidates.forEach((cand) => {
    const existing = cand.autoSourceKey ? byAutoKey.get(cand.autoSourceKey) : undefined;
    if (!existing) {
      nextList.unshift({
        ...cand,
        id: `8d_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: `8D-${String(nextNum).padStart(3, '0')}`,
        updatedBy: actorLabel,
        updatedAt: nowIso
      });
      nextNum += 1;
      addedCount += 1;
    } else if (!existing.updatedBy || existing.updatedBy === 'Analisa Otomatis') {
      const idx = nextList.findIndex((x) => x.id === existing.id);
      if (idx >= 0) {
        nextList[idx] = {
          ...existing,
          ...cand,
          id: existing.id,
          code: existing.code,
          updatedBy: 'Analisa Otomatis',
          updatedAt: nowIso
        };
        updatedAutoCount += 1;
      }
    }
  });

  return { mergedReports: nextList, addedCount, updatedAutoCount };
}

// ==================== SIX SIGMA SPC ENGINE ====================

// Standard ASTM / AIAG control chart constants for subgroup n = 1..5
const SPC_CONSTANTS: Record<number, { A2: number; D3: number; D4: number; d2: number }> = {
  1: { A2: 2.66, D3: 0, D4: 3.267, d2: 1.128 }, // I-MR uses E2 = 2.66, D4 = 3.267, d2 = 1.128
  2: { A2: 1.88, D3: 0, D4: 3.267, d2: 1.128 },
  3: { A2: 1.023, D3: 0, D4: 2.574, d2: 1.693 },
  4: { A2: 0.729, D3: 0, D4: 2.282, d2: 2.059 },
  5: { A2: 0.577, D3: 0, D4: 2.114, d2: 2.326 }
};

export interface SpcEvaluatedPoint {
  index: number;
  id: string;
  label: string;
  timestamp: string;
  rawValues: number[];
  primaryValue: number; // X or X-bar
  secondaryValue: number | null; // MR (null for i=0) or R
  operator?: string;
  note?: string;
  outOfControlReasons: string[];
  outOfSpecReasons: string[];
  isAlert: boolean;
}

export interface SpcStatisticsResult {
  chartType: SpcChartType;
  subgroupSize: number;
  pointCount: number;
  totalMeasurements: number;
  clPrimary: number | null;
  uclPrimary: number | null;
  lclPrimary: number | null;
  clSecondary: number | null;
  uclSecondary: number | null;
  lclSecondary: number | null;
  sigmaWithin: number | null;
  sigmaOverall: number | null;
  cp: number | null;
  cpk: number | null;
  pp: number | null;
  ppk: number | null;
  outOfControlCount: number;
  outOfSpecCount: number;
  estimatedDefectPct: number | null;
  dpmo: number | null;
  sigmaLevel: number | null;
  points: SpcEvaluatedPoint[];
}

// Normal CDF approximation (Abramowitz & Stegun) for Six Sigma DPMO estimation
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

// Inverse normal CDF approximation to convert defect rate to Six Sigma Z-level (+1.5 shift)
export function defectRateToSigmaLevel(defectRate: number): number | null {
  if (!Number.isFinite(defectRate)) return null;
  if (defectRate <= 0) return 6.0;
  if (defectRate >= 1) return 0.0;
  // Beasley-Springer-Moro / rational approximation for standard normal quantile of (1 - defectRate)
  const p = 1 - defectRate;
  if (p <= 0.5) return 1.5;
  const t = Math.sqrt(-2 * Math.log(1 - p));
  const c0 = 2.515517;
  const c1 = 0.802853;
  const c2 = 0.010328;
  const d1 = 1.432788;
  const d2 = 0.189269;
  const d3 = 0.001308;
  const zShortTerm = t - (c0 + c1 * t + c2 * t * t) / (1 + d1 * t + d2 * t * t + d3 * t * t * t);
  const sigmaWithShift = zShortTerm + 1.5;
  return Number(Math.max(0, Math.min(6, sigmaWithShift)).toFixed(2));
}

export function computeSpcStatistics(params: {
  samples: SpcSamplePoint[];
  chartType: SpcChartType;
  subgroupSize: number;
  lsl?: number;
  usl?: number;
  floorZeroLcl?: boolean;
}): SpcStatisticsResult {
  const { samples, chartType, lsl, usl, floorZeroLcl } = params;
  const n = chartType === 'I-MR' ? 1 : Math.min(5, Math.max(2, Math.round(params.subgroupSize || 3)));
  const constants = SPC_CONSTANTS[n] || SPC_CONSTANTS[1];

  const validSamples = samples.filter((s) => Array.isArray(s.values) && s.values.length > 0);
  if (validSamples.length === 0) {
    return {
      chartType,
      subgroupSize: n,
      pointCount: 0,
      totalMeasurements: 0,
      clPrimary: null,
      uclPrimary: null,
      lclPrimary: null,
      clSecondary: null,
      uclSecondary: null,
      lclSecondary: null,
      sigmaWithin: null,
      sigmaOverall: null,
      cp: null,
      cpk: null,
      pp: null,
      ppk: null,
      outOfControlCount: 0,
      outOfSpecCount: 0,
      estimatedDefectPct: null,
      dpmo: null,
      sigmaLevel: null,
      points: []
    };
  }

  const allFlatValues: number[] = [];
  const primaryValues: number[] = [];
  const secondaryValues: Array<number | null> = [];

  validSamples.forEach((s, i) => {
    const vals = s.values.filter((v) => Number.isFinite(v));
    vals.forEach((v) => allFlatValues.push(v));
    const mean = vals.reduce((sum, v) => sum + v, 0) / vals.length;
    primaryValues.push(mean);

    if (chartType === 'I-MR') {
      if (i === 0) {
        secondaryValues.push(null);
      } else {
        secondaryValues.push(Math.abs(mean - primaryValues[i - 1]));
      }
    } else {
      const range = Math.max(...vals) - Math.min(...vals);
      secondaryValues.push(range);
    }
  });

  const clPrimary = primaryValues.reduce((s, v) => s + v, 0) / primaryValues.length;
  const nonNullSecondary = secondaryValues.filter((v): v is number => v !== null);
  const clSecondary =
    nonNullSecondary.length > 0
      ? nonNullSecondary.reduce((s, v) => s + v, 0) / nonNullSecondary.length
      : 0;

  let uclPrimary = clPrimary;
  let lclPrimary = clPrimary;
  if (chartType === 'I-MR') {
    uclPrimary = clPrimary + constants.A2 * clSecondary;
    lclPrimary = clPrimary - constants.A2 * clSecondary;
  } else {
    uclPrimary = clPrimary + constants.A2 * clSecondary;
    lclPrimary = clPrimary - constants.A2 * clSecondary;
  }
  if (floorZeroLcl && lclPrimary < 0) {
    lclPrimary = 0;
  }

  const uclSecondary = constants.D4 * clSecondary;
  const lclSecondary = constants.D3 * clSecondary;

  // Within-subgroup sigma & overall sigma
  const sigmaWithinRaw = clSecondary / constants.d2;
  const sigmaWithin = sigmaWithinRaw > 0 ? sigmaWithinRaw : null;

  let sigmaOverall: number | null = null;
  if (allFlatValues.length > 1) {
    const grandMean = allFlatValues.reduce((s, v) => s + v, 0) / allFlatValues.length;
    const variance =
      allFlatValues.reduce((s, v) => s + (v - grandMean) ** 2, 0) / (allFlatValues.length - 1);
    const sd = Math.sqrt(variance);
    sigmaOverall = sd > 0 ? sd : null;
  }

  // Capability Indices (Cp, Cpk, Pp, Ppk)
  const hasLsl = typeof lsl === 'number' && Number.isFinite(lsl);
  const hasUsl = typeof usl === 'number' && Number.isFinite(usl);

  const calcCap = (sigma: number | null): { c: number | null; ck: number | null } => {
    if (!sigma || sigma <= 0) return { c: null, ck: null };
    let c: number | null = null;
    if (hasLsl && hasUsl && (usl as number) > (lsl as number)) {
      c = ((usl as number) - (lsl as number)) / (6 * sigma);
    }
    const candidates: number[] = [];
    if (hasUsl) candidates.push(((usl as number) - clPrimary) / (3 * sigma));
    if (hasLsl) candidates.push((clPrimary - (lsl as number)) / (3 * sigma));
    const ck = candidates.length > 0 ? Math.min(...candidates) : null;
    return {
      c: c !== null ? Number(c.toFixed(2)) : null,
      ck: ck !== null ? Number(ck.toFixed(2)) : null
    };
  };

  const { c: cp, ck: cpk } = calcCap(sigmaWithin);
  const { c: pp, ck: ppk } = calcCap(sigmaOverall);

  // Detect Nelson / Western Electric rules (Rule 1: >UCL/<LCL, Rule 2: 7 consecutive points same side of CL)
  let sameSideStreak = 0;
  let lastSide: 1 | -1 | 0 = 0;
  const streakFlags: boolean[] = new Array(validSamples.length).fill(false);

  primaryValues.forEach((val, idx) => {
    const side: 1 | -1 | 0 = val > clPrimary ? 1 : val < clPrimary ? -1 : 0;
    if (side !== 0 && side === lastSide) {
      sameSideStreak += 1;
    } else {
      sameSideStreak = side === 0 ? 0 : 1;
      lastSide = side;
    }
    if (sameSideStreak >= 7) {
      streakFlags[idx] = true;
    }
  });

  let outOfControlCount = 0;
  let outOfSpecCount = 0;

  const points: SpcEvaluatedPoint[] = validSamples.map((s, idx) => {
    const pVal = primaryValues[idx];
    const sVal = secondaryValues[idx];
    const outOfControlReasons: string[] = [];
    const outOfSpecReasons: string[] = [];

    if (uclPrimary !== null && pVal > uclPrimary + 1e-9) {
      outOfControlReasons.push('Di atas UCL');
    }
    if (lclPrimary !== null && pVal < lclPrimary - 1e-9) {
      outOfControlReasons.push('Di bawah LCL');
    }
    if (sVal !== null && uclSecondary > 0 && sVal > uclSecondary + 1e-9) {
      outOfControlReasons.push(chartType === 'I-MR' ? 'MR > UCL' : 'Range > UCL');
    }
    if (streakFlags[idx]) {
      outOfControlReasons.push('7 titik beruntun 1 sisi CL');
    }

    if (hasUsl && s.values.some((v) => v > (usl as number))) {
      outOfSpecReasons.push(`Melebihi USL (${usl})`);
    }
    if (hasLsl && s.values.some((v) => v < (lsl as number))) {
      outOfSpecReasons.push(`Di bawah LSL (${lsl})`);
    }

    if (outOfControlReasons.length > 0) outOfControlCount += 1;
    if (outOfSpecReasons.length > 0) outOfSpecCount += 1;

    return {
      index: idx,
      id: s.id,
      label: s.label,
      timestamp: s.timestamp,
      rawValues: s.values,
      primaryValue: Number(pVal.toFixed(3)),
      secondaryValue: sVal !== null ? Number(sVal.toFixed(3)) : null,
      operator: s.operator,
      note: s.note,
      outOfControlReasons,
      outOfSpecReasons,
      isAlert: outOfControlReasons.length > 0 || outOfSpecReasons.length > 0
    };
  });

  // DPMO & Sigma Level Estimation
  let dpmo: number | null = null;
  let estimatedDefectPct: number | null = null;
  let sigmaLevel: number | null = null;

  if (hasLsl || hasUsl) {
    const sig = sigmaOverall || sigmaWithin;
    if (sig && sig > 0) {
      let probDefect = 0;
      if (hasUsl) {
        probDefect += 1 - normalCdf(((usl as number) - clPrimary) / sig);
      }
      if (hasLsl) {
        probDefect += normalCdf(((lsl as number) - clPrimary) / sig);
      }
      probDefect = Math.min(1, Math.max(0, probDefect));
      estimatedDefectPct = Number((probDefect * 100).toFixed(2));
      dpmo = Math.round(probDefect * 1_000_000);
      sigmaLevel = defectRateToSigmaLevel(probDefect);
    } else if (allFlatValues.length > 0) {
      const obsDefects = allFlatValues.filter(
        (v) => (hasUsl && v > (usl as number)) || (hasLsl && v < (lsl as number))
      ).length;
      const rate = obsDefects / allFlatValues.length;
      estimatedDefectPct = Number((rate * 100).toFixed(2));
      dpmo = Math.round(rate * 1_000_000);
      sigmaLevel = defectRateToSigmaLevel(rate);
    }
  }

  return {
    chartType,
    subgroupSize: n,
    pointCount: points.length,
    totalMeasurements: allFlatValues.length,
    clPrimary: Number(clPrimary.toFixed(3)),
    uclPrimary: Number(uclPrimary.toFixed(3)),
    lclPrimary: Number(lclPrimary.toFixed(3)),
    clSecondary: Number(clSecondary.toFixed(3)),
    uclSecondary: Number(uclSecondary.toFixed(3)),
    lclSecondary: Number(lclSecondary.toFixed(3)),
    sigmaWithin: sigmaWithin !== null ? Number(sigmaWithin.toFixed(3)) : null,
    sigmaOverall: sigmaOverall !== null ? Number(sigmaOverall.toFixed(3)) : null,
    cp,
    cpk,
    pp,
    ppk,
    outOfControlCount,
    outOfSpecCount,
    estimatedDefectPct,
    dpmo,
    sigmaLevel,
    points
  };
}

// ==================== P-CHART FOR ATTRIBUTE DEFECT/DELAY DATA ====================

export interface PChartPoint {
  label: string;
  defects: number;
  sampleSize: number;
  pValue: number; // 0..1
  ucl: number;
  lcl: number;
  isOutOfControl: boolean;
}

export interface PChartResult {
  points: PChartPoint[];
  pBar: number;
  totalDefects: number;
  totalSamples: number;
  dpmo: number;
  sigmaLevel: number | null;
  outOfControlCount: number;
}

export function computePChartStatistics(
  buckets: Array<{ label: string; defects: number; sampleSize: number }>
): PChartResult {
  const valid = buckets.filter((b) => b.sampleSize > 0);
  if (valid.length === 0) {
    return {
      points: [],
      pBar: 0,
      totalDefects: 0,
      totalSamples: 0,
      dpmo: 0,
      sigmaLevel: null,
      outOfControlCount: 0
    };
  }
  const totalDefects = valid.reduce((s, b) => s + Math.max(0, b.defects), 0);
  const totalSamples = valid.reduce((s, b) => s + b.sampleSize, 0);
  const pBar = totalSamples > 0 ? totalDefects / totalSamples : 0;

  let outOfControlCount = 0;
  const points: PChartPoint[] = valid.map((b) => {
    const pValue = b.defects / b.sampleSize;
    const se = Math.sqrt((pBar * (1 - pBar)) / b.sampleSize);
    const ucl = Math.min(1, pBar + 3 * se);
    const lcl = Math.max(0, pBar - 3 * se);
    const isOutOfControl = pValue > ucl + 1e-9 || pValue < lcl - 1e-9;
    if (isOutOfControl) outOfControlCount += 1;
    return {
      label: b.label,
      defects: b.defects,
      sampleSize: b.sampleSize,
      pValue: Number(pValue.toFixed(4)),
      ucl: Number(ucl.toFixed(4)),
      lcl: Number(lcl.toFixed(4)),
      isOutOfControl
    };
  });

  return {
    points,
    pBar: Number(pBar.toFixed(4)),
    totalDefects,
    totalSamples,
    dpmo: Math.round(pBar * 1_000_000),
    sigmaLevel: defectRateToSigmaLevel(pBar),
    outOfControlCount
  };
}

// ==================== AUTO-DERIVE OPERATIONAL SPC SERIES ====================

export function buildOperationalSpcSeries(
  projects: EngineeringProject[],
  reviewErrorList: ReviewErrorItem[],
  feedbackList: DesignFeedbackItem[],
  calibration: ExecutiveCalibration
): {
  leadTimeSpc: SpcStatisticsResult;
  approvalWaitSpc: SpcStatisticsResult;
  monthlyDefectPChart: PChartResult;
} {
  // 1. Lead Time per SPK (I-MR)
  const leadTimeSamples: SpcSamplePoint[] = [];
  projects.forEach((p, idx) => {
    if (p.Status === 'Batal') return;
    const req = parseMilestoneLocalDate(p['Permintaan Drawing/Design']);
    const act = parseMilestoneLocalDate(p['Tanggal Penyelesaian'] || p['Aktual Engineering']);
    if (req && act) {
      const days = Math.max(0, Math.round((act.getTime() - req.getTime()) / MS_PER_DAY));
      leadTimeSamples.push({
        id: `op_lt_${p.SPK}_${idx}`,
        label: p.SPK,
        timestamp: p['Tanggal Penyelesaian'] || p['Aktual Engineering'] || '',
        values: [days],
        operator: p.PIC,
        note: `${p.Customer} · ${p['Nama Project']}`
      });
    }
  });

  const leadTimeSpc = computeSpcStatistics({
    samples: leadTimeSamples,
    chartType: 'I-MR',
    subgroupSize: 1,
    lsl: 0,
    usl: calibration.spcLeadTimeUslDays,
    floorZeroLcl: true
  });

  // 2. Approval Wait per SPK (Konsep 3D/2D -> APPROVAL)
  const approvalSamples: SpcSamplePoint[] = [];
  projects.forEach((p, idx) => {
    if (p.Status === 'Batal') return;
    const konsep = parseMilestoneLocalDate(p['Konsep 3D/2D']);
    const app = parseMilestoneLocalDate(p.APPROVAL);
    if (konsep && app) {
      const days = Math.max(0, Math.round((app.getTime() - konsep.getTime()) / MS_PER_DAY));
      approvalSamples.push({
        id: `op_app_${p.SPK}_${idx}`,
        label: p.SPK,
        timestamp: p.APPROVAL || '',
        values: [days],
        operator: p.Customer,
        note: p['Nama Project']
      });
    }
  });

  const approvalWaitSpc = computeSpcStatistics({
    samples: approvalSamples,
    chartType: 'I-MR',
    subgroupSize: 1,
    lsl: 0,
    usl: calibration.spcApprovalUslDays,
    floorZeroLcl: true
  });

  // 3. Monthly Defect / Delay / Revision p-Chart
  const monthOrder = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember'
  ];
  const monthBuckets = new Map<string, { total: number; defects: number }>();

  projects.forEach((p) => {
    if (p.Status === 'Batal') return;
    const m = String(p.Bulan || '').trim() || 'Lainnya';
    const cur = monthBuckets.get(m) || { total: 0, defects: 0 };
    cur.total += 1;
    const delayInfo = getDelayedProjectInfo(p);
    const hasErr = reviewErrorList.some(
      (e) =>
        e.month === m &&
        e.projectName.trim().toLowerCase() === String(p['Nama Project'] || '').trim().toLowerCase() &&
        (e.errors?.length || 0) > 0
    );
    const hasRev =
      p.Status === 'Revisi' ||
      feedbackList.some(
        (f) =>
          f.month === m &&
          f.projectName.trim().toLowerCase() === String(p['Nama Project'] || '').trim().toLowerCase() &&
          !f.isNoRevision &&
          (Boolean(f.fbProduksi?.trim()) || Boolean(f.fbKastamer?.trim()))
      );

    if (delayInfo.isDelayed || hasErr || hasRev) {
      cur.defects += 1;
    }
    monthBuckets.set(m, cur);
  });

  const sortedBuckets = Array.from(monthBuckets.entries())
    .sort((a, b) => {
      const ia = monthOrder.indexOf(a[0]);
      const ib = monthOrder.indexOf(b[0]);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a[0].localeCompare(b[0]);
    })
    .map(([label, val]) => ({
      label: label.slice(0, 3),
      defects: val.defects,
      sampleSize: val.total
    }));

  const monthlyDefectPChart = computePChartStatistics(sortedBuckets);

  return {
    leadTimeSpc,
    approvalWaitSpc,
    monthlyDefectPChart
  };
}

// Helper kept exported for future Checklist/SPC cross-links
export function getChecklistCompletionRatio(
  p: EngineeringProject,
  keys: ChecklistKey[]
): number {
  if (keys.length === 0) return 0;
  const done = keys.filter((k) => Boolean(p[k])).length;
  return Number(((done / keys.length) * 100).toFixed(1));
}
