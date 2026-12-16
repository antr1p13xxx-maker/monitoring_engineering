import {
  Analysis4M1ECase,
  Analysis4M1EWorkspace,
  Delegation4M1EWorkspace,
  DfmaAssessment,
  EngineeringProject,
  FourM1ECategory,
  FourM1EDelegationStatus,
  FourM1EDelegationTask,
  FourM1EDomain,
  FourM1ESeverity,
  KPIItem,
  ReviewErrorItem,
  SerahTerimaStandartPartItem,
  StaffAccount,
  UserRole
} from '../types/engineering';
import { getDelayedProjectInfo } from './delayAnalysis';
import { getOpenPendingNotes } from './pendingNotes';

export interface FourM1EBranchMeta {
  key: FourM1ECategory;
  shortTitle: string;
  title: string;
  indonesianSubLabel: string;
  position: 'top' | 'bottom';
  barColor: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  description: string;
  keywords: string[];
  defaultWhy1: string;
  defaultWhy2: string;
  defaultRootCause: string;
  defaultCorrective: string;
  defaultPreventive: string;
}

export const FOUR_M_ONE_E_BRANCHES: FourM1EBranchMeta[] = [
  {
    key: 'Man',
    shortTitle: 'Man',
    title: 'Man (SDM / Operator / PIC)',
    indonesianSubLabel: 'Tenaga Kerja & Kompetensi',
    position: 'top',
    barColor: '#DC2626',
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-800',
    accentBorder: 'border-rose-200',
    description:
      'Kelelahan, beban kerja berlebih, kurangnya pelatihan/kompetensi, kelalaian APD, atau miskomunikasi antar personil.',
    keywords: [
      'man',
      'pic',
      'operator',
      'drafter',
      'engineer',
      'staff',
      'karyawan',
      'sdm',
      'beban',
      'overload',
      'numpuk',
      'antre',
      'lelah',
      'fatigue',
      'lalai',
      'human error',
      'training',
      'kompetensi',
      'skill',
      'apd',
      'helm',
      'sarung tangan',
      'kacamata',
      'sepatu safety',
      'komunikasi',
      'cuti',
      'izin'
    ],
    defaultWhy1:
      'Aktivitas kerja/produksi terhambat atau berisiko karena faktor manusia (beban berlebih, skill, atau kepatuhan prosedur).',
    defaultWhy2:
      'Distribusi tugas, briefing keselamatan (safety briefing), atau pendampingan kompetensi teknis belum merata.',
    defaultRootCause:
      'Belum ada pemetaan beban kerja & matriks kompetensi serta pengawasan kepatuhan SOP/APD sebelum pekerjaan berjalan.',
    defaultCorrective:
      'Lakukan briefing ulang, redistribusi beban kerja PIC/operator, dan pastikan penggunaan APD lengkap.',
    defaultPreventive:
      'Jadwalkan pelatihan rutin (GD&T, SOP produksi, & K3) serta evaluasi kapasitas tim tiap minggu.'
  },
  {
    key: 'Machine',
    shortTitle: 'Machine',
    title: 'Machine (Mesin / Peralatan / CAD)',
    indonesianSubLabel: 'Mesin, Alat & Infrastruktur IT',
    position: 'top',
    barColor: '#0284C7',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-800',
    accentBorder: 'border-sky-200',
    description:
      'Kerusakan mesin produksi, jig/fixture aus, software CAD hang/berat, PC lambat, atau alat ukur belum terkalibrasi.',
    keywords: [
      'machine',
      'mesin',
      'alat',
      'tools',
      'peralatan',
      'jig',
      'fixture',
      'dies',
      'cnc',
      'las',
      'welding',
      'grinda',
      'gerinda',
      'forklift',
      'hoist',
      'crane',
      'kompresor',
      'cad',
      'solidworks',
      'inventor',
      'autocad',
      'software',
      'pc',
      'laptop',
      'hang',
      'crash',
      'lemot',
      'rusak',
      'maintenance',
      'kalibrasi',
      'guard',
      'pelindung mesin'
    ],
    defaultWhy1:
      'Mesin, perkakas workshop, atau workstation CAD mengalami gangguan fungsi sehingga memperlambat atau membahayakan proses.',
    defaultWhy2:
      'Perawatan preventif (PM) atau pengecekan kesiapan alat sebelum operasi belum dijalankan konsisten.',
    defaultRootCause:
      'Jadwal preventive maintenance, kalibrasi alat, dan pemeriksaan safety guard belum tercatat disiplin.',
    defaultCorrective:
      'Hentikan alat bermasalah (LOTO bila K3), lakukan perbaikan/servis teknis, dan siapkan unit cadangan.',
    defaultPreventive:
      'Terapkan checklist inspeksi harian pra-pakai (pre-use check) dan jadwal kalibrasi/maintenance berkala.'
  },
  {
    key: 'Material',
    shortTitle: 'Material',
    title: 'Material (Bahan / Komponen / Part)',
    indonesianSubLabel: 'Bahan Baku, Part & Data Teknis',
    position: 'top',
    barColor: '#D97706',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-800',
    accentBorder: 'border-amber-200',
    description:
      'Material cacat/salah spek, stok komponen standar kosong, part indent vendor, atau B3/bahan kimia tidak berlabel.',
    keywords: [
      'material',
      'bahan',
      'part',
      'komponen',
      'standart part',
      'standard part',
      'bom',
      'list material',
      'stok',
      'kosong',
      'indent',
      'vendor',
      'supplier',
      'purchasing',
      'cacat',
      'karat',
      'retak',
      'dimensi',
      'plat',
      'pipa',
      'bearing',
      'motor',
      'sensor',
      'oli',
      'kimia',
      'b3',
      'tumpah',
      'msds'
    ],
    defaultWhy1:
      'Pekerjaan tertunda atau menyimpang karena ketersediaan, spesifikasi, atau kualitas material/part tidak sesuai standar.',
    defaultWhy2:
      'Verifikasi stok, sertifikat mutu, atau kecocokan data komponen baru dilakukan saat eksekusi sudah berjalan.',
    defaultRootCause:
      'Incoming inspection dan validasi BOM / lead time komponen kritis belum terintegrasi sejak awal SPK/WO.',
    defaultCorrective:
      'Isolasi material tidak sesuai, koordinasikan penggantian cepat dengan Purchasing/Gudang, dan beri label jelas.',
    defaultPreventive:
      'Wajibkan checklist verifikasi BOM & QC material masuk sebelum pekerjaan produksi/assembly dimulai.'
  },
  {
    key: 'Method',
    shortTitle: 'Method',
    title: 'Method (Metode / SOP / Proses)',
    indonesianSubLabel: 'Prosedur, Gambar Kerja & Alur',
    position: 'bottom',
    barColor: '#7C3AED',
    accentBg: 'bg-violet-50',
    accentText: 'text-violet-800',
    accentBorder: 'border-violet-200',
    description:
      'SOP belum baku, urutan kerja tidak aman, gambar 2D/toleransi salah, revisi berulang, atau kurangnya review sebelum rilis.',
    keywords: [
      'method',
      'metode',
      'sop',
      'prosedur',
      'instruksi kerja',
      'wi ',
      'alur',
      'proses',
      'revisi',
      'error',
      'salah gambar',
      'toleransi',
      'konsep',
      'approval',
      'acc',
      'drawing',
      '2d',
      '3d',
      'assembly',
      'cek',
      'inspeksi',
      'review',
      'jsa',
      'loto',
      'ijin kerja',
      'permit'
    ],
    defaultWhy1:
      'Proses kerja mengalami pengerjaan ulang (rework), deviasi mutu, atau pelanggaran prosedur kerja aman.',
    defaultWhy2:
      'Langkah verifikasi antar-tahap (design review / JSA / Izin Kerja) dilewati atau belum terstandarisasi.',
    defaultRootCause:
      'Dokumen SOP / Work Instruction / Checklist verifikasi teknis belum diterapkan wajib di titik kontrol kritis.',
    defaultCorrective:
      'Tinjau ulang gambar/metode kerja bersama Lead & Produksi, terbitkan revisi terkendali, dan hentikan langkah tak aman.',
    defaultPreventive:
      'Bakukan JSA (Job Safety Analysis) untuk pekerjaan berisiko dan wajibkan gate review sebelum rilis gambar/produksi.'
  },
  {
    key: 'Environment',
    shortTitle: 'Environment',
    title: 'Environment (Lingkungan Kerja & K3)',
    indonesianSubLabel: '5R, Fisik Area & Keselamatan',
    position: 'bottom',
    barColor: '#0D9488',
    accentBg: 'bg-teal-50',
    accentText: 'text-teal-800',
    accentBorder: 'border-teal-200',
    description:
      'Area licin/sempit, kabel berantakan, pencahayaan kurang, suhu panas/pengap, kebisingan tinggi, asap las, atau ketidaksesuaian 5R/K3.',
    keywords: [
      'environment',
      'lingkungan',
      'k3',
      'hse',
      'safety',
      '5r',
      '5s',
      'kecelakaan',
      'nyaris',
      'near miss',
      'bahaya',
      'licin',
      'oli tumpah',
      'berantakan',
      'kabel',
      'gelap',
      'pencahayaan',
      'lampu',
      'panas',
      'suhu',
      'ventilasi',
      'asap',
      'debu',
      'bising',
      'kebisingan',
      'sempit',
      'ergonomi',
      'banjir',
      'listrik',
      'mati lampu',
      'jalur evakuasi',
      'apar'
    ],
    defaultWhy1:
      'Kondisi fisik area kerja / workshop tidak mendukung pekerjaan yang aman, rapi (5R), dan fokus.',
    defaultWhy2:
      'Potensi bahaya lingkungan (housekeeping, kabel, pencahayaan, ventilasi, kebisingan) tidak segera ditindaklanjuti.',
    defaultRootCause:
      'Inspeksi rutin 5R & K3 (hazard spotting) serta pengendalian kondisi lingkungan kerja belum dijalankan konsisten.',
    defaultCorrective:
      'Lakukan pembersihan & penataan area (5R), pasang rambu/pembatas bahaya, perbaiki ventilasi/pencahayaan/kabel.',
    defaultPreventive:
      'Terapkan patroli K3 & audit 5R mingguan dengan tindak lanjut penutupan temuan maksimal 2x24 jam.'
  }
];

export const FOUR_M_ONE_E_MAP: Record<FourM1ECategory, FourM1EBranchMeta> =
  FOUR_M_ONE_E_BRANCHES.reduce((acc, b) => {
    acc[b.key] = b;
    return acc;
  }, {} as Record<FourM1ECategory, FourM1EBranchMeta>);

export function createEmptyBranchesRecord(): Record<FourM1ECategory, string[]> {
  return {
    Man: [],
    Machine: [],
    Material: [],
    Method: [],
    Environment: []
  };
}

export function normalize4M1EWorkspace(raw?: unknown): Analysis4M1EWorkspace {
  const fallback: Analysis4M1EWorkspace = {
    problemHeadLabel: 'Masalah Proses Kerja, Produksi & K3',
    executiveConclusion: '',
    meetingDecision: '',
    cases: []
  };
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<Analysis4M1EWorkspace>;
  const cases = Array.isArray(obj.cases)
    ? obj.cases.map((c) => {
        const branches = createEmptyBranchesRecord();
        (['Man', 'Machine', 'Material', 'Method', 'Environment'] as FourM1ECategory[]).forEach(
          (cat) => {
            const arr = c?.causesByBranch?.[cat];
            branches[cat] = Array.isArray(arr)
              ? arr.map((s) => String(s || '').trim()).filter(Boolean)
              : [];
          }
        );
        const primary: FourM1ECategory = FOUR_M_ONE_E_MAP[c?.primaryFactor as FourM1ECategory]
          ? (c.primaryFactor as FourM1ECategory)
          : 'Method';
        return {
          id: String(c?.id || `4m1e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
          code: String(c?.code || '4M1E-001'),
          title: String(c?.title || 'Temuan Tanpa Judul'),
          domain: (['Proses Kerja', 'Produksi', 'K3 / Keselamatan', 'Kualitas Engineering'].includes(
            String(c?.domain)
          )
            ? c.domain
            : 'Proses Kerja') as FourM1EDomain,
          location: String(c?.location || 'Plant CDR & BTG'),
          incidentDate: String(c?.incidentDate || new Date().toISOString().slice(0, 10)),
          relatedSpk: c?.relatedSpk ? String(c.relatedSpk) : undefined,
          pic: String(c?.pic || 'PIC Engineering'),
          severity: (['Rendah', 'Sedang', 'Tinggi', 'Kritis'].includes(String(c?.severity))
            ? c.severity
            : 'Sedang') as FourM1ESeverity,
          status: (['open', 'in_progress', 'closed'].includes(String(c?.status))
            ? c.status
            : 'open') as 'open' | 'in_progress' | 'closed',
          description: String(c?.description || ''),
          primaryFactor: primary,
          secondaryFactors: Array.isArray(c?.secondaryFactors)
            ? c.secondaryFactors.filter(
                (f): f is FourM1ECategory => Boolean(FOUR_M_ONE_E_MAP[f]) && f !== primary
              )
            : [],
          causesByBranch: branches,
          why1: String(c?.why1 || ''),
          why2: String(c?.why2 || ''),
          why3: String(c?.why3 || ''),
          why4: String(c?.why4 || ''),
          why5: String(c?.why5 || ''),
          rootCause: String(c?.rootCause || ''),
          correctiveAction: String(c?.correctiveAction || ''),
          preventiveAction: String(c?.preventiveAction || ''),
          dueDate: String(c?.dueDate || ''),
          conclusion: String(c?.conclusion || ''),
          isAutoGenerated: Boolean(c?.isAutoGenerated),
          autoSourceKey: c?.autoSourceKey ? String(c.autoSourceKey) : undefined,
          createdBy: c?.createdBy,
          createdAt: c?.createdAt,
          updatedBy: c?.updatedBy,
          updatedAt: c?.updatedAt
        };
      })
    : [];

  return {
    problemHeadLabel:
      typeof obj.problemHeadLabel === 'string' && obj.problemHeadLabel.trim()
        ? obj.problemHeadLabel.trim()
        : fallback.problemHeadLabel,
    executiveConclusion: typeof obj.executiveConclusion === 'string' ? obj.executiveConclusion : '',
    meetingDecision: typeof obj.meetingDecision === 'string' ? obj.meetingDecision : '',
    cases,
    updatedBy: obj.updatedBy,
    updatedAt: obj.updatedAt
  };
}

export function autoAnalyze4M1EText(input: {
  title: string;
  domain: FourM1EDomain;
  description: string;
  location?: string;
  pic?: string;
  relatedSpk?: string;
}): {
  primaryFactor: FourM1ECategory;
  secondaryFactors: FourM1ECategory[];
  causesByBranch: Record<FourM1ECategory, string[]>;
  severity: FourM1ESeverity;
  why1: string;
  why2: string;
  why3: string;
  why4: string;
  why5: string;
  rootCause: string;
  correctiveAction: string;
  preventiveAction: string;
  conclusion: string;
} {
  const combined = `${input.title} ${input.description}`.toLowerCase();
  const scores: Record<FourM1ECategory, number> = {
    Man: 0,
    Machine: 0,
    Material: 0,
    Method: 0,
    Environment: 0
  };
  const matchedKeywordsByBranch = createEmptyBranchesRecord();

  FOUR_M_ONE_E_BRANCHES.forEach((branch) => {
    branch.keywords.forEach((kw) => {
      if (combined.includes(kw)) {
        scores[branch.key] += 1;
        const cleanKw = kw.trim();
        if (
          matchedKeywordsByBranch[branch.key].length < 3 &&
          !matchedKeywordsByBranch[branch.key].includes(cleanKw)
        ) {
          matchedKeywordsByBranch[branch.key].push(cleanKw);
        }
      }
    });
  });

  // Domain priors when text is brief
  if (input.domain === 'K3 / Keselamatan') {
    scores.Environment += 1.5;
    scores.Man += 0.8;
    scores.Method += 0.6;
  } else if (input.domain === 'Produksi') {
    scores.Machine += 0.9;
    scores.Material += 0.8;
    scores.Method += 0.7;
  } else if (input.domain === 'Kualitas Engineering') {
    scores.Method += 1.2;
    scores.Man += 0.6;
  } else {
    scores.Method += 1.0;
    scores.Man += 0.6;
  }

  const ranked = (['Man', 'Machine', 'Material', 'Method', 'Environment'] as FourM1ECategory[]).sort(
    (a, b) => scores[b] - scores[a]
  );

  const primaryFactor = ranked[0];
  const secondaryFactors = ranked.slice(1).filter((cat) => scores[cat] >= 1.2).slice(0, 2);

  const causesByBranch = createEmptyBranchesRecord();
  const baseSnippet = input.description.trim() || input.title.trim();

  ([primaryFactor, ...secondaryFactors] as FourM1ECategory[]).forEach((cat, idx) => {
    const kws = matchedKeywordsByBranch[cat];
    if (idx === 0) {
      causesByBranch[cat].push(
        baseSnippet.length > 90 ? `${baseSnippet.slice(0, 87)}...` : baseSnippet
      );
    }
    if (kws.length > 0) {
      causesByBranch[cat].push(`Indikasi terkait: ${kws.join(', ')}`);
    } else if (idx > 0) {
      causesByBranch[cat].push(FOUR_M_ONE_E_MAP[cat].description.split(',')[0]);
    }
  });

  // Severity inference
  let severity: FourM1ESeverity = 'Sedang';
  if (
    /kecelakaan|luka|terjepit|kesetrum|kebakaran|kritis|stop line|fatal|berat/.test(combined) ||
    input.domain === 'K3 / Keselamatan'
  ) {
    severity = /kecelakaan|luka|terjepit|kesetrum|kebakaran|fatal/.test(combined)
      ? 'Kritis'
      : 'Tinggi';
  } else if (/urgent|berulang|revisi|overload|macet|rusak|terlambat|delay/.test(combined)) {
    severity = 'Tinggi';
  }

  const meta = FOUR_M_ONE_E_MAP[primaryFactor];
  const locText = input.location?.trim() || 'area kerja terkait';
  const spkTag = input.relatedSpk?.trim() ? ` (terkait ${input.relatedSpk.trim()})` : '';

  const why1 = `Terjadi kendala "${input.title.trim() || 'masalah operasional'}" di ${locText}${spkTag}. ${meta.defaultWhy1}`;
  const why2 = input.description.trim()
    ? `Kondisi teridentifikasi: ${input.description.trim()}. ${meta.defaultWhy2}`
    : meta.defaultWhy2;
  const why3 =
    secondaryFactors.length > 0
      ? `Faktor ${secondaryFactors
          .map((f) => FOUR_M_ONE_E_MAP[f].shortTitle)
          .join(' & ')} turut memperbesar risiko atau menghambat penyelesaian cepat.`
      : 'Kontrol deteksi dini di titik awal proses belum memicu eskalasi sebelum masalah muncul.';
  const why4 =
    'Belum tersedia verifikasi silang / checklist pra-eksekusi yang mengunci kesesuaian aspek ' +
    `${meta.shortTitle} sebelum aktivitas dijalankan.`;
  const why5 = meta.defaultRootCause;
  const rootCause = meta.defaultRootCause;
  const correctiveAction = meta.defaultCorrective;
  const preventiveAction = meta.defaultPreventive;
  const conclusion = `Berdasarkan analisa 4M + 1E pada domain ${input.domain}, penyebab dominan berasal dari pilar ${meta.title}. Prioritas utama adalah ${correctiveAction}`;

  return {
    primaryFactor,
    secondaryFactors,
    causesByBranch,
    severity,
    why1,
    why2,
    why3,
    why4,
    why5,
    rootCause,
    correctiveAction,
    preventiveAction,
    conclusion
  };
}

export function scanOperationalDataTo4M1ECases(params: {
  projects: EngineeringProject[];
  standartPartList: SerahTerimaStandartPartItem[];
  reviewErrorList: ReviewErrorItem[];
  kpiItems: KPIItem[];
  dfmaAssessments?: DfmaAssessment[];
  delegationTasks?: FourM1EDelegationTask[];
  existingCases: Analysis4M1ECase[];
  actorLabel: string;
}): {
  mergedCases: Analysis4M1ECase[];
  addedCount: number;
  updatedAutoCount: number;
} {
  const {
    projects,
    standartPartList,
    reviewErrorList,
    kpiItems,
    dfmaAssessments = [],
    delegationTasks = [],
    existingCases,
    actorLabel
  } = params;
  const today = new Date().toISOString().slice(0, 10);
  const nowStr = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const candidates: Array<Omit<Analysis4M1ECase, 'id' | 'code'>> = [];

  // 1. MAN: Deteksi beban PIC overload / SPK terlambat menumpuk
  const picDelayCounts = new Map<string, string[]>();
  projects.forEach((p) => {
    const d = getDelayedProjectInfo(p);
    if (d.isDelayed && p.Status !== 'Selesai' && p.PIC) {
      const arr = picDelayCounts.get(p.PIC) || [];
      arr.push(`${p.SPK} (${d.delayDays}h)`);
      picDelayCounts.set(p.PIC, arr);
    }
  });
  const overloadedPics = Array.from(picDelayCounts.entries())
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => b[1].length - a[1].length);

  if (overloadedPics.length > 0) {
    const [topPic, spkList] = overloadedPics[0];
    const auto = autoAnalyze4M1EText({
      title: `Penumpukan Beban Kerja & Overdue PIC (${topPic})`,
      domain: 'Proses Kerja',
      description: `PIC ${topPic} memiliki ${spkList.length} SPK aktif overdue: ${spkList.slice(0, 4).join(', ')}.`,
      location: 'Office Engineering',
      pic: topPic
    });
    candidates.push({
      title: `Penumpukan Beban Kerja & Overdue PIC (${topPic})`,
      domain: 'Proses Kerja',
      location: 'Office Engineering',
      incidentDate: today,
      pic: topPic,
      severity: spkList.length >= 4 ? 'Kritis' : 'Tinggi',
      status: 'open',
      description: `Terdeteksi ${spkList.length} SPK aktif melewati Target Design pada PIC ${topPic}: ${spkList.join(', ')}.`,
      primaryFactor: 'Man',
      secondaryFactors: ['Method'],
      causesByBranch: {
        ...auto.causesByBranch,
        Man: [`${spkList.length} SPK overdue pada ${topPic}`, 'Antrean prioritas drawing menumpuk'],
        Method: ['Belum ada batas paralel SPK aktif per drafter']
      },
      why1: `SPK pada PIC ${topPic} melewati Target Design (${spkList.length} kasus aktif).`,
      why2: 'Distribusi tugas SPK baru masuk bersamaan saat pekerjaan sebelumnya belum tuntas.',
      why3: 'Kapasitas jam kerja efektif per PIC belum di-lock sebelum SPK baru diberikan.',
      why4: 'Belum ada mekanisme auto-leveling beban Qty Drawing antar Engineer/Drafter.',
      why5: 'Monitoring beban kerja belum menjadi acuan wajib saat pembagian SPK harian.',
      rootCause: 'Tidak adanya batas kapasitas paralel per PIC dan penjadwalan leveling antar tim.',
      correctiveAction: `Lakukan relokasi sebagian SPK ${topPic} ke engineer yang kapasitasnya longgar minggu ini.`,
      preventiveAction: 'Tetapkan batas maksimal SPK paralel per PIC dan review kapasitas di briefing pagi.',
      dueDate: '',
      conclusion: `Beban PIC ${topPic} perlu segera diseimbangkan agar antrean SPK overdue dapat diselesaikan bertahap.`,
      isAutoGenerated: true,
      autoSourceKey: `auto_man_overload_${topPic.toLowerCase().replace(/\s+/g, '_')}`,
      createdBy: 'Analisa Otomatis',
      createdAt: nowStr
    });
  }

  // 2. MATERIAL: Deteksi Pending / Terlambat Material & Standart Part
  const materialIssues: string[] = [];
  projects.forEach((p) => {
    const pending = getOpenPendingNotes(p);
    const hasMat =
      pending.some((n) => /part|material|po|vendor|indent/i.test(`${n.category} ${n.note}`)) ||
      p.delayCategory === 'Material' ||
      /material|part|indent|purchasing|stok/i.test(p.keterangan || '');
    if (hasMat && p.Status !== 'Selesai') {
      materialIssues.push(p.SPK);
    }
  });
  const pendingBast = standartPartList.filter((item) => {
    const notesText = String(item.notes || '').toLowerCase();
    const missingHandover =
      !String(item.distributionDate || '').trim() ||
      !String(item.signature || '').trim();
    return (
      missingHandover ||
      notesText.includes('pending') ||
      notesText.includes('kurang') ||
      notesText.includes('proses') ||
      notesText.includes('indent')
    );
  });
  if (materialIssues.length > 0 || pendingBast.length > 0) {
    const desc = `Terdapat ${materialIssues.length} SPK dengan catatan/kendala material (${materialIssues.slice(0, 4).join(', ') || '-'}) dan ${pendingBast.length} item Standart Part belum tuntas.`;
    const auto = autoAnalyze4M1EText({
      title: 'Hambatan Ketersediaan Material & Standart Part',
      domain: 'Produksi',
      description: desc,
      location: 'Gudang / Workshop & Engineering'
    });
    candidates.push({
      title: 'Hambatan Ketersediaan Material & Standart Part',
      domain: 'Produksi',
      location: 'Gudang / Workshop & Engineering',
      incidentDate: today,
      relatedSpk: materialIssues[0],
      pic: 'PIC Engineering & Purchasing',
      severity: materialIssues.length >= 3 ? 'Tinggi' : 'Sedang',
      status: 'open',
      description: desc,
      primaryFactor: 'Material',
      secondaryFactors: ['Method'],
      causesByBranch: {
        ...auto.causesByBranch,
        Material: [
          `${materialIssues.length} SPK terkendala part/material`,
          `${pendingBast.length} BAST Standart Part masih pending`
        ],
        Method: ['Pengajuan BOM / List Standart Part berdekatan dengan jadwal assembly']
      },
      why1: auto.why1,
      why2: desc,
      why3: auto.why3,
      why4: auto.why4,
      why5: auto.rootCause,
      rootCause: auto.rootCause,
      correctiveAction:
        'Follow-up status PO part long-lead dengan Purchasing dan percepat serah terima BAST Standart Part prioritas.',
      preventiveAction: auto.preventiveAction,
      dueDate: '',
      conclusion: `Sinkronisasi data material & standart part antara Engineering, Purchasing, dan Workshop perlu dipercepat.`,
      isAutoGenerated: true,
      autoSourceKey: 'auto_material_pending_summary',
      createdBy: 'Analisa Otomatis',
      createdAt: nowStr
    });
  }

  // 3. METHOD: Deteksi Error Desain / Revisi Produksi dari reviewErrorList & proyek Revisi
  const totalReviewErrors = reviewErrorList.reduce((sum, r) => sum + (r.errors?.length || 0), 0);
  const revisiProjects = projects.filter((p) => p.Status === 'Revisi');
  if (totalReviewErrors > 0 || revisiProjects.length > 0) {
    const sampleErrors = reviewErrorList
      .flatMap((r) => (r.errors || []).map((e) => `${r.projectName}: ${e.partName} (${e.feedback})`))
      .slice(0, 3);
    const desc = `Tercatat ${totalReviewErrors} temuan error drawing di produksi dan ${revisiProjects.length} proyek berstatus Revisi. ${sampleErrors.length > 0 ? `Contoh: ${sampleErrors.join('; ')}` : ''}`;
    const auto = autoAnalyze4M1EText({
      title: 'Revisi Gambar & Temuan Error di Produksi',
      domain: 'Kualitas Engineering',
      description: desc,
      location: 'Workshop Produksi & Engineering'
    });
    candidates.push({
      title: 'Revisi Gambar & Temuan Error di Produksi',
      domain: 'Kualitas Engineering',
      location: 'Workshop Produksi & Engineering',
      incidentDate: today,
      relatedSpk: revisiProjects[0]?.SPK,
      pic: 'Lead Engineer & Checker',
      severity: totalReviewErrors >= 5 || revisiProjects.length >= 3 ? 'Tinggi' : 'Sedang',
      status: 'open',
      description: desc,
      primaryFactor: 'Method',
      secondaryFactors: ['Man'],
      causesByBranch: {
        ...auto.causesByBranch,
        Method: [
          `${totalReviewErrors} error drawing ditemukan produksi`,
          `${revisiProjects.length} proyek aktif status Revisi`
        ],
        Man: ['Ketelitian pengecekan dimensi & toleransi sebelum rilis 2D']
      },
      why1: `Ditemukan ${totalReviewErrors} error desain pada tahap produksi dan ${revisiProjects.length} proyek harus direvisi.`,
      why2: 'Ketidaksesuaian dimensi, toleransi, atau fungsi assembly baru terdeteksi setelah gambar turun ke workshop.',
      why3: 'Tahap cross-check (peer review) antara drafter dan Lead/Produksi terlewat saat kejar target.',
      why4: 'Checklist verifikasi mutu gambar 2D (toleransi, material, part list) belum dikunci sebelum rilis.',
      why5: 'Belum ada gate quality review wajib sebelum gambar dirilis resmi ke produksi.',
      rootCause: 'Proses verifikasi & validasi drawing 3D/2D sebelum rilis produksi belum berjalan ketat.',
      correctiveAction: 'Segera revisi drawing bermasalah bersama tim workshop dan terbitkan edisi terkendali.',
      preventiveAction: 'Terapkan checklist verifikasi gambar 2D wajib ditandatangani Lead sebelum distribusi ke workshop.',
      dueDate: '',
      conclusion: 'Penguatan gate review gambar sebelum rilis menjadi kunci menurunkan rework dan revisi produksi.',
      isAutoGenerated: true,
      autoSourceKey: 'auto_method_error_revisi',
      createdBy: 'Analisa Otomatis',
      createdAt: nowStr
    });
  }

  // 4. MACHINE: Deteksi kendala Tools/CAD/Mesin dari data proyek
  const machineProjects = projects.filter(
    (p) =>
      p.delayCategory === 'Tools' ||
      /cad|solidworks|inventor|autocad|mesin|tools|pc|crash|hang|lemot/i.test(p.keterangan || '')
  );
  if (machineProjects.length > 0) {
    const desc = `${machineProjects.length} SPK mencatat kendala perangkat CAD / tools teknis (${machineProjects.slice(0, 3).map((p) => p.SPK).join(', ')}).`;
    candidates.push({
      title: 'Kendala Perangkat Kerja / CAD & Tools Teknis',
      domain: 'Proses Kerja',
      location: 'Office Engineering',
      incidentDate: today,
      relatedSpk: machineProjects[0].SPK,
      pic: 'IT / Admin Engineering',
      severity: 'Sedang',
      status: 'open',
      description: desc,
      primaryFactor: 'Machine',
      secondaryFactors: ['Method'],
      causesByBranch: {
        ...createEmptyBranchesRecord(),
        Machine: [`${machineProjects.length} SPK terkendala perangkat/CAD`, 'Performa assembly berat / error file'],
        Method: ['Struktur sub-assembly belum disederhanakan (lightweight)']
      },
      why1: 'Proses modeling/detailing melambat akibat gangguan software CAD atau spesifikasi workstation.',
      why2: 'Assembly besar memakan resource CPU/RAM tinggi saat membuka/konversi drawing.',
      why3: 'Template struktur assembly ringan dan maintenance workstation belum dijadwalkan berkala.',
      why4: 'File CAD berukuran besar tidak dipecah per sub-modul.',
      why5: 'Belum ada standar optimasi CAD dan jadwal pembersihan/upgrade hardware.',
      rootCause: 'Belum ada standar optimasi file assembly CAD dan preventive check perangkat workstation.',
      correctiveAction: 'Aktifkan mode lightweight assembly dan lakukan pembersihan cache/cek hardware PC terkait.',
      preventiveAction: 'Terapkan standar pemecahan sub-assembly serta jadwal pengecekan berkala workstation CAD.',
      dueDate: '',
      conclusion: 'Optimasi file CAD dan kesiapan workstation diperlukan untuk menjaga kecepatan desain.',
      isAutoGenerated: true,
      autoSourceKey: 'auto_machine_cad_tools',
      createdBy: 'Analisa Otomatis',
      createdAt: nowStr
    });
  }

  // 5. ENVIRONMENT & K3: Scan KPI Audit 5R & HSE/K3 Zero Accident + catatan lingkungan
  const kpi5R = kpiItems.find((k) => /5r/i.test(`${k.objective} ${k.kpi}`));
  const kpiHse = kpiItems.find((k) => /hse|zero accident|safety/i.test(`${k.objective} ${k.kpi}`));
  const envProjects = projects.filter(
    (p) =>
      p.delayCategory === 'Environment' ||
      /k3|safety|lingkungan|listrik|padam|panas|bising|ergonomi|5r|hse/i.test(p.keterangan || '')
  );

  const monthVals5R = kpi5R
    ? Object.entries(kpi5R.months || {}).filter(([, v]) => typeof v === 'number' && v < 100)
    : [];
  const monthValsHse = kpiHse
    ? Object.entries(kpiHse.months || {}).filter(([, v]) => typeof v === 'number' && v > 0)
    : [];

  const envDescParts: string[] = [];
  if (monthValsHse.length > 0) {
    envDescParts.push(
      `Tercatat ${monthValsHse.reduce((s, [, v]) => s + Number(v || 0), 0)} insiden/temuan K3 pada bulan ${monthValsHse.map(([m]) => m).join(', ')}.`
    );
  }
  if (monthVals5R.length > 0) {
    envDescParts.push(
      `Skor Audit 5R di bawah 100% pada bulan ${monthVals5R.map(([m, v]) => `${m} (${v}%)`).join(', ')}.`
    );
  }
  if (envProjects.length > 0) {
    envDescParts.push(
      `Terdapat ${envProjects.length} proyek terdampak faktor lingkungan/K3 (${envProjects.map((p) => p.SPK).join(', ')}).`
    );
  }
  if (envDescParts.length === 0) {
    envDescParts.push(
      'Status KPI HSE tercatat Zero Accident dan Audit 5R 100%. Diperlukan inspeksi preventif rutin area Engineering & Workshop (ergonomi, kabel, pencahayaan, dan jalur aman).'
    );
  }

  const hasSafetyIncident = monthValsHse.length > 0 || monthVals5R.length > 0 || envProjects.length > 0;
  candidates.push({
    title: hasSafetyIncident
      ? 'Evaluasi Temuan K3, Audit 5R & Kondisi Lingkungan Kerja'
      : 'Pemantauan Preventif K3, Ergonomi & 5R Lingkungan Kerja',
    domain: 'K3 / Keselamatan',
    location: 'Office Engineering & Workshop CDR/BTG',
    incidentDate: today,
    relatedSpk: envProjects[0]?.SPK,
    pic: 'Koordinator K3 / HSE & Supervisor',
    severity: monthValsHse.length > 0 ? 'Kritis' : hasSafetyIncident ? 'Tinggi' : 'Rendah',
    status: hasSafetyIncident ? 'open' : 'in_progress',
    description: envDescParts.join(' '),
    primaryFactor: 'Environment',
    secondaryFactors: hasSafetyIncident ? ['Man', 'Method'] : [],
    causesByBranch: {
      ...createEmptyBranchesRecord(),
      Environment: [
        monthValsHse.length > 0 ? 'Temuan insiden K3 pada KPI HSE' : 'Pantauan ergonomi, pencahayaan & 5R',
        monthVals5R.length > 0 ? `Audit 5R < 100% (${monthVals5R.length} bln)` : 'Kepatuhan Zero Accident terjaga'
      ],
      Man: hasSafetyIncident ? ['Kepatuhan safety briefing & penggunaan APD'] : [],
      Method: hasSafetyIncident ? ['Peninjauan JSA & patroli keselamatan kerja'] : []
    },
    why1: hasSafetyIncident
      ? 'Terjadi deviasi pada indikator keselamatan kerja (K3), skor 5R, atau kondisi lingkungan kerja.'
      : 'Pemantauan rutin diperlukan agar status Zero Accident dan skor 5R 100% tetap bertahan sepanjang tahun.',
    why2: 'Potensi bahaya fisik area kerja (housekeeping, kelistrikan, postur ergonomi, ventilasi/suhu) perlu diaudit berkala.',
    why3: 'Kesibukan kejar target produksi/drawing berisiko membuat penataan 5R & cek keselamatan terabaikan.',
    why4: 'Tindak lanjut temuan inspeksi K3 harus memiliki tenggat dan penanggung jawab yang dipantau Manager.',
    why5: 'Budaya preventif K3 & 5R perlu diperkuat melalui patroli manajemen dan safety briefing konsisten.',
    rootCause: hasSafetyIncident
      ? 'Pengendalian kondisi lingkungan kerja dan tindak lanjut patroli K3/5R belum konsisten di seluruh shift.'
      : 'Menjaga konsistensi inspeksi preventif K3, 5R, dan ergonomi agar tidak muncul insiden baru.',
    correctiveAction:
      'Lakukan inspeksi 5R & K3 bersama tim di Office & Workshop, rapikan jalur kabel/akses darurat, dan verifikasi APD.',
    preventiveAction:
      'Pertahankan Safety Briefing mingguan dan audit 5R bulanan dengan dokumentasi foto sebelum-sesudah.',
    dueDate: '',
    conclusion: hasSafetyIncident
      ? 'Segera tutup temuan K3/5R pada area terdampak dengan pengawasan langsung Supervisor & Manager.'
      : 'Kondisi K3 dalam status Zero Accident; lanjutkan inspeksi preventif 5R & ergonomi berkala.',
    isAutoGenerated: true,
    autoSourceKey: 'auto_env_k3_5r_monitor',
    createdBy: 'Analisa Otomatis',
    createdAt: nowStr
  });

  // 6. METHOD (DFMA): Deteksi proyek dengan skor DFMA < 60% atau status perlu optimasi/revisi
  const dfmaNeedsOpt = dfmaAssessments.filter(
    (d) => d.status === 'revision_needed' || (d.overallDfmaScore || 0) < 60
  );
  if (dfmaNeedsOpt.length > 0) {
    const sampleLabels = dfmaNeedsOpt
      .slice(0, 3)
      .map((d) => `${d.relatedSpk || d.code} (${d.overallDfmaScore}%)`)
      .join(', ');
    candidates.push({
      title: `Optimasi Desain DFMA Diperlukan (${dfmaNeedsOpt.length} Proyek)`,
      domain: 'Kualitas Engineering',
      location: 'Office Engineering',
      incidentDate: today,
      relatedSpk: dfmaNeedsOpt[0].relatedSpk || undefined,
      pic: dfmaNeedsOpt[0].pic || 'Lead Engineering / Drafter',
      severity: dfmaNeedsOpt.some((d) => d.overallDfmaScore < 50) ? 'Tinggi' : 'Sedang',
      status: 'open',
      description: `Terdapat ${dfmaNeedsOpt.length} scorecard DFMA dengan status Perlu Optimasi atau skor < 60%: ${sampleLabels}.`,
      primaryFactor: 'Method',
      secondaryFactors: ['Material', 'Man'],
      causesByBranch: {
        ...createEmptyBranchesRecord(),
        Method: [
          `${dfmaNeedsOpt.length} desain proyek belum memenuhi target efisiensi DFMA`,
          'Konsolidasi part, Poka-Yoke, atau pemilihan standar part masih belum optimal'
        ],
        Material: ['Proporsi custom part masih tinggi dibanding standard part'],
        Man: ['Self-check panduan desain DFMA belum konsisten sebelum rilis 2D']
      },
      why1: 'Skor efisiensi perakitan (DFA) atau kemudahan manufaktur (DFM) pada scorecard DFMA berada di bawah batas aman (< 60%).',
      why2: 'Jumlah komponen unik atau waktu rakit masih melebihi estimasi minimum teoretis.',
      why3: 'Desainer belum memaksimalkan konsolidasi part dan fitur Poka-Yoke saat tahap konsep 3D.',
      why4: 'Checklist panduan DFMA belum diterapkan sebagai syarat wajib sebelum approval rilis gambar.',
      why5: 'Diperlukan tinjauan DFMA terstruktur sejak tahap konsep awal sebelum proses manufaktur.',
      rootCause: 'Checklist standar DFMA & pengurangan kompleksitas komponen belum diterapkan konsisten sebelum rilis gambar.',
      correctiveAction: 'Review ulang desain pada proyek terkait menggunakan checklist Panduan DFMA (kurangi part unik, tambah Poka-Yoke, gunakan standard part).',
      preventiveAction: 'Wajibkan skor DFMA minimal 70% dan self-check panduan DFMA sebelum persetujuan rilis 2D.',
      dueDate: '',
      conclusion: 'Optimasi DFMA diperlukan untuk menekan biaya fabrikasi dan mempercepat waktu perakitan.',
      isAutoGenerated: true,
      autoSourceKey: 'auto_dfma_revision',
      createdBy: 'Analisa Otomatis',
      createdAt: nowStr
    });
  }

  // 7. MAN (DELEGASI 4M+1E): Deteksi tugas delegasi 4M+1E yang melewati target waktu (overdue)
  const overdueDelegations = delegationTasks.filter(
    (t) => t.status !== 'closed' && Boolean(t.dueDate) && t.dueDate < today
  );
  if (overdueDelegations.length > 0) {
    const sampleTasks = overdueDelegations
      .slice(0, 3)
      .map((t) => `${t.code} - ${t.assigneeName} (${t.dueDate})`)
      .join(', ');
    candidates.push({
      title: `Tindak Lanjut Delegasi 4M+1E Overdue (${overdueDelegations.length} Tugas)`,
      domain: 'Proses Kerja',
      location: 'Office Engineering & Workshop',
      incidentDate: today,
      relatedSpk: overdueDelegations[0].relatedSpk || undefined,
      pic: overdueDelegations[0].assigneeName || 'Supervisor / PIC Terkait',
      severity: overdueDelegations.length >= 3 ? 'Kritis' : 'Tinggi',
      status: 'open',
      description: `Terdapat ${overdueDelegations.length} tugas delegasi 4M+1E yang belum ditutup melewati tenggat waktu: ${sampleTasks}.`,
      primaryFactor: 'Man',
      secondaryFactors: ['Method'],
      causesByBranch: {
        ...createEmptyBranchesRecord(),
        Man: [
          `${overdueDelegations.length} tugas delegasi melewati batas waktu (overdue)`,
          'Follow-up progres & laporan verifikasi tertunda oleh penerima tugas'
        ],
        Method: ['Monitoring harian tindak lanjut delegasi belum ditinjau bersama Supervisor']
      },
      why1: 'Tugas delegasi perbaikan 4M+1E masih berstatus terbuka melewati tanggal target penyelesaian.',
      why2: 'Beban pekerjaan harian PIC bertumpuk dengan prioritas SPK berjalan.',
      why3: 'Kendala lapangan saat eksekusi perbaikan belum segera dieskalasi ke Supervisor/Manager.',
      why4: 'Belum ada penjadwalan blok waktu khusus untuk penyelesaian action item delegasi 4M+1E.',
      why5: 'Diperlukan review harian status delegasi oleh Supervisor dan realokasi tugas bila diperlukan.',
      rootCause: 'Eskalasi hambatan eksekusi & pengawasan tenggat tugas delegasi 4M+1E belum berjalan rutin setiap hari.',
      correctiveAction: 'Koordinasikan penyelesaian segera dengan PIC terkait, perbarui progres di papan Delegasi 4M+1E, dan jadwalkan verifikasi penutupan.',
      preventiveAction: 'Lakukan tinjauan delegasi overdue setiap briefing pagi bersama Supervisor dan Manager.',
      dueDate: '',
      conclusion: 'Pengawalan langsung Supervisor & Manager diperlukan untuk menuntaskan tugas delegasi yang terlambat.',
      isAutoGenerated: true,
      autoSourceKey: 'auto_delegation_overdue',
      createdBy: 'Analisa Otomatis',
      createdAt: nowStr
    });
  }

  // Merge: keep user-created & edited auto cases intact; add only new autoSourceKeys or update untouched auto ones
  const nextCases = [...existingCases];
  let addedCount = 0;
  let updatedAutoCount = 0;

  candidates.forEach((cand) => {
    const existingIdx = nextCases.findIndex(
      (ex) => ex.autoSourceKey && ex.autoSourceKey === cand.autoSourceKey
    );
    if (existingIdx === -1) {
      const nextNum = nextCases.length + 1;
      nextCases.unshift({
        ...cand,
        id: `4m1e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: `4M1E-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
        updatedBy: actorLabel,
        updatedAt: nowStr
      });
      addedCount += 1;
    } else {
      const prev = nextCases[existingIdx];
      // If user hasn't manually edited it (updatedBy is still Analisa Otomatis or empty), refresh snapshot cleanly
      if (!prev.updatedBy || prev.updatedBy === 'Analisa Otomatis') {
        nextCases[existingIdx] = {
          ...prev,
          ...cand,
          id: prev.id,
          code: prev.code,
          updatedBy: 'Analisa Otomatis',
          updatedAt: nowStr
        };
        updatedAutoCount += 1;
      }
    }
  });

  return { mergedCases: nextCases, addedCount, updatedAutoCount };
}

export interface FourM1EParetoBucket {
  key: FourM1ECategory;
  label: string;
  primaryCount: number;
  contributingCount: number;
  totalHits: number;
  percent: number;
  cumulativePercent: number;
  barColor: string;
}

export function build4M1EParetoSummary(cases: Analysis4M1ECase[]): FourM1EParetoBucket[] {
  if (cases.length === 0) {
    return FOUR_M_ONE_E_BRANCHES.map((b) => ({
      key: b.key,
      label: b.shortTitle,
      primaryCount: 0,
      contributingCount: 0,
      totalHits: 0,
      percent: 0,
      cumulativePercent: 0,
      barColor: b.barColor
    }));
  }

  const counts = new Map<
    FourM1ECategory,
    { primary: number; contributing: number }
  >();
  FOUR_M_ONE_E_BRANCHES.forEach((b) => counts.set(b.key, { primary: 0, contributing: 0 }));

  cases.forEach((c) => {
    const p = counts.get(c.primaryFactor);
    if (p) p.primary += 1;
    (c.secondaryFactors || []).forEach((sf) => {
      const s = counts.get(sf);
      if (s && sf !== c.primaryFactor) s.contributing += 1;
    });
  });

  const sorted = FOUR_M_ONE_E_BRANCHES.map((b) => {
    const entry = counts.get(b.key) || { primary: 0, contributing: 0 };
    const totalHits = entry.primary + entry.contributing;
    return {
      key: b.key,
      label: b.title,
      primaryCount: entry.primary,
      contributingCount: entry.contributing,
      totalHits,
      percent: Number(((entry.primary / cases.length) * 100).toFixed(1)),
      cumulativePercent: 0,
      barColor: b.barColor
    };
  }).sort((a, b) => {
    if (b.primaryCount !== a.primaryCount) return b.primaryCount - a.primaryCount;
    return b.totalHits - a.totalHits;
  });

  let running = 0;
  return sorted.map((b, idx) => {
    running += b.primaryCount;
    return {
      ...b,
      cumulativePercent:
        cases.length === 0
          ? 0
          : idx === sorted.length - 1
          ? 100
          : Number(((running / cases.length) * 100).toFixed(1))
    };
  });
}

export function buildAuto4M1EConclusion(
  cases: Analysis4M1ECase[],
  pareto: FourM1EParetoBucket[]
): string {
  if (cases.length === 0) {
    return 'Belum ada kasus tercatat pada Analisa 4M + 1E. Klik "Analisa Otomatis Data" untuk memindai data operasional & K3 saat ini, atau klik "+ Buat Analisa Baru" untuk mencatat temuan baru.';
  }
  const activeCount = cases.filter((c) => c.status !== 'closed').length;
  const k3Count = cases.filter((c) => c.domain === 'K3 / Keselamatan').length;
  const highRiskCount = cases.filter(
    (c) => (c.severity === 'Tinggi' || c.severity === 'Kritis') && c.status !== 'closed'
  ).length;
  const top = pareto[0];

  return `Tercatat ${cases.length} analisa akar masalah 4M + 1E (${activeCount} masih aktif/proses, ${k3Count} terkait K3/Keselamatan, dan ${highRiskCount} berisiko Tinggi/Kritis belum tuntas). Faktor dominan saat ini berada pada pilar ${top.label} (${top.primaryCount} kasus utama / ${top.percent}%).`;
}

export function normalizeDelegationTask(
  raw: Partial<FourM1EDelegationTask>,
  idx = 0
): FourM1EDelegationTask {
  const factor: FourM1ECategory = FOUR_M_ONE_E_MAP[raw.factor as FourM1ECategory]
    ? (raw.factor as FourM1ECategory)
    : 'Method';

  const domain: FourM1EDomain = (
    ['Proses Kerja', 'Produksi', 'K3 / Keselamatan', 'Kualitas Engineering'] as FourM1EDomain[]
  ).includes(raw.domain as FourM1EDomain)
    ? (raw.domain as FourM1EDomain)
    : 'Proses Kerja';

  const priority: FourM1ESeverity = (
    ['Rendah', 'Sedang', 'Tinggi', 'Kritis'] as FourM1ESeverity[]
  ).includes(raw.priority as FourM1ESeverity)
    ? (raw.priority as FourM1ESeverity)
    : 'Sedang';

  const validStatuses: FourM1EDelegationStatus[] = [
    'open',
    'in_progress',
    'pending_verification',
    'revision_needed',
    'closed'
  ];
  const status: FourM1EDelegationStatus = validStatuses.includes(
    raw.status as FourM1EDelegationStatus
  )
    ? (raw.status as FourM1EDelegationStatus)
    : 'open';

  const validRoles: UserRole[] = [
    'Manager',
    'Supervisor',
    'Lead',
    'Designer',
    'Drafter',
    'Viewer',
    'Tamu'
  ];
  const assigneeRole: UserRole = validRoles.includes(raw.assigneeRole as UserRole)
    ? (raw.assigneeRole as UserRole)
    : 'Designer';

  const rawPct = Number(raw.progressPct);
  const progressPct =
    status === 'closed'
      ? 100
      : Number.isFinite(rawPct)
      ? Math.max(0, Math.min(100, Math.round(rawPct)))
      : status === 'pending_verification'
      ? 90
      : status === 'in_progress'
      ? 40
      : 0;

  return {
    id: String(raw.id || `del4m_${Date.now()}_${idx}`),
    code: String(raw.code || `DEL-4M-${String(idx + 1).padStart(3, '0')}`).trim(),
    sourceCaseId: raw.sourceCaseId ? String(raw.sourceCaseId) : undefined,
    sourceCaseCode: raw.sourceCaseCode ? String(raw.sourceCaseCode) : undefined,
    title: String(raw.title || 'Tugas Tindak Lanjut 4M + 1E').trim(),
    factor,
    domain,
    priority,
    relatedSpk: raw.relatedSpk ? String(raw.relatedSpk).trim() : '',
    instruction: String(raw.instruction || '').trim(),
    assigneeStaffId: raw.assigneeStaffId ? String(raw.assigneeStaffId) : undefined,
    assigneeName: String(raw.assigneeName || 'PIC Engineering').trim(),
    assigneeRole,
    assignedBy: String(raw.assignedBy || 'Manager').trim(),
    assignedAt: String(raw.assignedAt || new Date().toISOString().slice(0, 10)),
    dueDate: String(raw.dueDate || ''),
    status,
    progressPct,
    executionNote: raw.executionNote ? String(raw.executionNote) : '',
    supervisorNote: raw.supervisorNote ? String(raw.supervisorNote) : '',
    verificationNote: raw.verificationNote ? String(raw.verificationNote) : '',
    submittedAt: raw.submittedAt ? String(raw.submittedAt) : undefined,
    verifiedBy: raw.verifiedBy ? String(raw.verifiedBy) : undefined,
    verifiedAt: raw.verifiedAt ? String(raw.verifiedAt) : undefined,
    updatedBy: raw.updatedBy ? String(raw.updatedBy) : undefined,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined
  };
}

export function normalizeDelegation4M1EWorkspace(raw?: unknown): Delegation4M1EWorkspace {
  if (!raw || typeof raw !== 'object') {
    return { tasks: [] };
  }
  const obj = raw as Partial<Delegation4M1EWorkspace>;
  const tasks = Array.isArray(obj.tasks)
    ? obj.tasks.map((t, idx) => normalizeDelegationTask(t, idx))
    : [];
  return {
    tasks,
    updatedBy: obj.updatedBy ? String(obj.updatedBy) : undefined,
    updatedAt: obj.updatedAt ? String(obj.updatedAt) : undefined
  };
}

export function isDelegationOverdue(task: FourM1EDelegationTask): boolean {
  if (task.status === 'closed' || !task.dueDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.dueDate < today;
}

export function isDelegationAssignedToUser(
  task: FourM1EDelegationTask,
  activeStaff: StaffAccount | null
): boolean {
  if (!activeStaff) return false;
  if (task.assigneeStaffId && task.assigneeStaffId === activeStaff.id) return true;
  const taskName = task.assigneeName.trim().toLowerCase();
  const staffName = activeStaff.name.trim().toLowerCase();
  return Boolean(taskName && staffName && taskName === staffName);
}

