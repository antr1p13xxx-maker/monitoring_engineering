import React, { useEffect, useState } from 'react';
import { StandartPartAttachment } from '../types/engineering';
import { useI18n } from '../utils/i18n';
import {
  dataUrlToBlobUrl,
  downloadAttachment,
  formatFileSize,
} from '../utils/partAttachmentUtils';
import {
  downloadDriveFileBlob,
  getDrivePreviewEmbedUrl,
} from '../firebase/googleDriveService';
import {
  X,
  Download,
  FileText,
  Image as ImageIcon,
  Trash2,
  Tag,
  ExternalLink,
  HardDrive,
  File as FileIcon,
  AlertTriangle,
} from 'lucide-react';

interface PartAttachmentPreviewModalProps {
  attachment: StandartPartAttachment | null;
  onClose: () => void;
  onDelete?: () => void;
}

export const PartAttachmentPreviewModal: React.FC<PartAttachmentPreviewModalProps> = ({
  attachment,
  onClose,
  onDelete,
}) => {
  const { lang, tr } = useI18n();
  const [blobPreviewUrl, setBlobPreviewUrl] = useState<string | null>(null);
  const [isLoadingDriveBlob, setIsLoadingDriveBlob] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const isDriveStored = Boolean(
    attachment && (attachment.storageProvider === 'gdrive' || attachment.driveFileId)
  );

  useEffect(() => {
    setConfirmDeleteOpen(false);
    if (!attachment) {
      setBlobPreviewUrl(null);
      return;
    }

    let createdUrl: string | null = null;
    let cancelled = false;

    if (attachment.dataUrl) {
      if (attachment.fileType === 'pdf') {
        createdUrl = dataUrlToBlobUrl(attachment.dataUrl);
        setBlobPreviewUrl(createdUrl);
      } else {
        setBlobPreviewUrl(attachment.dataUrl);
      }
    } else if (attachment.driveFileId && attachment.fileType === 'image') {
      setIsLoadingDriveBlob(true);
      downloadDriveFileBlob(attachment.driveFileId)
        .then(({ blob }) => {
          if (cancelled) return;
          createdUrl = URL.createObjectURL(blob);
          setBlobPreviewUrl(createdUrl);
        })
        .catch(() => {
          if (!cancelled) setBlobPreviewUrl(null);
        })
        .finally(() => {
          if (!cancelled) setIsLoadingDriveBlob(false);
        });
    } else {
      setBlobPreviewUrl(null);
    }

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [attachment]);

  if (!attachment) return null;

  const isPdf = attachment.fileType === 'pdf';
  const isImage = attachment.fileType === 'image';
  const driveEmbedUrl = attachment.driveFileId
    ? getDrivePreviewEmbedUrl(attachment.driveFileId)
    : null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/85 z-[190] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col border border-slate-200 max-h-[92dvh] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="theme-header-bg text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div
              className={`p-2 rounded-xl shrink-0 ${
                isPdf
                  ? 'bg-rose-500/25 text-rose-200'
                  : isImage
                  ? 'bg-emerald-500/25 text-emerald-200'
                  : 'bg-indigo-500/25 text-indigo-200'
              }`}
            >
              {isPdf ? (
                <FileText className="w-5 h-5" />
              ) : isImage ? (
                <ImageIcon className="w-5 h-5" />
              ) : (
                <FileIcon className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                {attachment.fileName}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 mt-0.5">
                <span className="uppercase font-bold">
                  {isPdf
                    ? tr('Dokumen PDF', 'PDF Document', 'PDF文書')
                    : isImage
                    ? tr('Foto Standart Part', 'Standard Part Photo', '標準部品写真')
                    : tr('File Lampiran', 'Attachment File', '添付ファイル')}
                </span>
                <span>•</span>
                <span className="tabular-nums">{formatFileSize(attachment.sizeBytes)}</span>
                {isDriveStored && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-cyan-200 font-semibold">
                      <HardDrive className="w-3 h-3" />
                      Google Drive
                    </span>
                  </>
                )}
                {attachment.partLabel && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                      <Tag className="w-3 h-3" />
                      {attachment.partLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Tutup pratinjau', 'Close preview', 'プレビューを閉じる')}
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Preview Canvas */}
        <div className="p-3 sm:p-5 bg-slate-100 overflow-y-auto flex-1 flex flex-col items-center justify-center">
          {isPdf ? (
            <div className="w-full space-y-2.5">
              {blobPreviewUrl || driveEmbedUrl ? (
                <iframe
                  src={blobPreviewUrl || driveEmbedUrl || ''}
                  title={attachment.fileName}
                  className="w-full h-[58dvh] sm:h-[65dvh] rounded-xl border border-slate-300 bg-white shadow-inner"
                />
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
                  <FileText className="w-10 h-10 text-rose-500 mx-auto" />
                  <p className="text-xs font-semibold text-slate-700">
                    {tr(
                      'Pratinjau PDF tidak didukung langsung di browser ini.',
                      'Direct PDF preview is not supported in this browser.',
                      'このブラウザではPDFの直接プレビューに対応していません。'
                    )}
                  </p>
                </div>
              )}
              <p className="text-[11px] text-slate-500 text-center">
                {lang === 'en' ? (
                  <>If the PDF does not display, tap <strong>Open in Drive</strong> or <strong>Download File</strong> below.</>
                ) : lang === 'ja' ? (
                  <>表示されない場合は、下の <strong>Driveで開く</strong> または <strong>ダウンロード</strong> をタップしてください。</>
                ) : (
                  <>Jika PDF tidak tampil, ketuk <strong>Buka di Drive</strong> atau <strong>Unduh File</strong> di bawah.</>
                )}
              </p>
            </div>
          ) : isImage ? (
            isLoadingDriveBlob ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
                <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-semibold text-slate-600">
                  {tr('Memuat gambar dari Google Drive...', 'Loading image from Google Drive...', 'Google Driveから画像を読み込み中...')}
                </p>
              </div>
            ) : blobPreviewUrl ? (
              <div className="w-full flex items-center justify-center bg-slate-900/5 rounded-xl p-2 border border-slate-200">
                <img
                  src={blobPreviewUrl}
                  alt={attachment.fileName}
                  className="max-h-[64dvh] w-auto max-w-full object-contain rounded-lg shadow-sm"
                />
              </div>
            ) : driveEmbedUrl ? (
              <iframe
                src={driveEmbedUrl}
                title={attachment.fileName}
                className="w-full h-[58dvh] sm:h-[65dvh] rounded-xl border border-slate-300 bg-white shadow-inner"
              />
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
                <ImageIcon className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-xs font-semibold text-slate-600">
                  {tr('Gambar tersimpan di Google Drive. Buka atau unduh untuk melihat.', 'Image is stored in Google Drive. Open or download to view.', '画像はGoogle Driveに保存されています。')}
                </p>
              </div>
            )
          ) : driveEmbedUrl ? (
            <div className="w-full space-y-2.5">
              <iframe
                src={driveEmbedUrl}
                title={attachment.fileName}
                className="w-full h-[55dvh] sm:h-[60dvh] rounded-xl border border-slate-300 bg-white shadow-inner"
              />
              <p className="text-[11px] text-slate-500 text-center">
                {tr(
                  'Untuk file CAD/ZIP atau format khusus, gunakan tombol Unduh File atau Buka di Drive.',
                  'For CAD/ZIP or specialized formats, use Download File or Open in Drive.',
                  'CAD・ZIPなどの形式は「ダウンロード」または「Driveで開く」をご利用ください。'
                )}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2">
              <FileIcon className="w-10 h-10 text-indigo-500 mx-auto" />
              <p className="text-xs font-bold text-slate-800">{attachment.fileName}</p>
              <p className="text-[11px] text-slate-500">
                {tr('Gunakan tombol Unduh File atau Buka di Drive.', 'Use Download File or Open in Drive.', 'ダウンロードまたはDriveで開いてください。')}
              </p>
            </div>
          )}
        </div>

        {/* Delete Confirmation Bar (explicit confirmation before mutating Drive data) */}
        {confirmDeleteOpen && onDelete && (
          <div className="px-4 sm:px-5 py-3 bg-rose-50 border-t border-rose-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-start gap-2 text-xs text-rose-900">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                {isDriveStored
                  ? tr(
                      `Hapus "${attachment.fileName}" dari lampiran & Google Drive?`,
                      `Delete "${attachment.fileName}" from attachments & Google Drive?`,
                      `「${attachment.fileName}」を添付およびGoogle Driveから削除しますか？`
                    )
                  : tr(
                      `Hapus lampiran "${attachment.fileName}"?`,
                      `Delete attachment "${attachment.fileName}"?`,
                      `添付「${attachment.fileName}」を削除しますか？`
                    )}
              </span>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {tr('Batal', 'Cancel', 'キャンセル')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onDelete();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 cursor-pointer"
              >
                {tr('Ya, Hapus', 'Confirm Delete', '削除する')}
              </button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {onDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="min-h-[42px] sm:min-h-[38px] px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{tr('Hapus Lampiran', 'Delete Attachment', '添付を削除')}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {attachment.driveWebViewLink && (
              <a
                href={attachment.driveWebViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] sm:min-h-[38px] px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center space-x-1.5 transition"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{tr('Buka di Drive', 'Open in Drive', 'Driveで開く')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                void downloadAttachment(attachment);
              }}
              className="min-h-[42px] sm:min-h-[38px] px-4 py-2 rounded-xl theme-btn-primary text-xs font-bold flex items-center space-x-1.5 transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{tr('Unduh File', 'Download File', 'ファイルをダウンロード')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              {tr('Tutup', 'Close', '閉じる')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
