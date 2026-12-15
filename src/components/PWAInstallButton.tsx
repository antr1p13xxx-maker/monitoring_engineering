import React, { useState } from 'react';
import {
  Download,
  Monitor,
  Smartphone,
  Share,
  PlusSquare,
  ExternalLink,
  Copy,
  Check,
  X,
  MoreVertical,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../utils/i18n';

interface PWAInstallButtonProps {
  compactMobile?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compactMobile = false }) => {
  const { tx, tr } = useI18n();
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Sembunyikan tombol jika aplikasi sudah berjalan dalam mode Standalone (terinstall)
  if (isInstalled) {
    return null;
  }

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={
          isInstallable
            ? tr('Install aplikasi ke PC / HP Anda', 'Install app to your PC / Phone', 'PCやスマホにアプリをインストール')
            : tr('Panduan install aplikasi di PC & HP', 'App installation guide for PC & Mobile', 'PC・スマホ向けインストール手順')
        }
        className={`${
          compactMobile ? 'px-2.5 py-2 min-h-[38px]' : 'px-3 py-1.5'
        } rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-white shadow-md shadow-emerald-500/25 cursor-pointer whitespace-nowrap active:scale-95`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compactMobile ? 'hidden sm:inline' : ''}>{tx('Install App')}</span>
        {compactMobile && <span className="sm:hidden text-[11px]">{tx('Install')}</span>}
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 bg-slate-950/80 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-indigo-200/80 text-slate-800 max-h-[90dvh] flex flex-col">
            <div className="h-1.5 w-full bg-gradient-to-r from-cyan-400 via-teal-500 to-emerald-500 shrink-0" />
            <div className="bg-gradient-to-r from-[#0a0f2c] via-[#172554] to-[#1e1b4b] px-4 sm:px-5 py-3.5 sm:py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2 sm:p-2.5 rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-500 text-white shadow-lg shadow-cyan-500/25">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold">
                    {tr('Install Aplikasi di PC & HP', 'Install App on PC & Mobile', 'PC・スマホにアプリを導入')}
                  </h3>
                  <p className="text-[11px] text-cyan-200/85">
                    {tr(
                      'Akses cepat dari Desktop, Android & iPhone seperti aplikasi native',
                      'Fast native-like access on Desktop, Android & iPhone',
                      'デスクトップ、Android、iPhoneからネイティブアプリのように高速起動'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
              {isInIframe && (
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 text-xs text-amber-950 space-y-2">
                  <p className="font-bold">
                    {tr('Aplikasi sedang dibuka di dalam frame preview.', 'App is currently open inside a preview frame.', 'アプリは現在プレビューフレーム内で開かれています。')}
                  </p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    {tr(
                      'Untuk memunculkan tombol install otomatis di PC atau HP, buka aplikasi langsung di tab browser baru terlebih dahulu:',
                      'To enable automatic installation on PC or Mobile, open the app directly in a new browser tab first:',
                      'PCやスマホで自動インストールボタンを表示するには、先に新しいブラウザタブで直接開いてください：'
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-[11px] shadow-sm transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{tx('Buka di Tab Baru')}</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100/60 text-amber-900 font-bold text-[11px] transition"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{tx('Link Tersalin')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{tx('Salin URL')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className={`p-3.5 rounded-xl border ${!isIOS && !isAndroid ? 'bg-blue-50/70 border-blue-200' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center space-x-2 mb-2">
                  <div className="p-1.5 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    PC / Laptop (Chrome / Edge)
                  </h4>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {tr(
                    'Buka aplikasi di Chrome/Edge lalu klik tombol Install App di header atau ikon Install di address bar.',
                    'Open the app in Chrome/Edge then click Install App in the header or the Install icon in the address bar.',
                    'ChromeまたはEdgeで開き、ヘッダーの「アプリ導入」またはアドレスバーのインストールアイコンをクリックします。'
                  )}
                </p>
              </div>

              <div className={`p-3.5 rounded-xl border ${isAndroid ? 'bg-emerald-50/80 border-emerald-300' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center space-x-2 mb-2">
                  <div className="p-1.5 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    Android (Google Chrome)
                  </h4>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {tr(
                    'Buka di Chrome Android, ketuk menu titik tiga (⋮) lalu pilih Tambahkan ke Layar Utama / Install app.',
                    'Open in Android Chrome, tap the three-dot menu (⋮), and choose Add to Home Screen / Install app.',
                    'Android版Chromeで開き、右上のメニュー(⋮)から「ホーム画面に追加 / アプリをインストール」を選択します。'
                  )}
                </p>
              </div>

              <div className={`p-3.5 rounded-xl border ${isIOS ? 'bg-indigo-50/80 border-indigo-300' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center space-x-2 mb-2">
                  <div className="p-1.5 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-extrabold text-slate-900">
                    iPhone / iPad (Safari)
                  </h4>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed flex flex-wrap items-center gap-1">
                  {tr(
                    'Buka di Safari, ketuk Share lalu pilih Add to Home Screen / Tambah ke Layar Utama.',
                    'Open in Safari, tap Share, and select Add to Home Screen.',
                    'Safariで開き、共有ボタンから「ホーム画面に追加」を選択してください。'
                  )}
                  <Share className="w-3 h-3 inline text-blue-600" />
                  <PlusSquare className="w-3 h-3 inline text-indigo-600" />
                  <MoreVertical className="w-3 h-3 hidden" />
                </p>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-slate-800 to-indigo-900 hover:from-slate-700 hover:to-indigo-800 text-white text-xs font-bold transition"
              >
                {tx('Tutup')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
