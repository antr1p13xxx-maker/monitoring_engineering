import {
  ActiveSessionPresence,
  AuditLog,
  ChecklistKey,
  EngineeringProject,
  FourM1EDelegationTask,
  SerahTerimaStandartPartItem,
  StaffAccount,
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

  return {
    id: String(raw.id || `${raw.staffId || raw.staffName || 'staff'}_${date}`),
    staffId: String(raw.staffId || ''),
    staffName: String(raw.staffName || '').trim() || 'Staff',
    staffRole,
    date,
    relatedSpk: raw.relatedSpk ? String(raw.relatedSpk).trim() : '',
    focusTitle: String(raw.focusTitle || '').trim(),
    targetToday: raw.targetToday ? String(raw.targetToday).trim() : '',
    blockerNote: raw.blockerNote ? String(raw.blockerNote).trim() : '',
    status: normalizeStaffDailyFocusStatus(raw.status),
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
  const byKey = new Map<string, StaffDailyFocusNote>();

  rawNotes.forEach((item) => {
    if (!item || typeof item !== 'object') return;
    const normalized = normalizeStaffDailyFocusNote(item as Partial<StaffDailyFocusNote>);
    if (!normalized.focusTitle && !normalized.blockerNote) return;
    const key = `${normalized.staffId || normalized.staffName.toLowerCase()}__${normalized.date}`;
    const existing = byKey.get(key);
    if (!existing || normalized.updatedAt >= existing.updatedAt) {
      byKey.set(key, normalized);
    }
  });

  const sorted = Array.from(byKey.values()).sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return {
    notes: sorted.slice(0, 600),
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
  referenceDate?: Date;
}): StaffActivitySummary[] {
  const refDate = params.referenceDate || new Date();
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

      // 6. Daily Focus Notes
      const staffFocusNotes = params.dailyFocusNotes
        .filter(
          (note) =>
            (staff.id && note.staffId === staff.id) ||
            normalizeName(note.staffName) === normalizeName(staff.name)
        )
        .sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return b.updatedAt.localeCompare(a.updatedAt);
        });

      const todayFocus = staffFocusNotes.find((n) => n.date === todayIso) || null;
      const recentFocusHistory = staffFocusNotes.slice(0, 14);

      // 7. Status flag & priority score
      const activeProjectCount = activeProjects.length;
      const hasDailyBlocker = todayFocus?.status === 'kendala' || Boolean(todayFocus?.blockerNote);

      let statusFlag: StaffActivityStatusFlag = 'Optimal';
      if (hasDailyBlocker) {
        statusFlag = 'Kendala';
      } else if (
        overdueProjectCount >= 2 ||
        activeProjectCount >= 5 ||
        activeQtyDrawing >= 120 ||
        overdueDelegationCount >= 2
      ) {
        statusFlag = 'Overload';
      } else if (
        overdueProjectCount === 1 ||
        activeProjectCount >= 3 ||
        activeQtyDrawing >= 60 ||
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
