import {
  ChecklistKey,
  MonitoringColumnConfig,
  MonitoringColumnGroup,
  MonitoringColumnInputType,
} from '../types/engineering';

export const MONITORING_COLUMNS_STORAGE_KEY = 'eng_monitoring_columns_v1';

export const DEFAULT_CHECKLIST_KEY_LIST: readonly string[] = [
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
  'penawaran',
] as const;

export const DEFAULT_MONITORING_COLUMNS: MonitoringColumnConfig[] = [
  { id: 'col_no', key: '__no__', label: 'No', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 48, align: 'center' },
  { id: 'col_bulan', key: 'Bulan', label: 'Bulan', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 90, align: 'center' },
  { id: 'col_spk', key: 'SPK', label: 'SPK', group: 'core', inputType: 'system', visible: true, locked: true, frozenWidthPx: 156, align: 'left' },
  { id: 'col_po', key: 'Nomor PO', label: 'Nomor PO', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 115, align: 'left' },
  { id: 'col_customer', key: 'Customer', label: 'Customer', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 160, align: 'left' },
  { id: 'col_status', key: 'Status', label: 'Status', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 110, align: 'center' },
  { id: 'col_delivery', key: 'Delivery Time', label: 'Delivery Time', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 115, align: 'center' },
  { id: 'col_project', key: 'Nama Project', label: 'Nama Project', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 220, align: 'left' },
  { id: 'col_pic', key: 'PIC', label: 'PIC', group: 'core', inputType: 'system', visible: true, frozenWidthPx: 110, align: 'left' },

  { id: 'col_qty', key: 'Qty Drawing', label: 'Qty Drawing', group: 'core', inputType: 'system', visible: true, align: 'right' },
  { id: 'col_req_date', key: 'Permintaan Drawing/Design', label: 'Permintaan Drawing/Design', group: 'core', inputType: 'system', visible: true, align: 'center' },
  { id: 'col_target_design', key: 'Target Design', label: 'Target Design', group: 'core', inputType: 'system', visible: true, align: 'center' },
  { id: 'col_finish_date', key: 'Tanggal Penyelesaian', label: 'Tanggal Penyelesaian', group: 'core', inputType: 'system', visible: true, align: 'center' },
  { id: 'col_cad_pdf', key: '__cad__', label: 'File CAD / PDF', group: 'core', inputType: 'system', visible: true, align: 'center' },
  { id: 'col_progress', key: '__progress__', label: 'Progress Checklist', group: 'core', inputType: 'system', visible: true, align: 'center' },

  ...DEFAULT_CHECKLIST_KEY_LIST.map((ck, idx) => ({
    id: `col_chk_${idx}_${ck.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    key: ck,
    label: ck,
    group: 'checklist' as MonitoringColumnGroup,
    inputType: 'checklist_date' as MonitoringColumnInputType,
    visible: true,
    isDefaultChecklist: true,
    align: 'center' as const,
  })),

  { id: 'col_keterangan', key: 'keterangan', label: 'Keterangan', group: 'core', inputType: 'system', visible: true, align: 'left' },
  { id: 'col_action', key: '__action__', label: 'Aksi', group: 'core', inputType: 'system', visible: true, locked: true, align: 'center' },
];

const RESERVED_KEYS_LOWER = new Set<string>([
  'no',
  '__no__',
  'bulan',
  'spk',
  'nomor po',
  'customer',
  'status',
  'delivery time',
  'nama project',
  'pic',
  'qty drawing',
  'permintaan drawing/design',
  'target design',
  'tanggal penyelesaian',
  'aktual engineering',
  'file cad drive',
  'file cad / pdf',
  '__cad__',
  'progress checklist',
  '__progress__',
  'keterangan',
  'aksi',
  '__action__',
  'requiredchecklists',
  'lastmodifiedby',
  'lastmodifiedat',
  'updatedat',
]);

const LOCKED_COLUMN_KEYS = new Set<string>(['SPK', '__action__']);

const FROZEN_DEFAULT_WIDTHS = new Map<string, number>(
  DEFAULT_MONITORING_COLUMNS.filter((c) => typeof c.frozenWidthPx === 'number').map((c) => [
    c.key,
    c.frozenWidthPx as number,
  ])
);

export function cloneDefaultMonitoringColumns(): MonitoringColumnConfig[] {
  return DEFAULT_MONITORING_COLUMNS.map((c) => ({ ...c }));
}

export function normalizeMonitoringColumns(raw: unknown): MonitoringColumnConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return cloneDefaultMonitoringColumns();
  }

  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const normalized: MonitoringColumnConfig[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<MonitoringColumnConfig>;
    const key = String(item.key || '').trim();
    const label = String(item.label || key).trim();
    if (!key || !label) continue;
    if (seenKeys.has(key.toLowerCase())) continue;

    const idBase = String(item.id || `col_${key.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`).trim();
    let finalId = idBase || `col_${normalized.length}`;
    if (seenIds.has(finalId)) {
      finalId = `${finalId}_${normalized.length}`;
    }

    const isLocked = LOCKED_COLUMN_KEYS.has(key);
    const inputType: MonitoringColumnInputType =
      item.inputType === 'checklist_date' ||
      item.inputType === 'text' ||
      item.inputType === 'date' ||
      item.inputType === 'number' ||
      item.inputType === 'system'
        ? item.inputType
        : 'text';
    const group: MonitoringColumnGroup = item.group === 'checklist' ? 'checklist' : 'core';
    const defaultFrozen = FROZEN_DEFAULT_WIDTHS.get(key);

    seenIds.add(finalId);
    seenKeys.add(key.toLowerCase());

    normalized.push({
      id: finalId,
      key,
      label,
      group,
      inputType,
      visible: isLocked ? true : item.visible !== false,
      locked: isLocked,
      isCustom: Boolean(item.isCustom),
      isDefaultChecklist: Boolean(item.isDefaultChecklist),
      ...(typeof item.frozenWidthPx === 'number'
        ? {
            frozenWidthPx:
              key === 'SPK'
                ? Math.max(item.frozenWidthPx, 156)
                : key === 'Nama Project'
                ? Math.max(item.frozenWidthPx, 200)
                : item.frozenWidthPx,
          }
        : defaultFrozen
        ? { frozenWidthPx: defaultFrozen }
        : {}),
      align:
        item.align === 'left' || item.align === 'center' || item.align === 'right'
          ? item.align
          : inputType === 'number'
          ? 'right'
          : inputType === 'checklist_date' || inputType === 'date'
          ? 'center'
          : 'left',
    });
  }

  // Guarantee locked system columns (SPK & Aksi) always exist
  for (const def of DEFAULT_MONITORING_COLUMNS) {
    if (def.locked && !seenKeys.has(def.key.toLowerCase())) {
      if (def.key === 'SPK') {
        normalized.unshift({ ...def });
      } else {
        normalized.push({ ...def });
      }
      seenKeys.add(def.key.toLowerCase());
    }
  }

  // Keep Action column at the very end so sticky right action column always stays pinned on right
  const actionIdx = normalized.findIndex((c) => c.key === '__action__');
  if (actionIdx > -1 && actionIdx !== normalized.length - 1) {
    const [actionCol] = normalized.splice(actionIdx, 1);
    normalized.push(actionCol);
  }

  return normalized.length > 0 ? normalized : cloneDefaultMonitoringColumns();
}

export function sanitizeColumnKey(label: string): string {
  return label
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.\/\[\]~*\\]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

export function validateNewMonitoringColumn(
  label: string,
  existingColumns: MonitoringColumnConfig[]
): { valid: boolean; error?: string; cleanLabel: string; safeKey: string } {
  const cleanLabel = label.trim().replace(/\s+/g, ' ');
  if (!cleanLabel) {
    return { valid: false, error: 'Nama kolom tidak boleh kosong.', cleanLabel: '', safeKey: '' };
  }
  if (cleanLabel.length < 2) {
    return { valid: false, error: 'Nama kolom minimal 2 karakter.', cleanLabel, safeKey: '' };
  }
  if (cleanLabel.length > 48) {
    return { valid: false, error: 'Nama kolom maksimal 48 karakter.', cleanLabel, safeKey: '' };
  }

  const safeKey = sanitizeColumnKey(cleanLabel);
  if (!safeKey) {
    return { valid: false, error: 'Nama kolom harus mengandung huruf atau angka.', cleanLabel, safeKey: '' };
  }

  const lowerLabel = cleanLabel.toLowerCase();
  const lowerKey = safeKey.toLowerCase();

  if (RESERVED_KEYS_LOWER.has(lowerLabel) || RESERVED_KEYS_LOWER.has(lowerKey)) {
    return {
      valid: false,
      error: `Nama "${cleanLabel}" merupakan kolom bawaan sistem. Gunakan nama lain (misalnya "${cleanLabel} Tambahan").`,
      cleanLabel,
      safeKey,
    };
  }

  const duplicate = existingColumns.find(
    (c) => c.label.trim().toLowerCase() === lowerLabel || c.key.trim().toLowerCase() === lowerKey
  );
  if (duplicate) {
    return {
      valid: false,
      error: `Kolom "${duplicate.label}" sudah ada pada tabel.`,
      cleanLabel,
      safeKey,
    };
  }

  return { valid: true, cleanLabel, safeKey };
}

export function createCustomMonitoringColumn(params: {
  label: string;
  inputType: Exclude<MonitoringColumnInputType, 'system'>;
  group: MonitoringColumnGroup;
  existingColumns: MonitoringColumnConfig[];
}): { column?: MonitoringColumnConfig; error?: string } {
  const check = validateNewMonitoringColumn(params.label, params.existingColumns);
  if (!check.valid) {
    return { error: check.error };
  }

  const slug = check.safeKey.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32);
  const newCol: MonitoringColumnConfig = {
    id: `col_custom_${slug}_${Date.now().toString(36)}`,
    key: check.safeKey,
    label: check.cleanLabel,
    group: params.inputType === 'checklist_date' ? params.group : params.group,
    inputType: params.inputType,
    visible: true,
    locked: false,
    isCustom: true,
    align:
      params.inputType === 'number'
        ? 'right'
        : params.inputType === 'checklist_date' || params.inputType === 'date'
        ? 'center'
        : 'left',
  };

  return { column: newCol };
}

export function insertColumnAtDefaultPosition(
  columns: MonitoringColumnConfig[],
  newColumn: MonitoringColumnConfig
): MonitoringColumnConfig[] {
  const next = [...columns];
  if (newColumn.inputType === 'checklist_date' || newColumn.group === 'checklist') {
    // Insert right after the last checklist column (before Keterangan / Aksi)
    let lastChecklistIdx = -1;
    next.forEach((c, idx) => {
      if (c.group === 'checklist' || c.inputType === 'checklist_date') {
        lastChecklistIdx = idx;
      }
    });
    if (lastChecklistIdx >= 0) {
      next.splice(lastChecklistIdx + 1, 0, newColumn);
      return next;
    }
  }

  // Insert right before Keterangan or Aksi
  const ketIdx = next.findIndex((c) => c.key === 'keterangan');
  if (ketIdx >= 0) {
    next.splice(ketIdx, 0, newColumn);
    return next;
  }
  const actIdx = next.findIndex((c) => c.key === '__action__');
  if (actIdx >= 0) {
    next.splice(actIdx, 0, newColumn);
    return next;
  }
  next.push(newColumn);
  return next;
}

export function getActiveChecklistColumns(columns?: MonitoringColumnConfig[]): MonitoringColumnConfig[] {
  const list = columns && columns.length > 0 ? columns : DEFAULT_MONITORING_COLUMNS;
  return list.filter((c) => c.inputType === 'checklist_date' && c.visible !== false);
}

export function getActiveChecklistKeys(columns?: MonitoringColumnConfig[]): ChecklistKey[] {
  return getActiveChecklistColumns(columns).map((c) => c.key);
}

export function getCustomFormColumns(columns?: MonitoringColumnConfig[]): MonitoringColumnConfig[] {
  const list = columns && columns.length > 0 ? columns : DEFAULT_MONITORING_COLUMNS;
  return list.filter(
    (c) =>
      c.isCustom &&
      c.visible !== false &&
      (c.inputType === 'text' || c.inputType === 'date' || c.inputType === 'number')
  );
}

export function computeStickyColumnOffsets(
  visibleColumns: MonitoringColumnConfig[]
): Map<string, { leftPx: number; widthPx: number; isLastFrozen: boolean }> {
  const frozenCols = visibleColumns.filter((c) => typeof c.frozenWidthPx === 'number' && c.frozenWidthPx > 0);
  const map = new Map<string, { leftPx: number; widthPx: number; isLastFrozen: boolean }>();
  let accLeft = 0;

  frozenCols.forEach((col, idx) => {
    const w = col.frozenWidthPx as number;
    map.set(col.id, {
      leftPx: accLeft,
      widthPx: w,
      isLastFrozen: idx === frozenCols.length - 1,
    });
    accLeft += w;
  });

  return map;
}

export function loadMonitoringColumnsLocally(): MonitoringColumnConfig[] {
  try {
    const raw = localStorage.getItem(MONITORING_COLUMNS_STORAGE_KEY);
    if (!raw) return cloneDefaultMonitoringColumns();
    const parsed = JSON.parse(raw);
    return normalizeMonitoringColumns(parsed);
  } catch {
    return cloneDefaultMonitoringColumns();
  }
}

export function saveMonitoringColumnsLocally(columns: MonitoringColumnConfig[]): void {
  try {
    localStorage.setItem(MONITORING_COLUMNS_STORAGE_KEY, JSON.stringify(columns));
  } catch (err) {
    console.warn('Could not persist monitoring columns locally:', err);
  }
}
