import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Delegation4M1EWorkspace,
  DesignFeedbackItem,
  EngineeringProject,
  FmeaWorkspace,
  KPIApprovalRequest,
  KPIItem,
  MeetingBriefWorkspace,
  ReviewErrorItem,
  StaffAccount,
  StaffDailyFocusNote,
  StaffDailyFocusWorkspace,
} from '../types/engineering';
import {
  buildProjectScheduleRows,
  diffDays,
  getTodayUtcMs,
  parseScheduleDateMs,
  summarizeProjectSchedule,
} from './spkSchedule';
import { getDelayedProjectInfo } from './delayAnalysis';
import {
  computeDailyFocusSummary,
  formatIsoDateLocal,
  formatTimestampDateTime,
  ID_MONTH_NAMES,
  matchesNoteToStaff,
} from './dailyFocusReport';

export type ManagerRiskLevel = 'kritis' | 'tinggi' | 'waspada';

export interface EarlyWarningSpkItem {
  project: EngineeringProject;
  spk: string;
  projectName: string;
  customer: string;
  pic: string;
  targetDate: string;
  daysRemaining: number | null; // negative if overdue
  progressPct: number;
  doneCount: number;
  totalCount: number;
  overdueStages: number;
  riskLevel: ManagerRiskLevel;
  riskScore: number;
  reasons: string[];
}

export type ManagerInboxKind =
  | 'kpi_approval'
  | 'daily_focus_blocker'
  | 'overdue_spk'
  | 'delegation_pending'
  | 'delegation_overdue'
  | 'fmea_high';

export interface ManagerInboxItem {
  id: string;
  kind: ManagerInboxKind;
  severity: ManagerRiskLevel;
  title: string;
  subtitle: string;
  dateLabel: string;
  relatedSpk?: string;
  owner?: string;
  rawApproval?: KPIApprovalRequest;
  rawFocusNote?: StaffDailyFocusNote;
  targetTab?: string;
}

export type UnifiedActionSource =
  | 'Meeting Brief'
  | 'Fokus Harian'
  | 'Delegasi 4M+1E'
  | 'Delay RCA'
  | 'FMEA';

export interface UnifiedActionItem {
  id: string;
  source: UnifiedActionSource;
  title: string;
  pic: string;
  dueDate: string;
  priority: 'Kritis' | 'Tinggi' | 'Sedang' | 'Rendah';
  relatedSpk?: string;
  status: 'open' | 'in_progress' | 'done';
  isOverdue: boolean;
  detail?: string;
}

export type ScorecardPeriod = 'month' | 'quarter' | 'all';

export interface StaffScorecardRow {
  staff: StaffAccount;
  activeSpkCount: number;
  completedSpkCount: number;
  onTimeCompletedCount: number;
  onTimeRatePct: number;
  overdueSpkCount: number;
  focusNotesCount: number;
  focusCompliancePct: number;
  kendalaOpenCount: number;
  kendalaResolvedCount: number;
  errorCount: number;
  delegationTotal: number;
  delegationClosed: number;
  delegationRatePct: number;
  compositeScore: number; // 0..100
  grade: 'A' | 'B' | 'C' | 'D';
}

export interface LoadBalanceStaffSlot {
  staff: StaffAccount;
  activeProjects: EngineeringProject[];
  activeCount: number;
  overdueCount: number;
  dueSoonCount: number;
  openDelegations: number;
  loadScore: number;
  status: 'overload' | 'optimal' | 'longgar';
}

export interface LoadBalanceRecommendation {
  id: string;
  project: EngineeringProject;
  fromStaff: StaffAccount;
  toStaff: StaffAccount;
  reason: string;
  priority: ManagerRiskLevel;
}

const RISK_ORDER: Record<ManagerRiskLevel, number> = {
  kritis: 0,
  tinggi: 1,
  waspada: 2,
};

function normName(raw?: string): string {
  return String(raw || '').trim().toLowerCase();
}

function getPeriodCutoffIso(period: ScorecardPeriod): string | null {
  if (period === 'all') return null;
  const now = new Date();
  if (period === 'month') {
    return formatIsoDateLocal(new Date(now.getFullYear(), now.getMonth(), 1));
  }
  // quarter (last 90 days)
  const d = new Date(now);
  d.setDate(d.getDate() - 90);
  return formatIsoDateLocal(d);
}

function extractProjectTargetMs(project: EngineeringProject): number | null {
  return parseScheduleDateMs(project['Target Design'] || project['Delivery Time'] || '');
}

/**
 * 1. Early Warning System — detects SPKs at risk of slipping BEFORE or AT deadline
 */
export function computeEarlyWarningSpks(
  projects: EngineeringProject[],
  activeChecklistKeys: readonly string[],
  windowDays = 7
): EarlyWarningSpkItem[] {
  const todayMs = getTodayUtcMs();
  const refDate = new Date();
  const warnings: EarlyWarningSpkItem[] = [];

  projects.forEach((p) => {
    if (p.Status === 'Selesai' || p.Status === 'Batal') return;
    const rows = buildProjectScheduleRows(p, activeChecklistKeys, undefined, undefined, todayMs);
    const sched = summarizeProjectSchedule(p, rows);
    const delayInfo = getDelayedProjectInfo(p, refDate);
    const targetMs = extractProjectTargetMs(p);
    const daysRemaining = targetMs !== null ? diffDays(todayMs, targetMs) : null;

    const reasons: string[] = [];
    let riskLevel: ManagerRiskLevel | null = null;
    let riskScore = 0;

    if (delayInfo.isDelayed && delayInfo.delayType === 'overdue') {
      riskLevel = 'kritis';
      riskScore += 100 + delayInfo.delayDays * 2;
      reasons.push(`Sudah lewat Target Design ${delayInfo.delayDays} hari (${delayInfo.targetDate})`);
    } else if (daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= windowDays && sched.progressPct < 100) {
      reasons.push(`Target Design ${daysRemaining === 0 ? 'hari ini' : `${daysRemaining} hari lagi`} · progres ${sched.progressPct}%`);
      if (daysRemaining <= 2 && sched.progressPct < 85) {
        riskLevel = 'kritis';
        riskScore += 85 + (100 - sched.progressPct);
      } else if (daysRemaining <= 4 && sched.progressPct < 70) {
        riskLevel = 'tinggi';
        riskScore += 65 + (100 - sched.progressPct) * 0.5;
      } else if (sched.progressPct < 90 || daysRemaining <= 3) {
        riskLevel = 'waspada';
        riskScore += 40 + (100 - sched.progressPct) * 0.4;
      }
    }

    if (sched.overdue > 0) {
      reasons.push(`${sched.overdue} tahap jadwal melewati target`);
      riskScore += sched.overdue * 18;
      if (!riskLevel) riskLevel = 'tinggi';
      else if (riskLevel === 'waspada' && sched.overdue >= 2) riskLevel = 'tinggi';
    }

    if (p.Status === 'Revisi' && riskLevel) {
      reasons.push('Status sedang Revisi');
      riskScore += 12;
    }

    if (riskLevel) {
      warnings.push({
        project: p,
        spk: p.SPK,
        projectName: p['Nama Project'] || '-',
        customer: p.Customer || '-',
        pic: p.PIC || 'Belum ditentukan',
        targetDate: String(p['Target Design'] || p['Delivery Time'] || '-'),
        daysRemaining: delayInfo.isDelayed ? -delayInfo.delayDays : daysRemaining,
        progressPct: sched.progressPct,
        doneCount: sched.done,
        totalCount: sched.total,
        overdueStages: sched.overdue,
        riskLevel,
        riskScore: Math.round(riskScore),
        reasons,
      });
    }
  });

  return warnings.sort((a, b) => RISK_ORDER[a.riskLevel] - RISK_ORDER[b.riskLevel] || b.riskScore - a.riskScore);
}

/**
 * 2. Manager Action Inbox — single queue of decisions waiting for the Manager
 */
export function buildManagerInboxItems(params: {
  projects: EngineeringProject[];
  approvalRequests: KPIApprovalRequest[];
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  fmeaWorkspace?: FmeaWorkspace;
  activeChecklistKeys: readonly string[];
}): ManagerInboxItem[] {
  const {
    projects,
    approvalRequests,
    staffDailyFocusWorkspace,
    delegation4m1eWorkspace,
    fmeaWorkspace,
  } = params;
  const items: ManagerInboxItem[] = [];
  const todayIso = formatIsoDateLocal(new Date());
  const refDate = new Date();

  // Pending KPI / Change Approvals
  approvalRequests
    .filter((r) => r.status === 'pending')
    .forEach((req) => {
      items.push({
        id: `kpi_${req.id}`,
        kind: 'kpi_approval',
        severity: 'tinggi',
        title: `Approval ${req.categoryLabel}: ${req.targetLabel}`,
        subtitle: `Diajukan oleh ${req.requestedBy} · ${req.summaryOld || '-'} → ${req.summaryNew || '-'}`,
        dateLabel: String(req.requestedAt || '').slice(0, 10) || '-',
        owner: req.requestedBy,
        relatedSpk: req.payload?.projectSpk,
        rawApproval: req,
      });
    });

  // Unresolved Daily Focus Blockers (especially without manager/spv feedback)
  (staffDailyFocusWorkspace?.notes || [])
    .filter((n) => n.status === 'kendala' && !n.blockerResolved)
    .forEach((note) => {
      const hasReply = Boolean(note.supervisorReply && note.supervisorReply.trim());
      const ageMs = Date.now() - new Date(`${note.date}T00:00:00`).getTime();
      const ageDays = Math.max(0, Math.floor(ageMs / 86400000));
      const severity: ManagerRiskLevel = !hasReply && ageDays >= 1 ? 'kritis' : !hasReply ? 'tinggi' : 'waspada';
      items.push({
        id: `focus_${note.id}`,
        kind: 'daily_focus_blocker',
        severity,
        title: `Kendala Staff: ${note.blockerNote || note.focusTitle}`,
        subtitle: `${note.staffName} (${note.staffRole})${hasReply ? ' · Sudah ditanggapi, belum ditandai selesai' : ' · Menunggu feedback Anda'}`,
        dateLabel: note.date,
        owner: note.staffName,
        relatedSpk: note.relatedSpk,
        rawFocusNote: note,
        targetTab: 'staffMonitor',
      });
    });

  // Overdue SPKs
  projects
    .filter((p) => p.Status === 'In Progress' || p.Status === 'Revisi')
    .forEach((p) => {
      const delay = getDelayedProjectInfo(p, refDate);
      if (delay.isDelayed && delay.delayType === 'overdue') {
        items.push({
          id: `spk_${p.SPK}`,
          kind: 'overdue_spk',
          severity: delay.delayDays >= 5 ? 'kritis' : 'tinggi',
          title: `SPK Terlambat ${delay.delayDays} Hari: ${p.SPK}`,
          subtitle: `${p['Nama Project']} (${p.Customer}) · PIC: ${p.PIC || '-'}`,
          dateLabel: delay.targetDate || '-',
          owner: p.PIC,
          relatedSpk: p.SPK,
        });
      }
    });

  // Delegations waiting verification or overdue
  (delegation4m1eWorkspace?.tasks || []).forEach((task) => {
    if (task.status === 'closed') return;
    if (task.status === 'pending_verification') {
      items.push({
        id: `del_ver_${task.id}`,
        kind: 'delegation_pending',
        severity: 'tinggi',
        title: `Verifikasi Delegasi: ${task.title}`,
        subtitle: `Dari ${task.assigneeName} (${task.assigneeRole}) · Faktor ${task.factor}`,
        dateLabel: task.dueDate || '-',
        owner: task.assigneeName,
        relatedSpk: task.relatedSpk,
        targetTab: 'delegation4m1e',
      });
    } else if (task.dueDate && task.dueDate < todayIso) {
      items.push({
        id: `del_ov_${task.id}`,
        kind: 'delegation_overdue',
        severity: task.priority === 'Kritis' ? 'kritis' : 'tinggi',
        title: `Delegasi Overdue: ${task.title}`,
        subtitle: `PIC: ${task.assigneeName} · Progres ${task.progressPct}% · Target ${task.dueDate}`,
        dateLabel: task.dueDate,
        owner: task.assigneeName,
        relatedSpk: task.relatedSpk,
        targetTab: 'delegation4m1e',
      });
    }
  });

  // High-RPN FMEA risks still open
  const rpnLimit = fmeaWorkspace?.rpnThreshold ?? 100;
  (fmeaWorkspace?.items || [])
    .filter((it) => it.status !== 'closed' && it.rpn >= rpnLimit)
    .forEach((it) => {
      items.push({
        id: `fmea_${it.id}`,
        kind: 'fmea_high',
        severity: it.rpn >= Math.max(150, rpnLimit + 40) ? 'kritis' : 'waspada',
        title: `Risiko FMEA RPN ${it.rpn}: ${it.failureMode}`,
        subtitle: `${it.code} · ${it.processOrPart} · PIC: ${it.pic || '-'}`,
        dateLabel: it.dueDate || '-',
        owner: it.pic,
        relatedSpk: it.relatedSpk,
        targetTab: 'executiveAnalytics',
      });
    });

  return items.sort((a, b) => RISK_ORDER[a.severity] - RISK_ORDER[b.severity] || a.dateLabel.localeCompare(b.dateLabel));
}

/**
 * 3. Unified Action Tracker across Meeting Brief, Daily Focus, 4M+1E Delegation, Delay RCA & FMEA
 */
export function buildUnifiedActionTracker(params: {
  projects: EngineeringProject[];
  meetingBriefWorkspace?: MeetingBriefWorkspace;
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  fmeaWorkspace?: FmeaWorkspace;
}): UnifiedActionItem[] {
  const todayIso = formatIsoDateLocal(new Date());
  const out: UnifiedActionItem[] = [];

  // Meeting Brief action items
  (params.meetingBriefWorkspace?.records || []).forEach((rec) => {
    (rec.actionItems || []).forEach((ai) => {
      const status = ai.status === 'done' ? 'done' : ai.status === 'in_progress' ? 'in_progress' : 'open';
      out.push({
        id: `mb_${rec.id}_${ai.id}`,
        source: 'Meeting Brief',
        title: ai.action,
        pic: ai.pic || '-',
        dueDate: ai.dueDate || '',
        priority: ai.priority || 'Sedang',
        relatedSpk: ai.relatedSpk,
        status,
        isOverdue: status !== 'done' && Boolean(ai.dueDate && ai.dueDate < todayIso),
        detail: rec.title,
      });
    });
  });

  // Daily Focus Blockers
  (params.staffDailyFocusWorkspace?.notes || [])
    .filter((n) => n.status === 'kendala')
    .forEach((n) => {
      const status = n.blockerResolved ? 'done' : n.supervisorReply ? 'in_progress' : 'open';
      out.push({
        id: `df_${n.id}`,
        source: 'Fokus Harian',
        title: n.blockerNote || n.focusTitle,
        pic: n.staffName,
        dueDate: n.date,
        priority: !n.blockerResolved && !n.supervisorReply ? 'Tinggi' : 'Sedang',
        relatedSpk: n.relatedSpk,
        status,
        isOverdue: status !== 'done' && Boolean(n.date && n.date < todayIso),
        detail: n.supervisorReply ? `Feedback: ${n.supervisorReply}` : n.focusTitle,
      });
    });

  // Delegation 4M+1E
  (params.delegation4m1eWorkspace?.tasks || []).forEach((t) => {
    const status = t.status === 'closed' ? 'done' : t.status === 'open' ? 'open' : 'in_progress';
    out.push({
      id: `del_${t.id}`,
      source: 'Delegasi 4M+1E',
      title: t.title,
      pic: t.assigneeName || '-',
      dueDate: t.dueDate || '',
      priority: t.priority || 'Sedang',
      relatedSpk: t.relatedSpk,
      status,
      isOverdue: status !== 'done' && Boolean(t.dueDate && t.dueDate < todayIso),
      detail: `${t.code} · Progres ${t.progressPct}%`,
    });
  });

  // Delay RCA actions
  params.projects.forEach((p) => {
    const rca = p.delayRca;
    if (!rca) return;
    const actionText = [rca.correctiveAction, rca.preventiveAction]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .join(' | ');
    if (!actionText) return;
    const status = rca.actionStatus === 'closed' ? 'done' : rca.actionStatus === 'in_progress' ? 'in_progress' : 'open';
    out.push({
      id: `rca_${p.SPK}`,
      source: 'Delay RCA',
      title: actionText,
      pic: rca.actionPic || p.PIC || '-',
      dueDate: rca.actionDueDate || '',
      priority: 'Tinggi',
      relatedSpk: p.SPK,
      status,
      isOverdue: status !== 'done' && Boolean(rca.actionDueDate && rca.actionDueDate < todayIso),
      detail: p['Nama Project'],
    });
  });

  // FMEA recommended actions
  (params.fmeaWorkspace?.items || []).forEach((it) => {
    if (!it.recommendedAction && it.status === 'closed') return;
    const status = it.status === 'closed' ? 'done' : it.status === 'in_progress' ? 'in_progress' : 'open';
    out.push({
      id: `fmea_${it.id}`,
      source: 'FMEA',
      title: it.recommendedAction || it.failureMode,
      pic: it.pic || '-',
      dueDate: it.dueDate || '',
      priority: it.rpn >= 150 ? 'Kritis' : it.rpn >= 100 ? 'Tinggi' : 'Sedang',
      relatedSpk: it.relatedSpk,
      status,
      isOverdue: status !== 'done' && Boolean(it.dueDate && it.dueDate < todayIso),
      detail: `${it.code} (RPN ${it.rpn})`,
    });
  });

  return out.sort((a, b) => {
    if (a.status === 'done' && b.status !== 'done') return 1;
    if (a.status !== 'done' && b.status === 'done') return -1;
    if (a.isOverdue && !b.isOverdue) return -1;
    if (!a.isOverdue && b.isOverdue) return 1;
    return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
  });
}

/**
 * 4. Staff Scorecard / Rapor Performa per Staff
 */
export function computeStaffScorecards(params: {
  staffAccounts: StaffAccount[];
  projects: EngineeringProject[];
  staffDailyFocusWorkspace?: StaffDailyFocusWorkspace;
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
  reviewErrorList: ReviewErrorItem[];
  period: ScorecardPeriod;
}): StaffScorecardRow[] {
  const { staffAccounts, projects, staffDailyFocusWorkspace, delegation4m1eWorkspace, reviewErrorList, period } = params;
  const activeStaff = staffAccounts.filter((s) => s.isActive).sort((a, b) => a.name.localeCompare(b.name));
  const cutoffIso = getPeriodCutoffIso(period);
  const todayIso = formatIsoDateLocal(new Date());
  const refDate = new Date();
  const focusStart = cutoffIso || (() => {
    const dates = (staffDailyFocusWorkspace?.notes || []).map((n) => n.date).filter(Boolean).sort();
    return dates[0] || todayIso;
  })();

  const projectByNameMap = new Map<string, string>();
  projects.forEach((p) => {
    if (p['Nama Project'] && p.PIC) {
      projectByNameMap.set(normName(p['Nama Project']), normName(p.PIC));
    }
  });

  return activeStaff.map((staff) => {
    const sNorm = normName(staff.name);
    const staffProjects = projects.filter((p) => normName(p.PIC) === sNorm && p.Status !== 'Batal');
    const activeSpks = staffProjects.filter((p) => p.Status === 'In Progress' || p.Status === 'Revisi');
    const completedSpks = staffProjects.filter((p) => {
      if (p.Status !== 'Selesai') return false;
      if (!cutoffIso) return true;
      const doneStr = String(p['Tanggal Penyelesaian'] || p['Aktual Engineering'] || '').trim();
      if (!doneStr) return true;
      const ms = parseScheduleDateMs(doneStr);
      const cutMs = parseScheduleDateMs(cutoffIso);
      return ms !== null && cutMs !== null ? ms >= cutMs : true;
    });

    const onTimeCompletedCount = completedSpks.filter((p) => !getDelayedProjectInfo(p, refDate).isDelayed).length;
    const onTimeRatePct = completedSpks.length > 0 ? Math.round((onTimeCompletedCount / completedSpks.length) * 100) : 100;
    const overdueSpkCount = activeSpks.filter((p) => {
      const d = getDelayedProjectInfo(p, refDate);
      return d.isDelayed && d.delayType === 'overdue';
    }).length;

    const focusNotes = (staffDailyFocusWorkspace?.notes || []).filter(
      (n) => matchesNoteToStaff(n, staff) && (!cutoffIso || n.date >= cutoffIso)
    );
    const focusSummary = computeDailyFocusSummary(focusNotes, focusStart, todayIso, 1);

    const errorCount = reviewErrorList.reduce((sum, item) => {
      const owner = projectByNameMap.get(normName(item.projectName));
      if (owner !== sNorm) return sum;
      return sum + (item.errors?.length || 0);
    }, 0);

    const delegations = (delegation4m1eWorkspace?.tasks || []).filter(
      (t) =>
        ((t.assigneeStaffId && t.assigneeStaffId === staff.id) || normName(t.assigneeName) === sNorm) &&
        (!cutoffIso || String(t.assignedAt || '').slice(0, 10) >= cutoffIso)
    );
    const delegationClosed = delegations.filter((t) => t.status === 'closed').length;
    const delegationRatePct = delegations.length > 0 ? Math.round((delegationClosed / delegations.length) * 100) : 100;

    // Transparent weighted score (On-Time 40%, Fokus Harian 30%, Kualitas 15%, Delegasi 15%)
    const qualityScore = Math.max(0, 100 - errorCount * 15);
    const onTimeComponent = completedSpks.length > 0 ? onTimeRatePct : Math.max(0, 100 - overdueSpkCount * 20);
    const compositeScore = Math.round(
      onTimeComponent * 0.4 +
        focusSummary.compliancePct * 0.3 +
        qualityScore * 0.15 +
        delegationRatePct * 0.15
    );
    const grade: 'A' | 'B' | 'C' | 'D' =
      compositeScore >= 85 ? 'A' : compositeScore >= 70 ? 'B' : compositeScore >= 55 ? 'C' : 'D';

    return {
      staff,
      activeSpkCount: activeSpks.length,
      completedSpkCount: completedSpks.length,
      onTimeCompletedCount,
      onTimeRatePct,
      overdueSpkCount,
      focusNotesCount: focusNotes.length,
      focusCompliancePct: focusSummary.compliancePct,
      kendalaOpenCount: focusSummary.kendalaOpenCount,
      kendalaResolvedCount: focusSummary.kendalaResolvedCount,
      errorCount,
      delegationTotal: delegations.length,
      delegationClosed,
      delegationRatePct,
      compositeScore,
      grade,
    };
  }).sort((a, b) => b.compositeScore - a.compositeScore);
}

/**
 * 5. Load Balancing Analysis & Actionable PIC Reassignment Suggestions
 */
export function computeLoadBalancingPlan(params: {
  staffAccounts: StaffAccount[];
  projects: EngineeringProject[];
  delegation4m1eWorkspace?: Delegation4M1EWorkspace;
}): {
  slots: LoadBalanceStaffSlot[];
  recommendations: LoadBalanceRecommendation[];
  avgLoad: number;
} {
  const { staffAccounts, projects, delegation4m1eWorkspace } = params;
  const refDate = new Date();
  const todayMs = getTodayUtcMs();

  // Include active Designer / Drafter / Lead / Supervisor (exclude Manager from auto-receive unless only ones)
  const engineeringStaff = staffAccounts
    .filter((s) => s.isActive && s.role !== 'Manager')
    .sort((a, b) => a.name.localeCompare(b.name));

  const slots: LoadBalanceStaffSlot[] = engineeringStaff.map((staff) => {
    const sNorm = normName(staff.name);
    const activeProjects = projects.filter(
      (p) => normName(p.PIC) === sNorm && (p.Status === 'In Progress' || p.Status === 'Revisi')
    );
    const overdueCount = activeProjects.filter((p) => {
      const d = getDelayedProjectInfo(p, refDate);
      return d.isDelayed && d.delayType === 'overdue';
    }).length;
    const dueSoonCount = activeProjects.filter((p) => {
      const ms = extractProjectTargetMs(p);
      if (ms === null) return false;
      const delta = diffDays(todayMs, ms);
      return delta >= 0 && delta <= 7;
    }).length;
    const openDelegations = (delegation4m1eWorkspace?.tasks || []).filter(
      (t) =>
        t.status !== 'closed' &&
        ((t.assigneeStaffId && t.assigneeStaffId === staff.id) || normName(t.assigneeName) === sNorm)
    ).length;

    const loadScore = activeProjects.length + overdueCount * 0.5 + openDelegations * 0.5;
    return {
      staff,
      activeProjects,
      activeCount: activeProjects.length,
      overdueCount,
      dueSoonCount,
      openDelegations,
      loadScore: Number(loadScore.toFixed(1)),
      status: 'optimal',
    };
  });

  const avgLoad =
    slots.length > 0
      ? Number((slots.reduce((s, x) => s + x.activeCount, 0) / slots.length).toFixed(1))
      : 0;

  slots.forEach((slot) => {
    if (slot.activeCount >= Math.max(4, Math.ceil(avgLoad + 2)) || (slot.activeCount >= 3 && slot.overdueCount >= 2)) {
      slot.status = 'overload';
    } else if (slot.activeCount <= Math.max(1, Math.floor(avgLoad - 1))) {
      slot.status = 'longgar';
    } else {
      slot.status = 'optimal';
    }
  });

  const recommendations: LoadBalanceRecommendation[] = [];
  const overloaded = slots.filter((s) => s.status === 'overload').sort((a, b) => b.loadScore - a.loadScore);
  const receivers = slots.filter((s) => s.status === 'longgar').sort((a, b) => a.loadScore - b.loadScore);

  overloaded.forEach((src) => {
    if (receivers.length === 0) return;
    // Prefer moving non-overdue active project first (or lowest pressure) to balance cleanly
    const candidate = [...src.activeProjects].sort((a, b) => {
      const am = extractProjectTargetMs(a) ?? Number.MAX_SAFE_INTEGER;
      const bm = extractProjectTargetMs(b) ?? Number.MAX_SAFE_INTEGER;
      return bm - am;
    })[0];
    if (!candidate) return;
    const dst = receivers[0];
    recommendations.push({
      id: `rb_${candidate.SPK}_${dst.staff.id}`,
      project: candidate,
      fromStaff: src.staff,
      toStaff: dst.staff,
      reason: `${src.staff.name} memegang ${src.activeCount} SPK aktif (${src.overdueCount} overdue), sedangkan ${dst.staff.name} hanya ${dst.activeCount} SPK aktif.`,
      priority: src.overdueCount >= 2 ? 'kritis' : 'tinggi',
    });
  });

  return { slots, recommendations, avgLoad };
}

/**
 * 6. Executive Digest Text (WhatsApp / Email ready) & 1-Page PDF Exporter
 */
export function buildExecutiveDigestText(params: {
  projects: EngineeringProject[];
  warnings: EarlyWarningSpkItem[];
  inboxItems: ManagerInboxItem[];
  scorecards: StaffScorecardRow[];
  recommendations: LoadBalanceRecommendation[];
  kpiItems: KPIItem[];
  feedbackList: DesignFeedbackItem[];
  periodLabel?: string;
}): string {
  const { projects, warnings, inboxItems, scorecards, recommendations } = params;
  const now = new Date();
  const label = params.periodLabel || `${ID_MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
  const valid = projects.filter((p) => p.Status !== 'Batal');
  const active = valid.filter((p) => p.Status === 'In Progress' || p.Status === 'Revisi');
  const done = valid.filter((p) => p.Status === 'Selesai');
  const onTime = done.filter((p) => !getDelayedProjectInfo(p, now).isDelayed).length;
  const onTimePct = done.length > 0 ? Math.round((onTime / done.length) * 100) : 0;
  const overdueCount = active.filter((p) => {
    const d = getDelayedProjectInfo(p, now);
    return d.isDelayed && d.delayType === 'overdue';
  }).length;
  const kpiApprovals = inboxItems.filter((i) => i.kind === 'kpi_approval').length;
  const openBlockers = inboxItems.filter((i) => i.kind === 'daily_focus_blocker').length;
  const avgCompliance =
    scorecards.length > 0
      ? Math.round(scorecards.reduce((s, x) => s + x.focusCompliancePct, 0) / scorecards.length)
      : 0;

  const lines: string[] = [
    `*RINGKASAN EKSEKUTIF ENGINEERING*`,
    `Periode: ${label} | Update: ${formatTimestampDateTime(now.toISOString())}`,
    ``,
    `*1. Snapshot Proyek*`,
    `• SPK Aktif: ${active.length} (${overdueCount} overdue)`,
    `• SPK Selesai: ${done.length} (On-Time: ${onTimePct}%)`,
    `• Peringatan Dini (≤7 hr): ${warnings.length} SPK`,
    `• Kepatuhan Fokus Harian Tim: ${avgCompliance}%`,
    ``,
    `*2. Antrean Keputusan Manager (${inboxItems.length})*`,
    `• Approval KPI Tertunda: ${kpiApprovals}`,
    `• Kendala Harian Terbuka: ${openBlockers}`,
    `• Risiko FMEA Tinggi: ${inboxItems.filter((i) => i.kind === 'fmea_high').length}`,
  ];

  if (warnings.length > 0) {
    lines.push(``, `*3. Top SPK Berisiko / Kritis*`);
    warnings.slice(0, 5).forEach((w, idx) => {
      lines.push(`${idx + 1}. ${w.spk} (${w.pic}) — ${w.reasons[0] || `Progres ${w.progressPct}%`}`);
    });
  }

  if (recommendations.length > 0) {
    lines.push(``, `*4. Rekomendasi Penyeimbangan Beban*`);
    recommendations.slice(0, 3).forEach((r) => {
      lines.push(`• Pindahkan ${r.project.SPK} dari ${r.fromStaff.name} → ${r.toStaff.name}`);
    });
  }

  lines.push(``, `_Dikirim dari Pusat Manager · Monitoring Engineering_`);
  return lines.join('\n');
}

export function exportExecutiveOnePagerPdf(params: {
  projects: EngineeringProject[];
  warnings: EarlyWarningSpkItem[];
  inboxItems: ManagerInboxItem[];
  scorecards: StaffScorecardRow[];
  recommendations: LoadBalanceRecommendation[];
  preparedBy: string;
}): void {
  const { projects, warnings, inboxItems, scorecards, recommendations, preparedBy } = params;
  const now = new Date();
  const periodLabel = `${ID_MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
  const valid = projects.filter((p) => p.Status !== 'Batal');
  const active = valid.filter((p) => p.Status === 'In Progress' || p.Status === 'Revisi');
  const done = valid.filter((p) => p.Status === 'Selesai');
  const onTime = done.filter((p) => !getDelayedProjectInfo(p, now).isDelayed).length;
  const onTimePct = done.length > 0 ? Math.round((onTime / done.length) * 100) : 0;
  const overdueCount = active.filter((p) => {
    const d = getDelayedProjectInfo(p, now);
    return d.isDelayed && d.delayType === 'overdue';
  }).length;
  const avgCompliance =
    scorecards.length > 0
      ? Math.round(scorecards.reduce((s, x) => s + x.focusCompliancePct, 0) / scorecards.length)
      : 0;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 23, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.setFont('helvetica', 'bold');
  doc.text('EXECUTIVE ONE-PAGER — DIVISI ENGINEERING', 14, 10);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text('Ringkasan Manajemen · Status SPK, Risiko Dini, Keputusan & Performa Tim', 14, 16);
  doc.text(`Periode: ${periodLabel}  |  Dicetak: ${formatTimestampDateTime(now.toISOString())}`, pageWidth - 14, 13, { align: 'right' });

  // KPI Strip
  const kpis = [
    { label: 'SPK Aktif', value: `${active.length}`, sub: `${overdueCount} overdue`, color: [37, 99, 235] as [number, number, number] },
    { label: 'On-Time Selesai', value: `${onTimePct}%`, sub: `${onTime}/${done.length} SPK`, color: [5, 150, 105] as [number, number, number] },
    { label: 'Peringatan Dini', value: `${warnings.length}`, sub: 'Berisiko / overdue', color: [225, 29, 72] as [number, number, number] },
    { label: 'Butuh Keputusan', value: `${inboxItems.length}`, sub: 'Item action inbox', color: [217, 119, 6] as [number, number, number] },
    { label: 'Fokus Harian Tim', value: `${avgCompliance}%`, sub: `${scorecards.length} staff aktif`, color: [79, 70, 229] as [number, number, number] },
    { label: 'Saran Balancing', value: `${recommendations.length}`, sub: 'Re-assign PIC', color: [15, 118, 110] as [number, number, number] },
  ];
  const gap = 3.5;
  const cw = (pageWidth - 28 - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((k, i) => {
    const x = 14 + i * (cw + gap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 28, cw, 16, 2, 2, 'FD');
    doc.setFillColor(k.color[0], k.color[1], k.color[2]);
    doc.rect(x, 28, 1.8, 16, 'F');
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(k.label.toUpperCase(), x + 4.2, 33);
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(k.value, x + 4.2, 39);
    doc.setFontSize(6.3);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(k.sub, x + 4.2, 42.5);
  });

  // Left: Top Early Warning SPKs
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Top SPK Berisiko / Peringatan Dini', 14, 50);
  autoTable(doc, {
    startY: 52,
    head: [['SPK', 'PIC', 'Target', 'Prog.', 'Risiko', 'Alasan Utama']],
    body:
      warnings.length > 0
        ? warnings.slice(0, 7).map((w) => [w.spk, w.pic, w.targetDate, `${w.progressPct}%`, w.riskLevel.toUpperCase(), w.reasons[0] || '-'])
        : [['-', '-', '-', '-', '-', 'Tidak ada SPK berisiko saat ini.']],
    styles: { fontSize: 6.7, cellPadding: 1.7 },
    headStyles: { fillColor: [190, 18, 60], textColor: [255, 255, 255], fontStyle: 'bold' },
    tableWidth: 142,
    margin: { left: 14 },
  });

  // Right: Top Decisions Needed
  doc.text('Antrean Keputusan Utama Manager', 162, 50);
  autoTable(doc, {
    startY: 52,
    head: [['Level', 'Item', 'PIC / Pengaju', 'Tanggal']],
    body:
      inboxItems.length > 0
        ? inboxItems.slice(0, 7).map((i) => [i.severity.toUpperCase(), i.title, i.owner || '-', i.dateLabel])
        : [['-', 'Semua antrean bersih.', '-', '-']],
    styles: { fontSize: 6.7, cellPadding: 1.7 },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    tableWidth: 121,
    margin: { left: 162 },
  });

  const midY = Math.max(
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110) + 7,
    118
  );

  // Bottom: Team Scorecard snapshot
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Ringkasan Scorecard Tim Engineering', 14, midY);
  autoTable(doc, {
    startY: midY + 2,
    head: [['Staff', 'Role', 'Aktif', 'Selesai', 'On-Time', 'Fokus Harian', 'Error', 'Skor / Grade']],
    body:
      scorecards.length > 0
        ? scorecards.slice(0, 8).map((r) => [
            r.staff.name,
            r.staff.role,
            String(r.activeSpkCount),
            String(r.completedSpkCount),
            `${r.onTimeRatePct}%`,
            `${r.focusCompliancePct}%`,
            String(r.errorCount),
            `${r.compositeScore} (${r.grade})`,
          ])
        : [['Belum ada data staff aktif.', '-', '-', '-', '-', '-', '-', '-']],
    styles: { fontSize: 6.8, cellPadding: 1.6 },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
    margin: { left: 14, right: 14 },
  });

  const sigY = Math.min(
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 168) + 8,
    doc.internal.pageSize.getHeight() - 22
  );
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Disusun oleh: ${preparedBy}`, 14, sigY + 10);
  doc.line(pageWidth - 78, sigY + 9, pageWidth - 14, sigY + 9);
  doc.setFont('helvetica', 'bold');
  doc.text('Manager Engineering', pageWidth - 46, sigY + 14, { align: 'center' });

  doc.save(`Executive_OnePager_Engineering_${formatIsoDateLocal(now)}.pdf`);
}

export function exportStaffScorecardPdf(rows: StaffScorecardRow[], periodLabel: string, preparedBy: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const nowStr = formatTimestampDateTime(new Date().toISOString());

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 23, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('SCORECARD & RAPOR PERFORMA STAFF ENGINEERING', 14, 10);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Periode Evaluasi: ${periodLabel}  |  Bobot: On-Time 40% · Fokus Harian 30% · Kualitas 15% · Delegasi 15%`, 14, 16);
  doc.text(`Dicetak: ${nowStr}`, pageWidth - 14, 13, { align: 'right' });

  autoTable(doc, {
    startY: 29,
    head: [['No', 'Nama Staff', 'Role', 'SPK Aktif', 'Overdue', 'Selesai', 'On-Time %', 'Catatan Fokus', 'Kepatuhan %', 'Error', 'Delegasi %', 'Skor', 'Grade']],
    body: rows.map((r, i) => [
      String(i + 1),
      r.staff.name,
      r.staff.role,
      String(r.activeSpkCount),
      String(r.overdueSpkCount),
      String(r.completedSpkCount),
      `${r.onTimeRatePct}%`,
      String(r.focusNotesCount),
      `${r.focusCompliancePct}%`,
      String(r.errorCount),
      `${r.delegationRatePct}%`,
      String(r.compositeScore),
      r.grade,
    ]),
    styles: { fontSize: 7.6, cellPadding: 2, halign: 'center' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'left', fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 14, right: 14 },
  });

  const endY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 80) + 12;
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Evaluasi oleh: ${preparedBy}`, 14, endY + 12);
  doc.line(pageWidth - 78, endY + 11, pageWidth - 14, endY + 11);
  doc.setFont('helvetica', 'bold');
  doc.text('Manager Engineering', pageWidth - 46, endY + 16, { align: 'center' });

  doc.save(`Scorecard_Staff_Engineering_${formatIsoDateLocal(new Date())}.pdf`);
}

export function exportActionTrackerPdf(items: UnifiedActionItem[], preparedBy: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('TRACKER KOMITMEN & ACTION ITEM LINTAS-MODUL', 14, 10);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Total: ${items.length} item  |  Dicetak: ${formatTimestampDateTime(new Date().toISOString())}`, 14, 16);

  autoTable(doc, {
    startY: 28,
    head: [['No', 'Sumber', 'Tindak Lanjut / Komitmen', 'SPK', 'PIC', 'Target', 'Prioritas', 'Status']],
    body: items.map((a, i) => [
      String(i + 1),
      a.source,
      a.title,
      a.relatedSpk || '-',
      a.pic,
      a.dueDate || '-',
      a.priority,
      a.status === 'done' ? 'Selesai' : a.isOverdue ? 'Overdue' : a.status === 'in_progress' ? 'Proses' : 'Open',
    ]),
    styles: { fontSize: 7.2, cellPadding: 1.9, overflow: 'linebreak' },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { cellWidth: 9, halign: 'center' }, 2: { cellWidth: 95 } },
    margin: { left: 14, right: 14 },
  });

  const endY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 80) + 10;
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(`Disusun oleh: ${preparedBy}`, 14, endY + 8);
  doc.save(`Tracker_Komitmen_Engineering_${formatIsoDateLocal(new Date())}.pdf`);
}
