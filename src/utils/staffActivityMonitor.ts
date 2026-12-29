import {
  ActiveSessionPresence,
  AuditLog,
  ChecklistKey,
  EngineeringProject,
  ExecutiveCalibration,
  FourM1EDelegationTask,
  SerahTerimaStandartPartItem,
  StaffAccount,
  StaffDailyFocusCollaborator,
  StaffDailyFocusNote,
  StaffDailyFocusStatus,
  StaffDailyFocusWorkspace,
  UserRole,
} from '../types/engineering';
import { getProjectChecklistProgress } from '../data/initialData';
import { calculateProjectMilestoneOverdue } from './milestoneOverdue';

export function getTodayIsoDate(refDate: Date = new Date()): string {
  const year = refDate.getFullYear();
  const month = String(refDate.getMonth() + 1).padStart(2, '0');
  const day = String(refDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function normalizeStaffDailyFocusStatus(raw?: unknown): StaffDailyFocusStatus {
  if (raw === 'kendala' || raw === 'selesai') return raw;
  return 'fokus';
}

export function normalizeStaffDailyFocusNote(raw: Partial<StaffDailyFocusNote>): StaffDailyFocusNote {
  const nowIso = new Date().toISOString();
  const today = getTodayIsoDate();
  const roleCandidate = String(raw.staffRole || 'Designer') as UserRole;
  const validRoles: UserRole[] = [
    'Manager',
    'Supervisor',
    'Lead',
    'Designer',
    'Drafter',
    'Viewer',
    'Tamu',
  ];
  const staffRole: UserRole = validRoles.includes(roleCandidate) ? roleCandidate : 'Designer';
  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ? raw.date
    : today;

  const primaryName = String(raw.staffName || '').trim() || 'Staff';
  const primaryId = String(raw.staffId || '');
  const collabSeen = new Set<string>([primaryName.toLowerCase()]);
  const collaborators: StaffDailyFocusCollaborator[] = [];
  if (Array.isArray(raw.collaborators)) {
    raw.collaborators.forEach((c) => {
      if (!c || typeof c !== 'object') return;
      const cName = String((c as StaffDailyFocusCollaborator).staffName || '').trim();
      if (!cName) return;
      const key = cName.toLowerCase();
      if (collabSeen.has(key)) return;
      collabSeen.add(key);
      const cRoleRaw = String((c as StaffDailyFocusCollaborator).staffRole || '') as UserRole;
      collaborators.push({
        ...(c.staffId ? { staffId: String(c.staffId) } : {}),
        staffName: cName,
        ...(validRoles.includes(cRoleRaw) ? { staffRole: cRoleRaw } : {}),
      });
    });
  }

  return {
    id: String(raw.id || `${primaryId || primaryName || 'staff'}_${date}`),
    staffId: primaryId,
    staffName: primaryName,
    staffRole,
    ...(collaborators.length > 0 ? { collaborators } : {}),
    date,
    relatedSpk: raw.relatedSpk ? String(raw.relatedSpk).trim() : '',
    focusTitle: String(raw.focusTitle || '').trim(),
    targetToday: raw.targetToday ? String(raw.targetToday).trim() : '',
    blockerNote: raw.blockerNote ? String(raw.blockerNote).trim() : '',
    status: normalizeStaffDailyFocusStatus(raw.status),
    supervisorReply: raw.supervisorReply ? String(raw.supervisorReply).trim() : '',
    supervisorReplyBy: raw.supervisorReplyBy ? String(raw.supervisorReplyBy).trim() : '',
    supervisorReplyAt: raw.supervisorReplyAt ? String(raw.supervisorReplyAt) : '',
    blockerResolved: Boolean(raw.blockerResolved),
    blockerResolvedBy: raw.blockerResolvedBy ? String(raw.blockerResolvedBy).trim() : '',
    blockerResolvedAt: raw.blockerResolvedAt ? String(raw.blockerResolvedAt) : '',
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
  };
}

export function normalizeStaffDailyFocusWorkspace(raw?: unknown): StaffDailyFocusWorkspace {
  if (!raw || typeof raw !== 'object') {
    return {
      notes: [],
      updatedAt: '',
    };
  }
  const obj = raw as Partial<StaffDailyFocusWorkspace>;
  const rawNotes = Array.isArray(obj.notes) ? obj.notes : [];
  const byId = new Map<string, StaffDailyFocusNote>();

  rawNotes.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const normalized = normalizeStaffDailyFocusNote(item as Partial<StaffDailyFocusNote>);
    if (!normalized.focusTitle && !normalized.blockerNote) return;
    // Deduplicate by note ID so staff can log multiple jobs on the same date
    const existing = byId.get(normalized.id);
    if (!existing || normalized.updatedAt >= existing.updatedAt) {
      byId.set(normalized.id, normalized);
    }
  });

  const sorted = Array.from(byId.values()).sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return {
    notes: sorted.slice(0, 1500),
    updatedBy: obj.updatedBy ? String(obj.updatedBy) : undefined,
    updatedAt: obj.updatedAt ? String(obj.updatedAt) : undefined,
  };
}

export type StaffActivityStatusFlag =
  | 'Overload'
  | 'Kendala'
  | 'Tinggi'
  | 'Optimal'
  | 'Belum Update';

export interface StaffSpkItemMetric {
  project: EngineeringProject;
  progressPct: number;
  completedChecklist: number;
  totalChecklist: number;
  isOverdue: boolean;
  isDueSoon: boolean;
  daysDiff: number | null;
}

export interface StaffActivitySummary {
  staff: StaffAccount;
  isOnline: boolean;
  isEditing: boolean;
  activePresence: ActiveSessionPresence | null;
  activeProjects: StaffSpkItemMetric[];
  allAssignedProjects: EngineeringProject[];
  activeProjectCount: number;
  inProgressCount: number;
  revisiCount: number;
  completedProjectCount: number;
  overdueProjectCount: number;
  dueSoonProjectCount: number;
  activeQtyDrawing: number;
  avgChecklistProgressPct: number;
  delegations: FourM1EDelegationTask[];
  openDelegationCount: number;
  pendingVerifyDelegationCount: number;
  revisionDelegationCount: number;
  overdueDelegationCount: number;
  standartPartItems: SerahTerimaStandartPartItem[];
  standartPartCount: number;
  auditLogs: AuditLog[];
  auditTodayCount: number;
  audit7dCount: number;
  latestAudit: AuditLog | null;
  todayFocus: StaffDailyFocusNote | null;
  recentFocusHistory: StaffDailyFocusNote[];
  statusFlag: StaffActivityStatusFlag;
  activityScore: number;
}

function normalizeName(value?: string): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function matchesStaffName(candidate: string | undefined, staff: StaffAccount): boolean {
  const normCandidate = normalizeName(candidate);
  const normStaff = normalizeName(staff.name);
  if (!normCandidate || !normStaff) return false;
  if (normCandidate === normStaff) return true;
  // AuditLog user string often looks like "Budi (Designer)"
  if (normCandidate.startsWith(`${normStaff} (`)) return true;
  // Comma / slash separated PIC fields
  const parts = normCandidate.split(/[,/&+]+/).map((p) => p.trim());
  return parts.includes(normStaff);
}

function isSameLocalDate(isoOrDate: string | undefined, targetIsoDate: string): boolean {
  if (!isoOrDate) return false;
  if (isoOrDate.startsWith(targetIsoDate)) return true;
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return false;
  return getTodayIsoDate(parsed) === targetIsoDate;
}

export function computeStaffActivitySummaries(params: {
  staffAccounts: StaffAccount[];
  projects: EngineeringProject[];
  delegationTasks: FourM1EDelegationTask[];
  standartPartItems: SerahTerimaStandartPartItem[];
  auditLogs: AuditLog[];
  onlineSessions: ActiveSessionPresence[];
  dailyFocusNotes: StaffDailyFocusNote[];
  availableChecklistKeys: ChecklistKey[];
  calibration?: Partial<ExecutiveCalibration>;
  referenceDate?: Date;
}): StaffActivitySummary[] {
  const refDate = params.referenceDate || new Date();
  const maxSpkOverload = Math.max(2, Number(params.calibration?.maxActiveSpkPerPic) || 5);
  const maxQtyOverload = Math.max(20, Number(params.calibration?.maxActiveQtyPerPic) || 120);
  const highSpkThreshold = Math.max(2, Math.ceil(maxSpkOverload * 0.6));
  const highQtyThreshold = Math.max(10, Math.ceil(maxQtyOverload * 0.5));
  const todayIso = getTodayIsoDate(refDate);
  const sevenDaysAgoMs = refDate.getTime() - 7 * 24 * 60 * 60 * 1000;
  const roleOrder: Record<UserRole, number> = {
    Manager: 0,
    Supervisor: 1,
    Lead: 2,
    Designer: 3,
    Drafter: 4,
    Viewer: 5,
    Tamu: 6,
  };

  // Show active staff accounts first; include any active staff registered
  const activeAccounts = params.staffAccounts.filter((s) => s.isActive);

  return activeAccounts
    .map((staff) => {
      // 1. Presence
      const matchingSessions = params.onlineSessions.filter(
        (sess) =>
          (staff.id && sess.staffId === staff.id) ||
          normalizeName(sess.staffName) === normalizeName(staff.name)
      );
      const editingSession = matchingSessions.find((s) => s.status === 'editing') || null;
      const activePresence = editingSession || matchingSessions[0] || null;
      const isOnline = matchingSessions.length > 0;
      const isEditing = Boolean(editingSession);

      // 2. Projects / SPKs
      const allAssignedProjects = params.projects.filter(
        (p) => p.Status !== 'Batal' && matchesStaffName(p.PIC, staff)
      );
      let inProgressCount = 0;
      let revisiCount = 0;
      let completedProjectCount = 0;
      let overdueProjectCount = 0;
      let dueSoonProjectCount = 0;
      let activeQtyDrawing = 0;
      const activeProjects: StaffSpkItemMetric[] = [];

      allAssignedProjects.forEach((proj) => {
        if (proj.Status === 'Selesai') {
          completedProjectCount += 1;
          return;
        }
        if (proj.Status === 'Revisi') revisiCount += 1;
        else inProgressCount += 1;
        activeQtyDrawing += Number(proj['Qty Drawing'] || 0);

        const prog = getProjectChecklistProgress(proj, params.availableChecklistKeys);
        const milestone = calculateProjectMilestoneOverdue(proj['Target Design'], proj.Status, refDate);
        if (milestone.isOverdue) overdueProjectCount += 1;
        else if (milestone.isDueSoon) dueSoonProjectCount += 1;

        activeProjects.push({
          project: proj,
          progressPct: prog.percent,
          completedChecklist: prog.completedCount,
          totalChecklist: prog.totalRequired,
          isOverdue: milestone.isOverdue,
          isDueSoon: milestone.isDueSoon,
          daysDiff: milestone.diffDays,
        });
      });

      activeProjects.sort((a, b) => {
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        if (a.isDueSoon !== b.isDueSoon) return a.isDueSoon ? -1 : 1;
        return a.progressPct - b.progressPct;
      });

      const avgChecklistProgressPct =
        activeProjects.length > 0
          ? Math.round(
              activeProjects.reduce((acc, item) => acc + item.progressPct, 0) / activeProjects.length
            )
          : 0;

      // 3. Delegations 4M+1E
      const delegations = params.delegationTasks.filter(
        (t) =>
          (staff.id && t.assigneeStaffId === staff.id) ||
          matchesStaffName(t.assigneeName, staff)
      );
      let openDelegationCount = 0;
      let pendingVerifyDelegationCount = 0;
      let revisionDelegationCount = 0;
      let overdueDelegationCount = 0;

      delegations.forEach((task) => {
        if (task.status !== 'closed') {
          openDelegationCount += 1;
          if (task.dueDate && task.dueDate < todayIso) {
            overdueDelegationCount += 1;
          }
        }
        if (task.status === 'pending_verification') pendingVerifyDelegationCount += 1;
        if (task.status === 'revision_needed') revisionDelegationCount += 1;
      });

      // 4. Standart Part handovers
      const standartPartItems = params.standartPartItems.filter((item) => {
        if (Array.isArray(item.prepareStaff) && item.prepareStaff.some((n) => matchesStaffName(n, staff))) {
          return true;
        }
        return matchesStaffName(item.lastModifiedBy, staff);
      });

      // 5. Audit logs
      const staffAudits = params.auditLogs
        .filter((log) => {
          if (staff.id && log.staffId && log.staffId === staff.id) return true;
          if (log.staffName && matchesStaffName(log.staffName, staff)) return true;
          return matchesStaffName(log.user, staff);
        })
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

      let auditTodayCount = 0;
      let audit7dCount = 0;
      staffAudits.forEach((log) => {
        if (isSameLocalDate(log.timestamp, todayIso)) {
          auditTodayCount += 1;
        }
        const tsMs = new Date(log.timestamp).getTime();
        if (!Number.isNaN(tsMs) && tsMs >= sevenDaysAgoMs) {
          audit7dCount += 1;
        }
      });
      const latestAudit = staffAudits[0] || null;

      // 6. Daily Focus Notes (primary author or tagged collaborator)
      const staffFocusNotes = params.dailyFocusNotes
        .filter((note) => {
          if (staff.id && note.staffId === staff.id) return true;
          if (normalizeName(note.staffName) === normalizeName(staff.name)) return true;
          if (Array.isArray(note.collaborators)) {
            return note.collaborators.some(
              (c) =>
                (staff.id && c.staffId === staff.id) ||
                normalizeName(c.staffName) === normalizeName(staff.name)
            );
          }
          return false;
        })
        .sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return b.updatedAt.localeCompare(a.updatedAt);
        });

      const todayFocusNotes = staffFocusNotes.filter((n) => n.date === todayIso);
      const todayFocus =
        todayFocusNotes.find((n) => n.status === 'kendala' && !n.blockerResolved) ||
        todayFocusNotes[0] ||
        null;
      const recentFocusHistory = staffFocusNotes.slice(0, 60);

      // 7. Status flag & priority score
      const activeProjectCount = activeProjects.length;
      const hasDailyBlocker = todayFocusNotes.some(
        (n) => !n.blockerResolved && (n.status === 'kendala' || Boolean(n.blockerNote))
      );

      let statusFlag: StaffActivityStatusFlag = 'Optimal';
      if (hasDailyBlocker) {
        statusFlag = 'Kendala';
      } else if (
        overdueProjectCount >= 2 ||
        activeProjectCount >= maxSpkOverload ||
        activeQtyDrawing >= maxQtyOverload ||
        overdueDelegationCount >= 2
      ) {
        statusFlag = 'Overload';
      } else if (
        overdueProjectCount === 1 ||
        activeProjectCount >= highSpkThreshold ||
        activeQtyDrawing >= highQtyThreshold ||
        openDelegationCount >= 3
      ) {
        statusFlag = 'Tinggi';
      } else if (!todayFocus && auditTodayCount === 0 && !isOnline && activeProjectCount === 0) {
        statusFlag = 'Belum Update';
      } else if (!todayFocus && staff.role !== 'Manager') {
        statusFlag = 'Belum Update';
      }

      const activityScore =
        (isOnline ? 10 : 0) +
        activeProjectCount * 5 +
        openDelegationCount * 4 +
        auditTodayCount * 3 +
        (todayFocus ? 8 : 0);

      return {
        staff,
        isOnline,
        isEditing,
        activePresence,
        activeProjects,
        allAssignedProjects,
        activeProjectCount,
        inProgressCount,
        revisiCount,
        completedProjectCount,
        overdueProjectCount,
        dueSoonProjectCount,
        activeQtyDrawing,
        avgChecklistProgressPct,
        delegations,
        openDelegationCount,
        pendingVerifyDelegationCount,
        revisionDelegationCount,
        overdueDelegationCount,
        standartPartItems,
        standartPartCount: standartPartItems.length,
        auditLogs: staffAudits,
        auditTodayCount,
        audit7dCount,
        latestAudit,
        todayFocus,
        recentFocusHistory,
        statusFlag,
        activityScore,
      };
    })
    .sort((a, b) => {
      const priorityRank: Record<StaffActivityStatusFlag, number> = {
        Kendala: 0,
        Overload: 1,
        Tinggi: 2,
        Optimal: 3,
        'Belum Update': 4,
      };
      if (priorityRank[a.statusFlag] !== priorityRank[b.statusFlag]) {
        return priorityRank[a.statusFlag] - priorityRank[b.statusFlag];
      }
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      const roleDiff = (roleOrder[a.staff.role] ?? 9) - (roleOrder[b.staff.role] ?? 9);
      if (roleDiff !== 0) return roleDiff;
      return a.staff.name.localeCompare(b.staff.name);
    });
}

export type AuditModuleKey = NonNullable<AuditLog['module']>;

export interface DailyRecapSpkRef {
  spk: string;
  projectName?: string;
  customer?: string;
  existsInProjects: boolean;
}

export interface DailyRecapDayBucket {
  date: string; // YYYY-MM-DD (local date)
  focusNote: StaffDailyFocusNote | null;
  logs: AuditLog[]; // sorted ascending chronologically for timeline reading
  checklistCompletedCount: number;
  uploadCount: number;
  createCount: number;
  updateCount: number;
  deleteCount: number;
  approvalCount: number;
  touchedSpks: DailyRecapSpkRef[];
  firstActivityAt: string | null;
  lastActivityAt: string | null;
}

export interface StaffDailyRecapRow {
  staff: StaffAccount;
  hasAnyActivity: boolean;
  totalActions: number;
  checklistCompletedCount: number;
  checklistTouchedCount: number;
  uploadCount: number;
  createCount: number;
  updateCount: number;
  deleteCount: number;
  approvalCount: number;
  activeDaysCount: number;
  focusCount: number;
  blockerCount: number;
  completedFocusCount: number;
  touchedSpks: DailyRecapSpkRef[];
  moduleCounts: Record<string, number>;
  firstActivityAt: string | null;
  lastActivityAt: string | null;
  latestFocusNote: StaffDailyFocusNote | null;
  dayBuckets: DailyRecapDayBucket[]; // sorted newest date first
  allLogs: AuditLog[]; // sorted newest first
  allFocusNotes: StaffDailyFocusNote[]; // sorted newest date first
}

export interface StaffDailyRecapDetailRow {
  date: string;
  timestamp: string;
  staffId: string;
  staffName: string;
  staffRole: UserRole;
  module: string;
  actionType: string;
  target: string;
  activity: string;
  oldValue: string;
  newValue: string;
  isChecklistCompleted: boolean;
}

export interface StaffDailyRecapResult {
  startDate: string;
  endDate: string;
  isSingleDay: boolean;
  rows: StaffDailyRecapRow[];
  detailRows: StaffDailyRecapDetailRow[];
  focusRows: StaffDailyFocusNote[];
  totals: {
    staffWithActivityCount: number;
    totalStaffCount: number;
    totalActions: number;
    totalChecklistCompleted: number;
    totalUploads: number;
    totalUniqueSpks: number;
    totalFocusNotes: number;
    totalBlockers: number;
  };
}

export function getLocalIsoDateFromTimestamp(isoOrDate?: string): string | null {
  if (!isoOrDate) return null;
  const trimmed = String(isoOrDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : null;
  }
  return getTodayIsoDate(parsed);
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + deltaDays);
    return getTodayIsoDate(fallback);
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + deltaDays);
  return getTodayIsoDate(d);
}

export function getMonthStartIsoDate(refDate: Date = new Date()): string {
  return getTodayIsoDate(new Date(refDate.getFullYear(), refDate.getMonth(), 1));
}

export function isChecklistCompletionLog(log: AuditLog): boolean {
  if (log.actionType !== 'checklist') return false;
  const act = String(log.activity || '').trim().toLowerCase();
  if (act.startsWith('atur checklist wajib')) return false;
  const val = String(log.newValue || '').trim().toLowerCase();
  if (!val || val === '-' || val === 'dibatalkan' || val === 'dikosongkan' || val === 'kosong' || val === 'belum dicentang') {
    return false;
  }
  return true;
}

function buildProjectLookup(projects: EngineeringProject[]): Map<string, EngineeringProject> {
  const map = new Map<string, EngineeringProject>();
  projects.forEach((p) => {
    const mainKey = String(p.SPK || '').trim().toLowerCase();
    if (mainKey) map.set(mainKey, p);
    if (Array.isArray(p.legacySpks)) {
      p.legacySpks.forEach((legacy) => {
        const lk = String(legacy || '').trim().toLowerCase();
        if (lk && !map.has(lk)) map.set(lk, p);
      });
    }
  });
  return map;
}

function extractSpkRefsFromLog(
  log: AuditLog,
  projectLookup: Map<string, EngineeringProject>
): DailyRecapSpkRef[] {
  const refs: DailyRecapSpkRef[] = [];
  const seen = new Set<string>();
  const addCandidate = (raw: string | undefined) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const matchedProj = projectLookup.get(key);
    if (matchedProj) {
      const canonical = String(matchedProj.SPK || clean).trim();
      const cKey = canonical.toLowerCase();
      if (!seen.has(cKey)) {
        seen.add(cKey);
        refs.push({
          spk: canonical,
          projectName: matchedProj['Nama Project'],
          customer: matchedProj.Customer,
          existsInProjects: true,
        });
      }
      return;
    }
    // Check SPK-like pattern (canonical SPK-YYYY-MM-NNN or starts with SPK)
    if (log.module === 'Monitoring' && (/^spk[\s\-_/]/i.test(clean) || /^spk\d/i.test(clean)) && clean.length <= 48) {
      if (!seen.has(key)) {
        seen.add(key);
        refs.push({ spk: clean, existsInProjects: false });
      }
    }
  };

  addCandidate(log.target);
  if (refs.length === 0 && log.target && log.target.includes(',')) {
    log.target.split(',').forEach((part) => addCandidate(part));
  }
  return refs;
}

export function matchesAuditLogStaff(log: AuditLog, staff: StaffAccount): boolean {
  if (staff.id && log.staffId && log.staffId === staff.id) return true;
  if (log.staffName && matchesStaffName(log.staffName, staff)) return true;
  return matchesStaffName(log.user, staff);
}

export function computeStaffDailyRecap(params: {
  staffAccounts: StaffAccount[];
  auditLogs: AuditLog[];
  dailyFocusNotes: StaffDailyFocusNote[];
  projects: EngineeringProject[];
  startDate: string;
  endDate: string;
  moduleFilter?: 'ALL' | AuditModuleKey;
  staffFilter?: 'ALL' | string;
  searchQuery?: string;
}): StaffDailyRecapResult {
  const today = getTodayIsoDate();
  let start = /^\d{4}-\d{2}-\d{2}$/.test(params.startDate) ? params.startDate : today;
  let end = /^\d{4}-\d{2}-\d{2}$/.test(params.endDate) ? params.endDate : start;
  if (start > end) {
    const tmp = start;
    start = end;
    end = tmp;
  }

  const moduleFilter = params.moduleFilter || 'ALL';
  const staffFilter = params.staffFilter || 'ALL';
  const query = String(params.searchQuery || '').trim().toLowerCase();
  const projectLookup = buildProjectLookup(params.projects);

  const activeStaff = params.staffAccounts
    .filter((s) => s.isActive)
    .filter((s) => (staffFilter === 'ALL' ? true : s.id === staffFilter));

  // Pre-filter logs in date range & module
  const rangedLogs = params.auditLogs
    .map((log) => ({ log, date: getLocalIsoDateFromTimestamp(log.timestamp) }))
    .filter((entry): entry is { log: AuditLog; date: string } => {
      if (!entry.date || entry.date < start || entry.date > end) return false;
      const mod = entry.log.module || 'Monitoring';
      if (moduleFilter !== 'ALL' && mod !== moduleFilter) return false;
      if (query) {
        const hay = [
          entry.log.target,
          entry.log.activity,
          entry.log.newValue,
          entry.log.oldValue,
          entry.log.staffName,
          entry.log.user,
          entry.log.module,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

  // Pre-filter focus notes in date range
  const rangedFocus = params.dailyFocusNotes.filter((note) => {
    if (!note.date || note.date < start || note.date > end) return false;
    if (query) {
      const hay = [
        note.staffName,
        note.relatedSpk,
        note.focusTitle,
        note.targetToday,
        note.blockerNote,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const globalSpkSet = new Set<string>();
  const detailRows: StaffDailyRecapDetailRow[] = [];
  const focusRows: StaffDailyFocusNote[] = [];

  const rows: StaffDailyRecapRow[] = activeStaff.map((staff) => {
    const staffLogsWithDate = rangedLogs.filter(({ log }) => matchesAuditLogStaff(log, staff));
    const staffFocusNotes = rangedFocus
      .filter(
        (note) =>
          (staff.id && note.staffId === staff.id) ||
          normalizeName(note.staffName) === normalizeName(staff.name)
      )
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.updatedAt.localeCompare(a.updatedAt);
      });

    staffFocusNotes.forEach((n) => focusRows.push(n));

    const byDate = new Map<string, { logs: AuditLog[]; focusNote: StaffDailyFocusNote | null }>();
    const ensureBucket = (date: string) => {
      let bucket = byDate.get(date);
      if (!bucket) {
        bucket = { logs: [], focusNote: null };
        byDate.set(date, bucket);
      }
      return bucket;
    };

    const staffSpkMap = new Map<string, DailyRecapSpkRef>();
    const moduleCounts: Record<string, number> = {};
    let checklistCompletedCount = 0;
    let checklistTouchedCount = 0;
    let uploadCount = 0;
    let createCount = 0;
    let updateCount = 0;
    let deleteCount = 0;
    let approvalCount = 0;

    staffLogsWithDate.forEach(({ log, date }) => {
      ensureBucket(date).logs.push(log);
      const mod = log.module || 'Monitoring';
      moduleCounts[mod] = (moduleCounts[mod] || 0) + 1;

      const isCompletedChk = isChecklistCompletionLog(log);
      if (log.actionType === 'checklist') {
        checklistTouchedCount += 1;
        if (isCompletedChk) checklistCompletedCount += 1;
      } else if (log.actionType === 'upload') {
        uploadCount += 1;
      } else if (log.actionType === 'create') {
        createCount += 1;
      } else if (log.actionType === 'update') {
        updateCount += 1;
      } else if (log.actionType === 'delete') {
        deleteCount += 1;
      } else if (log.actionType === 'approval') {
        approvalCount += 1;
      }

      extractSpkRefsFromLog(log, projectLookup).forEach((ref) => {
        const key = ref.spk.toLowerCase();
        if (!staffSpkMap.has(key)) staffSpkMap.set(key, ref);
        globalSpkSet.add(key);
      });

      detailRows.push({
        date,
        timestamp: log.timestamp,
        staffId: staff.id,
        staffName: staff.name,
        staffRole: staff.role,
        module: mod,
        actionType: log.actionType || 'update',
        target: log.target || '-',
        activity: log.activity,
        oldValue: log.oldValue || '-',
        newValue: log.newValue || '-',
        isChecklistCompleted: isCompletedChk,
      });
    });

    let blockerCount = 0;
    let completedFocusCount = 0;
    staffFocusNotes.forEach((note) => {
      const bucket = ensureBucket(note.date);
      if (!bucket.focusNote) bucket.focusNote = note;
      if (note.status === 'kendala' || Boolean(note.blockerNote?.trim())) blockerCount += 1;
      if (note.status === 'selesai') completedFocusCount += 1;
      if (note.relatedSpk) {
        const clean = note.relatedSpk.trim();
        const key = clean.toLowerCase();
        const matchedProj = projectLookup.get(key);
        const canonical = matchedProj ? String(matchedProj.SPK || clean).trim() : clean;
        const cKey = canonical.toLowerCase();
        if (!staffSpkMap.has(cKey)) {
          staffSpkMap.set(cKey, {
            spk: canonical,
            projectName: matchedProj?.['Nama Project'],
            customer: matchedProj?.Customer,
            existsInProjects: Boolean(matchedProj),
          });
        }
        globalSpkSet.add(cKey);
      }
    });

    const sortedAllLogs = staffLogsWithDate
      .map((e) => e.log)
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    const chronologicalAllLogs = [...sortedAllLogs].reverse();
    const firstActivityAt = chronologicalAllLogs[0]?.timestamp || null;
    const lastActivityAt = chronologicalAllLogs[chronologicalAllLogs.length - 1]?.timestamp || null;

    const dayBuckets: DailyRecapDayBucket[] = Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, data]) => {
        const dayLogs = [...data.logs].sort((a, b) =>
          (a.timestamp || '').localeCompare(b.timestamp || '')
        );
        const daySpkMap = new Map<string, DailyRecapSpkRef>();
        let dChecklist = 0;
        let dUpload = 0;
        let dCreate = 0;
        let dUpdate = 0;
        let dDelete = 0;
        let dApproval = 0;

        dayLogs.forEach((log) => {
          if (isChecklistCompletionLog(log)) dChecklist += 1;
          else if (log.actionType === 'upload') dUpload += 1;
          else if (log.actionType === 'create') dCreate += 1;
          else if (log.actionType === 'update') dUpdate += 1;
          else if (log.actionType === 'delete') dDelete += 1;
          else if (log.actionType === 'approval') dApproval += 1;

          extractSpkRefsFromLog(log, projectLookup).forEach((ref) => {
            const key = ref.spk.toLowerCase();
            if (!daySpkMap.has(key)) daySpkMap.set(key, ref);
          });
        });

        if (data.focusNote?.relatedSpk) {
          const clean = data.focusNote.relatedSpk.trim();
          const matchedProj = projectLookup.get(clean.toLowerCase());
          const canonical = matchedProj ? String(matchedProj.SPK || clean).trim() : clean;
          const cKey = canonical.toLowerCase();
          if (!daySpkMap.has(cKey)) {
            daySpkMap.set(cKey, {
              spk: canonical,
              projectName: matchedProj?.['Nama Project'],
              customer: matchedProj?.Customer,
              existsInProjects: Boolean(matchedProj),
            });
          }
        }

        return {
          date,
          focusNote: data.focusNote,
          logs: dayLogs,
          checklistCompletedCount: dChecklist,
          uploadCount: dUpload,
          createCount: dCreate,
          updateCount: dUpdate,
          deleteCount: dDelete,
          approvalCount: dApproval,
          touchedSpks: Array.from(daySpkMap.values()),
          firstActivityAt: dayLogs[0]?.timestamp || null,
          lastActivityAt: dayLogs[dayLogs.length - 1]?.timestamp || null,
        };
      });

    const totalActions = sortedAllLogs.length;
    const focusCount = staffFocusNotes.length;

    return {
      staff,
      hasAnyActivity: totalActions > 0 || focusCount > 0,
      totalActions,
      checklistCompletedCount,
      checklistTouchedCount,
      uploadCount,
      createCount,
      updateCount,
      deleteCount,
      approvalCount,
      activeDaysCount: dayBuckets.length,
      focusCount,
      blockerCount,
      completedFocusCount,
      touchedSpks: Array.from(staffSpkMap.values()),
      moduleCounts,
      firstActivityAt,
      lastActivityAt,
      latestFocusNote: staffFocusNotes[0] || null,
      dayBuckets,
      allLogs: sortedAllLogs,
      allFocusNotes: staffFocusNotes,
    };
  });

  rows.sort((a, b) => {
    if (a.hasAnyActivity !== b.hasAnyActivity) return a.hasAnyActivity ? -1 : 1;
    if ((a.blockerCount > 0) !== (b.blockerCount > 0)) return a.blockerCount > 0 ? -1 : 1;
    if (a.totalActions !== b.totalActions) return b.totalActions - a.totalActions;
    if (a.focusCount !== b.focusCount) return b.focusCount - a.focusCount;
    return a.staff.name.localeCompare(b.staff.name);
  });

  detailRows.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.timestamp.localeCompare(b.timestamp);
  });

  focusRows.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.staffName.localeCompare(b.staffName);
  });

  return {
    startDate: start,
    endDate: end,
    isSingleDay: start === end,
    rows,
    detailRows,
    focusRows,
    totals: {
      staffWithActivityCount: rows.filter((r) => r.hasAnyActivity).length,
      totalStaffCount: rows.length,
      totalActions: rows.reduce((acc, r) => acc + r.totalActions, 0),
      totalChecklistCompleted: rows.reduce((acc, r) => acc + r.checklistCompletedCount, 0),
      totalUploads: rows.reduce((acc, r) => acc + r.uploadCount, 0),
      totalUniqueSpks: globalSpkSet.size,
      totalFocusNotes: rows.reduce((acc, r) => acc + r.focusCount, 0),
      totalBlockers: rows.reduce((acc, r) => acc + r.blockerCount, 0),
    },
  };
}

