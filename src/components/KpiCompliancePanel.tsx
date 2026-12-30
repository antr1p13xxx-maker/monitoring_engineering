import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  GraduationCap,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Audit5rItem,
  FiveRPillar,
  HseBriefingRecord,
  HseIncidentRecord,
  HseIncidentType,
  KpiComplianceWorkspace,
  SopAuditItem,
  SopAuditStatus,
  StaffAccount,
  TrainingRecord,
  TrainingType,
} from '../types/engineering';
import {
  compute5rMonthScore,
  computeHseMonthScore,
  computeSopMonthScore,
  computeTrainingMonthScore,
  exportKpiCompliancePdf,
  FIVE_R_PILLARS,
  getDefault5rItems,
  getDefaultSopItems,
  getTrainingTargetHours,
} from '../utils/kpiCompliance';

export type KpiComplianceCategory = 'audit5r' | 'hseLog' | 'trainingLog' | 'sopAudit';

interface KpiCompliancePanelProps {
  category: KpiComplianceCategory;
  year: string;
  monthShort: string;
  monthFull: string;
  workspace: KpiComplianceWorkspace;
  onSaveWorkspace: (next: KpiComplianceWorkspace, activityMessage?: string) => void;
  staffAccounts: StaffAccount[];
  canEdit: boolean;
  canExport: boolean;
  actorLabel: string;
}

const makeId = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

export const KpiCompliancePanel: React.FC<KpiCompliancePanelProps> = ({
  category,
  year,
  monthShort,
  monthFull,
  workspace,
  onSaveWorkspace,
  staffAccounts,
  canEdit,
  canExport,
  actorLabel,
}) => {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const activeStaff = useMemo(
    () => staffAccounts.filter((s) => s.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [staffAccounts]
  );

  // =====================================
  // KPI #6: 5R Audit local draft state
  // =====================================
  const current5r = useMemo(
    () => workspace.audit5r.find((r) => r.year === year && r.month === monthShort),
    [workspace.audit5r, year, monthShort]
  );
  const [draft5rItems, setDraft5rItems] = useState<Audit5rItem[]>(() => current5r?.items || getDefault5rItems());
  const [draft5rAuditor, setDraft5rAuditor] = useState<string>(current5r?.auditor || actorLabel || '');
  const [draft5rDate, setDraft5rDate] = useState<string>(current5r?.auditDate || todayIso);
  const [new5rPillar, setNew5rPillar] = useState<FiveRPillar>('Ringkas');
  const [new5rCrit, setNew5rCrit] = useState<string>('');
  const [prev5rKey, setPrev5rKey] = useState<string>(`${year}_${monthShort}`);

  if (prev5rKey !== `${year}_${monthShort}`) {
    setPrev5rKey(`${year}_${monthShort}`);
    setDraft5rItems(current5r?.items || getDefault5rItems());
    setDraft5rAuditor(current5r?.auditor || actorLabel || '');
    setDraft5rDate(current5r?.auditDate || todayIso);
  }

  // =====================================
  // KPI #7: HSE Incident & Briefing state
  // =====================================
  const [incDate, setIncDate] = useState<string>(todayIso);
  const [incType, setIncType] = useState<HseIncidentType>('near_miss');
  const [incLoc, setIncLoc] = useState<string>('Area Engineering');
  const [incDesc, setIncDesc] = useState<string>('');
  const [incAction, setIncAction] = useState<string>('');

  const [brfDate, setBrfDate] = useState<string>(todayIso);
  const [brfTopic, setBrfTopic] = useState<string>('');
  const [brfPresenter, setBrfPresenter] = useState<string>(actorLabel || '');
  const [brfAttendees, setBrfAttendees] = useState<string[]>([]);

  // =====================================
  // KPI #8: Training state
  // =====================================
  const targetHours = getTrainingTargetHours(workspace, year, monthShort);
  const [targetHoursInput, setTargetHoursInput] = useState<string>(String(targetHours));
  const [trDate, setTrDate] = useState<string>(todayIso);
  const [trTopic, setTrTopic] = useState<string>('');
  const [trType, setTrType] = useState<TrainingType>('Internal');
  const [trTrainer, setTrTrainer] = useState<string>('');
  const [trHours, setTrHours] = useState<string>('2');
  const [trStatus, setTrStatus] = useState<'terjadwal' | 'selesai'>('selesai');
  const [trParticipants, setTrParticipants] = useState<string[]>([]);

  // =====================================
  // KPI #9: SOP Audit local draft state
  // =====================================
  const currentSop = useMemo(
    () => workspace.sopAudits.find((r) => r.year === year && r.month === monthShort),
    [workspace.sopAudits, year, monthShort]
  );
  const [draftSopItems, setDraftSopItems] = useState<SopAuditItem[]>(() => currentSop?.items || getDefaultSopItems());
  const [draftSopAuditor, setDraftSopAuditor] = useState<string>(currentSop?.auditor || actorLabel || '');
  const [draftSopDate, setDraftSopDate] = useState<string>(currentSop?.auditDate || todayIso);
  const [newSopClause, setNewSopClause] = useState<string>('ISO 9001');
  const [newSopCrit, setNewSopCrit] = useState<string>('');
  const [prevSopKey, setPrevSopKey] = useState<string>(`${year}_${monthShort}`);

  if (prevSopKey !== `${year}_${monthShort}`) {
    setPrevSopKey(`${year}_${monthShort}`);
    setDraftSopItems(currentSop?.items || getDefaultSopItems());
    setDraftSopAuditor(currentSop?.auditor || actorLabel || '');
    setDraftSopDate(currentSop?.auditDate || todayIso);
  }

  const monthIncidents = workspace.hseIncidents.filter((r) => r.year === year && r.month === monthShort);
  const monthBriefings = workspace.hseBriefings.filter((r) => r.year === year && r.month === monthShort);
  const monthTrainings = workspace.trainings.filter((r) => r.year === year && r.month === monthShort);

  const live5rDraftScore =
    draft5rItems.length > 0
      ? Math.round(draft5rItems.reduce((s, it) => s + Math.max(0, Math.min(100, Number(it.score) || 0)), 0) / draft5rItems.length)
      : 0;
  const saved5rScore = compute5rMonthScore(workspace, year, monthShort);
  const hseScore = computeHseMonthScore(workspace, year, monthShort);
  const trainingScore = computeTrainingMonthScore(workspace, year, monthShort);
  const completedHours = monthTrainings
    .filter((t) => t.status === 'selesai')
    .reduce((s, t) => s + (Number(t.durationHours) || 0), 0);
  const sopAssessed = draftSopItems.filter((i) => i.status !== 'na');
  const liveSopDraftScore =
    sopAssessed.length > 0
      ? Math.round((sopAssessed.filter((i) => i.status === 'sesuai').length / sopAssessed.length) * 100)
      : 0;
  const savedSopScore = computeSopMonthScore(workspace, year, monthShort);

  const toggleName = (list: string[], name: string, setter: (v: string[]) => void) => {
    setter(list.includes(name) ? list.filter((n) => n !== name) : [...list, name]);
  };

  const handleSave5r = () => {
    const rest = workspace.audit5r.filter((r) => !(r.year === year && r.month === monthShort));
    const nextRec = {
      year,
      month: monthShort,
      auditDate: draft5rDate,
      auditor: draft5rAuditor.trim() || actorLabel,
      items: draft5rItems,
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString(),
    };
    onSaveWorkspace({ ...workspace, audit5r: [...rest, nextRec] }, `Simpan Audit 5R ${monthFull} ${year} (${live5rDraftScore}%)`);
  };

  const handleAddIncident = () => {
    if (!incDesc.trim()) return;
    const rec: HseIncidentRecord = {
      id: makeId('hse_inc'),
      year,
      month: monthShort,
      date: incDate,
      type: incType,
      location: incLoc.trim() || '-',
      description: incDesc.trim(),
      actionTaken: incAction.trim() || '-',
      status: 'open',
      reportedBy: actorLabel,
      createdAt: new Date().toISOString(),
    };
    onSaveWorkspace({ ...workspace, hseIncidents: [rec, ...workspace.hseIncidents] }, `Tambah Log HSE (${incType}) ${monthFull} ${year}`);
    setIncDesc('');
    setIncAction('');
  };

  const handleAddBriefing = () => {
    if (!brfTopic.trim()) return;
    const rec: HseBriefingRecord = {
      id: makeId('hse_brf'),
      year,
      month: monthShort,
      date: brfDate,
      topic: brfTopic.trim(),
      presenter: brfPresenter.trim() || actorLabel,
      attendees: brfAttendees,
      createdAt: new Date().toISOString(),
    };
    onSaveWorkspace({ ...workspace, hseBriefings: [rec, ...workspace.hseBriefings] }, `Tambah Safety Briefing ${monthFull} ${year}`);
    setBrfTopic('');
    setBrfAttendees([]);
  };

  const handleSaveTrainingTarget = () => {
    const val = Math.max(1, Number(targetHoursInput) || 8);
    onSaveWorkspace(
      {
        ...workspace,
        trainingTargetHoursByMonth: {
          ...workspace.trainingTargetHoursByMonth,
          [`${year}_${monthShort}`]: val,
        },
      },
      `Ubah Target Jam Training ${monthFull} ${year} menjadi ${val} jam`
    );
  };

  const handleAddTraining = () => {
    if (!trTopic.trim()) return;
    const rec: TrainingRecord = {
      id: makeId('trn'),
      year,
      month: monthShort,
      date: trDate,
      topic: trTopic.trim(),
      type: trType,
      trainer: trTrainer.trim() || actorLabel,
      durationHours: Math.max(0.5, Number(trHours) || 1),
      participants: trParticipants,
      status: trStatus,
      createdAt: new Date().toISOString(),
    };
    onSaveWorkspace({ ...workspace, trainings: [rec, ...workspace.trainings] }, `Tambah Pelatihan "${rec.topic}" (${monthFull} ${year})`);
    setTrTopic('');
    setTrTrainer('');
    setTrParticipants([]);
  };

  const handleSaveSop = () => {
    const rest = workspace.sopAudits.filter((r) => !(r.year === year && r.month === monthShort));
    const nextRec = {
      year,
      month: monthShort,
      auditDate: draftSopDate,
      auditor: draftSopAuditor.trim() || actorLabel,
      items: draftSopItems,
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString(),
    };
    onSaveWorkspace({ ...workspace, sopAudits: [...rest, nextRec] }, `Simpan Audit SOP ${monthFull} ${year} (${liveSopDraftScore}%)`);
  };

  const handlePrintPdf = () => {
    exportKpiCompliancePdf({
      category,
      ws: workspace,
      year,
      monthShort,
      monthFull,
      preparedBy: actorLabel,
    });
  };

  return (
    <div className="p-3 sm:p-4 space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          {category === 'trainingLog' ? (
            <GraduationCap className="w-5 h-5 text-indigo-600" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
          )}
          <div>
            <h4 className="text-sm font-extrabold text-slate-900">
              {category === 'audit5r' && `6. Checklist Audit 5R — ${monthFull} ${year}`}
              {category === 'hseLog' && `7. Log Insiden HSE & Safety Briefing — ${monthFull} ${year}`}
              {category === 'trainingLog' && `8. Log Pengembangan Karyawan / Training — ${monthFull} ${year}`}
              {category === 'sopAudit' && `9. Checklist Audit Kepatuhan SOP / ISO — ${monthFull} ${year}`}
            </h4>
            <p className="text-[11px] text-slate-500">
              Hasil tersimpan otomatis mengisi nilai aktual pada <strong>Matriks Resmi</strong> dengan tanda <strong>AUTO</strong>.
            </p>
          </div>
        </div>
        {canExport && (
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Cetak Bukti Audit PDF
          </button>
        )}
      </div>

      {/* ================= KPI #6: 5R ================= */}
      {category === 'audit5r' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={draft5rDate}
                disabled={!canEdit}
                onChange={(e) => setDraft5rDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
              />
              <input
                type="text"
                value={draft5rAuditor}
                disabled={!canEdit}
                onChange={(e) => setDraft5rAuditor(e.target.value)}
                placeholder="Nama Auditor"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold font-mono">
                Skor Draft: {live5rDraftScore}% {saved5rScore !== null ? `(Tersimpan: ${saved5rScore}%)` : '(Belum disimpan)'}
              </span>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={handleSave5r}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan &amp; Sinkron ke KPI #6
              </button>
            )}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="py-2 px-2 text-center w-10">No</th>
                  <th className="py-2 px-2.5 text-left w-24">Pilar</th>
                  <th className="py-2 px-2.5 text-left">Kriteria Penilaian</th>
                  <th className="py-2 px-2 text-center w-24">Skor (0–100)</th>
                  <th className="py-2 px-2.5 text-left w-48">Catatan Temuan</th>
                  {canEdit && <th className="py-2 px-2 w-10" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draft5rItems.map((it, idx) => (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2 text-center font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-2.5 font-bold text-emerald-800">{it.pillar}</td>
                    <td className="py-2 px-2.5 text-slate-800">{it.criterion}</td>
                    <td className="py-2 px-2 text-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={!canEdit}
                        value={it.score}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          setDraft5rItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, score: val } : x)));
                        }}
                        className="w-16 px-2 py-1 rounded border border-slate-300 text-center font-mono font-bold text-xs"
                      />
                    </td>
                    <td className="py-2 px-2.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={it.note || ''}
                        onChange={(e) =>
                          setDraft5rItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, note: e.target.value } : x)))
                        }
                        placeholder="Catatan..."
                        className="w-full px-2 py-1 rounded border border-slate-200 text-xs"
                      />
                    </td>
                    {canEdit && (
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => setDraft5rItems((prev) => prev.filter((x) => x.id !== it.id))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <select
                value={new5rPillar}
                onChange={(e) => setNew5rPillar(e.target.value as FiveRPillar)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                {FIVE_R_PILLARS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <input
                type="text"
                value={new5rCrit}
                onChange={(e) => setNew5rCrit(e.target.value)}
                placeholder="Tambah kriteria pemeriksaan 5R baru..."
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <button
                type="button"
                disabled={!new5rCrit.trim()}
                onClick={() => {
                  setDraft5rItems((prev) => [
                    ...prev,
                    { id: makeId('5r'), pillar: new5rPillar, criterion: new5rCrit.trim(), score: 100, note: '' },
                  ]);
                  setNew5rCrit('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================= KPI #7: HSE ================= */}
      {category === 'hseLog' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">Auto Nilai KPI #7</div>
              <div className={`text-xl font-extrabold font-mono mt-0.5 ${hseScore === 0 ? 'text-emerald-700' : hseScore === null ? 'text-slate-400' : 'text-rose-600'}`}>
                {hseScore === null ? 'Belum Ada Log' : `${hseScore} Accident`}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <div className="text-[10px] font-bold uppercase text-amber-800">Near-Miss (Peringatan Dini)</div>
              <div className="text-xl font-extrabold font-mono text-amber-700 mt-0.5">
                {monthIncidents.filter((i) => i.type === 'near_miss').length}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="text-[10px] font-bold uppercase text-emerald-800">Safety Briefing Bulan Ini</div>
              <div className="text-xl font-extrabold font-mono text-emerald-700 mt-0.5">{monthBriefings.length} sesi</div>
            </div>
          </div>

          {canEdit && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Form Safety Briefing */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3 space-y-2">
                <h5 className="text-xs font-extrabold text-emerald-900">Catat Safety Briefing Bulanan (Memicu Status 0 Accident AUTO)</h5>
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={brfDate} onChange={(e) => setBrfDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono" />
                  <input type="text" value={brfPresenter} onChange={(e) => setBrfPresenter(e.target.value)} placeholder="Pemateri" className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                </div>
                <input type="text" value={brfTopic} onChange={(e) => setBrfTopic(e.target.value)} placeholder="Topik safety briefing (mis: APD & ergonomi kerja)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                <div className="flex flex-wrap gap-1">
                  {activeStaff.map((s) => {
                    const selected = brfAttendees.includes(s.name);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleName(brfAttendees, s.name, setBrfAttendees)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                          selected ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={!brfTopic.trim()}
                  onClick={handleAddBriefing}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Simpan Safety Briefing
                </button>
              </div>

              {/* Form Insiden */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/30 p-3 space-y-2">
                <h5 className="text-xs font-extrabold text-rose-900">Catat Insiden / Near-Miss</h5>
                <div className="grid grid-cols-3 gap-2">
                  <input type="date" value={incDate} onChange={(e) => setIncDate(e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono" />
                  <select value={incType} onChange={(e) => setIncType(e.target.value as HseIncidentType)} className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                    <option value="near_miss">Near-Miss (0 acc.)</option>
                    <option value="ringan">Ringan (+1 acc.)</option>
                    <option value="berat">Berat (+1 acc.)</option>
                  </select>
                  <input type="text" value={incLoc} onChange={(e) => setIncLoc(e.target.value)} placeholder="Lokasi" className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                </div>
                <input type="text" value={incDesc} onChange={(e) => setIncDesc(e.target.value)} placeholder="Kronologi kejadian..." className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                <input type="text" value={incAction} onChange={(e) => setIncAction(e.target.value)} placeholder="Tindakan perbaikan sementara..." className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                <button
                  type="button"
                  disabled={!incDesc.trim()}
                  onClick={handleAddIncident}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat Insiden
                </button>
              </div>
            </div>
          )}

          {/* Lists */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-slate-100 text-[11px] font-extrabold text-slate-800">Riwayat Safety Briefing ({monthBriefings.length})</div>
              <div className="divide-y divide-slate-100">
                {monthBriefings.length === 0 ? (
                  <p className="p-3 text-xs text-slate-400">Belum ada briefing tercatat bulan ini.</p>
                ) : (
                  monthBriefings.map((b) => (
                    <div key={b.id} className="p-2.5 flex items-start justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{b.topic}</div>
                        <div className="text-[10px] text-slate-500">{b.date} · Pemateri: {b.presenter} · Peserta: {b.attendees.join(', ') || '-'}</div>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onSaveWorkspace({ ...workspace, hseBriefings: workspace.hseBriefings.filter((x) => x.id !== b.id) }, 'Hapus Safety Briefing')}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-slate-100 text-[11px] font-extrabold text-slate-800">Riwayat Insiden &amp; Near-Miss ({monthIncidents.length})</div>
              <div className="divide-y divide-slate-100">
                {monthIncidents.length === 0 ? (
                  <p className="p-3 text-xs text-slate-400">Tidak ada insiden tercatat bulan ini.</p>
                ) : (
                  monthIncidents.map((x) => (
                    <div key={x.id} className="p-2.5 flex items-start justify-between gap-2 text-xs">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase ${x.type === 'near_miss' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>
                            {x.type.replace('_', ' ')}
                          </span>
                          <span className="font-bold text-slate-900">{x.description}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{x.date} · {x.location} · Aksi: {x.actionTaken}</div>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onSaveWorkspace(
                                {
                                  ...workspace,
                                  hseIncidents: workspace.hseIncidents.map((i) =>
                                    i.id === x.id ? { ...i, status: i.status === 'closed' ? 'open' : 'closed' } : i
                                  ),
                                },
                                'Ubah status insiden HSE'
                              )
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${x.status === 'closed' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}
                          >
                            {x.status === 'closed' ? 'Closed' : 'Close'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveWorkspace({ ...workspace, hseIncidents: workspace.hseIncidents.filter((i) => i.id !== x.id) }, 'Hapus Log Insiden HSE')}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= KPI #8: TRAINING ================= */}
      {category === 'trainingLog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/60 border border-indigo-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span className="font-bold text-indigo-900">
                Realisasi: <span className="font-mono">{completedHours} / {targetHours} jam</span>
                {' · '}Auto KPI #8:{' '}
                <span className="font-mono px-2 py-0.5 rounded bg-indigo-600 text-white">
                  {trainingScore === null ? 'Belum Ada Data' : `${trainingScore}%`}
                </span>
              </span>
            </div>
            {canEdit && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-600">Target jam/bln:</span>
                <input
                  type="number"
                  min={1}
                  value={targetHoursInput}
                  onChange={(e) => setTargetHoursInput(e.target.value)}
                  className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono text-center"
                />
                <button
                  type="button"
                  onClick={handleSaveTrainingTarget}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                >
                  Set
                </button>
              </div>
            )}
          </div>

          {canEdit && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <h5 className="text-xs font-extrabold text-slate-800">Tambah Pelatihan / Sertifikasi Internal</h5>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input type="date" value={trDate} onChange={(e) => setTrDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono" />
                <input type="text" value={trTopic} onChange={(e) => setTrTopic(e.target.value)} placeholder="Topik (mis: GD&T / CAD)" className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                <select value={trType} onChange={(e) => setTrType(e.target.value as TrainingType)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                  <option value="Internal">Internal</option>
                  <option value="Eksternal">Eksternal</option>
                  <option value="Sertifikasi">Sertifikasi</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input type="text" value={trTrainer} onChange={(e) => setTrTrainer(e.target.value)} placeholder="Trainer / Penyelenggara" className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
                <input type="number" step="0.5" min="0.5" value={trHours} onChange={(e) => setTrHours(e.target.value)} placeholder="Durasi (jam)" className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono" />
                <select value={trStatus} onChange={(e) => setTrStatus(e.target.value as 'terjadwal' | 'selesai')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold">
                  <option value="selesai">Selesai (Masuk KPI)</option>
                  <option value="terjadwal">Terjadwal</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-1">
                {activeStaff.map((s) => {
                  const selected = trParticipants.includes(s.name);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleName(trParticipants, s.name, setTrParticipants)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                        selected ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={!trTopic.trim()}
                onClick={handleAddTraining}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Simpan Pelatihan
              </button>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="py-2 px-2.5 text-left">Tanggal</th>
                  <th className="py-2 px-2.5 text-left">Topik</th>
                  <th className="py-2 px-2 text-center">Jenis</th>
                  <th className="py-2 px-2.5 text-left">Trainer</th>
                  <th className="py-2 px-2 text-center">Jam</th>
                  <th className="py-2 px-2.5 text-left">Peserta</th>
                  <th className="py-2 px-2 text-center">Status</th>
                  {canEdit && <th className="py-2 px-2 w-10" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthTrainings.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-400">
                      Belum ada pelatihan tercatat bulan {monthFull} {year}.
                    </td>
                  </tr>
                ) : (
                  monthTrainings.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2.5 font-mono whitespace-nowrap">{t.date}</td>
                      <td className="py-2 px-2.5 font-bold text-slate-900">{t.topic}</td>
                      <td className="py-2 px-2 text-center">{t.type}</td>
                      <td className="py-2 px-2.5">{t.trainer}</td>
                      <td className="py-2 px-2 text-center font-mono font-bold">{t.durationHours}j</td>
                      <td className="py-2 px-2.5 text-[11px] text-slate-600">{t.participants.join(', ') || '-'}</td>
                      <td className="py-2 px-2 text-center">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSaveWorkspace(
                                {
                                  ...workspace,
                                  trainings: workspace.trainings.map((x) =>
                                    x.id === t.id ? { ...x, status: x.status === 'selesai' ? 'terjadwal' : 'selesai' } : x
                                  ),
                                },
                                `Ubah status training "${t.topic}"`
                              )
                            }
                            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              t.status === 'selesai' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {t.status === 'selesai' ? 'Selesai' : 'Terjadwal'}
                          </button>
                        ) : (
                          <span>{t.status === 'selesai' ? 'Selesai' : 'Terjadwal'}</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => onSaveWorkspace({ ...workspace, trainings: workspace.trainings.filter((x) => x.id !== t.id) }, 'Hapus pelatihan')}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= KPI #9: SOP AUDIT ================= */}
      {category === 'sopAudit' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" value={draftSopDate} disabled={!canEdit} onChange={(e) => setDraftSopDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono" />
              <input type="text" value={draftSopAuditor} disabled={!canEdit} onChange={(e) => setDraftSopAuditor(e.target.value)} placeholder="Nama Auditor QA / ISO" className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs" />
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold font-mono">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Skor Draft: {liveSopDraftScore}% {savedSopScore !== null ? `(Tersimpan: ${savedSopScore}%)` : '(Belum disimpan)'}
              </span>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={handleSaveSop}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan &amp; Sinkron ke KPI #9
              </button>
            )}
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-[10px] uppercase">
                  <th className="py-2 px-2 text-center w-10">No</th>
                  <th className="py-2 px-2.5 text-left w-24">Klausul</th>
                  <th className="py-2 px-2.5 text-left">Kriteria Kepatuhan SOP</th>
                  <th className="py-2 px-2 text-center w-36">Status</th>
                  <th className="py-2 px-2.5 text-left w-44">Catatan Temuan</th>
                  <th className="py-2 px-2.5 text-left w-28">PIC</th>
                  {canEdit && <th className="py-2 px-2 w-10" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftSopItems.map((it, idx) => (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2 text-center font-mono text-slate-500">{idx + 1}</td>
                    <td className="py-2 px-2.5 font-mono font-bold text-indigo-700">{it.clause}</td>
                    <td className="py-2 px-2.5 text-slate-800">{it.criterion}</td>
                    <td className="py-2 px-2 text-center">
                      <select
                        disabled={!canEdit}
                        value={it.status}
                        onChange={(e) =>
                          setDraftSopItems((prev) =>
                            prev.map((x) => (x.id === it.id ? { ...x, status: e.target.value as SopAuditStatus } : x))
                          )
                        }
                        className={`px-2 py-1 rounded border text-[11px] font-bold ${
                          it.status === 'sesuai'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : it.status === 'tidak_sesuai'
                            ? 'bg-rose-50 text-rose-800 border-rose-300'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        <option value="sesuai">Sesuai</option>
                        <option value="tidak_sesuai">Tidak Sesuai</option>
                        <option value="na">N/A</option>
                      </select>
                    </td>
                    <td className="py-2 px-2.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={it.findingNote || ''}
                        onChange={(e) =>
                          setDraftSopItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, findingNote: e.target.value } : x)))
                        }
                        placeholder="Temuan..."
                        className="w-full px-2 py-1 rounded border border-slate-200 text-xs"
                      />
                    </td>
                    <td className="py-2 px-2.5">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={it.pic || ''}
                        onChange={(e) =>
                          setDraftSopItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, pic: e.target.value } : x)))
                        }
                        placeholder="PIC"
                        className="w-full px-2 py-1 rounded border border-slate-200 text-xs"
                      />
                    </td>
                    {canEdit && (
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => setDraftSopItems((prev) => prev.filter((x) => x.id !== it.id))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <input
                type="text"
                value={newSopClause}
                onChange={(e) => setNewSopClause(e.target.value)}
                placeholder="Klausul / No SOP"
                className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
              />
              <input
                type="text"
                value={newSopCrit}
                onChange={(e) => setNewSopCrit(e.target.value)}
                placeholder="Tambah item checklist audit SOP baru..."
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <button
                type="button"
                disabled={!newSopCrit.trim()}
                onClick={() => {
                  setDraftSopItems((prev) => [
                    ...prev,
                    { id: makeId('sop'), clause: newSopClause.trim() || 'SOP', criterion: newSopCrit.trim(), status: 'sesuai', findingNote: '', pic: '' },
                  ]);
                  setNewSopCrit('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
