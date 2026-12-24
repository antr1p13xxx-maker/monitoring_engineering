import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  Eye,
  File as FileIcon,
  FileText,
  HardDrive,
  Link as LinkIcon,
  Trash2,
  X,
} from 'lucide-react';
import { ProjectDriveFile } from '../types/engineering';
import {
  deleteDriveFile,
  downloadDriveFileBlob,
  DriveAuthError,
  DriveAuthSnapshot,
  googleDriveSignIn,
  MAX_DRIVE_UPLOAD_BYTES,
  uploadFileToGoogleDrive,
} from '../firebase/googleDriveService';
import { GoogleSignInButton } from './GoogleSignInButton';
import { formatFileSize } from '../utils/partAttachmentUtils';
import { useI18n } from '../utils/i18n';

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  spk: string | null;
  existingFiles?: ProjectDriveFile[];
  driveAuth: DriveAuthSnapshot;
  onUploadSuccess: (
    spk: string,
    fileUrl: string,
    fileName: string,
    driveMeta?: ProjectDriveFile
  ) => void;
  onDeleteProjectFile?: (spk: string, fileId: string, fileName: string) => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  isOpen,
  onClose,
  spk,
  existingFiles = [],
  driveAuth,
  onUploadSuccess,
  onDeleteProjectFile,
}) => {
  const { lang, tr } = useI18n();
  const [activeTab, setActiveTab] = useState<'upload' | 'link'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customLink, setCustomLink] = useState('');
  const [shareWithTeam, setShareWithTeam] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProjectDriveFile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setSelectedFile(null);
      setCustomLink('');
      setErrorMsg(null);
      setUploadProgress(0);
      setPendingDelete(null);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.size > MAX_DRIVE_UPLOAD_BYTES) {
        setErrorMsg(
          tr(
            `Ukuran file "${file.name}" (${formatFileSize(file.size)}) melebihi batas 100 MB.`,
            `File "${file.name}" (${formatFileSize(file.size)}) exceeds the 100 MB limit.`,
            `ファイル「${file.name}」は上限100MBを超えています。`
          )
        );
        return;
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(file);
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        setPreviewUrl(null);
      }
    }
  };

  const lowerSelected = selectedFile?.name.toLowerCase() || '';
  const isPdf =
    selectedFile?.type === 'application/pdf' || lowerSelected.endsWith('.pdf');
  const isCad = /\.(step|stp|iges|igs|sldprt|sldasm|dwg|dxf|stl)$/i.test(lowerSelected);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    try {
      await googleDriveSignIn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr(
              'Login Google dibatalkan atau pop-up diblokir.',
              'Sign-in was cancelled or pop-ups were blocked.',
              'ログインがキャンセルまたはブロックされました。'
            )
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleUpload = async () => {
    if (!spk) return;
    setErrorMsg(null);

    if (activeTab === 'link') {
      const trimmed = customLink.trim();
      if (!trimmed) return;
      onUploadSuccess(spk, trimmed, 'Google Drive Link');
      onClose();
      return;
    }

    if (!selectedFile) return;

    if (!driveAuth.isConnected) {
      setErrorMsg(
        tr(
          'Hubungkan Google Drive terlebih dahulu agar file dapat diunggah & tersinkron ke semua perangkat.',
          'Connect Google Drive first so files can be uploaded and synced across all devices.',
          'すべての端末と同期するため、先にGoogle Driveに接続してください。'
        )
      );
      return;
    }

    setIsUploading(true);
    setUploadProgress(5);
    try {
      const uploaded = await uploadFileToGoogleDrive(selectedFile, {
        subfolderPath: ['SPK', spk],
        shareAnyoneWithLink: shareWithTeam,
        appProperties: { spk },
        onProgress: (pct) => setUploadProgress(pct),
      });

      const driveMeta: ProjectDriveFile = {
        id: `pdrv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        driveFileId: uploaded.fileId,
        fileName: uploaded.name,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        webViewLink: uploaded.webViewLink,
        webContentLink: uploaded.webContentLink,
        uploadedAt: uploaded.modifiedTime || new Date().toISOString(),
        sharedPublicly: uploaded.sharedPublicly,
      };

      onUploadSuccess(spk, uploaded.webViewLink, uploaded.name, driveMeta);
      onClose();
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tr('Gagal mengunggah file ke Google Drive.', 'Failed to upload file to Google Drive.', 'アップロードに失敗しました。')
        );
      }
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDownloadExisting = async (file: ProjectDriveFile) => {
    try {
      const { blob } = await downloadDriveFileBlob(file.driveFileId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2500);
    } catch {
      const fallback = file.webContentLink || file.webViewLink;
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

  const handleConfirmDeleteExisting = async () => {
    if (!spk || !pendingDelete) return;
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      if (driveAuth.isConnected && pendingDelete.driveFileId) {
        await deleteDriveFile(pendingDelete.driveFileId);
      }
      onDeleteProjectFile?.(spk, pendingDelete.driveFileId, pendingDelete.fileName);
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

  return (
    <div className="fixed inset-0 bg-slate-950/80 z-[140] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col border border-indigo-200/70 max-h-[92dvh]">
        <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-emerald-400 shrink-0" />
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0a0f2c] via-[#172554] to-[#1e1b4b] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex justify-between items-center shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2 sm:p-2.5 bg-gradient-to-br from-cyan-400 via-blue-500 to-indigo-600 rounded-xl text-white shadow-lg shadow-cyan-500/25 shrink-0">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-white tracking-wide truncate">
                {tr(
                  'Upload File PDF, CAD & Lainnya (Google Drive)',
                  'Upload PDF, CAD & Other Files (Google Drive)',
                  'PDF・CAD・その他ファイルのアップロード（Google Drive）'
                )}
              </h3>
              <p className="text-xs text-cyan-200/80 mt-0.5 truncate">
                {tr('Target SPK:', 'Target SPK:', '対象SPK:')}{' '}
                <span className="text-emerald-300 font-mono font-bold">{spk}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 sm:px-6 pt-3 gap-4 text-xs font-semibold overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`pb-2.5 min-h-[40px] whitespace-nowrap flex items-center space-x-1.5 border-b-2 transition cursor-pointer ${
              activeTab === 'upload'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <HardDrive className="w-4 h-4" />
            <span>{tr('Upload ke Google Drive', 'Upload to Google Drive', 'Google Driveにアップロード')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('link')}
            className={`pb-2.5 min-h-[40px] whitespace-nowrap flex items-center space-x-1.5 border-b-2 transition cursor-pointer ${
              activeTab === 'link'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <LinkIcon className="w-4 h-4" />
            <span>{tr('Tempel Link Drive', 'Paste Drive Link', 'Driveリンクを貼り付け')}</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 pb-safe">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="break-words">{errorMsg}</span>
            </div>
          )}

          {activeTab === 'upload' ? (
            <div className="space-y-3">
              {/* Google Drive Connection Status */}
              {driveAuth.isConnected ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-emerald-900 truncate">
                      {tr('Terhubung:', 'Connected:', '接続中:')} {driveAuth.email || driveAuth.displayName}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                    {tr('Sinkron Aktif', 'Sync Ready', '同期OK')}
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2.5 text-center">
                  <p className="text-xs font-semibold text-slate-700">
                    {tr(
                      'Masuk dengan Google Drive agar file PDF, CAD, Office, gambar, atau ZIP langsung tersimpan di Drive & tersinkron ke semua perangkat.',
                      'Sign in with Google Drive so PDF, CAD, Office, image, or ZIP files are saved directly to Drive and synced across all devices.',
                      'Google Driveに接続すると、PDF・CAD・Office・画像・ZIPがDriveに保存され全端末と同期されます。'
                    )}
                  </p>
                  <div className="flex justify-center">
                    <GoogleSignInButton
                      onClick={handleSignIn}
                      isLoading={isSigningIn}
                      label={tr('Sign in with Google', 'Sign in with Google', 'Googleでログイン')}
                      className="text-xs py-2 px-4"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5 flex items-center justify-between gap-2">
                  <span>
                    {tr(
                      'Pilih File (PDF, CAD, Office, Gambar, ZIP, dll.):',
                      'Select File (PDF, CAD, Office, Image, ZIP, etc.):',
                      'ファイルを選択（PDF・CAD・Office・画像・ZIP等）:'
                    )}
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal shrink-0">
                    {tr('Maks. 100 MB', 'Max. 100 MB', '最大 100 MB')}
                  </span>
                </label>
                <div className="border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl p-4 sm:p-5 text-center bg-slate-50/70 transition">
                  <input
                    type="file"
                    id="file-upload-input"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <label
                    htmlFor="file-upload-input"
                    className="cursor-pointer flex flex-col items-center justify-center space-y-2 py-1"
                  >
                    <div className="p-3 bg-white border border-slate-200 rounded-full shadow-sm">
                      <CloudUpload className="w-6 h-6 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-700">
                        {tr(
                          'Ketuk untuk memilih file dari perangkat',
                          'Tap to select a file from your device',
                          'タップして端末からファイルを選択'
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {lang === 'en' ? (
                          <>Supports <strong className="text-rose-600 font-bold">.PDF</strong>, .STEP, .DWG, .DXF, .XLSX, .DOCX, Images, .ZIP & more</>
                        ) : lang === 'ja' ? (
                          <>対応形式: <strong className="text-rose-600 font-bold">.PDF</strong>, .STEP, .DWG, .DXF, .XLSX, .DOCX, 画像, .ZIP 他</>
                        ) : (
                          <>Mendukung <strong className="text-rose-600 font-bold">.PDF</strong>, .STEP, .DWG, .DXF, .XLSX, .DOCX, Gambar, .ZIP & lainnya</>
                        )}
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {selectedFile && (
                <div
                  className={`p-3.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs transition ${
                    isPdf
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : isCad
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                  }`}
                >
                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isPdf
                          ? 'bg-rose-100 text-rose-600'
                          : isCad
                          ? 'bg-emerald-100 text-emerald-600'
                          : 'bg-indigo-100 text-indigo-600'
                      }`}
                    >
                      {isPdf ? (
                        <FileText className="w-5 h-5" />
                      ) : isCad ? (
                        <Box className="w-5 h-5" />
                      ) : (
                        <FileIcon className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-2">
                        <p className="font-bold truncate">{selectedFile.name}</p>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            isPdf
                              ? 'bg-rose-600 text-white'
                              : isCad
                              ? 'bg-emerald-600 text-white'
                              : 'bg-indigo-600 text-white'
                          }`}
                        >
                          {isPdf ? 'PDF' : isCad ? 'CAD' : 'FILE'}
                        </span>
                      </div>
                      <p className="text-[10px] mt-0.5 opacity-80">
                        {formatFileSize(selectedFile.size)} •{' '}
                        {tr(
                          'Akan diunggah ke folder Google Drive SPK',
                          'Will upload to SPK Google Drive folder',
                          'SPKのGoogle Driveフォルダに保存'
                        )}
                      </p>
                    </div>
                  </div>

                  {previewUrl && (
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 bg-white hover:bg-rose-100 border border-rose-300 text-rose-700 rounded-lg text-[11px] font-semibold flex items-center space-x-1 shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{tr('Lihat PDF', 'View PDF', 'PDFを表示')}</span>
                    </a>
                  )}
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={shareWithTeam}
                  onChange={(e) => setShareWithTeam(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  {tr(
                    'Izinkan siapa saja yang memiliki link melihat file (disarankan agar perangkat/akun tim lain bisa langsung membuka)',
                    'Allow anyone with the link to view (recommended so other team devices/accounts can open directly)',
                    'リンクを知っている全員に閲覧を許可（他端末・他アカウントでの閲覧用）'
                  )}
                </span>
              </label>

              {isUploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold text-indigo-700 tabular-nums">
                    <span>{tr('Mengunggah ke Google Drive...', 'Uploading to Google Drive...', 'Google Driveにアップロード中...')}</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-indigo-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                {tr(
                  'Tautan File Dokumen PDF atau Folder Google Drive:',
                  'PDF Document Link or Google Drive Folder URL:',
                  'PDFファイルまたはGoogleドライブフォルダのURL:'
                )}
              </label>
              <input
                type="url"
                value={customLink}
                onChange={(e) => setCustomLink(e.target.value)}
                placeholder={tr(
                  'https://drive.google.com/file/d/... atau https://drive.google.com/drive/folders/...',
                  'https://drive.google.com/file/d/... or https://drive.google.com/drive/folders/...',
                  'https://drive.google.com/file/d/... または https://drive.google.com/drive/folders/...'
                )}
                className="w-full text-base sm:text-xs bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none placeholder-slate-400"
              />
              <p className="text-[10px] text-slate-400">
                {tr(
                  'Pastikan akses berbagi file di Google Drive diatur ke "Siapa saja yang memiliki link" agar tim dapat membukanya di perangkat lain.',
                  'Make sure Google Drive sharing access is set to "Anyone with the link" so the team can open it on other devices.',
                  '他端末から閲覧できるよう、共有設定を「リンクを知っている全員」にしてください。'
                )}
              </p>
            </div>
          )}

          {/* Existing Synced Files for this SPK */}
          {existingFiles.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-indigo-600" />
                  {tr(
                    `File Tersinkron di SPK Ini (${existingFiles.length})`,
                    `Synced Files on This SPK (${existingFiles.length})`,
                    `このSPKの同期済みファイル (${existingFiles.length})`
                  )}
                </h4>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {existingFiles.map((f) => (
                  <div
                    key={f.id || f.driveFileId}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-800 truncate">{f.fileName}</p>
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        {formatFileSize(f.sizeBytes)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={f.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={tr('Buka di Drive', 'Open in Drive', 'Driveで開く')}
                        className="p-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleDownloadExisting(f)}
                        title={tr('Unduh', 'Download', 'ダウンロード')}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {onDeleteProjectFile && (
                        <button
                          type="button"
                          onClick={() => setPendingDelete(f)}
                          title={tr('Hapus file', 'Delete file', '削除')}
                          className="p-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Explicit Delete Confirmation */}
          {pendingDelete && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  {tr(
                    `Hapus "${pendingDelete.fileName}" dari SPK ini & Google Drive?`,
                    `Delete "${pendingDelete.fileName}" from this SPK & Google Drive?`,
                    `「${pendingDelete.fileName}」をこのSPKとGoogle Driveから削除しますか？`
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setPendingDelete(null)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  {tr('Batal', 'Cancel', 'キャンセル')}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDeleteExisting()}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
                >
                  {isDeleting ? '...' : tr('Ya, Hapus', 'Confirm Delete', '削除')}
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isUploading}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              {tr('Tutup', 'Close', '閉じる')}
            </button>
            <button
              type="button"
              onClick={() => void handleUpload()}
              disabled={
                (activeTab === 'upload' && (!selectedFile || !driveAuth.isConnected)) ||
                (activeTab === 'link' && !customLink.trim()) ||
                isUploading
              }
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-md transition flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              {isUploading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{tr('Mengunggah...', 'Uploading...', 'アップロード中...')}</span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-4 h-4" />
                  <span>
                    {activeTab === 'link'
                      ? tr('Simpan Link Drive', 'Save Drive Link', 'リンクを保存')
                      : tr('Upload & Sinkron ke Drive', 'Upload & Sync to Drive', 'Driveに保存・同期')}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
