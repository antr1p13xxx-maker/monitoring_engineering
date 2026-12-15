import React, { useState } from 'react';
import { CODE_GS_CONTENT, INDEX_HTML_CONTENT, DEPLOYMENT_STEPS } from '../data/appsScriptTemplates';
import { useI18n } from '../utils/i18n';
import { 
  FileCode2, 
  Copy, 
  Check, 
  Download, 
  ExternalLink, 
  Sparkles, 
  BookOpen, 
  CheckCircle2, 
  ChevronRight,
  Code2,
  Terminal,
  FolderArchive
} from 'lucide-react';

const DEPLOY_STEPS_I18N: Record<number, { enTitle: string; jaTitle: string; enDesc: string; jaDesc: string }> = {
  1: {
    enTitle: 'Create Google Spreadsheet',
    jaTitle: 'Googleスプレッドシートを作成',
    enDesc: 'Open Google Drive, create a new Spreadsheet, and name it "Monitoring Engineering CDR 2026".',
    jaDesc: 'Google Driveを開き、新しいスプレッドシートを作成して「Monitoring Engineering CDR 2026」と命名します。'
  },
  2: {
    enTitle: 'Open Apps Script Editor',
    jaTitle: 'Apps Script エディタを開く',
    enDesc: 'Click menu Extensions > Apps Script inside the Spreadsheet.',
    jaDesc: 'スプレッドシートの上部メニューから「拡張機能」>「Apps Script」をクリックします。'
  },
  3: {
    enTitle: 'Paste Code.gs',
    jaTitle: 'Code.gs を貼り付け',
    enDesc: 'Delete the default code in Code.gs and paste the Code.gs source code provided on this page.',
    jaDesc: 'Code.gs内の既存コードを削除し、このページのCode.gsソースコードをすべて貼り付けます。'
  },
  4: {
    enTitle: 'Create Index.html File',
    jaTitle: 'Index.html ファイルを作成',
    enDesc: 'Click the (+) icon next to Files > HTML > name it "Index" (becomes Index.html), then paste the Index.html code.',
    jaDesc: '「ファイル」横の(+) > HTML を選び「Index」と命名（Index.htmlになる）して、Index.htmlコードを貼り付けます。'
  },
  5: {
    enTitle: 'Deploy as Web App',
    jaTitle: 'ウェブアプリとしてデプロイ',
    enDesc: 'Click Deploy > New Deployment > Select Web App > Execute as: Me > Who has access: Anyone > Deploy.',
    jaDesc: '「デプロイ」>「新しいデプロイ」> 種類:「ウェブアプリ」> 実行ユーザー:自分 > アクセスできるユーザー:全員 > デプロイをクリック。'
  },
  6: {
    enTitle: 'Authorize Permissions',
    jaTitle: '権限を承認',
    enDesc: 'On first launch, click Advanced > Go to Monitoring Engineering to grant Spreadsheet, Drive & MailApp permissions.',
    jaDesc: '初回起動時に「詳細」>「Monitoring Engineeringに移動」をクリックし、Spreadsheet・Drive・MailAppの権限を許可します。'
  }
};

export const AppsScriptCodeView: React.FC = () => {
  const { tr, lang } = useI18n();
  const [activeTab, setActiveTab] = useState<'codegs' | 'indexhtml' | 'guide'>('codegs');
  const [copiedGs, setCopiedGs] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);

  const handleCopyGs = () => {
    navigator.clipboard.writeText(CODE_GS_CONTENT);
    setCopiedGs(true);
    setTimeout(() => setCopiedGs(false), 2000);
  };

  const handleCopyHtml = () => {
    navigator.clipboard.writeText(INDEX_HTML_CONTENT);
    setCopiedHtml(true);
    setTimeout(() => setCopiedHtml(false), 2000);
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadGs = () => {
    downloadFile('Code.gs', CODE_GS_CONTENT, 'application/javascript');
  };

  const handleDownloadHtml = () => {
    downloadFile('Index.html', INDEX_HTML_CONTENT, 'text/html');
  };

  const handleDownloadAll = () => {
    handleDownloadGs();
    setTimeout(handleDownloadHtml, 300);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Banner */}
      <div className="theme-header-bg text-white p-4 sm:p-6 rounded-2xl shadow-md border border-white/15 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950 uppercase tracking-wider">
              {tr('Google Apps Script Ready', 'Google Apps Script Ready', 'Google Apps Script 対応')}
            </span>
            <span className="text-xs text-slate-300 font-medium">
              {tr('Versi Standalone WebApp', 'Standalone WebApp Version', 'スタンドアロンWebApp版')}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5">
            {tr('Source Code Code.gs & Index.html', 'Code.gs & Index.html Source Code', 'Code.gs & Index.html ソースコード')}
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl mt-1">
            {tr(
              'File Google Apps Script backend',
              'Google Apps Script backend file',
              'Google Apps Script バックエンドファイル'
            )}{' '}
            (<code className="text-amber-300 font-mono">Code.gs</code>){' '}
            {tr('dan frontend UI', 'and frontend UI', 'およびフロントエンドUI')}{' '}
            (<code className="text-cyan-300 font-mono">Index.html</code>){' '}
            {tr('siap deploy di Spreadsheet.', 'ready to deploy in Google Sheets.', '（スプレッドシートへ即時デプロイ可能）')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            onClick={handleDownloadAll}
            className="w-full md:w-auto min-h-[44px] px-4 py-2.5 theme-btn-primary rounded-xl text-xs font-semibold flex items-center justify-center space-x-2 transition"
          >
            <FolderArchive className="w-4 h-4 shrink-0" />
            <span>{tr('Download Semua File', 'Download All Files', '全ファイルをダウンロード')}</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="flex border-b border-slate-200 bg-slate-50/80 px-3 sm:px-4 pt-3 gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('codegs')}
            className={`min-h-[42px] px-3.5 sm:px-4 py-2.5 rounded-t-xl text-xs font-bold flex items-center space-x-2 border-t border-l border-r transition whitespace-nowrap shrink-0 ${
              activeTab === 'codegs'
                ? 'bg-white text-indigo-700 border-slate-200 shadow-sm'
                : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100'
            }`}
          >
            <Code2 className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Code.gs</span>
            <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">.gs</span>
          </button>

          <button
            onClick={() => setActiveTab('indexhtml')}
            className={`min-h-[42px] px-3.5 sm:px-4 py-2.5 rounded-t-xl text-xs font-bold flex items-center space-x-2 border-t border-l border-r transition whitespace-nowrap shrink-0 ${
              activeTab === 'indexhtml'
                ? 'bg-white text-indigo-700 border-slate-200 shadow-sm'
                : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100'
            }`}
          >
            <FileCode2 className="w-4 h-4 text-cyan-500 shrink-0" />
            <span>Index.html</span>
            <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">.html</span>
          </button>

          <button
            onClick={() => setActiveTab('guide')}
            className={`min-h-[42px] px-3.5 sm:px-4 py-2.5 rounded-t-xl text-xs font-bold flex items-center space-x-2 border-t border-l border-r transition whitespace-nowrap shrink-0 ${
              activeTab === 'guide'
                ? 'bg-white text-indigo-700 border-slate-200 shadow-sm'
                : 'text-slate-600 hover:text-slate-900 border-transparent hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{tr('Panduan Deploy', 'Deploy Guide', 'デプロイ手順')}</span>
          </button>
        </div>

        {/* Tab 1: Code.gs Content */}
        {activeTab === 'codegs' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  {tr('Google Apps Script Server Code (Code.gs)', 'Google Apps Script Server Code (Code.gs)', 'Google Apps Script サーバーコード (Code.gs)')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Mengatur CRUD database Spreadsheet, kalkulasi KPI otomatis, upload file CAD ke Google Drive, dan pengiriman email MailApp.',
                    'Handles Spreadsheet CRUD database operations, automatic KPI calculations, CAD uploads to Google Drive, and MailApp email sending.',
                    'スプレッドシートCRUD、KPI自動計算、Google DriveへのCADアップロード、MailAppメール送信を制御します。'
                  )}
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={handleCopyGs}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow transition"
                >
                  {copiedGs ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>
                    {copiedGs
                      ? tr('Tersalin ke Clipboard!', 'Copied to Clipboard!', 'クリップボードにコピーしました！')
                      : tr('Salin Code.gs', 'Copy Code.gs', 'Code.gs をコピー')}
                  </span>
                </button>
                <button
                  onClick={handleDownloadGs}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs flex items-center space-x-1.5 shadow transition"
                >
                  <Download className="w-4 h-4" />
                  <span>{tr('Download Code.gs', 'Download Code.gs', 'Code.gs ダウンロード')}</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <pre className="bg-slate-950 text-slate-200 p-5 rounded-xl font-mono text-xs overflow-x-auto max-h-[550px] leading-relaxed border border-slate-800 select-all scrollbar-thin">
                <code>{CODE_GS_CONTENT}</code>
              </pre>
            </div>
          </div>
        )}

        {/* Tab 2: Index.html Content */}
        {activeTab === 'indexhtml' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  {tr('Google Apps Script Client Template (Index.html)', 'Google Apps Script Client Template (Index.html)', 'Google Apps Script クライアントテンプレート (Index.html)')}
                </h3>
                <p className="text-xs text-slate-500">
                  {tr(
                    'File HTML lengkap dengan Tailwind CSS, Chart.js, SweetAlert2, 3D Three.js CAD viewer, dan matriks resmi KPI CDR.',
                    'Complete HTML template with Tailwind CSS, Chart.js, SweetAlert2, 3D Three.js CAD viewer, and official KPI CDR matrix.',
                    'Tailwind CSS・Chart.js・SweetAlert2・3D Three.js CADビューアー・公式KPI CDRマトリクスを備えた完全HTMLファイルです。'
                  )}
                </p>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={handleCopyHtml}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow transition"
                >
                  {copiedHtml ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>
                    {copiedHtml
                      ? tr('Tersalin ke Clipboard!', 'Copied to Clipboard!', 'クリップボードにコピーしました！')
                      : tr('Salin Index.html', 'Copy Index.html', 'Index.html をコピー')}
                  </span>
                </button>
                <button
                  onClick={handleDownloadHtml}
                  className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl text-xs flex items-center space-x-1.5 shadow transition"
                >
                  <Download className="w-4 h-4" />
                  <span>{tr('Download Index.html', 'Download Index.html', 'Index.html ダウンロード')}</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <pre className="bg-slate-950 text-slate-200 p-5 rounded-xl font-mono text-xs overflow-x-auto max-h-[550px] leading-relaxed border border-slate-800 select-all scrollbar-thin">
                <code>{INDEX_HTML_CONTENT}</code>
              </pre>
            </div>
          </div>
        )}

        {/* Tab 3: Step-by-Step Deployment Guide */}
        {activeTab === 'guide' && (
          <div className="p-6 space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {tr(
                  'Langkah Cepat Deploy ke Google Sheets & Google Apps Script',
                  'Quick Steps to Deploy to Google Sheets & Google Apps Script',
                  'Googleスプレッドシート・Apps Scriptへのクイックデプロイ手順'
                )}
              </h3>
              <p className="text-xs text-slate-500">
                {tr(
                  'Ikuti 6 langkah mudah berikut untuk menjalankan sistem ini pada akun Google Workspace perusahaan Anda:',
                  'Follow these 6 simple steps to run this system on your company Google Workspace account:',
                  '会社のGoogle Workspaceアカウントでこのシステムを稼働させる6つの簡単ステップ:'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {DEPLOYMENT_STEPS.map((s) => {
                const loc = DEPLOY_STEPS_I18N[s.step];
                const title = lang === 'en' && loc ? loc.enTitle : lang === 'ja' && loc ? loc.jaTitle : s.title;
                const desc = lang === 'en' && loc ? loc.enDesc : lang === 'ja' && loc ? loc.jaDesc : s.description;
                return (
                  <div key={s.step} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 flex items-start space-x-3">
                    <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                      {s.step}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">{title}</h4>
                      <p className="text-[11px] text-slate-600 leading-relaxed mt-1">{desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 flex items-start space-x-3 text-emerald-900 text-xs">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <div>
                <h5 className="font-bold">
                  {tr('Keamanan & Hak Akses (Role PINs)', 'Security & Permissions (Role PINs)', 'セキュリティとアクセス権限 (ロールPIN)')}
                </h5>
                <p className="text-[11px] text-emerald-800 mt-1">
                  {tr(
                    'Sistem ini telah dilengkapi PIN otentikasi role bawaan:',
                    'This system comes with built-in role authentication PINs:',
                    '本システムには標準ロール認証PINが設定されています:'
                  )}{' '}
                  Master: <strong className="font-mono">ENG2026</strong> • 
                  Manager: <strong className="font-mono">Eng159</strong> • 
                  Supervisor: <strong className="font-mono">Eng567</strong> • 
                  Lead Engineer: <strong className="font-mono">Eng123</strong> • 
                  Drafter: <strong className="font-mono">Eng345</strong>.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
