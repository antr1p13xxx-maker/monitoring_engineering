import React, { useEffect, useMemo, useState } from 'react';
import {
  DesignFeedbackItem,
  EngineeringProject,
  ExecutiveCalibration,
  ReviewErrorItem,
  SpcChartType,
  SpcDataset,
  SpcSamplePoint,
  UserRole
} from '../types/engineering';
import {
  buildOperationalSpcSeries,
  computeSpcStatistics
} from '../utils/spcAndEightD';
import { SpcControlChart } from './SpcControlChart';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Check,
  FileDown,
  PenSquare,
  Plus,
  Save,
  Trash2,
  X
} from 'lucide-react';
import { useI18n } from '../utils/i18n';

interface SixSigmaSpcViewProps {
  userRole: UserRole;
  actorLabel: string;
  projects: EngineeringProject[];
  reviewErrorList: ReviewErrorItem[];
  feedbackList: DesignFeedbackItem[];
  calibration: ExecutiveCalibration;
  spcDatasets: SpcDataset[];
  onUpdateCalibration: (next: ExecutiveCalibration, msg?: string) => void;
  onSaveSpcDatasets: (nextDatasets: SpcDataset[], activityMessage?: string) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

function getCpkStatusText(cpk: number | null): { label: string; colorClass: string } {
  if (cpk === null) return { label: 'Butuh LSL/USL & Variansi', colorClass: 'text-slate-500' };
  if (cpk >= 1.67) return { label: 'Sangat Kapabel (≥ 1.67)', colorClass: 'text-emerald-700' };
  if (cpk >= 1.33) return { label: 'Kapabel Six Sigma (≥ 1.33)', colorClass: 'text-emerald-700' };
  if (cpk >= 1.0) return { label: 'Marginal (1.00 – 1.32)', colorClass: 'text-amber-700' };
  return { label: 'Tidak Kapabel (< 1.00)', colorClass: 'text-rose-700' };
}

export const SixSigmaSpcView: React.FC<SixSigmaSpcViewProps> = ({
  userRole,
  actorLabel,
  projects,
  reviewErrorList,
  feedbackList,
  calibration,
  spcDatasets,
  onUpdateCalibration,
  onSaveSpcDatasets,
  showToast
}) => {
  const { tx, tr } = useI18n();
  const [spcSourceMode, setSpcSourceMode] = useState<'operational' | 'qcManual'>('qcManual');
  const [opSeriesType, setOpSeriesType] = useState<'leadTime' | 'approval' | 'pchart'>('leadTime');

  // Inline editable USL for operational SPC
  const [uslLeadInput, setUslLeadInput] = useState<string>(String(calibration.spcLeadTimeUslDays));
  const [uslAppInput, setUslAppInput] = useState<string>(String(calibration.spcApprovalUslDays));

  useEffect(() => {
    setUslLeadInput(String(calibration.spcLeadTimeUslDays));
    setUslAppInput(String(calibration.spcApprovalUslDays));
  }, [calibration.spcLeadTimeUslDays, calibration.spcApprovalUslDays]);

  // Active custom QC dataset
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  useEffect(() => {
    if (spcDatasets.length > 0 && !spcDatasets.some((d) => d.id === selectedDatasetId)) {
      setSelectedDatasetId(spcDatasets[0].id);
    } else if (spcDatasets.length === 0 && selectedDatasetId) {
      setSelectedDatasetId('');
    }
  }, [spcDatasets, selectedDatasetId]);

  // Create / Edit Parameter Spec Modal
  const [isParamModalOpen, setIsParamModalOpen] = useState(false);
  const [editingParamId, setEditingParamId] = useState<string | null>(null);
  const [paramDraft, setParamDraft] = useState<{
    code: string;
    name: string;
    partOrProcess: string;
    chartType: SpcChartType;
    subgroupSize: number;
    unit: string;
    nominal: string;
    lsl: string;
    usl: string;
    notes: string;
  }>({
    code: 'SPC-001',
    name: '',
    partOrProcess: '',
    chartType: 'I-MR',
    subgroupSize: 3,
    unit: 'mm',
    nominal: '',
    lsl: '',
    usl: '',
    notes: ''
  });

  // Sample Input Form (Add or Edit sample inside active dataset)
  const [sampleLabel, setSampleLabel] = useState('');
  const [sampleDate, setSampleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sampleValuesText, setSampleValuesText] = useState('');
  const [sampleOperator, setSampleOperator] = useState('');
  const [sampleNote, setSampleNote] = useState('');
  const [batchPasteText, setBatchPasteText] = useState('');
  const [showBatchBox, setShowBatchBox] = useState(false);
  const [editingSampleId, setEditingSampleId] = useState<string | null>(null);

  // Operational SPC calculations
  const operationalSpc = useMemo(
    () => buildOperationalSpcSeries(projects, reviewErrorList, feedbackList, calibration),
    [projects, reviewErrorList, feedbackList, calibration]
  );

  // Active QC Manual Dataset & Statistics
  const activeDataset = useMemo(
    () => spcDatasets.find((d) => d.id === selectedDatasetId) || null,
    [spcDatasets, selectedDatasetId]
  );

  const activeDatasetStats = useMemo(() => {
    if (!activeDataset) return null;
    return computeSpcStatistics({
      samples: activeDataset.samples,
      chartType: activeDataset.chartType,
      subgroupSize: activeDataset.subgroupSize,
      lsl: activeDataset.lsl,
      usl: activeDataset.usl,
      floorZeroLcl: false
    });
  }, [activeDataset]);

  const handleSaveOperationalUsl = () => {
    const lt = Math.max(1, Math.min(120, Math.round(Number(uslLeadInput) || 14)));
    const ap = Math.max(1, Math.min(60, Math.round(Number(uslAppInput) || 7)));
    onUpdateCalibration(
      {
        ...calibration,
        spcLeadTimeUslDays: lt,
        spcApprovalUslDays: ap
      },
      `Perbarui batas USL SPC Operasional (Lead Time ${lt} hr, Approval ${ap} hr)`
    );
    showToast('Batas toleransi USL SPC operasional berhasil disimpan.');
  };

  const openCreateParamModal = () => {
    const nextNum = spcDatasets.length + 1;
    setEditingParamId(null);
    setParamDraft({
      code: `SPC-${String(nextNum).padStart(3, '0')}`,
      name: '',
      partOrProcess: '',
      chartType: 'I-MR',
      subgroupSize: 3,
      unit: 'mm',
      nominal: '',
      lsl: '',
      usl: '',
      notes: ''
    });
    setIsParamModalOpen(true);
  };

  const openEditParamModal = (ds: SpcDataset) => {
    setEditingParamId(ds.id);
    setParamDraft({
      code: ds.code,
      name: ds.name,
      partOrProcess: ds.partOrProcess,
      chartType: ds.chartType,
      subgroupSize: ds.subgroupSize,
      unit: ds.unit,
      nominal: ds.nominal !== undefined ? String(ds.nominal) : '',
      lsl: ds.lsl !== undefined ? String(ds.lsl) : '',
      usl: ds.usl !== undefined ? String(ds.usl) : '',
      notes: ds.notes || ''
    });
    setIsParamModalOpen(true);
  };

  const handleSaveParamModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paramDraft.name.trim() || !paramDraft.partOrProcess.trim()) {
      showToast('Nama Parameter dan Part/Proses wajib diisi.', 'error');
      return;
    }

    const parseOpt = (s: string): number | undefined => {
      if (!s.trim()) return undefined;
      const n = Number(s);
      return Number.isFinite(n) ? n : undefined;
    };
    const lsl = parseOpt(paramDraft.lsl);
    const usl = parseOpt(paramDraft.usl);
    const nominal = parseOpt(paramDraft.nominal);
    if (lsl !== undefined && usl !== undefined && lsl >= usl) {
      showToast('Nilai LSL harus lebih kecil dari USL.', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const existing = editingParamId
      ? spcDatasets.find((d) => d.id === editingParamId)
      : undefined;

    const nextDataset: SpcDataset = {
      id: existing ? existing.id : `spc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: paramDraft.code.trim() || `SPC-${String(spcDatasets.length + 1).padStart(3, '0')}`,
      name: paramDraft.name.trim(),
      partOrProcess: paramDraft.partOrProcess.trim(),
      chartType: paramDraft.chartType,
      subgroupSize: paramDraft.chartType === 'I-MR' ? 1 : Math.min(5, Math.max(2, paramDraft.subgroupSize)),
      unit: paramDraft.unit.trim() || 'mm',
      nominal,
      lsl,
      usl,
      samples: existing ? existing.samples : [],
      notes: paramDraft.notes.trim(),
      createdBy: existing?.createdBy || actorLabel,
      createdAt: existing?.createdAt || nowIso,
      updatedBy: actorLabel,
      updatedAt: nowIso
    };

    const nextList = editingParamId
      ? spcDatasets.map((d) => (d.id === editingParamId ? nextDataset : d))
      : [nextDataset, ...spcDatasets];

    onSaveSpcDatasets(
      nextList,
      editingParamId
        ? `Edit parameter SPC ${nextDataset.code} (${nextDataset.name})`
        : `Tambah parameter SPC baru ${nextDataset.code} (${nextDataset.name})`
    );
    setSelectedDatasetId(nextDataset.id);
    setIsParamModalOpen(false);
    showToast(`Parameter SPC ${nextDataset.code} berhasil disimpan.`);
  };

  const handleDeleteDataset = (ds: SpcDataset) => {
    const nextList = spcDatasets.filter((d) => d.id !== ds.id);
    onSaveSpcDatasets(nextList, `Hapus parameter SPC ${ds.code} (${ds.name})`);
    showToast(`Parameter SPC ${ds.code} dihapus.`, 'info');
  };

  const resetSampleForm = () => {
    setEditingSampleId(null);
    setSampleLabel('');
    setSampleDate(new Date().toISOString().slice(0, 10));
    setSampleValuesText('');
    setSampleOperator('');
    setSampleNote('');
  };

  const handleEditSampleRow = (pt: SpcSamplePoint) => {
    setEditingSampleId(pt.id);
    setSampleLabel(pt.label);
    setSampleDate(pt.timestamp || new Date().toISOString().slice(0, 10));
    setSampleValuesText(pt.values.join(', '));
    setSampleOperator(pt.operator || '');
    setSampleNote(pt.note || '');
  };

  const handleSaveSampleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDataset) return;

    const parsedVals = sampleValuesText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => Number(s.replace(',', '.')))
      .filter((n) => Number.isFinite(n));

    if (parsedVals.length === 0) {
      showToast('Masukkan minimal satu nilai angka pengukuran yang valid.', 'error');
      return;
    }
    if (activeDataset.chartType === 'I-MR' && parsedVals.length > 1) {
      showToast(
        'Mode I-MR memakai 1 nilai per titik (nilai rata-rata subgroup akan digunakan jika lebih dari 1, atau gunakan mode Batch).',
        'info'
      );
    }

    const nowIso = new Date().toISOString();
    const nextIdx = activeDataset.samples.length + 1;
    const cleanValues =
      activeDataset.chartType === 'I-MR' ? [parsedVals[0]] : parsedVals.slice(0, 5);

    const newSample: SpcSamplePoint = {
      id: editingSampleId || `pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: sampleLabel.trim() || `#${nextIdx}`,
      timestamp: sampleDate || nowIso.slice(0, 10),
      values: cleanValues,
      operator: sampleOperator.trim(),
      note: sampleNote.trim()
    };

    const nextSamples = editingSampleId
      ? activeDataset.samples.map((s) => (s.id === editingSampleId ? newSample : s))
      : [...activeDataset.samples, newSample];

    const updatedDataset: SpcDataset = {
      ...activeDataset,
      samples: nextSamples,
      updatedBy: actorLabel,
      updatedAt: nowIso
    };

    onSaveSpcDatasets(
      spcDatasets.map((d) => (d.id === activeDataset.id ? updatedDataset : d)),
      editingSampleId
        ? `Edit titik sampel SPC ${activeDataset.code} (${newSample.label})`
        : `Input sampel baru SPC ${activeDataset.code} (${newSample.label})`
    );
    resetSampleForm();
    showToast(
      editingSampleId
        ? `Sampel ${newSample.label} diperbarui.`
        : `Sampel ${newSample.label} ditambahkan ke ${activeDataset.code}.`
    );
  };

  const handleBatchImport = () => {
    if (!activeDataset) return;
    const lines = batchPasteText
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      showToast('Tempelkan angka pengukuran terlebih dahulu.', 'error');
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const added: SpcSamplePoint[] = [];
    let counter = activeDataset.samples.length + 1;

    if (activeDataset.chartType === 'I-MR') {
      // Every token separated by newline, comma, semicolon, or tab is one individual sample point
      lines.forEach((line) => {
        const nums = line
          .split(/[\t,; ]+/)
          .map((x) => Number(x.trim()))
          .filter((n) => Number.isFinite(n));
        nums.forEach((n) => {
          added.push({
            id: `pt_${Date.now()}_${counter}_${Math.random().toString(36).slice(2, 5)}`,
            label: `#${counter}`,
            timestamp: todayStr,
            values: [n],
            operator: sampleOperator.trim()
          });
          counter += 1;
        });
      });
    } else {
      // Each line is one subgroup (e.g., "10.01, 10.02, 10.00")
      lines.forEach((line) => {
        const nums = line
          .split(/[\t,; ]+/)
          .map((x) => Number(x.trim()))
          .filter((n) => Number.isFinite(n));
        if (nums.length > 0) {
          added.push({
            id: `pt_${Date.now()}_${counter}_${Math.random().toString(36).slice(2, 5)}`,
            label: `SG-${counter}`,
            timestamp: todayStr,
            values: nums.slice(0, 5),
            operator: sampleOperator.trim()
          });
          counter += 1;
        }
      });
    }

    if (added.length === 0) {
      showToast('Tidak ada angka valid yang terbaca dari teks tempel.', 'error');
      return;
    }

    const updatedDataset: SpcDataset = {
      ...activeDataset,
      samples: [...activeDataset.samples, ...added],
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString()
    };

    onSaveSpcDatasets(
      spcDatasets.map((d) => (d.id === activeDataset.id ? updatedDataset : d)),
      `Import batch ${added.length} sampel ke ${activeDataset.code}`
    );
    setBatchPasteText('');
    setShowBatchBox(false);
    showToast(`${added.length} sampel pengukuran ditambahkan ke ${activeDataset.code}.`);
  };

  const handleDeleteSample = (sampleId: string, label: string) => {
    if (!activeDataset) return;
    const updatedDataset: SpcDataset = {
      ...activeDataset,
      samples: activeDataset.samples.filter((s) => s.id !== sampleId),
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString()
    };
    onSaveSpcDatasets(
      spcDatasets.map((d) => (d.id === activeDataset.id ? updatedDataset : d)),
      `Hapus sampel ${label} dari ${activeDataset.code}`
    );
    if (editingSampleId === sampleId) resetSampleForm();
    showToast(`Sampel ${label} dihapus.`, 'info');
  };

  const handleExportPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);

      if (spcSourceMode === 'qcManual' && activeDataset && activeDatasetStats) {
        doc.text(`LAPORAN SIX SIGMA SPC — ${activeDataset.code} (${activeDataset.name})`, 14, 13);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(
          `Part/Proses: ${activeDataset.partOrProcess} | Tipe: ${activeDataset.chartType} | Cp: ${activeDatasetStats.cp ?? '-'} | Cpk: ${activeDatasetStats.cpk ?? '-'} | Sigma: ${activeDatasetStats.sigmaLevel ?? '-'} | DPMO: ${activeDatasetStats.dpmo ?? '-'}`,
          14,
          19
        );
        autoTable(doc, {
          startY: 24,
          head: [['Label', 'Tanggal', 'Nilai Pengukuran', 'Rata-rata', activeDataset.chartType === 'I-MR' ? 'MR' : 'R', 'Operator', 'Status SPC']],
          body: activeDatasetStats.points.map((p) => [
            p.label,
            p.timestamp,
            p.rawValues.join(', '),
            `${p.primaryValue} ${activeDataset.unit}`,
            p.secondaryValue !== null ? `${p.secondaryValue}` : '-',
            p.operator || '-',
            p.isAlert ? [...p.outOfControlReasons, ...p.outOfSpecReasons].join('; ') : 'In Control'
          ]),
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
          margin: { left: 14, right: 14 }
        });
      } else {
        const stats = opSeriesType === 'approval' ? operationalSpc.approvalWaitSpc : operationalSpc.leadTimeSpc;
        doc.text('LAPORAN SIX SIGMA SPC OPERASIONAL ENGINEERING', 14, 13);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(
          `Seri: ${opSeriesType === 'approval' ? 'Waktu Tunggu Approval' : opSeriesType === 'pchart' ? 'p-Chart Proporsi Delay/Error' : 'Lead Time SPK'} | Manager: ${actorLabel}`,
          14,
          19
        );
        if (opSeriesType === 'pchart') {
          autoTable(doc, {
            startY: 24,
            head: [['Bulan', 'SPK Bermasalah', 'Total SPK', 'Proporsi %', 'UCL %', 'Status']],
            body: operationalSpc.monthlyDefectPChart.points.map((p) => [
              p.label,
              p.defects,
              p.sampleSize,
              `${(p.pValue * 100).toFixed(1)}%`,
              `${(p.ucl * 100).toFixed(1)}%`,
              p.isOutOfControl ? 'Out of Control' : 'Stabil'
            ]),
            theme: 'grid',
            headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
            bodyStyles: { fontSize: 7.5 },
            margin: { left: 14, right: 14 }
          });
        } else {
          autoTable(doc, {
            startY: 24,
            head: [['SPK', 'Tanggal', 'Durasi (Hari)', 'MR', 'PIC/Customer', 'Status SPC']],
            body: stats.points.map((p) => [
              p.label,
              p.timestamp,
              `${p.primaryValue} hr`,
              p.secondaryValue !== null ? `${p.secondaryValue}` : '-',
              p.operator || '-',
              p.isAlert ? [...p.outOfControlReasons, ...p.outOfSpecReasons].join('; ') : 'In Control'
            ]),
            theme: 'grid',
            headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8 },
            bodyStyles: { fontSize: 7.5 },
            margin: { left: 14, right: 14 }
          });
        }
      }

      doc.save(`Laporan_SixSigma_SPC_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('SPC PDF error:', err);
      showToast('Gagal mengekspor laporan PDF SPC.', 'error');
    }
  };

  if (userRole !== 'Manager') {
    return null;
  }

  const currentOpStats =
    opSeriesType === 'approval' ? operationalSpc.approvalWaitSpc : operationalSpc.leadTimeSpc;

  return (
    <div className="space-y-4">
      {/* Top Source Switcher Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="w-full sm:w-auto">
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:inline-flex items-stretch sm:items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSpcSourceMode('qcManual')}
              className={`min-w-0 min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold whitespace-normal sm:whitespace-nowrap text-center leading-tight transition-colors ${
                spcSourceMode === 'qcManual'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tr(`Input QC & Produksi (${spcDatasets.length})`, `QC & Production Input (${spcDatasets.length})`, `QC・製造測定入力 (${spcDatasets.length})`)}
            </button>
            <button
              type="button"
              onClick={() => setSpcSourceMode('operational')}
              className={`min-w-0 min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold whitespace-normal sm:whitespace-nowrap text-center leading-tight transition-colors ${
                spcSourceMode === 'operational'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tr('SPC Data Operasional Otomatis', 'Operational Auto SPC', '自動運用データSPC')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleExportPdf}
            className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">PDF SPC</span>
          </button>
          <button
            type="button"
            onClick={openCreateParamModal}
            className="min-w-0 w-full sm:w-auto min-h-[40px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{tr('Buat Parameter SPC Baru', 'New SPC Parameter', '新規SPC項目追加')}</span>
          </button>
        </div>
      </div>

      {/* ==================== MODE A: OPERATIONAL AUTO SPC ==================== */}
      {spcSourceMode === 'operational' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-2 pb-0.5 sm:pb-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setOpSeriesType('leadTime')}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
                  opSeriesType === 'leadTime'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tr('Lead Time SPK (I-MR)', 'SPK Lead Time (I-MR)', 'SPKリードタイム (I-MR)')}
              </button>
              <button
                type="button"
                onClick={() => setOpSeriesType('approval')}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
                  opSeriesType === 'approval'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tr('Tunggu Approval Customer (I-MR)', 'Customer Approval Wait (I-MR)', '顧客承認待ち日数 (I-MR)')}
              </button>
              <button
                type="button"
                onClick={() => setOpSeriesType('pchart')}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
                  opSeriesType === 'pchart'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tr('Proporsi Delay/Error Bulanan (p-Chart)', 'Monthly Delay/Error Rate (p-Chart)', '月次遅延・エラー率 (p管理図)')}
              </button>
            </div>

            {/* Editable USL Targets */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="text-slate-600 font-medium">{tr('USL Lead Time (hr):', 'Lead Time USL (d):', 'リードタイムUSL(日):')}</label>
              <input
                type="number"
                min={1}
                max={120}
                value={uslLeadInput}
                onChange={(e) => setUslLeadInput(e.target.value)}
                className="w-16 rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs text-slate-900"
              />
              <label className="text-slate-600 font-medium">{tr('USL Approval (hr):', 'Approval USL (d):', '承認待機USL(日):')}</label>
              <input
                type="number"
                min={1}
                max={60}
                value={uslAppInput}
                onChange={(e) => setUslAppInput(e.target.value)}
                className="w-16 rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs text-slate-900"
              />
              <button
                type="button"
                onClick={handleSaveOperationalUsl}
                className="min-h-[30px] px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{tr('Terapkan USL', 'Apply USL', 'USL適用')}</span>
              </button>
            </div>
          </div>

          {opSeriesType === 'pchart' ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Rata-rata Defect / Delay (p-bar)', 'Average Defect / Delay (p-bar)', '平均不良・遅延率 (p-bar)')}</p>
                  <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                    {(operationalSpc.monthlyDefectPChart.pBar * 100).toFixed(1)}%
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    {operationalSpc.monthlyDefectPChart.totalDefects}/{operationalSpc.monthlyDefectPChart.totalSamples} SPK
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Estimasi DPMO', 'Estimated DPMO', '推定 DPMO')}</p>
                  <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                    {operationalSpc.monthlyDefectPChart.dpmo.toLocaleString('id-ID')}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Defects Per Million Opportunities</p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Sigma Level (Z + 1.5)', 'Sigma Level (Z + 1.5)', 'シグマ水準 (Z + 1.5)')}</p>
                  <p className="text-2xl font-bold text-indigo-700 font-mono tabular-nums mt-1">
                    {operationalSpc.monthlyDefectPChart.sigmaLevel !== null
                      ? `${operationalSpc.monthlyDefectPChart.sigmaLevel} σ`
                      : '-'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{tr('Target kelas dunia: 6.0 σ', 'World-class target: 6.0 σ', '世界水準目標: 6.0 σ')}</p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Bulan Out-of-Control', 'Out-of-Control Months', '管理限界逸脱月')}</p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      operationalSpc.monthlyDefectPChart.outOfControlCount > 0
                        ? 'text-rose-600'
                        : 'text-emerald-700'
                    }`}
                  >
                    {operationalSpc.monthlyDefectPChart.outOfControlCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{tr('Melewati batas kontrol UCL', 'Exceeds UCL control limit', 'UCL管理上限を超過')}</p>
                </div>
              </div>

              <SpcControlChart mode="pchart" pChart={operationalSpc.monthlyDefectPChart} />
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Rata-rata Proses (CL) & UCL', 'Process Mean (CL) & UCL', '工程平均 (CL) & UCL')}</p>
                  <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                    {currentOpStats.clPrimary !== null ? tx(`${currentOpStats.clPrimary} hr`) : '-'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    UCL {currentOpStats.uclPrimary ?? '-'} · {currentOpStats.pointCount} SPK
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Kapabilitas Cpk / Ppk', 'Cpk / Ppk Capability', '工程能力 Cpk / Ppk')}</p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      getCpkStatusText(currentOpStats.cpk).colorClass
                    }`}
                  >
                    {currentOpStats.cpk !== null ? currentOpStats.cpk : '-'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {tx(getCpkStatusText(currentOpStats.cpk).label)}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Sigma Level & DPMO', 'Sigma Level & DPMO', 'シグマ水準 & DPMO')}</p>
                  <p className="text-2xl font-bold text-indigo-700 font-mono tabular-nums mt-1">
                    {currentOpStats.sigmaLevel !== null ? `${currentOpStats.sigmaLevel} σ` : '-'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    {currentOpStats.dpmo !== null
                      ? `${currentOpStats.dpmo.toLocaleString('id-ID')} DPMO`
                      : tr('Butuh data lengkap', 'Needs full data', 'データ不足')}
                  </p>
                </div>
                <div className="bg-white rounded-xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{tr('Titik Out-of-Control / Melebihi USL', 'Out-of-Control / Out-of-Spec Points', '管理限界外 / 規格超過点')}</p>
                  <p
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      currentOpStats.outOfControlCount + currentOpStats.outOfSpecCount > 0
                        ? 'text-rose-600'
                        : 'text-emerald-700'
                    }`}
                  >
                    {currentOpStats.outOfControlCount} / {currentOpStats.outOfSpecCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {tr('Out-of-control / di atas batas USL', 'Out-of-control / above USL', '管理限界外 / USL規格超過')}
                  </p>
                </div>
              </div>

              <SpcControlChart
                mode="variable"
                stats={currentOpStats}
                unit={tr('hr', 'd', '日')}
                lsl={0}
                usl={
                  opSeriesType === 'approval'
                    ? calibration.spcApprovalUslDays
                    : calibration.spcLeadTimeUslDays
                }
                title={
                  opSeriesType === 'approval'
                    ? tr('I-MR Control Chart — Waktu Tunggu Approval Customer (Konsep → APPROVAL)', 'I-MR Control Chart — Customer Approval Wait Time', 'I-MR 管理図 — 顧客承認待機時間')
                    : tr('I-MR Control Chart — Lead Time Penyelesaian SPK (Permintaan → Selesai)', 'I-MR Control Chart — SPK Completion Lead Time', 'I-MR 管理図 — SPK完了リードタイム')
                }
              />
            </>
          )}
        </div>
      )}

      {/* ==================== MODE B: QC & PRODUCTION INPUT SPC ==================== */}
      {spcSourceMode === 'qcManual' && (
        <div className="space-y-4">
          {spcDatasets.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
              <p className="text-xs text-slate-500">
                Belum ada parameter kontrol SPC QC/Produksi. Buat parameter baru (misal: Diameter Bore, Ketebalan Plat, Toleransi Panjang, atau Tekanan Uji) untuk mulai menginput pengukuran dan menghitung Cp/Cpk, UCL/LCL, &amp; Sigma Level secara real-time.
              </p>
              <button
                type="button"
                onClick={openCreateParamModal}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Parameter SPC Pertama</span>
              </button>
            </div>
          ) : (
            <>
              {/* Dataset Selector & Edit Specs Bar */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Pilih Parameter SPC"
                    value={activeDataset?.id || ''}
                    onChange={(e) => {
                      setSelectedDatasetId(e.target.value);
                      resetSampleForm();
                    }}
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900"
                  >
                    {spcDatasets.map((ds) => (
                      <option key={ds.id} value={ds.id}>
                        {ds.code} — {ds.name} ({ds.chartType} · {tx(`${ds.samples.length} sampel`)})
                      </option>
                    ))}
                  </select>

                  {activeDataset && (
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {activeDataset.partOrProcess} · {tx('Satuan (Unit)')}: {activeDataset.unit}
                      {activeDataset.lsl !== undefined ? ` · LSL ${activeDataset.lsl}` : ''}
                      {activeDataset.nominal !== undefined ? ` · Nom ${activeDataset.nominal}` : ''}
                      {activeDataset.usl !== undefined ? ` · USL ${activeDataset.usl}` : ''}
                    </span>
                  )}
                </div>

                {activeDataset && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditParamModal(activeDataset)}
                      className="min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <PenSquare className="w-3.5 h-3.5" />
                      <span>{tr('Edit Spesifikasi', 'Edit Spec', '規格編集')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDataset(activeDataset)}
                      className="min-h-[34px] px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{tx('Hapus Parameter')}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Capability KPI Cards */}
              {activeDataset && activeDatasetStats && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">Cp / Cpk (Within)</p>
                    <p
                      className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                        getCpkStatusText(activeDatasetStats.cpk).colorClass
                      }`}
                    >
                      {activeDatasetStats.cp ?? '-'} / {activeDatasetStats.cpk ?? '-'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {tx(getCpkStatusText(activeDatasetStats.cpk).label)}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">Pp / Ppk (Overall)</p>
                    <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                      {activeDatasetStats.pp ?? '-'} / {activeDatasetStats.ppk ?? '-'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                      σ within: {activeDatasetStats.sigmaWithin ?? '-'} · σ overall: {activeDatasetStats.sigmaOverall ?? '-'}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">{tr('Sigma Level & DPMO', 'Sigma Level & DPMO', 'シグマ水準 & DPMO')}</p>
                    <p className="text-2xl font-bold text-indigo-700 font-mono tabular-nums mt-1">
                      {activeDatasetStats.sigmaLevel !== null
                        ? `${activeDatasetStats.sigmaLevel} σ`
                        : '-'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                      {activeDatasetStats.dpmo !== null
                        ? `${activeDatasetStats.dpmo.toLocaleString('id-ID')} DPMO (${activeDatasetStats.estimatedDefectPct}%)`
                        : tr('Isi LSL/USL untuk DPMO', 'Set LSL/USL for DPMO', 'DPMO算出にはLSL/USLが必要')}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500">{tr('Alert Kontrol / Luar Spec', 'Control / Out-of-Spec Alerts', '管理限界・規格外アラート')}</p>
                    <p
                      className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                        activeDatasetStats.outOfControlCount + activeDatasetStats.outOfSpecCount > 0
                          ? 'text-rose-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {activeDatasetStats.outOfControlCount} / {activeDatasetStats.outOfSpecCount}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                      {tr(`${activeDatasetStats.pointCount} titik · ${activeDatasetStats.totalMeasurements} ukur`, `${activeDatasetStats.pointCount} pts · ${activeDatasetStats.totalMeasurements} readings`, `${activeDatasetStats.pointCount}点 · ${activeDatasetStats.totalMeasurements}回測定`)}
                    </p>
                  </div>
                </div>
              )}

              {/* Control Chart */}
              {activeDataset && activeDatasetStats && (
                <SpcControlChart
                  mode="variable"
                  stats={activeDatasetStats}
                  unit={activeDataset.unit}
                  lsl={activeDataset.lsl}
                  usl={activeDataset.usl}
                  nominal={activeDataset.nominal}
                  title={`${activeDataset.code}: ${activeDataset.name} (${activeDataset.chartType})`}
                />
              )}

              {/* Input Form Pengukuran Sampel */}
              {activeDataset && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        {editingSampleId
                          ? `${tx('Edit Pengukuran Sampel')} (${sampleLabel})`
                          : `${tx('Input Pengukuran Sampel Baru')} — ${activeDataset.code}`}
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {activeDataset.chartType === 'I-MR'
                          ? tr(`Mode I-MR: masukkan 1 nilai pengukuran per titik (${activeDataset.unit}).`, `I-MR Mode: enter 1 measurement value per point (${activeDataset.unit}).`, `I-MRモード：1点につき測定値1つを入力してください (${activeDataset.unit})。`)
                          : tr(`Mode X-bar & R (n=${activeDataset.subgroupSize}): masukkan ${activeDataset.subgroupSize} angka dipisahkan koma.`, `X-bar & R Mode (n=${activeDataset.subgroupSize}): enter ${activeDataset.subgroupSize} comma-separated numbers.`, `X-bar & Rモード (n=${activeDataset.subgroupSize})：カンマ区切りで${activeDataset.subgroupSize}個の数値を入力してください。`)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBatchBox((v) => !v)}
                      className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
                    >
                      {showBatchBox ? tx('Tutup Paste') : tx('Input Massal (Paste Angka)')}
                    </button>
                  </div>

                  {showBatchBox && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        {activeDataset.chartType === 'I-MR'
                          ? tr('Tempel daftar angka (pisahkan dengan enter atau koma):', 'Paste measurement numbers (separated by newline or comma):', '測定値を貼り付け（改行またはカンマ区切り）：')
                          : tr('Tempel daftar subgroup (1 baris = 1 subgroup berisi beberapa angka dipisah koma):', 'Paste subgroup list (1 line = 1 comma-separated subgroup):', 'サブグループ一覧を貼り付け（1行＝1群、カンマ区切り）：')}
                      </label>
                      <textarea
                        rows={3}
                        value={batchPasteText}
                        onChange={(e) => setBatchPasteText(e.target.value)}
                        placeholder={
                          activeDataset.chartType === 'I-MR'
                            ? '25.02\n25.05\n24.98\n25.01'
                            : '25.01, 25.03, 25.00\n24.98, 25.02, 25.01'
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleBatchImport}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                        >
                          {tr('Tambahkan Semua ke Chart', 'Add All to Chart', 'すべてグラフに追加')}
                        </button>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleSaveSampleSubmit}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end text-xs"
                  >
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {tr('Label / Lot / SPK', 'Label / Lot / SPK', 'ラベル / ロット / SPK')}
                      </label>
                      <input
                        type="text"
                        value={sampleLabel}
                        onChange={(e) => setSampleLabel(e.target.value)}
                        placeholder={`#${activeDataset.samples.length + 1}`}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{tr('Tanggal', 'Date', '測定日')}</label>
                      <input
                        type="date"
                        value={sampleDate}
                        onChange={(e) => setSampleDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        {tr(`Nilai Pengukuran (${activeDataset.unit}) *`, `Measurement Value (${activeDataset.unit}) *`, `測定値 (${activeDataset.unit}) *`)}
                      </label>
                      <input
                        type="text"
                        required
                        value={sampleValuesText}
                        onChange={(e) => setSampleValuesText(e.target.value)}
                        placeholder={
                          activeDataset.chartType === 'I-MR'
                            ? '25.02'
                            : '25.01, 25.03, 24.99'
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Operator / Inspector
                      </label>
                      <input
                        type="text"
                        value={sampleOperator}
                        onChange={(e) => setSampleOperator(e.target.value)}
                        placeholder={tr('Nama QC / Operator', 'QC / Operator Name', 'QC・検査員名')}
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="submit"
                        className="flex-1 min-h-[36px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{editingSampleId ? tx('Update Sampel') : tx('Simpan Sampel')}</span>
                      </button>
                      {editingSampleId && (
                        <button
                          type="button"
                          onClick={resetSampleForm}
                          className="min-h-[36px] px-2.5 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold"
                        >
                          {tx('Batal')}
                        </button>
                      )}
                    </div>
                    <div className="sm:col-span-2 lg:col-span-6">
                      <input
                        type="text"
                        value={sampleNote}
                        onChange={(e) => setSampleNote(e.target.value)}
                        placeholder={tr('Catatan kondisi mesin / alat ukur / temuan (opsional)...', 'Machine / gauge condition / notes (optional)...', '機械・測定器・所見メモ（任意）...')}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </form>
                </div>
              )}

              {/* Editable Sample History Table */}
              {activeDataset && activeDatasetStats && activeDatasetStats.points.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-200">
                    <h4 className="text-sm font-bold text-slate-900">
                      {tr(`Tabel Riwayat Pengukuran — ${activeDataset.code} (Dapat Diedit)`, `Measurement History Table — ${activeDataset.code} (Editable)`, `測定履歴テーブル — ${activeDataset.code}（編集可能）`)}
                    </h4>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="py-2.5 px-4">{tr('Label', 'Label', 'ラベル')}</th>
                          <th className="py-2.5 px-3">{tr('Tanggal', 'Date', '日付')}</th>
                          <th className="py-2.5 px-3">{tr('Data Mentah', 'Raw Data', '測定生データ')}</th>
                          <th className="py-2.5 px-3 text-right">
                            {activeDataset.chartType === 'I-MR' ? tr('Nilai (X)', 'Value (X)', '測定値 (X)') : 'Mean (X-bar)'}
                          </th>
                          <th className="py-2.5 px-3 text-right">
                            {activeDataset.chartType === 'I-MR' ? 'MR' : 'Range (R)'}
                          </th>
                          <th className="py-2.5 px-3">{tr('Inspector & Catatan', 'Inspector & Notes', '検査員・備考')}</th>
                          <th className="py-2.5 px-3">{tr('Status SPC', 'SPC Status', 'SPC状態')}</th>
                          <th className="py-2.5 px-4 text-right">{tx('Aksi')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {activeDatasetStats.points.map((pt) => {
                          const rawSample = activeDataset.samples[pt.index];
                          return (
                            <tr key={pt.id} className="hover:bg-slate-50">
                              <td className="py-2 px-4 font-mono font-bold text-slate-900">
                                {pt.label}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {pt.timestamp}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-700">
                                {pt.rawValues.join(', ')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                                {pt.primaryValue} {activeDataset.unit}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                                {pt.secondaryValue !== null ? pt.secondaryValue : '-'}
                              </td>
                              <td className="py-2 px-3 text-slate-600">
                                <span>{pt.operator || '-'}</span>
                                {pt.note && (
                                  <span className="text-slate-400"> · {pt.note}</span>
                                )}
                              </td>
                              <td className="py-2 px-3">
                                {pt.isAlert ? (
                                  <span className="font-semibold text-rose-700">
                                    {[...pt.outOfControlReasons, ...pt.outOfSpecReasons].join(', ')}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-emerald-700">{tx('Dalam Kendali')}</span>
                                )}
                              </td>
                              <td className="py-2 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  {rawSample && (
                                    <button
                                      type="button"
                                      onClick={() => handleEditSampleRow(rawSample)}
                                      title={tx('Edit')}
                                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                                    >
                                      <PenSquare className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSample(pt.id, pt.label)}
                                    title={tx('Hapus')}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Create / Edit Parameter Spec Modal */}
      {isParamModalOpen && (
        <div
          className="fixed inset-0 bg-slate-950/75 z-[170] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setIsParamModalOpen(false)}
        >
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92dvh] overflow-hidden flex flex-col border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-sm font-bold">
                  {editingParamId
                    ? `${tx('Edit Parameter QC SPC')} — ${paramDraft.code}`
                    : tx('Tambah Parameter QC SPC Baru')}
                </h3>
                <p className="text-xs text-slate-300">
                  {tr(
                    'Tentukan batas spesifikasi LSL/USL & jenis Control Chart (I-MR atau X-bar & R).',
                    'Set specification limits (LSL/USL) and Control Chart type (I-MR or X-bar & R).',
                    '規格限界 (LSL/USL) と管理図の種類 (I-MR / X-bar & R) を設定します。'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsParamModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveParamModal} className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tx('Kode Parameter')}</label>
                  <input
                    type="text"
                    value={paramDraft.code}
                    onChange={(e) => setParamDraft({ ...paramDraft, code: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tx('Jenis Peta Kendali')}</label>
                  <select
                    value={paramDraft.chartType}
                    onChange={(e) =>
                      setParamDraft({
                        ...paramDraft,
                        chartType: e.target.value as SpcChartType
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                  >
                    <option value="I-MR">{tr('I-MR (1 sampel / titik)', 'I-MR (1 sample / point)', 'I-MR (1点1サンプル)')}</option>
                    <option value="Xbar-R">{tr('X-bar & R (subgroup n=2..5)', 'X-bar & R (subgroup n=2..5)', 'X-bar & R (群 n=2〜5)')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {paramDraft.chartType === 'Xbar-R' ? tx('Ukuran Subgroup (n)') : tx('Satuan (Unit)')}
                  </label>
                  {paramDraft.chartType === 'Xbar-R' ? (
                    <select
                      value={paramDraft.subgroupSize}
                      onChange={(e) =>
                        setParamDraft({ ...paramDraft, subgroupSize: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono font-semibold"
                    >
                      {[2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          n = {n}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={paramDraft.unit}
                      onChange={(e) => setParamDraft({ ...paramDraft, unit: e.target.value })}
                      placeholder="mm, bar, hr, kg..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tx('Nama Parameter / CTQ')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={paramDraft.name}
                    onChange={(e) => setParamDraft({ ...paramDraft, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {tx('Part / Proses / Drawing')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={paramDraft.partOrProcess}
                    onChange={(e) => setParamDraft({ ...paramDraft, partOrProcess: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tx('LSL (Batas Bawah)')}</label>
                  <input
                    type="number"
                    step="any"
                    value={paramDraft.lsl}
                    onChange={(e) => setParamDraft({ ...paramDraft, lsl: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tx('Nominal')}</label>
                  <input
                    type="number"
                    step="any"
                    value={paramDraft.nominal}
                    onChange={(e) => setParamDraft({ ...paramDraft, nominal: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tx('USL (Batas Atas)')}</label>
                  <input
                    type="number"
                    step="any"
                    value={paramDraft.usl}
                    onChange={(e) => setParamDraft({ ...paramDraft, usl: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{tx('Satuan (Unit)')}</label>
                  <input
                    type="text"
                    value={paramDraft.unit}
                    onChange={(e) => setParamDraft({ ...paramDraft, unit: e.target.value })}
                    placeholder="mm, °C, hr"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{tx('Catatan Parameter')}</label>
                <input
                  type="text"
                  value={paramDraft.notes}
                  onChange={(e) => setParamDraft({ ...paramDraft, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsParamModalOpen(false)}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold"
                >
                  {tx('Batal')}
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{tx('Simpan')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
