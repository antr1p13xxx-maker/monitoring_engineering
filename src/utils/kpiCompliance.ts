import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Audit5rItem,
  Audit5rMonthRecord,
  FiveRPillar,
  HseBriefingRecord,
  HseIncidentRecord,
  KpiComplianceWorkspace,
  SopAuditItem,
  SopAuditMonthRecord,
  TrainingRecord,
} from '../types/engineering';

export const FIVE_R_PILLARS: FiveRPillar[] = ['Ringkas', 'Rapi', 'Resik', 'Rawat', 'Rajin'];

export function getDefault5rItems(): Audit5rItem[] {
  return [
    { id: '5r_1', pillar: 'Ringkas', criterion: 'Area kerja bebas dari dokumen/part tidak terpakai', score: 100, note: '' },
    { id: '5r_2', pillar: 'Ringkas', criterion: 'File CAD & folder kerja digital tersortir rapi tanpa duplikat', score: 100, note: '' },
    { id: '5r_3', pillar: 'Rapi', criterion: 'Alat ukur, sampel part & dokumen memiliki tempat/label tetap', score: 100, note: '' },
    { id: '5r_4', pillar: 'Rapi', criterion: 'Kabel komputer, meja kerja & kursi tertata aman', score: 100, note: '' },
    { id: '5r_5', pillar: 'Resik', criterion: 'Meja, monitor, keyboard & area printer bersih dari debu', score: 100, note: '' },
    { id: '5r_6', pillar: 'Resik', criterion: 'Lantai, tempat sampah & area arsip bersih setiap akhir shift', score: 100, note: '' },
    { id: '5r_7', pillar: 'Rawat', criterion: 'Standar penataan 5R tertulis & dipajang jelas di area kerja', score: 100, note: '' },
    { id: '5r_8', pillar: 'Rawat', criterion: 'Jadwal piket / inspeksi 5R mingguan dijalankan konsisten', score: 100, note: '' },
    { id: '5r_9', pillar: 'Rajin', criterion: 'Seluruh staff menjalankan kebiasaan 5R tanpa perlu diingatkan', score: 100, note: '' },
    { id: '5r_10', pillar: 'Rajin', criterion: 'Temuan 5R bulan sebelumnya sudah ditindaklanjuti', score: 100, note: '' },
  ];
}

export function getDefaultSopItems(): SopAuditItem[] {
  return [
    { id: 'sop_1', clause: 'ISO 7.5', criterion: 'Penamaan file CAD, nomor revisi & folder sesuai standar perusahaan', status: 'sesuai', findingNote: '', pic: '' },
    { id: 'sop_2', clause: 'ISO 8.3', criterion: 'Approval desain / drawing lengkap sebelum dirilis ke produksi', status: 'sesuai', findingNote: '', pic: '' },
    { id: 'sop_3', clause: 'ISO 8.3', criterion: 'Riwayat perubahan / revisi drawing tercatat pada etiket & log', status: 'sesuai', findingNote: '', pic: '' },
    { id: 'sop_4', clause: 'SOP-ENG-01', criterion: 'Checklist monitoring SPK & jadwal tahap diperbarui rutin', status: 'sesuai', findingNote: '', pic: '' },
    { id: 'sop_5', clause: 'SOP-ENG-02', criterion: 'Serah terima standard part memiliki bukti / tanda tangan jelas', status: 'sesuai', findingNote: '', pic: '' },
    { id: 'sop_6', clause: 'ISO 8.7', criterion: 'Error/revisi desain dari produksi atau customer tercatat & dianalisis', status: 'sesuai', findingNote: '', pic: '' },
    { id: 'sop_7', clause: 'ISO 7.5', criterion: 'Backup data desain / cloud tersinkronisasi sesuai jadwal', status: 'sesuai', findingNote: '', pic: '' },
    { id: 'sop_8', clause: 'SOP-K3', criterion: 'Staff mematuhi prosedur K3 & APD saat kunjungan ke shop floor', status: 'sesuai', findingNote: '', pic: '' },
  ];
}

export function normalizeKpiComplianceWorkspace(raw?: unknown): KpiComplianceWorkspace {
  const empty: KpiComplianceWorkspace = {
    audit5r: [],
    hseIncidents: [],
    hseBriefings: [],
    trainings: [],
    trainingTargetHoursByMonth: {},
    defaultTrainingTargetHours: 8,
    sopAudits: [],
  };
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Partial<KpiComplianceWorkspace>;
  return {
    audit5r: Array.isArray(obj.audit5r) ? (obj.audit5r as Audit5rMonthRecord[]) : [],
    hseIncidents: Array.isArray(obj.hseIncidents) ? (obj.hseIncidents as HseIncidentRecord[]) : [],
    hseBriefings: Array.isArray(obj.hseBriefings) ? (obj.hseBriefings as HseBriefingRecord[]) : [],
    trainings: Array.isArray(obj.trainings) ? (obj.trainings as TrainingRecord[]) : [],
    trainingTargetHoursByMonth:
      obj.trainingTargetHoursByMonth && typeof obj.trainingTargetHoursByMonth === 'object'
        ? { ...obj.trainingTargetHoursByMonth }
        : {},
    defaultTrainingTargetHours:
      typeof obj.defaultTrainingTargetHours === 'number' && obj.defaultTrainingTargetHours > 0
        ? obj.defaultTrainingTargetHours
        : 8,
    sopAudits: Array.isArray(obj.sopAudits) ? (obj.sopAudits as SopAuditMonthRecord[]) : [],
    updatedBy: obj.updatedBy,
    updatedAt: obj.updatedAt,
  };
}

export function getTrainingTargetHours(
  ws: KpiComplianceWorkspace,
  year: string,
  monthShort: string
): number {
  const key = `${year}_${monthShort}`;
  const v = ws.trainingTargetHoursByMonth?.[key];
  if (typeof v === 'number' && v > 0) return v;
  return ws.defaultTrainingTargetHours > 0 ? ws.defaultTrainingTargetHours : 8;
}

/**
 * KPI #6: 5R — average score across all items (0..100%)
 */
export function compute5rMonthScore(
  ws: KpiComplianceWorkspace,
  year: string,
  monthShort: string
): number | null {
  const rec = ws.audit5r.find((r) => r.year === year && r.month === monthShort);
  if (!rec || !Array.isArray(rec.items) || rec.items.length === 0) return null;
  const total = rec.items.reduce((sum, it) => sum + Math.max(0, Math.min(100, Number(it.score) || 0)), 0);
  return Math.round(total / rec.items.length);
}

/**
 * KPI #7: HSE — counts 'ringan' + 'berat' accidents (near_miss does NOT add to accident count).
 * Returns null if neither briefings nor incidents have been logged for that month.
 */
export function computeHseMonthScore(
  ws: KpiComplianceWorkspace,
  year: string,
  monthShort: string
): number | null {
  const incidents = ws.hseIncidents.filter((r) => r.year === year && r.month === monthShort);
  const briefings = ws.hseBriefings.filter((r) => r.year === year && r.month === monthShort);
  if (incidents.length === 0 && briefings.length === 0) return null;
  return incidents.filter((r) => r.type === 'ringan' || r.type === 'berat').length;
}

/**
 * KPI #8: Pengembangan Karyawan — completed training hours / target hours * 100% (capped at 100%)
 */
export function computeTrainingMonthScore(
  ws: KpiComplianceWorkspace,
  year: string,
  monthShort: string
): number | null {
  const monthTrainings = ws.trainings.filter((r) => r.year === year && r.month === monthShort);
  if (monthTrainings.length === 0) return null;
  const completedHours = monthTrainings
    .filter((r) => r.status === 'selesai')
    .reduce((sum, r) => sum + (Number(r.durationHours) || 0), 0);
  const target = getTrainingTargetHours(ws, year, monthShort);
  return Math.min(100, Math.round((completedHours / Math.max(1, target)) * 100));
}

/**
 * KPI #9: Kesesuaian SOP — (sesuai / non-N/A items) * 100%
 */
export function computeSopMonthScore(
  ws: KpiComplianceWorkspace,
  year: string,
  monthShort: string
): number | null {
  const rec = ws.sopAudits.find((r) => r.year === year && r.month === monthShort);
  if (!rec || !Array.isArray(rec.items) || rec.items.length === 0) return null;
  const assessed = rec.items.filter((i) => i.status !== 'na');
  if (assessed.length === 0) return null;
  const sesuaiCount = assessed.filter((i) => i.status === 'sesuai').length;
  return Math.round((sesuaiCount / assessed.length) * 100);
}

export function exportKpiCompliancePdf(params: {
  category: 'audit5r' | 'hseLog' | 'trainingLog' | 'sopAudit';
  ws: KpiComplianceWorkspace;
  year: string;
  monthShort: string;
  monthFull: string;
  preparedBy: string;
}): void {
  const { category, ws, year, monthShort, monthFull, preparedBy } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const printed = new Date().toISOString().slice(0, 10);

  const titleMap = {
    audit5r: 'LAPORAN AUDIT 5R BULANAN (KPI #6)',
    hseLog: 'LAPORAN LOG HSE & SAFETY BRIEFING (KPI #7)',
    trainingLog: 'LAPORAN PENGEMBANGAN KARYAWAN / TRAINING (KPI #8)',
    sopAudit: 'LAPORAN AUDIT KEPATUHAN SOP / ISO (KPI #9)',
  };

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 23, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(titleMap[category], 14, 10);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Divisi Engineering  |  Periode: ${monthFull} ${year}`, 14, 16.5);
  doc.text(`Dicetak: ${printed}`, pageWidth - 14, 16.5, { align: 'right' });

  let cursorY = 30;

  if (category === 'audit5r') {
    const rec = ws.audit5r.find((r) => r.year === year && r.month === monthShort);
    const score = compute5rMonthScore(ws, year, monthShort);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Skor 5R: ${score !== null ? `${score}%` : 'Belum dinilai'}  |  Auditor: ${rec?.auditor || '-'}  |  Tanggal: ${rec?.auditDate || '-'}`, 14, cursorY);
    autoTable(doc, {
      startY: cursorY + 4,
      head: [['No', 'Pilar', 'Kriteria Pemeriksaan 5R', 'Skor (%)', 'Catatan']],
      body: (rec?.items || getDefault5rItems()).map((it, i) => [String(i + 1), it.pillar, it.criterion, `${it.score}%`, it.note || '-']),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255] },
      margin: { left: 14, right: 14 },
    });
  } else if (category === 'hseLog') {
    const incidents = ws.hseIncidents.filter((r) => r.year === year && r.month === monthShort);
    const briefings = ws.hseBriefings.filter((r) => r.year === year && r.month === monthShort);
    const score = computeHseMonthScore(ws, year, monthShort);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Jumlah Accident: ${score !== null ? score : 'Belum ada log'}  |  Near-Miss: ${incidents.filter((i) => i.type === 'near_miss').length}  |  Safety Briefing: ${briefings.length} sesi`, 14, cursorY);

    doc.setFontSize(8.5);
    doc.text('A. Daftar Insiden / Near-Miss', 14, cursorY + 7);
    autoTable(doc, {
      startY: cursorY + 9.5,
      head: [['Tanggal', 'Jenis', 'Lokasi', 'Kronologi', 'Tindakan', 'Status']],
      body:
        incidents.length > 0
          ? incidents.map((x) => [x.date, x.type === 'near_miss' ? 'Near-Miss' : x.type === 'ringan' ? 'Ringan' : 'Berat', x.location, x.description, x.actionTaken, x.status === 'closed' ? 'Selesai' : 'Open'])
          : [['-', '-', '-', 'Tidak ada insiden tercatat bulan ini.', '-', '-']],
      styles: { fontSize: 7.2, cellPadding: 1.9 },
      headStyles: { fillColor: [225, 29, 72], textColor: [255, 255, 255] },
      margin: { left: 14, right: 14 },
    });

    const nextY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 70) + 8;
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('B. Safety Briefing Bulanan', 14, nextY);
    autoTable(doc, {
      startY: nextY + 2.5,
      head: [['Tanggal', 'Topik Briefing', 'Pemateri', 'Peserta']],
      body:
        briefings.length > 0
          ? briefings.map((b) => [b.date, b.topic, b.presenter, b.attendees.join(', ') || '-'])
          : [['-', 'Belum ada safety briefing tercatat bulan ini.', '-', '-']],
      styles: { fontSize: 7.2, cellPadding: 1.9 },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
      margin: { left: 14, right: 14 },
    });
  } else if (category === 'trainingLog') {
    const trainings = ws.trainings.filter((r) => r.year === year && r.month === monthShort);
    const target = getTrainingTargetHours(ws, year, monthShort);
    const score = computeTrainingMonthScore(ws, year, monthShort);
    const doneHours = trainings.filter((t) => t.status === 'selesai').reduce((s, t) => s + (Number(t.durationHours) || 0), 0);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Capaian Training: ${score !== null ? `${score}%` : 'Belum ada data'}  (${doneHours} / ${target} jam selesai)`, 14, cursorY);
    autoTable(doc, {
      startY: cursorY + 4,
      head: [['Tanggal', 'Topik Pelatihan', 'Jenis', 'Trainer', 'Jam', 'Peserta', 'Status']],
      body:
        trainings.length > 0
          ? trainings.map((t) => [t.date, t.topic, t.type, t.trainer, `${t.durationHours}j`, t.participants.join(', ') || '-', t.status === 'selesai' ? 'Selesai' : 'Terjadwal'])
          : [['-', 'Belum ada pelatihan tercatat bulan ini.', '-', '-', '-', '-', '-']],
      styles: { fontSize: 7.2, cellPadding: 1.9 },
      headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255] },
      margin: { left: 14, right: 14 },
    });
  } else {
    const rec = ws.sopAudits.find((r) => r.year === year && r.month === monthShort);
    const score = computeSopMonthScore(ws, year, monthShort);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Kesesuaian SOP: ${score !== null ? `${score}%` : 'Belum diaudit'}  |  Auditor: ${rec?.auditor || '-'}  |  Tanggal: ${rec?.auditDate || '-'}`, 14, cursorY);
    autoTable(doc, {
      startY: cursorY + 4,
      head: [['No', 'Klausul', 'Kriteria Audit SOP', 'Status', 'Temuan / Catatan', 'PIC']],
      body: (rec?.items || getDefaultSopItems()).map((it, i) => [
        String(i + 1),
        it.clause,
        it.criterion,
        it.status === 'sesuai' ? 'Sesuai' : it.status === 'tidak_sesuai' ? 'Tidak Sesuai' : 'N/A',
        it.findingNote || '-',
        it.pic || '-',
      ]),
      styles: { fontSize: 7.2, cellPadding: 1.9 },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
      margin: { left: 14, right: 14 },
    });
  }

  const endY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120) + 14;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Disiapkan oleh: ${preparedBy}`, 14, endY + 12);
  doc.line(pageWidth - 74, endY + 11, pageWidth - 14, endY + 11);
  doc.setFont('helvetica', 'bold');
  doc.text('Manager Engineering', pageWidth - 44, endY + 16, { align: 'center' });

  doc.save(`KPI_${category}_${monthFull}_${year}.pdf`);
}
