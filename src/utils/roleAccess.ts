import {
  RoleAccessConfig,
  RolePermissionKey,
  RoleViewPermissions,
  UserRole
} from '../types/engineering';

export interface RolePermissionDefinition {
  key: RolePermissionKey;
  label: string;
  description: string;
  group: 'Menu Utama' | 'Panel & Data Sensitif';
}

export const ROLE_PERMISSION_DEFINITIONS: RolePermissionDefinition[] = [
  {
    key: 'monitoringSpk',
    label: 'Monitoring Drawing SPK',
    description: 'Tabel & kartu daftar proyek engineering beserta progres checklist',
    group: 'Menu Utama'
  },
  {
    key: 'standartPart',
    label: 'Serah Terima Standart Part',
    description: 'Sub-tab BAST Standart Part & lampiran part (FM-ENG/01-004)',
    group: 'Menu Utama'
  },
  {
    key: 'delayAnalysis',
    label: 'Analisa Keterlambatan (Fishbone)',
    description: 'Tab Fishbone 6M + Environment, Pareto 80/20, Kesimpulan & analisa RCA per SPK',
    group: 'Menu Utama'
  },
  {
    key: 'dfmaGuide',
    label: 'DFMA & Guide Desain',
    description: 'Tab panduan rekayasa DFM/DFA & scorecard kesiapan desain proyek (Viewer tidak dapat melihat)',
    group: 'Menu Utama'
  },
  {
    key: 'barcodes',
    label: 'Barcode Kastamer & SPK',
    description: 'Halaman QR/Barcode kastamer, scan kamera & lacak progres SPK',
    group: 'Menu Utama'
  },
  {
    key: 'kpiDashboard',
    label: 'Dashboard KPI CDR',
    description: 'Halaman Dashboard KPI Departemen Engineering & Matriks KPI',
    group: 'Menu Utama'
  },
  {
    key: 'monitoringCharts',
    label: 'Grafik Analitik Monitoring',
    description: '3 grafik vertikal performa proyek, beban engineer & kuartal',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'aiInsights',
    label: 'AI Insight & Rekomendasi',
    description: 'Panel AI Insight manajerial pada Monitoring & Dashboard KPI',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'reviewCost',
    label: 'Data Anggaran & Cost Review',
    description: 'Tab & rincian anggaran vs realisasi biaya engineering (Rp)',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'pendingNotes',
    label: 'Catatan Pending / Tindak Lanjut',
    description: 'Badge & daftar catatan item pending pada tiap proyek SPK',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'cadDriveLink',
    label: 'Link File CAD / PDF & 3D Viewer',
    description: 'Tautan file Google Drive CAD/PDF & tombol 3D .STEP Viewer',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'exportData',
    label: 'Ekspor PDF & Excel',
    description: 'Tombol cetak laporan PDF dan unduh data Excel di berbagai menu',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'auditLog',
    label: 'Audit Log Aktivitas',
    description: 'Tombol & riwayat jejak audit input perubahan data oleh staff',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'teamChat',
    label: 'Chat Tim Online',
    description: 'Akses tombol & panel obrolan real-time antar pengguna aktif',
    group: 'Panel & Data Sensitif'
  },
  {
    key: 'staffActivityMonitor',
    label: 'Monitor Aktivitas & Beban Kerja Staff',
    description: 'Panel terpadu aktivitas staff, SPK aktif, delegasi 4M+1E, fokus harian & jejak audit (khusus Manager & Supervisor yang dicentang)',
    group: 'Panel & Data Sensitif'
  }
];

export const CONFIGURABLE_ROLES: UserRole[] = [
  'Tamu',
  'Viewer',
  'Drafter',
  'Designer',
  'Lead',
  'Supervisor'
];

export const ALL_ROLES_ORDER: UserRole[] = [
  'Manager',
  'Supervisor',
  'Lead',
  'Designer',
  'Drafter',
  'Viewer',
  'Tamu'
];

export const ALL_PERMISSIONS_ENABLED: RoleViewPermissions = {
  monitoringSpk: true,
  standartPart: true,
  delayAnalysis: true,
  dfmaGuide: true,
  barcodes: true,
  kpiDashboard: true,
  monitoringCharts: true,
  aiInsights: true,
  reviewCost: true,
  pendingNotes: true,
  cadDriveLink: true,
  exportData: true,
  auditLog: true,
  teamChat: true,
  staffActivityMonitor: true
};

export const DEFAULT_ROLE_ACCESS_CONFIG: RoleAccessConfig = {
  Manager: { ...ALL_PERMISSIONS_ENABLED },
  Supervisor: {
    ...ALL_PERMISSIONS_ENABLED,
    staffActivityMonitor: false
  },
  Lead: {
    monitoringSpk: true,
    standartPart: true,
    delayAnalysis: true,
    dfmaGuide: true,
    barcodes: true,
    kpiDashboard: true,
    monitoringCharts: true,
    aiInsights: false,
    reviewCost: false,
    pendingNotes: true,
    cadDriveLink: true,
    exportData: true,
    auditLog: true,
    teamChat: true,
    staffActivityMonitor: false
  },
  Designer: {
    monitoringSpk: true,
    standartPart: true,
    delayAnalysis: true,
    dfmaGuide: true,
    barcodes: true,
    kpiDashboard: true,
    monitoringCharts: true,
    aiInsights: false,
    reviewCost: false,
    pendingNotes: true,
    cadDriveLink: true,
    exportData: true,
    auditLog: true,
    teamChat: true,
    staffActivityMonitor: false
  },
  Drafter: {
    monitoringSpk: true,
    standartPart: true,
    delayAnalysis: true,
    dfmaGuide: true,
    barcodes: true,
    kpiDashboard: true,
    monitoringCharts: true,
    aiInsights: false,
    reviewCost: false,
    pendingNotes: true,
    cadDriveLink: true,
    exportData: true,
    auditLog: true,
    teamChat: true,
    staffActivityMonitor: false
  },
  Viewer: {
    monitoringSpk: true,
    standartPart: true,
    delayAnalysis: false,
    dfmaGuide: false,
    barcodes: true,
    kpiDashboard: true,
    monitoringCharts: true,
    aiInsights: false,
    reviewCost: false,
    pendingNotes: true,
    cadDriveLink: true,
    exportData: true,
    auditLog: false,
    teamChat: true,
    staffActivityMonitor: false
  },
  Tamu: {
    monitoringSpk: true,
    standartPart: false,
    delayAnalysis: false,
    dfmaGuide: false,
    barcodes: true,
    kpiDashboard: false,
    monitoringCharts: true,
    aiInsights: false,
    reviewCost: false,
    pendingNotes: false,
    cadDriveLink: false,
    exportData: false,
    auditLog: false,
    teamChat: true,
    staffActivityMonitor: false
  }
};

export function isReadOnlyRole(role: UserRole): boolean {
  return role === 'Viewer' || role === 'Tamu';
}

export function isGuestRole(role: UserRole): boolean {
  return role === 'Viewer' || role === 'Tamu';
}

export function normalizeRoleAccessConfig(raw?: unknown): RoleAccessConfig {
  const result: RoleAccessConfig = {
    Manager: { ...ALL_PERMISSIONS_ENABLED },
    Supervisor: { ...DEFAULT_ROLE_ACCESS_CONFIG.Supervisor },
    Lead: { ...DEFAULT_ROLE_ACCESS_CONFIG.Lead },
    Designer: { ...DEFAULT_ROLE_ACCESS_CONFIG.Designer },
    Drafter: { ...DEFAULT_ROLE_ACCESS_CONFIG.Drafter },
    Viewer: { ...DEFAULT_ROLE_ACCESS_CONFIG.Viewer },
    Tamu: { ...DEFAULT_ROLE_ACCESS_CONFIG.Tamu }
  };

  if (!raw || typeof raw !== 'object') {
    return result;
  }

  const input = raw as Partial<Record<UserRole, Partial<RoleViewPermissions>>>;
  CONFIGURABLE_ROLES.forEach((role) => {
    const roleRaw = input[role];
    if (!roleRaw || typeof roleRaw !== 'object') return;
    const base = result[role];
    const nextRolePerms = { ...base };
    (Object.keys(ALL_PERMISSIONS_ENABLED) as RolePermissionKey[]).forEach((key) => {
      if (typeof roleRaw[key] === 'boolean') {
        nextRolePerms[key] = roleRaw[key] as boolean;
      }
    });
    // Guarantee at least one top-level page remains accessible so a user is never stranded on a blank screen
    if (
      !nextRolePerms.monitoringSpk &&
      !nextRolePerms.standartPart &&
      !nextRolePerms.delayAnalysis &&
      !nextRolePerms.barcodes &&
      !nextRolePerms.kpiDashboard
    ) {
      nextRolePerms.monitoringSpk = true;
    }
    // Monitor Aktivitas & Beban Kerja Staff hanya boleh diaktifkan untuk Supervisor (atas persetujuan Manager)
    if (role !== 'Supervisor') {
      nextRolePerms.staffActivityMonitor = false;
    }
    // DFMA & Guide Desain tidak boleh dilihat oleh Viewer maupun Tamu
    if (isGuestRole(role)) {
      nextRolePerms.dfmaGuide = false;
    }
    result[role] = nextRolePerms;
  });

  // Manager is always unrestricted
  result.Manager = { ...ALL_PERMISSIONS_ENABLED };
  return result;
}

export function getEffectiveRolePermissions(
  role: UserRole,
  config?: RoleAccessConfig | null
): RoleViewPermissions {
  if (role === 'Manager') {
    return ALL_PERMISSIONS_ENABLED;
  }
  const normalized = config || DEFAULT_ROLE_ACCESS_CONFIG;
  return normalized[role] || DEFAULT_ROLE_ACCESS_CONFIG[role] || DEFAULT_ROLE_ACCESS_CONFIG.Tamu;
}
