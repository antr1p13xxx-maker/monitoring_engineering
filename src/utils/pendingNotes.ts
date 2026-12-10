import { ChecklistKey, EngineeringProject, ProjectPendingNote } from '../types/engineering';
import { CHECKLIST_KEYS } from '../data/initialData';

const EXTRA_NOTE_CATEGORIES = [
  'Pengadaan / PO Material',
  'Konfirmasi Kastamer',
  'Produksi / Assembly',
  'Lainnya'
];

export function getPendingNoteCategories(activeChecklistKeys?: ChecklistKey[]): string[] {
  const baseKeys =
    activeChecklistKeys && activeChecklistKeys.length > 0 ? activeChecklistKeys : CHECKLIST_KEYS;
  const ordered = ['list material', ...baseKeys, ...EXTRA_NOTE_CATEGORIES];
  const seen = new Set<string>();
  const result: string[] = [];
  ordered.forEach((cat) => {
    const trimmed = String(cat || '').trim();
    if (!trimmed) return;
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(trimmed);
    }
  });
  return result;
}

/**
 * Sanitizes pending notes so no `undefined` properties ever leak into Firestore.
 */
export function normalizePendingNotes(raw?: ProjectPendingNote[] | null): ProjectPendingNote[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: ProjectPendingNote[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const noteText = String(item.note || '').trim();
    if (!noteText) return;
    const category = String(item.category || 'Lainnya').trim() || 'Lainnya';
    const status: 'open' | 'resolved' = item.status === 'resolved' ? 'resolved' : 'open';
    const createdAt = String(item.createdAt || '').trim() || new Date().toISOString();
    const entry: ProjectPendingNote = {
      id: String(item.id || '').trim() || `pn_${Date.now()}_${index}`,
      category,
      note: noteText,
      status,
      createdAt,
      ...(item.createdBy && String(item.createdBy).trim()
        ? { createdBy: String(item.createdBy).trim() }
        : {}),
      ...(status === 'resolved' && item.resolvedAt && String(item.resolvedAt).trim()
        ? { resolvedAt: String(item.resolvedAt).trim() }
        : {}),
      ...(status === 'resolved' && item.resolvedBy && String(item.resolvedBy).trim()
        ? { resolvedBy: String(item.resolvedBy).trim() }
        : {})
    };
    cleaned.push(entry);
  });
  return cleaned;
}

export function getProjectPendingNotes(
  project?: Pick<EngineeringProject, 'pendingNotes'> | null
): ProjectPendingNote[] {
  return normalizePendingNotes(project?.pendingNotes);
}

export function getOpenPendingNotes(
  project?: Pick<EngineeringProject, 'pendingNotes'> | null
): ProjectPendingNote[] {
  return getProjectPendingNotes(project).filter((n) => n.status === 'open');
}

export function getResolvedPendingNotes(
  project?: Pick<EngineeringProject, 'pendingNotes'> | null
): ProjectPendingNote[] {
  return getProjectPendingNotes(project).filter((n) => n.status === 'resolved');
}

export function createPendingNote(params: {
  category: string;
  note: string;
  createdBy?: string;
}): ProjectPendingNote {
  return {
    id: `pn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    category: String(params.category || 'Lainnya').trim() || 'Lainnya',
    note: String(params.note || '').trim(),
    status: 'open',
    createdAt: new Date().toISOString(),
    ...(params.createdBy && params.createdBy.trim()
      ? { createdBy: params.createdBy.trim() }
      : {})
  };
}

export function formatPendingNoteTimestamp(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function formatPendingNotesForExport(
  project?: Pick<EngineeringProject, 'pendingNotes'> | null
): string {
  const openNotes = getOpenPendingNotes(project);
  if (openNotes.length === 0) return '';
  return openNotes.map((n) => `[Pending - ${n.category}] ${n.note}`).join('; ');
}
