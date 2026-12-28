import React, { useState } from 'react';
import { useI18n } from '../utils/i18n';
import { 
  Flame, 
  Database, 
  ExternalLink, 
  Copy, 
  Check, 
  X, 
  RefreshCw, 
  Layers,
  KeyRound,
  Eye,
  EyeOff,
  Edit3,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  DownloadCloud,
  UploadCloud,
  FileJson,
  Loader2
} from 'lucide-react';
import { 
  firebaseConfig, 
  testFirestoreConnection, 
  saveCustomFirebaseConfig, 
  resetToDefaultFirebaseConfig 
} from '../firebase/firebaseConfig';
import {
  exportFirestoreBackupPayload,
  bulkRestoreBackupToFirestore,
  FirestoreCloudBackupPayload
} from '../firebase/firestoreService';
import { EngineeringProject, KPIItem, MonitoringColumnConfig } from '../types/engineering';

interface FirebaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectsCount: number;
  projects: EngineeringProject[];
  allYearsData: Record<string, KPIItem[]>;
  monitoringColumns?: MonitoringColumnConfig[];
  onRestoreComplete?: (result: {
    restoredProjects: number;
    restoredKpiRecords: number;
    restoredExtraDocs?: number;
    restoredCollections?: number;
    projects: EngineeringProject[];
    kpiRecords: Array<{ year: string; kpiId: number; months: Record<string, number | null> }>;
    monitoringColumns?: MonitoringColumnConfig[];
  }) => void;
  onRefreshSync?: () => void;
  showToast?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

export const FirebaseConfigModal: React.FC<FirebaseConfigModalProps> = ({
  isOpen,
  onClose,
  projectsCount,
  projects,
  allYearsData,
  monitoringColumns,
  onRestoreComplete,
  onRefreshSync,
  showToast
}) => {
  const { lang, tr } = useI18n();
  const [copied, setCopied] = useState(false);
  const [rulesCopied, setRulesCopied] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'success' | 'checking'>('idle');
  const [isEditing, setIsEditing] = useState(false);

  // Cloud Backup & Restore State
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    rawPayload: FirestoreCloudBackupPayload;
    projectsCount: number;
    kpiRecordsCount: number;
    extraDocsCount: number;
    exportedAt: string;
    sourceProjectId: string;
  } | null>(null);
  const restoreInputRef = React.useRef<HTMLInputElement>(null);

  // Edit form state
  const [formData, setFormData] = useState({
    projectId: firebaseConfig.projectId || '',
    apiKey: firebaseConfig.apiKey || '',
    authDomain: firebaseConfig.authDomain || '',
    storageBucket: firebaseConfig.storageBucket || '',
    messagingSenderId: firebaseConfig.messagingSenderId || '',
    appId: firebaseConfig.appId || '',
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || ''
  });

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(JSON.stringify(firebaseConfig, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyRules = () => {
    const rulesText = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if true;
    }
  }
}`;
    navigator.clipboard.writeText(rulesText);
    setRulesCopied(true);
    setTimeout(() => setRulesCopied(false), 2500);
  };

  const handleTestPing = async () => {
    setConnectionStatus('checking');
    try {
      const ok = await testFirestoreConnection();
      setConnectionStatus(ok ? 'success' : 'idle');
    } catch {
      setConnectionStatus('idle');
    }
    setTimeout(() => setConnectionStatus('idle'), 3000);
  };

  const handleRefresh = () => {
    setRefreshing(true);
    if (onRefreshSync) onRefreshSync();
    handleTestPing();
    setTimeout(() => setRefreshing(false), 800);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    saveCustomFirebaseConfig({
      projectId: formData.projectId.trim(),
      apiKey: formData.apiKey.trim(),
      authDomain: formData.authDomain.trim(),
      storageBucket: formData.storageBucket.trim(),
      messagingSenderId: formData.messagingSenderId.trim(),
      appId: formData.appId.trim(),
      firestoreDatabaseId: formData.firestoreDatabaseId.trim()
    });
  };

  const handleReset = () => {
    if (window.confirm(tr(
      'Reset konfigurasi Firebase kembali ke pengaturan awal bawaan file config?',
      'Reset Firebase configuration back to default config file settings?',
      'Firebase設定を初期設定ファイルの状態にリセットしますか？'
    ))) {
      resetToDefaultFirebaseConfig();
    }
  };

  const handleCloudBackup = async () => {
    if (isBackingUp) return;
    setIsBackingUp(true);
    setBackupMessage(null);
    try {
      const payload = await exportFirestoreBackupPayload({
        firebaseProjectId: firebaseConfig.projectId || 'firestore',
        fallbackProjects: projects,
        allYearsData,
        monitoringColumns,
      });

      const jsonText = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
      const fileName = `cloud-backup-${firebaseConfig.projectId || 'engineering'}-${stamp}.json`;

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      const extraCount = Object.values(payload.collections || {}).reduce(
        (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
        0
      );
      const msg = tr(
        `Full Backup JSON v2 berhasil diunduh (${payload.projectsCount} proyek SPK, ${payload.kpiRecordsCount} KPI, & ${extraCount} dokumen modul pendukung).`,
        `Full JSON v2 Backup downloaded (${payload.projectsCount} SPK projects, ${payload.kpiRecordsCount} KPI, & ${extraCount} supporting docs).`,
        `フルバックアップ(JSON v2)を保存しました（SPK ${payload.projectsCount}件・KPI ${payload.kpiRecordsCount}件・その他 ${extraCount}件）。`
      );
      setBackupMessage({ type: 'success', text: msg });
      if (showToast) showToast(msg, 'success');
    } catch (err) {
      const msg = tr(
        `Gagal membuat Cloud Backup: ${err instanceof Error ? err.message : String(err)}`,
        `Failed to create Cloud Backup: ${err instanceof Error ? err.message : String(err)}`,
        `クラウドバックアップの作成に失敗しました: ${err instanceof Error ? err.message : String(err)}`
      );
      setBackupMessage({ type: 'error', text: msg });
      if (showToast) showToast(msg, 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleRestoreFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FirestoreCloudBackupPayload;
      const projLen = Array.isArray(parsed.projects)
        ? parsed.projects.filter((p) => p && p.SPK).length
        : 0;
      const kpiLen = Array.isArray(parsed.kpiRecordsRaw)
        ? parsed.kpiRecordsRaw.length
        : parsed.kpiYears
        ? Object.values(parsed.kpiYears).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0)
        : 0;

      const extraDocsCount = parsed.collections && typeof parsed.collections === 'object'
        ? Object.values(parsed.collections).reduce(
            (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
            0
          )
        : 0;

      if (projLen === 0 && kpiLen === 0 && extraDocsCount === 0) {
        throw new Error(tr(
          'File JSON tidak mengandung data proyek, KPI, maupun koleksi pendukung yang valid.',
          'JSON file does not contain valid project, KPI, or supporting collection records.',
          'JSONファイルに有効な案件データ・KPI・関連データが含まれていません。'
        ));
      }

      setPendingRestore({
        fileName: file.name,
        rawPayload: parsed,
        projectsCount: projLen,
        kpiRecordsCount: kpiLen,
        extraDocsCount,
        exportedAt: parsed.exportedAt || '-',
        sourceProjectId: parsed.firebaseProjectId || '-',
      });
    } catch (err) {
      const msg = tr(
        `File backup tidak valid: ${err instanceof Error ? err.message : String(err)}`,
        `Invalid backup file: ${err instanceof Error ? err.message : String(err)}`,
        `無効なバックアップファイルです: ${err instanceof Error ? err.message : String(err)}`
      );
      setPendingRestore(null);
      setBackupMessage({ type: 'error', text: msg });
      if (showToast) showToast(msg, 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || isRestoring) return;
    setIsRestoring(true);
    setBackupMessage(null);
    try {
      const res = await bulkRestoreBackupToFirestore(pendingRestore.rawPayload);
      if (onRestoreComplete) {
        onRestoreComplete(res);
      }
      const msg = tr(
        `Restore selesai! ${res.restoredProjects} proyek SPK, ${res.restoredKpiRecords} KPI, & ${res.restoredExtraDocs || 0} dokumen modul di-upsert ke Firestore.`,
        `Restore complete! ${res.restoredProjects} SPK projects, ${res.restoredKpiRecords} KPI, & ${res.restoredExtraDocs || 0} module docs upserted to Firestore.`,
        `復元完了！SPK ${res.restoredProjects}件・KPI ${res.restoredKpiRecords}件・その他 ${res.restoredExtraDocs || 0}件をFirestoreへ反映しました。`
      );
      setBackupMessage({ type: 'success', text: msg });
      setPendingRestore(null);
      if (showToast) showToast(msg, 'success');
    } catch (err) {
      const msg = tr(
        `Gagal restore ke Firestore: ${err instanceof Error ? err.message : String(err)}`,
        `Failed to restore to Firestore: ${err instanceof Error ? err.message : String(err)}`,
        `Firestoreへの復元に失敗しました: ${err instanceof Error ? err.message : String(err)}`
      );
      setBackupMessage({ type: 'error', text: msg });
      if (showToast) showToast(msg, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700/80 rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-2xl text-white overflow-hidden flex flex-col max-h-[92dvh] pb-safe">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-600/20 via-orange-600/10 to-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-gradient-to-tr from-amber-500 to-orange-600 rounded-xl text-white shadow-lg shadow-orange-500/20">
              <Flame className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                  {tr('Konfigurasi Google Firebase Console', 'Google Firebase Console Configuration', 'Google Firebase コンソール設定')}
                </h2>
                <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center space-x-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Cloud Active</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {tr('Proyek Firebase:', 'Firebase Project:', 'Firebase プロジェクト:')} <strong className="text-amber-300 font-mono">{firebaseConfig.projectId}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 text-xs">
          {/* Status Overview Card */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Firebase Project</span>
              <p className="text-xs sm:text-sm font-bold text-amber-400 font-mono mt-1 break-all">
                {firebaseConfig.projectId}
              </p>
              <span className="text-[10px] text-slate-500 mt-0.5 block">Google Cloud Project</span>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{tr('Database Firestore', 'Firestore Database', 'Firestore データベース')}</span>
              <p className="text-xs sm:text-sm font-bold text-emerald-400 font-mono mt-1 truncate" title={firebaseConfig.firestoreDatabaseId || '(default)'}>
                {firebaseConfig.firestoreDatabaseId || '(default)'}
              </p>
              <span className="text-[10px] text-slate-500 mt-0.5 block">{tr('Target Firestore DB', 'Target Firestore DB', '接続先Firestore DB')}</span>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{tr('Data Tersimpan', 'Stored Data', '保存済みデータ')}</span>
              <p className="text-xs sm:text-sm font-bold text-blue-400 font-mono mt-1">
                {tr(`${projectsCount} Proyek SPK`, `${projectsCount} SPK Projects`, `SPK ${projectsCount}件`)}
              </p>
              <span className="text-[10px] text-slate-500 mt-0.5 block">{tr('Real-time Cloud Sync', 'Real-time Cloud Sync', 'リアルタイム同期中')}</span>
            </div>
          </div>

          {/* Active Credentials Panel */}
          <div className="p-4 bg-slate-950/80 rounded-xl border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <KeyRound className="w-4 h-4 text-amber-400" />
                <h3 className="font-bold text-slate-200 text-xs">{tr('Kredensial Firebase Aktif', 'Active Firebase Credentials', '有効なFirebase認証情報')}</h3>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(!isEditing)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition flex items-center space-x-1 text-[11px]"
                >
                  <Edit3 className="w-3 h-3 text-amber-400" />
                  <span>{isEditing ? tr('Tutup Edit', 'Close Edit', '編集を閉じる') : tr('Edit / Ubah Key', 'Edit / Change Key', 'キーを編集/変更')}</span>
                </button>
              </div>
            </div>

            {!isEditing ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 font-mono">
                  <span className="text-[9px] text-slate-400 block font-sans">API KEY:</span>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-amber-300 truncate">
                      {showApiKey 
                        ? firebaseConfig.apiKey 
                        : `${firebaseConfig.apiKey?.slice(0, 10)}••••••••••••••••••••${firebaseConfig.apiKey?.slice(-4)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="text-slate-400 hover:text-white ml-1"
                      title={showApiKey ? tr('Sembunyikan', 'Hide', '非表示') : tr('Tampilkan', 'Show', '表示')}
                    >
                      {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 font-mono">
                  <span className="text-[9px] text-slate-400 block font-sans">AUTH DOMAIN:</span>
                  <p className="text-slate-200 truncate mt-0.5">{firebaseConfig.authDomain}</p>
                </div>

                <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 font-mono">
                  <span className="text-[9px] text-slate-400 block font-sans">APP ID:</span>
                  <p className="text-slate-200 truncate mt-0.5">{firebaseConfig.appId}</p>
                </div>

                <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 font-mono">
                  <span className="text-[9px] text-slate-400 block font-sans">STORAGE BUCKET:</span>
                  <p className="text-slate-200 truncate mt-0.5">{firebaseConfig.storageBucket || '-'}</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveForm} className="space-y-3 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold block mb-1">Project ID</label>
                    <input
                      type="text"
                      value={formData.projectId}
                      onChange={(e) => setFormData({ ...formData, projectId: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                      placeholder="contoh: mechmatrix-engineering"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold block mb-1">API Key</label>
                    <input
                      type="text"
                      value={formData.apiKey}
                      onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-amber-300 font-mono focus:border-amber-500 focus:outline-none"
                      placeholder="AIzaSy..."
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold block mb-1">Auth Domain</label>
                    <input
                      type="text"
                      value={formData.authDomain}
                      onChange={(e) => setFormData({ ...formData, authDomain: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                      placeholder="project.firebaseapp.com"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold block mb-1">App ID</label>
                    <input
                      type="text"
                      value={formData.appId}
                      onChange={(e) => setFormData({ ...formData, appId: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                      placeholder="1:123456789:web:abcdef"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold block mb-1">Storage Bucket</label>
                    <input
                      type="text"
                      value={formData.storageBucket}
                      onChange={(e) => setFormData({ ...formData, storageBucket: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                      placeholder="project.firebasestorage.app"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold block mb-1">
                      {tr('Firestore Database ID (opsional)', 'Firestore Database ID (optional)', 'Firestore データベースID（任意）')}
                    </label>
                    <input
                      type="text"
                      value={formData.firestoreDatabaseId}
                      onChange={(e) => setFormData({ ...formData, firestoreDatabaseId: e.target.value })}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                      placeholder={tr('kosongkan jika menggunakan (default)', 'leave blank for (default)', '(default)の場合は空欄')}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-2.5 py-1 text-slate-400 hover:text-rose-400 flex items-center space-x-1 text-[11px]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{tr('Reset ke Bawaan File', 'Reset to Default File', '初期設定ファイルに戻す')}</span>
                  </button>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
                    >
                      {tr('Batal', 'Cancel', 'キャンセル')}
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs flex items-center space-x-1 shadow"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{tr('Simpan & Terapkan', 'Save & Apply', '保存して適用')}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Cloud Backup & Bulk Restore Panel */}
          <div className="p-4 bg-gradient-to-br from-slate-950 via-indigo-950/35 to-slate-950 rounded-xl border border-cyan-500/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-2">
                <FileJson className="w-4 h-4 text-cyan-400" />
                <div>
                  <h3 className="font-bold text-slate-100 text-xs">
                    {tr('Cloud Backup & Restore Database (JSON)', 'Cloud Backup & Database Restore (JSON)', 'クラウドバックアップ＆JSON復元')}
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    {tr(
                      'Unduh seluruh 9 koleksi Firestore (SPK, KPI, Review Cost/Error, Serah Terima, Feedback, Approval, Staff & Config) ke JSON lossless untuk restore penuh',
                      'Download all 9 Firestore collections (SPK, KPI, Cost/Error, Handovers, Feedback, Approvals, Staff & Config) as lossless JSON for full restore',
                      'Firestoreの主要9コレクションを可逆JSON形式で一括バックアップ・復元できます'
                    )}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/15 border border-cyan-400/30 px-2 py-0.5 rounded-full">
                Full JSON v2
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCloudBackup}
                disabled={isBackingUp || isRestoring}
                className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition flex items-center space-x-1.5 text-xs"
              >
                {isBackingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <DownloadCloud className="w-4 h-4" />
                )}
                <span>{isBackingUp ? tr('Mengambil Snapshot...', 'Creating Snapshot...', 'スナップショット取得中...') : tr('Cloud Backup', 'Cloud Backup', 'クラウドバックアップ')}</span>
              </button>

              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleRestoreFilePicked}
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                disabled={isBackingUp || isRestoring}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-cyan-200 font-bold rounded-xl border border-cyan-400/35 transition flex items-center space-x-1.5 text-xs"
              >
                <UploadCloud className="w-4 h-4 text-cyan-400" />
                <span>{tr('Import & Restore JSON', 'Import & Restore JSON', 'JSONインポート＆復元')}</span>
              </button>
            </div>

            {pendingRestore && (
              <div className="p-3 rounded-xl bg-slate-900/95 border border-amber-400/45 space-y-2.5 animate-in fade-in duration-150">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-amber-300 truncate">
                      {tr('Siap Restore:', 'Ready to Restore:', '復元準備完了:')} {pendingRestore.fileName}
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      {tr('Isi backup:', 'Backup contents:', 'バックアップ内容:')}{' '}
                      <strong className="text-white">
                        {tr(`${pendingRestore.projectsCount} Proyek SPK`, `${pendingRestore.projectsCount} SPK Projects`, `SPK ${pendingRestore.projectsCount}件`)}
                      </strong>{' '}
                      &bull;{' '}
                      <strong className="text-white">
                        {tr(`${pendingRestore.kpiRecordsCount} Record KPI`, `${pendingRestore.kpiRecordsCount} KPI Records`, `KPIレコード ${pendingRestore.kpiRecordsCount}件`)}
                      </strong>
                      {pendingRestore.extraDocsCount > 0 && (
                        <>
                          {' '}&bull;{' '}
                          <strong className="text-emerald-300">
                            {tr(`${pendingRestore.extraDocsCount} Dokumen Modul`, `${pendingRestore.extraDocsCount} Module Docs`, `その他 ${pendingRestore.extraDocsCount}件`)}
                          </strong>
                        </>
                      )}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {tr('Sumber:', 'Source:', 'ソース:')} <span className="font-mono">{pendingRestore.sourceProjectId}</span> &bull; Export:{' '}
                      {pendingRestore.exportedAt !== '-'
                        ? new Date(pendingRestore.exportedAt).toLocaleString(lang === 'en' ? 'en-US' : lang === 'ja' ? 'ja-JP' : 'id-ID')
                        : '-'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    disabled={isRestoring}
                    className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    disabled={isRestoring}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold"
                  >
                    {tr('Batal', 'Cancel', 'キャンセル')}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRestore}
                    disabled={isRestoring}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-[11px] font-extrabold flex items-center gap-1.5 shadow"
                  >
                    {isRestoring ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isRestoring
                        ? tr('Mengirim ke Firestore...', 'Uploading to Firestore...', 'Firestoreへ送信中...')
                        : tr('Konfirmasi Bulk Upsert ke Firestore', 'Confirm Bulk Upsert to Firestore', 'Firestoreへの一括復元を確定')}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {backupMessage && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 ${
                  backupMessage.type === 'success'
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                }`}
              >
                {backupMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span>{backupMessage.text}</span>
              </div>
            )}
          </div>

          {/* Firestore Collections Structure */}
          <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Database className="w-4 h-4 text-amber-400" />
                <h3 className="font-bold text-slate-200">
                  {tr('Struktur Dokumen & Koleksi Cloud Firestore', 'Cloud Firestore Document & Collection Structure', 'Cloud Firestore ドキュメント・コレクション構造')}
                </h3>
              </div>
              <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                {tr('4 Koleksi', '4 Collections', '4 コレクション')}
              </span>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
              <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800/80 flex items-start space-x-2">
                <Layers className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-200 font-mono">engineering_projects</p>
                  <p className="text-[10px] text-slate-400">
                    {tr('Data SPK, customer, tanggal, target delivery & 12 checklist', 'SPK data, customer, dates, delivery targets & 12 checklists', 'SPKデータ・顧客・日付・納期目標・12チェックリスト')}
                  </p>
                </div>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800/80 flex items-start space-x-2">
                <Layers className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-200 font-mono">kpi_records</p>
                  <p className="text-[10px] text-slate-400">
                    {tr('Capaian KPI bulanan Jan-Des per tahun (2026-2030)', 'Monthly Jan-Dec KPI records per year (2026-2030)', '年次月別（1〜12月）KPI実績データ (2026-2030)')}
                  </p>
                </div>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800/80 flex items-start space-x-2">
                <Layers className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-200 font-mono">review_cost_records</p>
                  <p className="text-[10px] text-slate-400">
                    {tr('Anggaran, pengeluaran design, lembur & efisiensi biaya', 'Budget, design expenses, overtime & cost efficiency', '予算・設計経費・残業費・コスト効率データ')}
                  </p>
                </div>
              </div>
              <div className="p-2.5 bg-slate-900 rounded-lg border border-slate-800/80 flex items-start space-x-2">
                <Layers className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-200 font-mono">review_error_records</p>
                  <p className="text-[10px] text-slate-400">
                    {tr('Pencatatan drawing revisi, part error & error rate (%)', 'Drawing revisions, part errors & error rate (%) logs', '図面修正・部品エラー・エラー率(%)記録')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Guide & Rules Tips */}
          <div className="p-3.5 bg-amber-950/20 rounded-xl border border-amber-800/30 text-xs space-y-2">
            <div className="flex items-start space-x-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-300">
                  {tr('Tips Izin Akses Firestore di Firebase Console Anda:', 'Firestore Access Rules Tip in Firebase Console:', 'FirebaseコンソールでのFirestoreルール設定ヒント:')}
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                  {lang === 'en' ? (
                    <>Ensure the <strong>Firestore Database &gt; Rules</strong> tab in your Firebase Console allows read/write, or copy the template rules below:</>
                  ) : lang === 'ja' ? (
                    <>Firebaseコンソールの <strong>Firestore Database &gt; ルール</strong> で読み書きが許可されているか確認してください:</>
                  ) : (
                    <>Pastikan tab <strong>Firestore Database &gt; Rules</strong> di Firebase Console Anda mengizinkan read/write, atau salin template rules berikut:</>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-slate-400 font-mono">allow read, write: if true;</span>
              <button
                type="button"
                onClick={handleCopyRules}
                className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-[10px] font-semibold flex items-center space-x-1 transition"
              >
                {rulesCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{rulesCopied ? tr('Rules Tersalin!', 'Rules Copied!', 'ルールをコピー完了！') : tr('Salin Contoh Rules', 'Copy Sample Rules', 'サンプルルールをコピー')}</span>
              </button>
            </div>
          </div>

          {/* Config JSON & Direct Access */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-300">Firebase SDK Config JSON:</span>
              <button
                type="button"
                onClick={handleCopy}
                className="text-[11px] px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition flex items-center space-x-1"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? tr('Tersalin!', 'Copied!', 'コピー完了！') : tr('Salin JSON', 'Copy JSON', 'JSONをコピー')}</span>
              </button>
            </div>
            <pre className="p-3 bg-slate-950 text-slate-300 rounded-xl border border-slate-800 font-mono text-[10px] overflow-x-auto max-h-32">
              {JSON.stringify(firebaseConfig, null, 2)}
            </pre>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl border border-slate-700 transition flex items-center space-x-1.5 disabled:opacity-50 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-amber-400' : ''}`} />
              <span>{refreshing ? tr('Menyinkronkan...', 'Syncing...', '同期中...') : tr('Tes Ping & Sinkron', 'Test Ping & Sync', '接続テスト＆同期')}</span>
            </button>
            {connectionStatus === 'success' && (
              <span className="text-emerald-400 text-[11px] flex items-center space-x-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{tr('Terhubung!', 'Connected!', '接続完了！')}</span>
              </span>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <a
              href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold rounded-xl shadow-lg shadow-orange-500/20 transition flex items-center space-x-1.5 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{tr('Buka Firebase Console', 'Open Firebase Console', 'Firebaseコンソールを開く')}</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl border border-slate-700 transition text-xs"
            >
              {tr('Tutup', 'Close', '閉じる')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
