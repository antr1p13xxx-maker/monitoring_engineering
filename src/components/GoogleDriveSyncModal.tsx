import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  File as FileIcon,
  FileText,
  FolderSync,
  HardDrive,
  Image as ImageIcon,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { EngineeringProject, ProjectDriveFile } from '../types/engineering';
import {
  APP_DRIVE_ROOT_FOLDER_NAME,
  deleteDriveFile,
  downloadDriveFileBlob,
  DriveAuthError,
  DriveAuthSnapshot,
  DriveFileListItem,
  googleDriveSignIn,
  googleDriveSignOut,
  listAppDriveFiles,
  uploadFileToGoogleDrive,
} from '../firebase/googleDriveService';
import { GoogleSignInButton } from './GoogleSignInButton';
import { formatFileSize } from '../utils/partAttachmentUtils';
import { useI18n } from '../utils/i18n';

interface GoogleDriveSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  authState: DriveAuthSnapshot;
  projects: EngineeringProject[];
  canUpload?: boolean;
  onAttachFileToProject?: (spk: string, fileMeta: ProjectDriveFile) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const GoogleDriveSyncModal: React.FC<GoogleDriveSyncModalProps> = ({
  isOpen,
  onClose,
  authState,
  projects,
  canUpload = true,
  onAttachFileToProject,
  onNotify,
}) => {
  const { tr, lang } = useI18n();
  const [files, setFiles] = useState<DriveFileListItem[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpk, setSelectedSpk] = useState('');
  const [shareWithTeam, setShareWithTeam] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<DriveFileListItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const locale = lang === 'en' ? 'en-US' : lang === 'ja' ? 'ja-JP' : 'id-ID';

  const loadFiles = useCallback(async () => {
    if (!authState.isConnected) return;
    setIsLoadingFiles(true);
    setErrorMsg(null);
    try {
      const list = await listAppDriveFiles(100);
      setFiles(list);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tr('Gagal memuat daftar file dari Google Drive.', 'Failed to load files from Google Drive.', 'Google Driveのファイル読み込みに失敗しました。')
        );
      }
    } finally {
      setIsLoadingFiles(false);
    }
  }, [authState.isConnected, tr]);

  useEffect(() => {
    if (isOpen && authState.isConnected) {
      void loadFiles();
    }
  }, [isOpen, authState.isConnected, loadFiles]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.mimeType.toLowerCase().includes(q) ||
        (f.appProperties?.spk || '').toLowerCase().includes(q)
    );
  }, [files, searchQuery]);

  if (!isOpen) return null;

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      await googleDriveSignIn();
      onNotify?.(
        tr('Google Drive berhasil terhubung!', 'Google Drive connected!', 'Google Driveに接続しました！'),
        'success'
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tr('Login Google dibatalkan atau diblokir pop-up.', 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.', 'ログインがキャンセルまたはブロックされました。');
      setErrorMsg(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await googleDriveSignOut();
    setFiles([]);
    setPendingDelete(null);
    setErrorMsg(null);
    onNotify?.(
      tr('Koneksi Google Drive diputuskan.', 'Disconnected from Google Drive.', 'Google Driveから切断しました。'),
      'info'
    );
  };

  const handleUploadSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (selected.length === 0) return;

    setIsUploading(true);
    setUploadProgress(5);
    setErrorMsg(null);

    try {
      const subfolderPath = selectedSpk ? ['SPK', selectedSpk] : ['Umum'];
      let uploadedCount = 0;

      for (let i = 0; i < selected.length; i++) {
        const file = selected[i];
        const uploaded = await uploadFileToGoogleDrive(file, {
          subfolderPath,
          shareAnyoneWithLink: shareWithTeam,
          appProperties: selectedSpk ? { spk: selectedSpk } : { scope: 'general' },
          onProgress: (pct) => {
            const overall = Math.round(((i + pct / 100) / selected.length) * 100);
            setUploadProgress(overall);
          },
        });
        uploadedCount += 1;

        if (selectedSpk && onAttachFileToProject) {
          onAttachFileToProject(selectedSpk, {
            id: `pdrv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            driveFileId: uploaded.fileId,
            fileName: uploaded.name,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes,
            webViewLink: uploaded.webViewLink,
            webContentLink: uploaded.webContentLink,
            uploadedAt: uploaded.modifiedTime || new Date().toISOString(),
            sharedPublicly: uploaded.sharedPublicly,
          });
        }
      }

      onNotify?.(
        tr(
          `${uploadedCount} file berhasil disinkronkan ke Google Drive${selectedSpk ? ` (${selectedSpk})` : ''}!`,
          `${uploadedCount} file(s) synced to Google Drive${selectedSpk ? ` (${selectedSpk})` : ''}!`,
          `${uploadedCount}件をGoogle Driveに同期しました！`
        ),
        'success'
      );
      await loadFiles();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Gagal mengunggah file ke Google Drive.', 'Failed to upload file to Google Drive.', 'アップロードに失敗しました。')
      );
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDownloadFile = async (item: DriveFileListItem) => {
    try {
      const { blob } = await downloadDriveFileBlob(item.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2500);
    } catch {
      const fallback = item.webContentLink || item.webViewLink;
      if (fallback) {
        const a = document.createElement('a');
        a.href = fallback;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    }
  };

  const confirmDeleteFile = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await deleteDriveFile(pendingDelete.id);
      setFiles((prev) => prev.filter((f) => f.id !== pendingDelete.id));
      onNotify?.(
        tr(
          `"${pendingDelete.name}" dihapus dari Google Drive.`,
          `"${pendingDelete.name}" deleted from Google Drive.`,
          `「${pendingDelete.name}」をGoogle Driveから削除しました。`
        ),
        'info'
      );
      setPendingDelete(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Gagal menghapus file dari Google Drive.', 'Failed to delete file from Google Drive.', '削除に失敗しました。')
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const renderFileIcon = (mime: string, name: string) => {
    const lower = name.toLowerCase();
    if (mime === 'application/pdf' || lower.endsWith('.pdf')) {
      return <FileText className="w-4 h-4 text-rose-600 shrink-0" />;
    }
    if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(lower)) {
      return <ImageIcon className="w-4 h-4 text-emerald-600 shrink-0" />;
    }
    return <FileIcon className="w-4 h-4 text-indigo-600 shrink-0" />;
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div
      className="fixed inset-0 z-[170] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0f172a] via-[#1e293b] to-[#1e3a8a] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/20 shrink-0">
              <HardDrive className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                {tr(
                  'Sinkronisasi File Google Drive',
                  'Google Drive File Synchronization',
                  'Google Drive ファイル同期'
                )}
              </h2>
              <p className="text-[11px] text-cyan-200/85 truncate">
                {tr(
                  `Folder: ${APP_DRIVE_ROOT_FOLDER_NAME} — PDF, CAD, Office, Gambar & semua format`,
                  `Folder: ${APP_DRIVE_ROOT_FOLDER_NAME} — PDF, CAD, Office, Images & all formats`,
                  `フォルダ: ${APP_DRIVE_ROOT_FOLDER_NAME} — PDF・CAD・Office・画像など全形式対応`
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Tutup', 'Close', '閉じる')}
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="break-words">{errorMsg}</span>
              </div>
              {(authState.needsReauth || !authState.isConnected) && (
                <GoogleSignInButton
                  onClick={handleSignIn}
                  isLoading={isSigningIn}
                  label={tr('Masuk Ulang', 'Sign in again', '再ログイン')}
                  className="py-1.5 px-3 text-xs"
                />
              )}
            </div>
          )}

          {!authState.isConnected ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center mx-auto">
                <FolderSync className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-extrabold text-slate-900">
                  {authState.needsReauth
                    ? tr(
                        'Sesi Google Drive Perlu Disambungkan Ulang',
                        'Reconnect Google Drive Session',
                        'Google Driveの再接続が必要です'
                      )
                    : tr(
                        'Hubungkan Google Drive untuk Sinkronisasi Antar Perangkat',
                        'Connect Google Drive for Cross-Device Sync',
                        '端末間同期のためにGoogle Driveを接続'
                      )}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {tr(
                    'Dengan masuk menggunakan akun Google, setiap file PDF, CAD (.STEP/.DWG/.DXF), Excel, Word, gambar, maupun ZIP yang Anda unggah akan tersimpan aman di Google Drive Anda dan langsung bisa dibuka dari perangkat lain.',
                    'By signing in with Google, every PDF, CAD (.STEP/.DWG/.DXF), Excel, Word, image, or ZIP file you upload is stored securely in your Google Drive and synced across devices.',
                    'Googleアカウントでログインすると、PDF・CAD・Office・画像・ZIPファイルがGoogle Driveに安全に保存され、他の端末からも閲覧・ダウンロードできます。'
                  )}
                </p>
              </div>
              <div className="flex justify-center pt-1">
                <GoogleSignInButton
                  onClick={handleSignIn}
                  isLoading={isSigningIn}
                  label={tr('Sign in with Google', 'Sign in with Google', 'Googleでログイン')}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                {tr(
                  'Aplikasi hanya mengakses file & folder yang dibuat melalui aplikasi ini.',
                  'This app only accesses files and folders created through this app.',
                  'このアプリで作成したファイル・フォルダのみアクセスします。'
                )}
              </p>
            </div>
          ) : (
            <>
              {/* Account Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  {authState.photoURL ? (
                    <img
                      src={authState.photoURL}
                      alt={authState.displayName || 'Google'}
                      className="w-9 h-9 rounded-full border border-emerald-300 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      GD
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="text-xs font-extrabold text-emerald-900 truncate">
                        {authState.displayName || 'Google Drive Connected'}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-700 truncate">
                      {authState.email}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void loadFiles()}
                    disabled={isLoadingFiles}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                    {tr('Sinkronkan', 'Sync Now', '同期')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-700 hover:text-rose-700 text-xs font-bold transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {tr('Putuskan', 'Disconnect', '切断')}
                  </button>
                </div>
              </div>

              {/* Upload Bar */}
              {canUpload && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                      <select
                        value={selectedSpk}
                        onChange={(e) => setSelectedSpk(e.target.value)}
                        className="text-xs font-semibold rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-800 focus:outline-none focus:border-indigo-400 max-w-[260px]"
                      >
                        <option value="">
                          {tr('Folder Umum (Tanpa SPK)', 'General Folder (No SPK)', '一般フォルダ')}
                        </option>
                        {projects.map((p) => (
                          <option key={p.SPK} value={p.SPK}>
                            {p.SPK} — {p['Nama Project']}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={shareWithTeam}
                          onChange={(e) => setShareWithTeam(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          {tr(
                            'Izinkan tim buka via link',
                            'Allow link readers (team)',
                            'リンクで共有許可'
                          )}
                        </span>
                      </label>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      onChange={handleUploadSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold shadow-xs transition disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <CloudUpload className="w-4 h-4" />
                      {isUploading
                        ? `${tr('Mengunggah...', 'Uploading...', 'アップロード中...')} ${uploadProgress}%`
                        : tr('Upload File (Semua Format)', 'Upload Files (Any Format)', 'アップロード（全形式）')}
                    </button>
                  </div>
                  {isUploading && (
                    <div className="w-full h-1.5 bg-indigo-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Search & File List */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={tr('Cari nama file, format, atau SPK...', 'Search filename, format, or SPK...', 'ファイル名・形式・SPKで検索...')}
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                    {filteredFiles.length} {tr('file tersimpan', 'files stored', '件')}
                  </span>
                </div>

                {isLoadingFiles ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map((idx) => (
                      <div key={idx} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                    ))}
                  </div>
                ) : filteredFiles.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                    <HardDrive className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-bold text-slate-700">
                      {tr(
                        'Belum ada file yang tersinkron di Google Drive.',
                        'No synced files found in Google Drive yet.',
                        'Google Driveに同期されたファイルはまだありません。'
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    {filteredFiles.map((file) => (
                      <div
                        key={file.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/80 transition"
                      >
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                          <div className="p-2 rounded-lg bg-slate-100 shrink-0">
                            {renderFileIcon(file.mimeType, file.name)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 break-words leading-snug">
                              {file.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500 mt-0.5">
                              <span className="tabular-nums">{formatFileSize(file.size)}</span>
                              <span>•</span>
                              <span>{formatDate(file.modifiedTime)}</span>
                              {file.appProperties?.spk && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold">
                                  {file.appProperties.spk}
                                </span>
                              )}
                              {file.shared && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                  {tr('Link Aktif', 'Shared', '共有中')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={tr('Buka di Google Drive', 'Open in Google Drive', 'Driveで開く')}
                            className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition flex items-center justify-center"
                          >
                            <ExternalLink className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleDownloadFile(file)}
                            title={tr('Unduh file', 'Download file', 'ダウンロード')}
                            className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer flex items-center justify-center"
                          >
                            <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                          </button>
                          {canUpload && (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(file)}
                              title={tr('Hapus dari Google Drive', 'Delete from Google Drive', 'Driveから削除')}
                              className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer flex items-center justify-center"
                            >
                              <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Explicit Delete Confirmation Dialog */}
        {pendingDelete && (
          <div className="px-4 sm:px-5 py-3 bg-rose-50 border-t border-rose-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-start gap-2 text-xs text-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                {tr(
                  `Hapus file "${pendingDelete.name}" secara permanen dari Google Drive? Tindakan ini tidak dapat dibatalkan.`,
                  `Permanently delete "${pendingDelete.name}" from Google Drive? This action cannot be undone.`,
                  `「${pendingDelete.name}」をGoogle Driveから完全に削除しますか？`
                )}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto ml-0 sm:ml-auto">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDelete(null)}
                className="min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer flex items-center justify-center"
              >
                {tr('Batal', 'Cancel', 'キャンセル')}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void confirmDeleteFile()}
                className="min-h-[40px] sm:min-h-0 px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 disabled:opacity-50 cursor-pointer flex items-center justify-center"
              >
                {isDeleting
                  ? tr('Menghapus...', 'Deleting...', '削除中...')
                  : tr('Ya, Hapus dari Drive', 'Confirm Delete', '削除する')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
