import { EngineeringProject, ChecklistKey, KPIItem, ReviewCostItem, ReviewErrorItem, DesignFeedbackItem, SerahTerimaStandartPartItem, StaffAccount } from '../types/engineering';

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nop', 'Des'] as const;

export const MONTH_FULL_NAMES: Record<string, string> = {
  Jan: 'Januari',
  Feb: 'Februari',
  Mar: 'Maret',
  Apr: 'April',
  Mei: 'Mei',
  Jun: 'Juni',
  Jul: 'Juli',
  Aug: 'Agustus',
  Sep: 'September',
  Okt: 'Oktober',
  Nop: 'November',
  Des: 'Desember'
};

export const FULL_MONTH_NAMES: readonly string[] = MONTH_NAMES.map((abbr) => MONTH_FULL_NAMES[abbr]);

export function getCurrentIndonesianMonthName(date: Date = new Date()): string {
  return FULL_MONTH_NAMES[date.getMonth()] || 'Januari';
}

export function getCurrentKpiMonthAbbr(date: Date = new Date()): string {
  return MONTH_NAMES[date.getMonth()] || 'Jan';
}

export function getCurrentYearString(date: Date = new Date()): string {
  return String(date.getFullYear());
}

export function getLocalIsoDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const MONTH_ALIAS_TO_FULL: Record<string, string> = {
  jan: 'Januari',
  januari: 'Januari',
  january: 'Januari',
  feb: 'Februari',
  februari: 'Februari',
  february: 'Februari',
  mar: 'Maret',
  maret: 'Maret',
  march: 'Maret',
  apr: 'April',
  april: 'April',
  mei: 'Mei',
  may: 'Mei',
  jun: 'Juni',
  juni: 'Juni',
  june: 'Juni',
  jul: 'Juli',
  juli: 'Juli',
  july: 'Juli',
  aug: 'Agustus',
  agu: 'Agustus',
  agt: 'Agustus',
  agustus: 'Agustus',
  august: 'Agustus',
  sep: 'September',
  sept: 'September',
  september: 'September',
  okt: 'Oktober',
  oct: 'Oktober',
  oktober: 'Oktober',
  october: 'Oktober',
  nop: 'November',
  nov: 'November',
  nopember: 'November',
  november: 'November',
  des: 'Desember',
  dec: 'Desember',
  desember: 'Desember',
  december: 'Desember'
};

export function normalizeIndonesianMonthName(raw?: string | null): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';
  if (MONTH_ALIAS_TO_FULL[s]) return MONTH_ALIAS_TO_FULL[s];
  const token = s.match(/^[a-z]+/)?.[0] || '';
  if (token && MONTH_ALIAS_TO_FULL[token]) return MONTH_ALIAS_TO_FULL[token];
  if (token.length >= 3 && MONTH_ALIAS_TO_FULL[token.slice(0, 3)]) {
    return MONTH_ALIAS_TO_FULL[token.slice(0, 3)];
  }
  return String(raw ?? '').trim();
}

export const CHECKLIST_KEYS = [
  'Konsep 3D/2D',
  'APPROVAL',
  '3D',
  '2D',
  'LIST STANDARD PART',
  'list material',
  'IRD',
  'Squence',
  'animation',
  'dokumentasi',
  'layout pengiriman',
  'drawing box pengiriman',
  'simulation',
  'penawaran'
] as const;

export const CHECKLIST_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  keys: ChecklistKey[];
}> = [
  {
    id: 'full',
    label: 'Full 14 Item',
    description: 'Seluruh 14 tahapan checklist aktif',
    keys: [...CHECKLIST_KEYS]
  },
  {
    id: 'production',
    label: 'Drawing Produksi',
    description: 'Konsep, Approval, 3D, 2D, Std Part, Material',
    keys: ['Konsep 3D/2D', 'APPROVAL', '3D', '2D', 'LIST STANDARD PART', 'list material']
  },
  {
    id: 'concept_quote',
    label: 'Konsep & Penawaran',
    description: 'Konsep 3D/2D, 3D, dan Penawaran',
    keys: ['Konsep 3D/2D', '3D', 'penawaran']
  },
  {
    id: 'doc_delivery',
    label: 'Dokumentasi & Kirim',
    description: 'IRD, Squence, Animation, Dokumentasi, Layout & Box Kirim',
    keys: ['IRD', 'Squence', 'animation', 'dokumentasi', 'layout pengiriman', 'drawing box pengiriman']
  }
];

export function getProjectRequiredChecklists(
  project?: Pick<EngineeringProject, 'requiredChecklists'> | null,
  availableKeys: readonly string[] = CHECKLIST_KEYS
): ChecklistKey[] {
  const activePool = availableKeys.length > 0 ? [...availableKeys] : [];
  if (project && Array.isArray(project.requiredChecklists)) {
    const allowed = new Set<string>(project.requiredChecklists);
    return activePool.filter((ck) => allowed.has(ck));
  }
  return activePool;
}

export function getProjectChecklistProgress(
  project: EngineeringProject,
  availableKeys: readonly string[] = CHECKLIST_KEYS
): {
  requiredKeys: ChecklistKey[];
  completedKeys: ChecklistKey[];
  completedCount: number;
  totalRequired: number;
  percent: number;
  isCustom: boolean;
} {
  const isCustom = Array.isArray(project.requiredChecklists);
  const requiredKeys = getProjectRequiredChecklists(project, availableKeys);
  const completedKeys = requiredKeys.filter((ck) => {
    const val = project[ck];
    return Boolean(val && String(val).trim() !== '');
  });
  const totalRequired = requiredKeys.length;
  const completedCount = completedKeys.length;
  const percent = totalRequired > 0 ? Math.round((completedCount / totalRequired) * 100) : 0;
  return {
    requiredKeys,
    completedKeys,
    completedCount,
    totalRequired,
    percent,
    isCustom
  };
}

export const MASTER_PIN = 'ENG2026';
export const ROLE_PINS: Record<string, string> = {
  Manager: 'Eng159',
  Supervisor: 'Eng567',
  Lead: 'Eng123',
  Designer: 'Eng234',
  Drafter: 'Eng345'
};

export const INITIAL_STAFF_ACCOUNTS: StaffAccount[] = [
  {
    id: 'stf-manager-andry',
    name: 'Andry Setyawan',
    role: 'Manager',
    pin: 'Eng159',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  },
  {
    id: 'stf-sup-rian',
    name: 'Rian',
    role: 'Supervisor',
    pin: 'Sup567',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  },
  {
    id: 'stf-lead-fadil',
    name: 'Fadil',
    role: 'Lead',
    pin: 'Led123',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  },
  {
    id: 'stf-dft-pram',
    name: 'Pram',
    role: 'Drafter',
    pin: 'Prm301',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  },
  {
    id: 'stf-dft-budi',
    name: 'Budi',
    role: 'Drafter',
    pin: 'Bud302',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  },
  {
    id: 'stf-dft-hendra',
    name: 'Hendra',
    role: 'Drafter',
    pin: 'Hnd303',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  },
  {
    id: 'stf-dft-siti',
    name: 'Siti',
    role: 'Drafter',
    pin: 'Sit304',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  },
  {
    id: 'stf-dft-rahmat',
    name: 'Rahmat',
    role: 'Drafter',
    pin: 'Rhm305',
    isActive: true,
    createdAt: '2026-01-02 08:00:00',
    updatedAt: '2026-01-02 08:00:00'
  }
];

export function generateRandomStaffPin(existingPins: string[] = []): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  for (let attempt = 0; attempt < 30; attempt++) {
    const p =
      letters[Math.floor(Math.random() * letters.length)] +
      letters[Math.floor(Math.random() * letters.length)] +
      digits[Math.floor(Math.random() * digits.length)] +
      digits[Math.floor(Math.random() * digits.length)] +
      digits[Math.floor(Math.random() * digits.length)] +
      digits[Math.floor(Math.random() * digits.length)];
    if (!existingPins.includes(p)) return p;
  }
  return `ENG${String(Math.floor(100 + Math.random() * 899))}`;
}

export function getBaseKPITemplate(): KPIItem[] {
  return [
    {
      id: 1,
      no: '1',
      objective: 'Design Quality (Kualitas Desain)',
      kpi: 'Mengukur seberapa baik desain yang dibuat memenuhi standar kualitas yang ditentukan.',
      bobot: 0.20,
      unit: '%',
      target: '≥ 90%',
      targetVal: 90,
      ruleType: 'gte',
      measurementBasis: 'Target: ≥ 90% desain diterima tanpa revisi signifikan.\nMetode Pengukuran: Review desain, feedback dari tim produksi & kastamer.',
      ruleDesc: 'Target: ≥ 90%, bila nilai aktual ≥ 90% maka status tercapai.',
      keterangan: 'Evaluasi mingguan departemen engineering',
      months: { Jan: 92, Feb: 95, Mar: 90, Apr: 94, Mei: 96, Jun: 91, Jul: 93, Aug: 95, Sep: 92, Okt: 96, Nop: null, Des: null }
    },
    {
      id: 2,
      no: '2',
      objective: 'On-Time Design',
      kpi: 'Mengukur sejauh mana desain selesai sesuai jadwal yang ditetapkan',
      bobot: 0.15,
      unit: '%',
      target: '≥ 95%',
      targetVal: 95,
      ruleType: 'gte',
      measurementBasis: 'Target: ≥ 95% proyek desain selesai tepat waktu.\nMetode Pengukuran: Monitoring timeline proyek dan tanggal penyelesaian.',
      ruleDesc: 'Target: ≥ 95%, bila nilai aktual ≥ 95% maka status tercapai.',
      keterangan: 'Target on-time ketat',
      months: { Jan: 95, Feb: 96, Mar: 95, Apr: 98, Mei: 95, Jun: 96, Jul: 97, Aug: 95, Sep: 96, Okt: 97, Nop: null, Des: null }
    },
    {
      id: 3,
      no: '3',
      objective: 'Distribusi Drawing',
      kpi: 'Waktu yang diperlukan untuk menyelesaikan desain dari awal hingga siap untuk diproduksi atau di trial',
      bobot: 0.15,
      unit: '%',
      target: '≤ 10%',
      targetVal: 10,
      ruleType: 'lte',
      measurementBasis: 'Target: ≤ 10% keterlambatan dari jadwal yang direncanakan.\nMetode Pengukuran: Monitoring timeline rilis drawing ke shop floor.',
      ruleDesc: 'Target: ≤ 10%, bila nilai aktual ≤ 10% maka status tercapai.',
      keterangan: 'Distribusi tepat ke workshop',
      months: { Jan: 5, Feb: 4, Mar: 8, Apr: 3, Mei: 5, Jun: 6, Jul: 4, Aug: 5, Sep: 7, Okt: 3, Nop: null, Des: null }
    },
    {
      id: 4,
      no: '4',
      objective: 'Design Cost Efficiency (Efisiensi Biaya Desain)',
      kpi: 'Mengukur efisiensi biaya dalam proses desain, termasuk penggunaan sumber daya dan material.',
      bobot: 0.15,
      unit: '%',
      target: '≤ 95%',
      targetVal: 95,
      ruleType: 'lte',
      measurementBasis: 'Target: Menggunakan ≤ 95% dari anggaran desain yang ditetapkan.\nMetode Pengukuran: Laporan anggaran dan pengeluaran.',
      ruleDesc: 'Target: ≤ 95%, bila nilai aktual ≤ 95% maka status tercapai.',
      keterangan: 'Sesuai budget CAPEX/OPEX',
      months: { Jan: 88, Feb: 85, Mar: 91, Apr: 89, Mei: 84, Jun: 90, Jul: 86, Aug: 87, Sep: 89, Okt: 85, Nop: null, Des: null }
    },
    {
      id: 5,
      no: '5',
      objective: 'Design Error Rate (Tingkat Kesalahan Desain)',
      kpi: 'Mengukur jumlah kesalahan yang terjadi selama atau setelah fase desain.',
      bobot: 0.15,
      unit: '%',
      target: '≤ 2%',
      targetVal: 2,
      ruleType: 'lte',
      measurementBasis: 'Target: ≤ 2% dari total desain yang diproduksi.\nMetode Pengukuran: Laporan kesalahan dr berbagai devisi dan revisi desain.',
      ruleDesc: 'Target: ≤ 2%, bila nilai aktual ≤ 2% maka status tercapai.',
      keterangan: 'Zero major rework target',
      months: { Jan: 1.2, Feb: 0.8, Mar: 1.5, Apr: 0.9, Mei: 1.1, Jun: 1.4, Jul: 0.8, Aug: 1.0, Sep: 1.3, Okt: 0.9, Nop: null, Des: null }
    },
    {
      id: 6,
      no: '6',
      objective: '5R (Ringkas Rapi Resik Rawat Rajin)',
      kpi: 'Implementasi 5R di area kerja Departemen Engineering.',
      bobot: 0.05,
      unit: '%',
      target: '100%',
      targetVal: 100,
      ruleType: 'eq_100_percent',
      measurementBasis: 'Target: 100% implementasi 5R.\nMetode Pengukuran: Berdasarkan skor lembar audit Workshop Assessment 5R bulanan.',
      ruleDesc: 'Target: 100%, bila kurang dari 100% status menjadi perhatian.',
      keterangan: 'Audit bulanan 5R',
      months: { Jan: 100, Feb: 100, Mar: 100, Apr: 100, Mei: 100, Jun: 100, Jul: 100, Aug: 100, Sep: 100, Okt: 100, Nop: null, Des: null }
    },
    {
      id: 7,
      no: '7',
      objective: 'Health, Safety, and Environment (HSE)',
      kpi: 'Zero Accident dan kegiatan Safety Briefing rutin bulanan.',
      bobot: 0.05,
      unit: 'Angka',
      target: '0 Accident',
      targetVal: 0,
      ruleType: 'eq_zero_accident',
      measurementBasis: 'Target: 0 Accident.\nMetode Pengukuran: Jumlah insiden kecelakaan kerja (Zero Accident) & absensi safety briefing.',
      ruleDesc: 'Target: 0 accident, bila lebih dari 0 status menjadi perhatian.',
      keterangan: 'Zero accident terpelihara',
      months: { Jan: 0, Feb: 0, Mar: 0, Apr: 0, Mei: 0, Jun: 0, Jul: 0, Aug: 0, Sep: 0, Okt: 0, Nop: null, Des: null }
    },
    {
      id: 8,
      no: '8',
      objective: 'Pengembangan Karyawan (Internal)',
      kpi: 'Pengembangan kompetensi Karyawan di internal Departemen Engineering.',
      bobot: 0.05,
      unit: '%',
      target: '100%',
      targetVal: 100,
      ruleType: 'eq_100_percent',
      measurementBasis: 'Target: 100% pengembangan kompetensi.\nMetode Pengukuran: Realisasi jam pelatihan internal dan sertifikasi kompetensi staf.',
      ruleDesc: 'Target: 100%, bila kurang dari 100% status menjadi perhatian.',
      keterangan: 'Training CAD/CAM & GD&T',
      months: { Jan: 100, Feb: 100, Mar: 100, Apr: 100, Mei: 100, Jun: 100, Jul: 100, Aug: 100, Sep: 100, Okt: 100, Nop: null, Des: null }
    },
    {
      id: 9,
      no: '9',
      objective: 'Kesesuaian SOP / Prosedur',
      kpi: 'Kesesuaian pelaksanaan kerja terhadap SOP & Prosedur yang berlaku.',
      bobot: 0.05,
      unit: '%',
      target: '100%',
      targetVal: 100,
      ruleType: 'eq_100_percent',
      measurementBasis: 'Target: 100% kesesuaian SOP.\nMetode Pengukuran: Audit kepatuhan SOP internal oleh tim Quality Assurance / ISO.',
      ruleDesc: 'Target: 100%, bila kurang dari 100% status menjadi perhatian.',
      keterangan: 'Audit ISO 9001 compliance',
      months: { Jan: 100, Feb: 100, Mar: 100, Apr: 100, Mei: 100, Jun: 100, Jul: 100, Aug: 100, Sep: 100, Okt: 100, Nop: null, Des: null }
    }
  ];
}

export const INITIAL_PROJECTS: EngineeringProject[] = [
  {
    No: 1,
    Bulan: 'Januari',
    SPK: 'SPK-2026-001',
    'Nomor PO': 'PO/2026/001',
    Customer: 'PT. Astra International',
    Status: 'Selesai',
    'Delivery Time': '2026-01-31',
    'Nama Project': 'Chassis Welding Jig Line 1',
    PIC: 'Pram',
    'Qty Drawing': 4,
    'Permintaan Drawing/Design': '2026-01-05',
    'Target Design': '2026-01-15',
    'Tanggal Penyelesaian': '2026-01-14',
    'Aktual Engineering': '2026-01-14',
    'File CAD Drive': 'https://drive.google.com/file/d/demo-cad-001/view',
    'Konsep 3D/2D': '2026-01-06',
    APPROVAL: '2026-01-08',
    '3D': '2026-01-10',
    '2D': '2026-01-12',
    'LIST STANDARD PART': '2026-01-13',
    'list material': '2026-01-13',
    IRD: '2026-01-14',
    Squence: '2026-01-14',
    animation: '',
    dokumentasi: '2026-01-14',
    'layout pengiriman': '2026-01-14',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-01-04',
    keterangan: 'Selesai tepat waktu tanpa revisi mayor'
  },
  {
    No: 2,
    Bulan: 'Januari',
    SPK: 'SPK-2026-002',
    'Nomor PO': 'PO/2026/002',
    Customer: 'PT. Toyota Motor Mfg Indonesia',
    Status: 'Selesai',
    'Delivery Time': '2026-01-31',
    'Nama Project': 'Engine Block Assembly Conveyor',
    PIC: 'Fadil',
    'Qty Drawing': 6,
    'Permintaan Drawing/Design': '2026-01-06',
    'Target Design': '2026-01-18',
    'Tanggal Penyelesaian': '2026-01-17',
    'Aktual Engineering': '2026-01-17',
    'File CAD Drive': 'https://drive.google.com/file/d/demo-cad-002/view',
    'Konsep 3D/2D': '2026-01-08',
    APPROVAL: '2026-01-10',
    '3D': '2026-01-12',
    '2D': '2026-01-15',
    'LIST STANDARD PART': '2026-01-16',
    'list material': '2026-01-16',
    IRD: '2026-01-17',
    Squence: '2026-01-17',
    animation: '2026-01-17',
    dokumentasi: '2026-01-17',
    'layout pengiriman': '2026-01-17',
    'drawing box pengiriman': '2026-01-17',
    simulation: '2026-01-16',
    penawaran: '2026-01-04',
    keterangan: 'High priority project automotive line'
  },
  {
    No: 3,
    Bulan: 'Februari',
    SPK: 'SPK-2026-003',
    'Nomor PO': 'PO/2026/003',
    Customer: 'PT. Astra Honda Motor',
    Status: 'Selesai',
    'Delivery Time': '2026-02-28',
    'Nama Project': 'Frame Welding Fixture Robot',
    PIC: 'Budi',
    'Qty Drawing': 3,
    'Permintaan Drawing/Design': '2026-02-02',
    'Target Design': '2026-02-12',
    'Tanggal Penyelesaian': '2026-02-11',
    'Aktual Engineering': '2026-02-11',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-02-04',
    APPROVAL: '2026-02-06',
    '3D': '2026-02-08',
    '2D': '2026-02-10',
    'LIST STANDARD PART': '2026-02-11',
    'list material': '2026-02-11',
    IRD: '2026-02-11',
    Squence: '2026-02-11',
    animation: '',
    dokumentasi: '2026-02-11',
    'layout pengiriman': '2026-02-11',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-02-01',
    keterangan: 'Disetujui QA & Tim Robotik'
  },
  {
    No: 4,
    Bulan: 'Februari',
    SPK: 'SPK-2026-004',
    'Nomor PO': 'PO/2026/004',
    Customer: 'PT. Unilever Indonesia Tbk',
    Status: 'In Progress',
    'Delivery Time': '2026-02-28',
    'Nama Project': 'Packaging Line Conveyor System',
    PIC: 'Siti',
    'Qty Drawing': 5,
    'Permintaan Drawing/Design': '2026-02-05',
    'Target Design': '2026-02-20',
    'Tanggal Penyelesaian': '',
    'Aktual Engineering': '',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-02-08',
    APPROVAL: '2026-02-12',
    '3D': '2026-02-15',
    '2D': '',
    'LIST STANDARD PART': '',
    'list material': '',
    IRD: '',
    Squence: '',
    animation: '',
    dokumentasi: '',
    'layout pengiriman': '',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-02-03',
    keterangan: 'Proses detailing 2D dan BOM parts'
  },
  {
    No: 5,
    Bulan: 'Maret',
    SPK: 'SPK-2026-005',
    'Nomor PO': 'PO/2026/005',
    Customer: 'PT. Indofood Sukses Makmur Tbk',
    Status: 'Selesai',
    'Delivery Time': '2026-03-31',
    'Nama Project': 'Noodle Processing Hopper Tank',
    PIC: 'Rahmat',
    'Qty Drawing': 2,
    'Permintaan Drawing/Design': '2026-03-02',
    'Target Design': '2026-03-10',
    'Tanggal Penyelesaian': '2026-03-09',
    'Aktual Engineering': '2026-03-09',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-03-03',
    APPROVAL: '2026-03-05',
    '3D': '2026-03-07',
    '2D': '2026-03-09',
    'LIST STANDARD PART': '2026-03-09',
    'list material': '2026-03-09',
    IRD: '2026-03-09',
    Squence: '2026-03-09',
    animation: '',
    dokumentasi: '2026-03-09',
    'layout pengiriman': '2026-03-09',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-03-01',
    keterangan: 'Material Stainless Steel 304 Food Grade'
  },
  {
    No: 6,
    Bulan: 'Maret',
    SPK: 'SPK-2026-006',
    'Nomor PO': 'PO/2026/006',
    Customer: 'PT. Pertamina (Persero)',
    Status: 'In Progress',
    'Delivery Time': '2026-03-31',
    'Nama Project': 'Pipeline Support Structure Module',
    PIC: 'Joko',
    'Qty Drawing': 4,
    'Permintaan Drawing/Design': '2026-03-04',
    'Target Design': '2026-03-22',
    'Tanggal Penyelesaian': '',
    'Aktual Engineering': '',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-03-08',
    APPROVAL: '2026-03-14',
    '3D': '2026-03-18',
    '2D': '',
    'LIST STANDARD PART': '',
    'list material': '',
    IRD: '',
    Squence: '',
    animation: '',
    dokumentasi: '',
    'layout pengiriman': '',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-03-02',
    keterangan: 'Standar ASME B31.3 Piping Structural'
  },
  {
    No: 7,
    Bulan: 'April',
    SPK: 'SPK-2026-007',
    'Nomor PO': 'PO/2026/007',
    Customer: 'PT. Krakatau Steel (Persero) Tbk',
    Status: 'Selesai',
    'Delivery Time': '2026-04-30',
    'Nama Project': 'Roller Table Heavy Duty Mill',
    PIC: 'Agus',
    'Qty Drawing': 8,
    'Permintaan Drawing/Design': '2026-04-01',
    'Target Design': '2026-04-18',
    'Tanggal Penyelesaian': '2026-04-16',
    'Aktual Engineering': '2026-04-16',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-04-04',
    APPROVAL: '2026-04-08',
    '3D': '2026-04-12',
    '2D': '2026-04-15',
    'LIST STANDARD PART': '2026-04-16',
    'list material': '2026-04-16',
    IRD: '2026-04-16',
    Squence: '2026-04-16',
    animation: '2026-04-16',
    dokumentasi: '2026-04-16',
    'layout pengiriman': '2026-04-16',
    'drawing box pengiriman': '2026-04-16',
    simulation: '2026-04-14',
    penawaran: '2026-03-28',
    keterangan: 'Selesai uji beban 50 Ton'
  },
  {
    No: 8,
    Bulan: 'April',
    SPK: 'SPK-2026-008',
    'Nomor PO': 'PO/2026/008',
    Customer: 'PT. Pupuk Indonesia',
    Status: 'Selesai',
    'Delivery Time': '2026-04-30',
    'Nama Project': 'Ammonia Reactor Cyclone Separator',
    PIC: 'Hendra',
    'Qty Drawing': 3,
    'Permintaan Drawing/Design': '2026-04-03',
    'Target Design': '2026-04-20',
    'Tanggal Penyelesaian': '2026-04-19',
    'Aktual Engineering': '2026-04-19',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-04-06',
    APPROVAL: '2026-04-10',
    '3D': '2026-04-15',
    '2D': '2026-04-18',
    'LIST STANDARD PART': '2026-04-19',
    'list material': '2026-04-19',
    IRD: '2026-04-19',
    Squence: '2026-04-19',
    animation: '',
    dokumentasi: '2026-04-19',
    'layout pengiriman': '2026-04-19',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-04-01',
    keterangan: 'Inspeksi pihak ketiga lolos 100%'
  },
  {
    No: 9,
    Bulan: 'Mei',
    SPK: 'SPK-2026-009',
    'Nomor PO': 'PO/2026/009',
    Customer: 'PT. Semen Indonesia',
    Status: 'In Progress',
    'Delivery Time': '2026-05-31',
    'Nama Project': 'Rotary Kiln Feeding Chute',
    PIC: 'Dedi',
    'Qty Drawing': 3,
    'Permintaan Drawing/Design': '2026-05-04',
    'Target Design': '2026-05-22',
    'Tanggal Penyelesaian': '',
    'Aktual Engineering': '',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-05-08',
    APPROVAL: '2026-05-12',
    '3D': '2026-05-18',
    '2D': '',
    'LIST STANDARD PART': '',
    'list material': '',
    IRD: '',
    Squence: '',
    animation: '',
    dokumentasi: '',
    'layout pengiriman': '',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-05-02',
    keterangan: 'Liner Hardox tahan abrasi tinggi'
  },
  {
    No: 10,
    Bulan: 'Mei',
    SPK: 'SPK-2026-010',
    'Nomor PO': 'PO/2026/010',
    Customer: 'PT. Pindad (Persero)',
    Status: 'Selesai',
    'Delivery Time': '2026-05-31',
    'Nama Project': 'Armored Vehicle Chassis Fixture',
    PIC: 'Rian',
    'Qty Drawing': 7,
    'Permintaan Drawing/Design': '2026-05-02',
    'Target Design': '2026-05-19',
    'Tanggal Penyelesaian': '2026-05-18',
    'Aktual Engineering': '2026-05-18',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-05-05',
    APPROVAL: '2026-05-09',
    '3D': '2026-05-14',
    '2D': '2026-05-17',
    'LIST STANDARD PART': '2026-05-18',
    'list material': '2026-05-18',
    IRD: '2026-05-18',
    Squence: '2026-05-18',
    animation: '2026-05-18',
    dokumentasi: '2026-05-18',
    'layout pengiriman': '2026-05-18',
    'drawing box pengiriman': '2026-05-18',
    simulation: '2026-05-16',
    penawaran: '2026-04-28',
    keterangan: 'Military grade specification'
  },
  {
    No: 11,
    Bulan: 'Oktober',
    SPK: 'SPK-2026-019',
    'Nomor PO': 'PO/2026/019',
    Customer: 'PT. Hitachi Construction Machinery',
    Status: 'Selesai',
    'Delivery Time': '2026-10-31',
    'Nama Project': 'Wheel Loader Frame Positioner',
    PIC: 'Heri',
    'Qty Drawing': 5,
    'Permintaan Drawing/Design': '2026-10-01',
    'Target Design': '2026-10-18',
    'Tanggal Penyelesaian': '2026-10-17',
    'Aktual Engineering': '2026-10-17',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-10-04',
    APPROVAL: '2026-10-08',
    '3D': '2026-10-12',
    '2D': '2026-10-16',
    'LIST STANDARD PART': '2026-10-17',
    'list material': '2026-10-17',
    IRD: '2026-10-17',
    Squence: '2026-10-17',
    animation: '2026-10-17',
    dokumentasi: '2026-10-17',
    'layout pengiriman': '2026-10-17',
    'drawing box pengiriman': '2026-10-17',
    simulation: '2026-10-15',
    penawaran: '2026-09-28',
    keterangan: 'Dual axis motorized rotation'
  },
  {
    No: 12,
    Bulan: 'Oktober',
    SPK: 'SPK-2026-020',
    'Nomor PO': 'PO/2026/020',
    Customer: 'PT. Kobexindo Tractors',
    Status: 'Selesai',
    'Delivery Time': '2026-10-31',
    'Nama Project': 'Forklift Mast Assembly Jig',
    PIC: 'Iwan',
    'Qty Drawing': 3,
    'Permintaan Drawing/Design': '2026-10-05',
    'Target Design': '2026-10-22',
    'Tanggal Penyelesaian': '2026-10-21',
    'Aktual Engineering': '2026-10-21',
    'File CAD Drive': '',
    'Konsep 3D/2D': '2026-10-08',
    APPROVAL: '2026-10-12',
    '3D': '2026-10-17',
    '2D': '2026-10-20',
    'LIST STANDARD PART': '2026-10-21',
    'list material': '2026-10-21',
    IRD: '2026-10-21',
    Squence: '2026-10-21',
    animation: '',
    dokumentasi: '2026-10-21',
    'layout pengiriman': '2026-10-21',
    'drawing box pengiriman': '',
    simulation: '',
    penawaran: '2026-10-02',
    keterangan: 'Pneumatic clamping system'
  }
];

export const INITIAL_REVIEW_COST: ReviewCostItem[] = [
  {
    month: 'Oktober',
    customer: 'PT. Hitachi Construction Machinery',
    projectName: 'Wheel Loader Frame Positioner',
    anggaran: 25000000,
    pengeluaran: [
      { id: 'exp-1', desc: 'Lisensi CAD & FEA Cloud Compute', amount: 4500000 },
      { id: 'exp-2', desc: 'Mockup 3D Print Prototype', amount: 3200000 },
      { id: 'exp-3', desc: 'Material Sample S45C & Shaft Test', amount: 13500000 }
    ]
  },
  {
    month: 'Oktober',
    customer: 'PT. Kobexindo Tractors',
    projectName: 'Forklift Mast Assembly Jig',
    anggaran: 18000000,
    pengeluaran: [
      { id: 'exp-4', desc: 'Komponen Pneumatic Festo Sample', amount: 5800000 },
      { id: 'exp-5', desc: 'Plotting Drawing A0 & Dokumentasi', amount: 850000 },
      { id: 'exp-6', desc: 'Beban Lembur Drafter Detailing', amount: 8200000 }
    ]
  }
];

export const INITIAL_REVIEW_ERROR: ReviewErrorItem[] = [
  {
    month: 'Oktober',
    customer: 'PT. Hitachi Construction Machinery',
    projectName: 'Wheel Loader Frame Positioner',
    errors: [
      { id: 'err-1', partName: 'Pin Pivot Bushing 45mm', feedback: 'Toleransi H7/g6 kurang presisi pada chamfer 1x45' }
    ]
  },
  {
    month: 'Oktober',
    customer: 'PT. Kobexindo Tractors',
    projectName: 'Forklift Mast Assembly Jig',
    errors: []
  }
];

export const INITIAL_FEEDBACK: DesignFeedbackItem[] = [
  {
    month: 'Oktober',
    customer: 'PT. Hitachi Construction Machinery',
    projectName: 'Wheel Loader Frame Positioner',
    fbProduksi: 'Desain sangat rapi, mudah difabrikasi di workshop',
    fbKastamer: 'Puas dengan konsep dual axis',
    isNoRevision: true
  },
  {
    month: 'Oktober',
    customer: 'PT. Kobexindo Tractors',
    projectName: 'Forklift Mast Assembly Jig',
    fbProduksi: 'Clamping pneumatic presisi',
    fbKastamer: 'Approved tanpa catatan revisi',
    isNoRevision: true
  }
];

export const INITIAL_STANDART_PART_HANDOVERS: SerahTerimaStandartPartItem[] = [
  {
    id: 'stp-1',
    no: 1,
    month: 'Oktober',
    prepareStaff: ['Fadil', 'Hendra'],
    projectName: 'Wheel Loader Frame Positioner',
    partNames: [],
    customer: 'PT. Hitachi Construction Machinery',
    distributionDate: '',
    distributionTime: '09:30 WIB',
    division: 'Assembly Jig',
    signature: 'Fadil (Diterima)',
    spk: 'SPK-2026-001',
    notes: 'Kebutuhan standar part tahap perakitan base plate'
  },
  {
    id: 'stp-2',
    no: 2,
    month: 'Oktober',
    prepareStaff: ['Rian'],
    projectName: 'Forklift Mast Assembly Jig',
    partNames: [],
    customer: 'PT. Kobexindo Tractors',
    distributionDate: '',
    distributionTime: '13:45 WIB',
    division: 'Machining & Tooling',
    signature: 'Rian (Drafter)',
    spk: 'SPK-2026-002',
    notes: 'Komponen pneumatic clamping system'
  },
  {
    id: 'stp-3',
    no: 3,
    month: 'Oktober',
    prepareStaff: ['Andry', 'Budi'],
    projectName: 'Robot Gripper Arm Fixture',
    partNames: [],
    customer: 'PT. Astra Honda Motor',
    distributionDate: '',
    distributionTime: '10:15 WIB',
    division: 'QC & Testing',
    signature: 'Andry (Diterima)',
    spk: 'SPK-2026-003',
    notes: 'Kelengkapan sensor interlock & bearing gripper'
  }
];
