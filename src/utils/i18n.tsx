import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { UserRole } from '../types/engineering';

export type AppLanguage = 'id' | 'en' | 'ja';

export const LANGUAGE_STORAGE_KEY = 'eng_manager_lang_v1';

export const LANGUAGE_META: Record<
  AppLanguage,
  { code: AppLanguage; shortLabel: string; nativeLabel: string }
> = {
  id: { code: 'id', shortLabel: 'ID', nativeLabel: 'Indonesia' },
  en: { code: 'en', shortLabel: 'EN', nativeLabel: 'English' },
  ja: { code: 'ja', shortLabel: 'JA', nativeLabel: '日本語' },
};

const MONTH_MAP: Record<string, { en: string; ja: string }> = {
  Januari: { en: 'January', ja: '1月' },
  Februari: { en: 'February', ja: '2月' },
  Maret: { en: 'March', ja: '3月' },
  April: { en: 'April', ja: '4月' },
  Mei: { en: 'May', ja: '5月' },
  Juni: { en: 'June', ja: '6月' },
  Juli: { en: 'July', ja: '7月' },
  Agustus: { en: 'August', ja: '8月' },
  September: { en: 'September', ja: '9月' },
  Oktober: { en: 'October', ja: '10月' },
  November: { en: 'November', ja: '11月' },
  Desember: { en: 'December', ja: '12月' },
  Jan: { en: 'Jan', ja: '1月' },
  Feb: { en: 'Feb', ja: '2月' },
  Mar: { en: 'Mar', ja: '3月' },
  Apr: { en: 'Apr', ja: '4月' },
  Jun: { en: 'Jun', ja: '6月' },
  Jul: { en: 'Jul', ja: '7月' },
  Agt: { en: 'Aug', ja: '8月' },
  Agu: { en: 'Aug', ja: '8月' },
  Sep: { en: 'Sep', ja: '9月' },
  Okt: { en: 'Oct', ja: '10月' },
  Nov: { en: 'Nov', ja: '11月' },
  Des: { en: 'Dec', ja: '12月' },
};

const STATUS_MAP: Record<string, { en: string; ja: string }> = {
  'In Progress': { en: 'In Progress', ja: '進行中' },
  Revisi: { en: 'Revision', ja: '修正' },
  Selesai: { en: 'Completed', ja: '完了' },
  Batal: { en: 'Cancelled', ja: '中止' },
  Open: { en: 'Open', ja: '未着手' },
  Proses: { en: 'In Progress', ja: '対応中' },
  Pending: { en: 'Pending', ja: '保留中' },
  Approved: { en: 'Approved', ja: '承認済み' },
  Rejected: { en: 'Rejected', ja: '却下' },
  approved: { en: 'Approved', ja: '承認済み' },
  rejected: { en: 'Rejected', ja: '却下' },
  pending: { en: 'Pending', ja: '承認待ち' },
  open: { en: 'Open', ja: '未着手' },
  in_progress: { en: 'In Progress', ja: '対応中' },
  closed: { en: 'Closed', ja: '完了' },
  Aktif: { en: 'Active', ja: '稼働中' },
  Nonaktif: { en: 'Inactive', ja: '無効' },
};

const ROLE_MAP: Record<string, { en: string; ja: string }> = {
  Manager: { en: 'Manager', ja: 'マネージャー' },
  Supervisor: { en: 'Supervisor', ja: 'スーパーバイザー' },
  Lead: { en: 'Lead', ja: 'リード' },
  Designer: { en: 'Designer', ja: 'デザイナー' },
  Drafter: { en: 'Drafter', ja: 'ドラフター' },
  Viewer: { en: 'Viewer', ja: '閲覧者' },
  Tamu: { en: 'Guest', ja: 'ゲスト' },
};

const PHRASES: Record<string, { en: string; ja: string }> = {
  // === BRAND & HEADER ===
  'Monitoring Engineering': { en: 'Engineering Monitor', ja: '技術モニタリング' },
  'Monitoring Design & Drawing Engineering': {
    en: 'Engineering Design & Drawing Monitor',
    ja: '設計・図面エンジニアリング監視',
  },
  'Live Cloud': { en: 'Live Cloud', ja: 'ライブクラウド' },
  'Industrial Engineering Cloud System • Google Firebase Firestore & Sheets Integrated': {
    en: 'Industrial Engineering Cloud System • Google Firebase Firestore & Sheets Integrated',
    ja: '産業エンジニアリング クラウドシステム • Google Firebase Firestore・Sheets 連携',
  },
  'Industrial Engineering Cloud System • Connected with Google Sheets': {
    en: 'Industrial Engineering Cloud System • Connected with Google Sheets',
    ja: '産業エンジニアリング クラウドシステム • Google Sheets 連携',
  },
  'Monitoring Drawing': { en: 'Drawing Monitor', ja: '図面監視' },
  'Barcode Kastamer': { en: 'Customer Barcodes', ja: '顧客バーコード' },
  'Dashboard KPI CDR': { en: 'KPI CDR Dashboard', ja: 'KPI CDR ダッシュボード' },
  'Code.gs & Index.html': { en: 'Code.gs & Index.html', ja: 'Code.gs・Index.html' },
  'View-Only': { en: 'View-Only', ja: '閲覧のみ' },
  Tema: { en: 'Theme', ja: 'テーマ' },
  'Chat Tim': { en: 'Team Chat', ja: 'チームチャット' },
  'Chat Masuk!': { en: 'New Chat!', ja: '新着チャット！' },
  'Staff & PIN': { en: 'Staff & PIN', ja: 'スタッフ・PIN' },
  'Hak Akses': { en: 'Permissions', ja: 'アクセス権限' },
  'Audit Log': { en: 'Audit Log', ja: '監査ログ' },
  'Memuat waktu...': { en: 'Loading time...', ja: '時刻を読込中...' },
  'Operator Aktif:': { en: 'Active Operator:', ja: 'ログイン中:' },
  'Mode Akses:': { en: 'Access Mode:', ja: 'アクセスモード:' },
  'Tamu (Read-Only)': { en: 'Guest (Read-Only)', ja: 'ゲスト（閲覧専用）' },
  'Viewer (Read-Only)': { en: 'Viewer (Read-Only)', ja: '閲覧者（閲覧専用）' },
  'Pilih Bahasa (Khusus Manager)': { en: 'Language (Manager Only)', ja: '言語切替（マネージャー専用）' },
  'Bahasa': { en: 'Language', ja: '言語' },
  'Staff Online': { en: 'Staff Online', ja: 'オンラインスタッフ' },
  'Kelola Staff & PIN': { en: 'Manage Staff & PIN', ja: 'スタッフ・PIN管理' },
  'Hak Akses Tampilan Role': { en: 'Role View Permissions', ja: 'ロール別表示権限' },
  'Jejak Audit Input': { en: 'Input Audit Trail', ja: '入力監査履歴' },
  'Firebase Console': { en: 'Firebase Console', ja: 'Firebase コンソール' },
  'Deploy Vercel': { en: 'Deploy Vercel', ja: 'Vercel デプロイ' },
  'Pengaturan Tema Warna': { en: 'Theme Color Settings', ja: 'テーマカラー設定' },
  'Buka Chat Tim Online': { en: 'Open Online Team Chat', ja: 'オンラインチームチャットを開く' },
  'Menu Staff, Audit & Cloud': { en: 'Staff, Audit & Cloud Menu', ja: 'スタッフ・監査・クラウドメニュー' },

  // === LOGIN / ACCOUNT MODAL ===
  'Login Staff & Verifikasi PIN': { en: 'Staff Login & PIN Verification', ja: 'スタッフログイン・PIN認証' },
  'Setiap perubahan data dicatat atas nama staff yang login': {
    en: 'Every data change is recorded under the logged-in staff account',
    ja: 'すべてのデータ変更はログイン中のスタッフ名で記録されます',
  },
  'Mode Viewer (Hanya Lihat)': { en: 'Viewer Mode (Read-Only)', ja: '閲覧者モード（閲覧のみ）' },
  'Kunci form input agar aman; tampilan mengikuti hak akses Viewer': {
    en: 'Lock input forms safely; display follows Viewer permissions',
    ja: '入力フォームを安全にロックし、閲覧者権限で表示します',
  },
  'Mode Tamu (Read-Only Terbatas)': { en: 'Guest Mode (Limited Read-Only)', ja: 'ゲストモード（制限付き閲覧）' },
  'Akses tamu eksternal / lintas divisi sesuai izin yang diatur Manager': {
    en: 'External / cross-division guest access as configured by Manager',
    ja: 'マネージャーが設定した外部・他部門向けゲスト閲覧権限',
  },
  '1. Pilih Nama Akun Staff': { en: '1. Select Staff Account', ja: '1. スタッフアカウントを選択' },
  '2. Masukkan PIN Pribadi': { en: '2. Enter Personal PIN', ja: '2. 個人PINを入力' },
  'Masukkan PIN pribadi...': { en: 'Enter personal PIN...', ja: '個人PINを入力...' },
  'Masuk & Aktifkan Akun': { en: 'Sign In & Activate Account', ja: 'ログインしてアカウント有効化' },
  'Pilih nama staff terlebih dahulu.': { en: 'Please select a staff member first.', ja: '先にスタッフ名を選択してください。' },
  'Sembunyikan PIN': { en: 'Hide PIN', ja: 'PINを非表示' },
  'Lihat PIN': { en: 'Show PIN', ja: 'PINを表示' },

  // === MOBILE NAV ===
  'Navigasi Utama Mobile': { en: 'Mobile Primary Navigation', ja: 'モバイルメインナビゲーション' },
  Drawing: { en: 'Drawing', ja: '図面' },
  'Std Part': { en: 'Std Part', ja: '標準部品' },
  Barcode: { en: 'Barcode', ja: 'バーコード' },
  'KPI CDR': { en: 'KPI CDR', ja: 'KPI CDR' },
  'Code.gs': { en: 'Code.gs', ja: 'Code.gs' },
  Spv: { en: 'Supv', ja: '監督' },
  Tamu: { en: 'Guest', ja: 'ゲスト' },

  // === MONITORING SUB-TABS & KPI CARDS ===
  'Monitoring Proyek SPK': { en: 'SPK Project Monitoring', ja: 'SPK案件モニタリング' },
  'Serah Terima Standart Part': { en: 'Standard Part Handover', ja: '標準部品引渡し' },
  'Analisa Keterlambatan & Fishbone': {
    en: 'Delay & Fishbone Analysis',
    ja: '遅延分析・フィッシュボーン',
  },
  'Analisa 4M + 1E': { en: '4M + 1E Analysis', ja: '4M + 1E 要因分析' },
  'Analisa Eksekutif': { en: 'Executive Analytics', ja: '経営・高度分析' },
  'Khusus Manager': { en: 'Manager Only', ja: 'マネージャー専用' },
  'Total Proyek': { en: 'Total Projects', ja: '総プロジェクト数' },
  'Total Project': { en: 'Total Projects', ja: '総案件数' },
  'Proyek SPK terdaftar': { en: 'Registered SPK projects', ja: '登録済みSPK案件' },
  'In Progress': { en: 'In Progress', ja: '進行中' },
  'Sedang dikerjakan': { en: 'Currently in progress', ja: '現在作業中' },
  Revisi: { en: 'Revision', ja: '修正中' },
  'Perlu perbaikan gambar': { en: 'Needs drawing revision', ja: '図面修正が必要' },
  Selesai: { en: 'Completed', ja: '完了' },
  'Siap produksi / rilis': { en: 'Ready for production / release', ja: '製造・出図完了' },
  'Total Qty Drawing': { en: 'Total Drawing Qty', ja: '総図面枚数' },
  'Lembar gambar teknis': { en: 'Engineering drawing sheets', ja: '技術図面シート数' },
  'Melewati Target': { en: 'Overdue Target', ja: '期限超過' },
  'Butuh prioritas segera': { en: 'Requires urgent priority', ja: '至急対応が必要' },
  'Perlu Perhatian': { en: 'Needs Attention', ja: '要注意' },
  'Segera Jatuh Tempo': { en: 'Due Soon', ja: '期限間近' },

  // === COMMON BUTTONS & ACTIONS ===
  Tambah: { en: 'Add', ja: '追加' },
  'Tambah Proyek Baru': { en: 'Add New Project', ja: '新規案件追加' },
  'Tambah Data': { en: 'Add Data', ja: 'データ追加' },
  'Tambah Proyek': { en: 'Add Project', ja: '案件追加' },
  Simpan: { en: 'Save', ja: '保存' },
  'Simpan Perubahan': { en: 'Save Changes', ja: '変更を保存' },
  'Simpan Kalibrasi': { en: 'Save Calibration', ja: '基準値を保存' },
  Batal: { en: 'Cancel', ja: 'キャンセル' },
  Tutup: { en: 'Close', ja: '閉じる' },
  Edit: { en: 'Edit', ja: '編集' },
  Hapus: { en: 'Delete', ja: '削除' },
  Reset: { en: 'Reset', ja: 'リセット' },
  'Reset Filter': { en: 'Reset Filters', ja: 'フィルター解除' },
  'Reset Default': { en: 'Reset Default', ja: '初期値に戻す' },
  Terapkan: { en: 'Apply', ja: '適用' },
  'Terapkan & Simpan': { en: 'Apply & Save', ja: '適用して保存' },
  Export: { en: 'Export', ja: '出力' },
  'Export PDF': { en: 'Export PDF', ja: 'PDF出力' },
  'Export Excel': { en: 'Export Excel', ja: 'Excel出力' },
  'Cetak PDF': { en: 'Print PDF', ja: 'PDF印刷' },
  'Download PDF': { en: 'Download PDF', ja: 'PDFダウンロード' },
  'Download Excel': { en: 'Download Excel', ja: 'Excelダウンロード' },
  'Sinkronisasi Cloud': { en: 'Sync Cloud', ja: 'クラウド同期' },
  'Kelola Kolom': { en: 'Manage Columns', ja: '列管理' },
  'Tampilan Kolom': { en: 'Column Display', ja: '列表示設定' },
  'Freeze Kiri': { en: 'Freeze Left', ja: '左列固定' },
  Cari: { en: 'Search', ja: '検索' },
  Filter: { en: 'Filter', ja: 'フィルター' },
  Semua: { en: 'All', ja: 'すべて' },
  'Semua Bulan': { en: 'All Months', ja: '全月' },
  'Semua Tahun': { en: 'All Years', ja: '全年' },
  'Semua Status': { en: 'All Statuses', ja: '全ステータス' },
  'Semua Customer': { en: 'All Customers', ja: '全顧客' },
  'Semua PIC': { en: 'All PICs', ja: '全担当者' },
  'Semua Kategori': { en: 'All Categories', ja: '全カテゴリ' },
  'Semua Domain': { en: 'All Domains', ja: '全領域' },
  'Semua Severity': { en: 'All Severities', ja: '全重大度' },
  'Semua Sumber': { en: 'All Sources', ja: '全ソース' },
  'Semua Level': { en: 'All Levels', ja: '全レベル' },
  Setujui: { en: 'Approve', ja: '承認' },
  Tolak: { en: 'Reject', ja: '却下' },
  Detail: { en: 'Detail', ja: '詳細' },
  Lihat: { en: 'View', ja: '表示' },
  Buka: { en: 'Open', ja: '開く' },
  Upload: { en: 'Upload', ja: 'アップロード' },
  '3D Viewer': { en: '3D Viewer', ja: '3Dビューア' },
  'Catatan Pending': { en: 'Pending Notes', ja: '保留メモ' },
  'Scope Checklist': { en: 'Checklist Scope', ja: 'チェックリスト範囲' },
  'Analisa Sekarang': { en: 'Analyze Now', ja: '今すぐ分析' },
  'Tarik Otomatis': { en: 'Auto Scan', ja: '自動抽出' },
  'Scan Data Otomatis': { en: 'Auto Scan Data', ja: 'データ自動スキャン' },
  'Buat Baru': { en: 'Create New', ja: '新規作成' },
  'Tambah Baru': { en: 'Add New', ja: '新規追加' },
  Refresh: { en: 'Refresh', ja: '更新' },
  'Salin URL': { en: 'Copy URL', ja: 'URLをコピー' },
  'Link Tersalin': { en: 'Link Copied', ja: 'リンクをコピーしました' },
  'Tersalin!': { en: 'Copied!', ja: 'コピー完了！' },
  'Buka di Tab Baru': { en: 'Open in New Tab', ja: '新しいタブで開く' },
  'Install App': { en: 'Install App', ja: 'アプリ導入' },
  Install: { en: 'Install', ja: '導入' },

  // === MONITORING TABLE COLUMNS & FIELDS ===
  No: { en: 'No', ja: 'No' },
  Bulan: { en: 'Month', ja: '月' },
  Tahun: { en: 'Year', ja: '年' },
  SPK: { en: 'SPK', ja: 'SPK' },
  'No. SPK': { en: 'SPK No.', ja: 'SPK番号' },
  'Nomor SPK': { en: 'SPK Number', ja: 'SPK番号' },
  'Nomor PO': { en: 'PO Number', ja: '注文番号(PO)' },
  'No PO': { en: 'PO No.', ja: 'PO番号' },
  Customer: { en: 'Customer', ja: '顧客' },
  Status: { en: 'Status', ja: 'ステータス' },
  'Delivery Time': { en: 'Delivery Time', ja: '納期' },
  Delivery: { en: 'Delivery', ja: '納期' },
  'Nama Project': { en: 'Project Name', ja: '案件名' },
  'Nama Proyek': { en: 'Project Name', ja: 'プロジェクト名' },
  PIC: { en: 'PIC', ja: '担当者' },
  'PIC / Drafter': { en: 'PIC / Drafter', ja: '担当者 / 設計者' },
  Qty: { en: 'Qty', ja: '数量' },
  'Qty Drawing': { en: 'Drawing Qty', ja: '図面枚数' },
  'Permintaan Drawing/Design': { en: 'Drawing/Design Request', ja: '図面・設計依頼日' },
  'Target Design': { en: 'Design Target', ja: '設計目標日' },
  'Tanggal Penyelesaian': { en: 'Completion Date', ja: '完了日' },
  Progress: { en: 'Progress', ja: '進捗' },
  Aksi: { en: 'Action', ja: '操作' },
  Keterangan: { en: 'Notes', ja: '備考' },
  Catatan: { en: 'Notes', ja: 'メモ' },
  'Catatan / Kendala': { en: 'Notes / Issues', ja: '備考・課題' },
  'Penyebab Delay': { en: 'Delay Cause', ja: '遅延要因' },
  'File CAD / Drawing': { en: 'CAD / Drawing File', ja: 'CAD・図面ファイル' },

  // === CHECKLIST LABELS ===
  'Serah Terima Order': { en: 'Order Handover', ja: '受注引継ぎ' },
  'Konsep Design': { en: 'Design Concept', ja: '基本構想' },
  'Review 3D Model': { en: '3D Model Review', ja: '3Dモデル審査' },
  'Approval Customer': { en: 'Customer Approval', ja: '顧客承認' },
  '2D Drawing': { en: '2D Drawing', ja: '2D図面' },
  'Check Drawing': { en: 'Drawing Check', ja: '検図' },
  'Distribusi Gambar': { en: 'Drawing Distribution', ja: '図面配布' },
  'Standart Part': { en: 'Standard Part', ja: '標準部品' },
  'Part List': { en: 'Part List', ja: '部品表(BOM)' },

  // === SEARCH PLACEHOLDERS & EMPTY STATES ===
  'Cari SPK, PO, Customer, Project, atau PIC...': {
    en: 'Search SPK, PO, Customer, Project, or PIC...',
    ja: 'SPK・PO・顧客・案件名・担当者で検索...',
  },
  'Tidak ada data proyek yang cocok dengan filter.': {
    en: 'No project data matches the current filters.',
    ja: '条件に一致するプロジェクトデータがありません。',
  },
  'Memuat data...': { en: 'Loading data...', ja: 'データ読込中...' },

  // === EXECUTIVE ANALYTICS SUITE (7 MODULES) ===
  'Executive Analytics Suite': {
    en: 'Executive Analytics Suite',
    ja: '経営・高度分析スイート',
  },
  'Analisa Eksekutif Engineering (Khusus Manager)': {
    en: 'Engineering Executive Analytics (Manager Only)',
    ja: '技術経営分析スイート（マネージャー専用）',
  },
  '7 Modul Analisa Eksekutif': {
    en: '7 Executive Analytics Modules',
    ja: '7つの高度経営分析モジュール',
  },
  'Beban Kerja & Kapasitas PIC': { en: 'PIC Workload & Capacity', ja: '担当者負荷・キャパシティ' },
  'Lead Time & Bottleneck Tahapan': {
    en: 'Stage Lead Time & Bottleneck',
    ja: '工程リードタイム・ボトルネック',
  },
  'FMEA Desain, Proses & K3': {
    en: 'Design, Process & HSE FMEA',
    ja: '設計・工程・安全 FMEA',
  },
  'Cost of Poor Quality (COPQ)': {
    en: 'Cost of Poor Quality (COPQ)',
    ja: '低品質コスト (COPQ)',
  },
  'Customer SLA & Performa': {
    en: 'Customer SLA & Performance',
    ja: '顧客別SLA・パフォーマンス',
  },
  'RCA 8D (Corrective Action)': {
    en: 'RCA 8D (Corrective Action)',
    ja: '8D 是正措置 (RCA 8D)',
  },
  'Six Sigma & SPC Control Chart': {
    en: 'Six Sigma & SPC Control Chart',
    ja: 'シックスシグマ・SPC管理図',
  },
  'Mode Edit Aktif (Manager)': { en: 'Edit Mode Active (Manager)', ja: '編集モード有効（マネージャー）' },
  'Ringkasan AI Eksekutif': { en: 'Executive AI Brief', ja: 'AI エグゼクティブ要約' },
  'Menyusun Brief AI...': { en: 'Generating AI Brief...', ja: 'AI要約を生成中...' },
  'Kalibrasi Batas KPI & Ambang Peringatan (Editable)': {
    en: 'KPI Threshold & Alert Calibration (Editable)',
    ja: 'KPI基準値・警告しきい値設定（編集可能）',
  },
  'Maks SPK Aktif / PIC': { en: 'Max Active SPK / PIC', ja: '担当者あたり最大稼働SPK' },
  'Maks Qty Drawing / PIC': { en: 'Max Drawing Qty / PIC', ja: '担当者あたり最大図面枚数' },
  'Target Lead Time (Hari)': { en: 'Target Lead Time (Days)', ja: '目標リードタイム（日）' },
  'Target Tunggu Approval (Hari)': {
    en: 'Target Approval Wait (Days)',
    ja: '承認待機目標（日）',
  },
  'Min On-Time Customer (%)': {
    en: 'Min Customer On-Time (%)',
    ja: '顧客納期遵守率下限 (%)',
  },
  'Ambang RPN Kritis FMEA': { en: 'Critical FMEA RPN Threshold', ja: 'FMEA 重大RPNしきい値' },
  'SPK Aktif': { en: 'Active SPK', ja: '稼働SPK' },
  'Qty Aktif': { en: 'Active Qty', ja: '稼働枚数' },
  'Overload': { en: 'Overload', ja: '過負荷' },
  'Optimal': { en: 'Optimal', ja: '適正' },
  'Longgar': { en: 'Underutilized', ja: '余裕あり' },
  'Rata-rata Lead Time': { en: 'Average Lead Time', ja: '平均リードタイム' },
  'Rata-rata Approval': { en: 'Average Approval Wait', ja: '平均承認待ち' },
  'Tahapan Bottleneck Terberat': { en: 'Top Bottleneck Stage', ja: '最大ボトルネック工程' },
  'Item RPN Tinggi': { en: 'High RPN Items', ja: '高RPN項目' },
  'Total COPQ': { en: 'Total COPQ', ja: '総低品質コスト(COPQ)' },
  'Biaya Revisi / Error': { en: 'Revision / Error Cost', ja: '修正・エラーコスト' },
  'Rasio Over Budget': { en: 'Over-Budget Ratio', ja: '予算超過率' },
  'On-Time Rate': { en: 'On-Time Rate', ja: '納期遵守率' },
  'First-Pass Yield': { en: 'First-Pass Yield', ja: '直行率 (FPY)' },

  // === FMEA ===
  'Tambah Item FMEA': { en: 'Add FMEA Item', ja: 'FMEA項目を追加' },
  'Edit Item FMEA': { en: 'Edit FMEA Item', ja: 'FMEA項目を編集' },
  'Scan FMEA Otomatis': { en: 'Auto Scan FMEA', ja: 'FMEA自動抽出' },
  'Desain / Drawing': { en: 'Design / Drawing', ja: '設計・図面' },
  'Proses Kerja': { en: 'Work Process', ja: '作業工程' },
  Produksi: { en: 'Production', ja: '製造' },
  'K3 / Keselamatan': { en: 'HSE / Safety', ja: '安全衛生 (K3)' },
  Severity: { en: 'Severity', ja: '重大度 (S)' },
  Occurrence: { en: 'Occurrence', ja: '発生度 (O)' },
  Detection: { en: 'Detection', ja: '検出度 (D)' },
  RPN: { en: 'RPN', ja: 'RPN' },
  Kritis: { en: 'Critical', ja: '重大' },
  Tinggi: { en: 'High', ja: '高' },
  Sedang: { en: 'Medium', ja: '中' },
  Rendah: { en: 'Low', ja: '低' },
  'Mode Kegagalan (Failure Mode)': { en: 'Failure Mode', ja: '故障モード' },
  'Dampak Kegagalan (Effect)': { en: 'Failure Effect', ja: '故障の影響' },
  'Penyebab Potensial (Cause)': { en: 'Potential Cause', ja: '潜在的原因' },
  'Kontrol Saat Ini (Current Control)': { en: 'Current Control', ja: '現行管理方法' },
  'Tindakan Mitigasi Rekomendasi': { en: 'Recommended Mitigation Action', ja: '推奨対策' },
  'Penanggung Jawab': { en: 'Owner / PIC', ja: '責任者' },
  'Target Selesai': { en: 'Target Date', ja: '完了目標日' },

  // === RCA 8D ===
  'RCA 8D (Eight Disciplines Problem Solving)': {
    en: 'RCA 8D (Eight Disciplines Problem Solving)',
    ja: 'RCA 8D（8段階問題解決プロセス）',
  },
  'Penanganan masalah kritis berbasis D1–D8 yang dapat dibuat otomatis dari temuan SPK/Error/4M+1E atau diinput manual dan diedit Manager.': {
    en: 'Critical issue resolution using D1–D8 methodology: auto-scanned from SPK/Error/4M+1E findings or manually created and edited by Manager.',
    ja: 'SPK遅延・エラー・4M+1Eの検知事項から自動生成、またはマネージャーによる手動作成・編集が可能なD1〜D8重大問題解決モジュールです。',
  },
  'Tarik Otomatis 8D': { en: 'Auto-Scan 8D', ja: '8D自動抽出' },
  'Buat Laporan 8D': { en: 'New 8D Report', ja: '新規8D作成' },
  'Total Kasus 8D': { en: 'Total 8D Cases', ja: '8D総件数' },
  'Sedang Aktif': { en: 'Active Cases', ja: '対応中案件' },
  'Kritis / Tinggi Aktif': { en: 'Active Critical / High', ja: '重大/高リスク稼働中' },
  'Closed / Selesai': { en: 'Closed / Verified', ja: '完了・検証済み' },
  'Cari kode 8D, judul, SPK, customer, atau akar masalah...': {
    en: 'Search 8D code, title, SPK, customer, or root cause...',
    ja: '8Dコード・件名・SPK・顧客・根本原因で検索...',
  },
  'Edit Laporan RCA 8D': { en: 'Edit RCA 8D Report', ja: 'RCA 8Dレポート編集' },
  'Buat Laporan RCA 8D Baru': { en: 'Create New RCA 8D Report', ja: '新規RCA 8Dレポート作成' },
  'Simpan Laporan 8D': { en: 'Save 8D Report', ja: '8Dレポート保存' },
  'Kode 8D': { en: '8D Code', ja: '8Dコード' },
  'Judul Masalah 8D': { en: '8D Problem Title', ja: '8D問題件名' },
  'Sumber Masalah': { en: 'Issue Source', ja: '発生源' },
  'Tahapan Aktif (D1–D8)': { en: 'Active Stage (D1–D8)', ja: '現在ステージ (D1–D8)' },
  'SPK Terkait (Opsional)': { en: 'Related SPK (Optional)', ja: '関連SPK（任意）' },
  'Keterlambatan SPK': { en: 'SPK Delay', ja: 'SPK遅延' },
  'Review Error': { en: 'Review Error', ja: '図面エラー審査' },
  'Revisi Desain': { en: 'Design Revision', ja: '設計変更・修正' },
  'Proses Kerja / Produksi': { en: 'Work Process / Production', ja: '作業工程・製造' },
  'Manual / Lainnya': { en: 'Manual / Other', ja: '手動・その他' },
  'D1 — Tim Lintas Fungsi (Team)': { en: 'D1 — Cross-Functional Team', ja: 'D1 — クロスファンクショナルチーム' },
  'D2 — Deskripsi Masalah (5W2H)': { en: 'D2 — Problem Description (5W2H)', ja: 'D2 — 問題記述 (5W2H)' },
  'D3 — Tindakan Penahanan Sementara (Containment)': {
    en: 'D3 — Interim Containment Action',
    ja: 'D3 — 暫定封じ込め対策',
  },
  'D4 — Analisa Akar Masalah (Root Cause)': {
    en: 'D4 — Root Cause Analysis',
    ja: 'D4 — 根本原因の特定',
  },
  'D5 — Rencana Tindakan Korektif Permanen': {
    en: 'D5 — Permanent Corrective Action Plan',
    ja: 'D5 — 恒久是正処置計画',
  },
  'D6 — Implementasi & Validasi Efektivitas': {
    en: 'D6 — Implementation & Effectiveness Validation',
    ja: 'D6 — 実施と有効性検証',
  },
  'D7 — Pencegahan Terulang (SOP / Checklist / Poka-Yoke)': {
    en: 'D7 — Recurrence Prevention (SOP / Checklist / Poka-Yoke)',
    ja: 'D7 — 再発防止（標準化・チェックリスト・ポカヨケ）',
  },
  'D8 — Penutupan & Apresiasi Tim': {
    en: 'D8 — Closure & Team Recognition',
    ja: 'D8 — 完了承認とチーム評価',
  },

  // === SIX SIGMA SPC ===
  'Six Sigma & SPC (Statistical Process Control)': {
    en: 'Six Sigma & SPC (Statistical Process Control)',
    ja: 'シックスシグマ & SPC（統計的工程管理）',
  },
  'Peta kendali statistik (I-MR, Xbar-R, p-Chart), kapabilitas proses Cp / Cpk, Level Sigma, serta deteksi Nelson Rule #1 di luar batas kendali UCL/LCL.': {
    en: 'Statistical control charts (I-MR, Xbar-R, p-Chart), process capability Cp/Cpk, Sigma Level, and out-of-control Nelson Rule #1 detection.',
    ja: '管理図（I-MR・Xbar-R・p管理図）、工程能力指数 Cp/Cpk、シグマ水準、およびUCL/LCL逸脱（ネルソンルール1）を自動検知します。',
  },
  'Parameter & Sampel QC (Input & Edit)': {
    en: 'QC Parameters & Samples (Input & Edit)',
    ja: 'QC管理項目・サンプル入力/編集',
  },
  'SPC Data Operasional SPK': {
    en: 'Operational SPK Data SPC',
    ja: 'SPK運用データ SPC',
  },
  'Parameter Baru': { en: 'New Parameter', ja: '新規パラメータ' },
  'Edit Parameter': { en: 'Edit Parameter', ja: 'パラメータ編集' },
  'Hapus Parameter': { en: 'Delete Parameter', ja: 'パラメータ削除' },
  'Parameter QC / Dimensi Kritis:': {
    en: 'QC Parameter / Critical Dimension:',
    ja: 'QC管理項目・重要寸法:',
  },
  'Rata-rata (Mean)': { en: 'Process Mean', ja: '平均値 (Mean)' },
  'Kapabilitas Cpk': { en: 'Capability Cpk', ja: '工程能力 Cpk' },
  'Level Sigma': { en: 'Sigma Level', ja: 'シグマ水準' },
  'Out of Control': { en: 'Out of Control', ja: '管理限界逸脱' },
  'Semua dalam batas UCL–LCL': {
    en: 'All points within UCL–LCL',
    ja: '全データUCL〜LCL範囲内',
  },
  'Butuh LSL/USL & Variansi': { en: 'Needs LSL/USL & Variance', ja: '規格限界・分散が必要' },
  'Sangat Kapabel (≥ 1.67)': { en: 'Highly Capable (≥ 1.67)', ja: '極めて優秀 (≥ 1.67)' },
  'Kapabel Six Sigma (≥ 1.33)': { en: 'Capable (≥ 1.33)', ja: '工程能力十分 (≥ 1.33)' },
  'Marginal (1.00 – 1.32)': { en: 'Marginal (1.00 – 1.32)', ja: '要改善 (1.00 – 1.32)' },
  'Tidak Kapabel (< 1.00)': { en: 'Not Capable (< 1.00)', ja: '能力不足 (< 1.00)' },
  'Input Pengukuran Sampel Baru': { en: 'New Sample Measurement Input', ja: '新規測定サンプル入力' },
  'Edit Pengukuran Sampel': { en: 'Edit Sample Measurement', ja: '測定サンプル編集' },
  'Input Massal (Paste Angka)': { en: 'Batch Paste Input', ja: '一括入力（貼付）' },
  'Tutup Paste': { en: 'Close Paste', ja: '一括入力を閉じる' },
  'Simpan Sampel': { en: 'Save Sample', ja: 'サンプル保存' },
  'Update Sampel': { en: 'Update Sample', ja: 'サンプル更新' },
  'Batal Edit': { en: 'Cancel Edit', ja: '編集キャンセル' },
  'Log Pengukuran & Status Kendali': {
    en: 'Measurement Log & Control Status',
    ja: '測定ログ・管理状態一覧',
  },
  'Dalam Kendali': { en: 'In Control', ja: '管理状態内' },
  'Di Luar UCL/LCL': { en: 'Out of Control', ja: '管理限界外' },
  'Lead Time Engineering (I-MR)': {
    en: 'Engineering Lead Time (I-MR)',
    ja: '設計リードタイム (I-MR)',
  },
  'Waktu Approval Customer (I-MR)': {
    en: 'Customer Approval Wait (I-MR)',
    ja: '顧客承認待機日数 (I-MR)',
  },
  'Proporsi Delay / Error Bulanan (p-Chart)': {
    en: 'Monthly Delay / Error Rate (p-Chart)',
    ja: '月別遅延・エラー率 (p管理図)',
  },
  'Batas USL (Hari)': { en: 'USL Limit (Days)', ja: '上限規格 USL（日）' },
  'Simpan USL': { en: 'Save USL', ja: 'USL保存' },
  'Tambah Parameter QC SPC Baru': { en: 'Add New SPC QC Parameter', ja: '新規SPC管理項目追加' },
  'Edit Parameter QC SPC': { en: 'Edit SPC QC Parameter', ja: 'SPC管理項目編集' },
  'Kode Parameter': { en: 'Parameter Code', ja: '管理項目コード' },
  'Nama Parameter / CTQ': { en: 'Parameter / CTQ Name', ja: '項目名 / CTQ' },
  'Part / Proses / Drawing': { en: 'Part / Process / Drawing', ja: '部品・工程・図面' },
  'Jenis Peta Kendali': { en: 'Control Chart Type', ja: '管理図の種類' },
  'Ukuran Subgroup (n)': { en: 'Subgroup Size (n)', ja: '群の大きさ (n)' },
  'Satuan (Unit)': { en: 'Unit', ja: '単位' },
  Nominal: { en: 'Nominal', ja: '基準値(Nominal)' },
  'LSL (Batas Bawah)': { en: 'LSL (Lower Spec)', ja: '下限規格 (LSL)' },
  'USL (Batas Atas)': { en: 'USL (Upper Spec)', ja: '上限規格 (USL)' },
  'Catatan Parameter': { en: 'Parameter Notes', ja: '項目備考' },
  'Belum ada titik sampel untuk ditampilkan pada Control Chart. Tambahkan pengukuran baru di panel di bawah.': {
    en: 'No sample points to plot on the Control Chart yet. Add a measurement below.',
    ja: '管理図に表示するサンプルデータがありません。下のフォームから測定値を追加してください。',
  },
  'Belum ada data bulanan yang cukup untuk memetakan p-Chart proporsi error & keterlambatan.': {
    en: 'Insufficient monthly data to plot the defect/delay p-Chart.',
    ja: 'エラー・遅延率 p管理図を描画するための月次データが不足しています。',
  },

  // === 4M+1E & DELAY ANALYSIS & FISHBONE ===
  'Analisa 4M + 1E — Engineering, Proses Kerja, Produksi & K3': {
    en: '4M + 1E Analysis — Engineering, Work Process, Production & HSE',
    ja: '4M + 1E 分析 — 設計・作業工程・製造・安全衛生',
  },
  'Root Cause Analysis (Man, Machine, Method, Material, Environment) yang otomatis membaca proyek Engineering & siap diedit oleh Manager.': {
    en: 'Root Cause Analysis (Man, Machine, Method, Material, Environment) with automatic Engineering project scanning & Manager editing.',
    ja: '設計・工程データを自動スキャンし、マネージャーが編集・新規作成できる4M+1E（人・設備・方法・材料・環境）根本原因分析です。',
  },
  'Man (Manusia / SDM)': { en: 'Man (Human / Skill)', ja: 'Man（人・スキル）' },
  'Machine (Mesin / Software / Tool)': { en: 'Machine (Equipment / CAD / Tool)', ja: 'Machine（設備・CAD・治具）' },
  'Method (Metode / SOP / Alur)': { en: 'Method (Process / SOP / Flow)', ja: 'Method（方法・SOP・手順）' },
  'Material (Material / Data Input / Part)': { en: 'Material (Raw Material / Data / Part)', ja: 'Material（材料・入力データ・部品）' },
  'Environment (Lingkungan Kerja / K3 / Plant)': { en: 'Environment (Workplace / HSE / Plant)', ja: 'Environment（作業環境・安全衛生）' },
  'Analisa 5-Why & Rencana Perbaikan': {
    en: '5-Why Analysis & Improvement Plan',
    ja: 'なぜなぜ5回分析 & 改善計画',
  },
  'Analisa Keterlambatan & Fishbone Diagram': {
    en: 'Delay Analysis & Fishbone Diagram',
    ja: '遅延分析・特性要因図（フィッシュボーン）',
  },
  'Diagram Fishbone (Ishikawa)': { en: 'Fishbone (Ishikawa) Diagram', ja: '特性要因図（石川ダイアグラム）' },
  'Analisa Pareto Keterlambatan': { en: 'Delay Pareto Analysis', ja: '遅延パレート分析' },
  'Ringkasan Eksekutif Keterlambatan': { en: 'Delay Executive Summary', ja: '遅延エグゼクティブ総括' },
  'Tambah Kasus 4M + 1E': { en: 'Add 4M + 1E Case', ja: '4M + 1E 案件を追加' },
  'Scan Proyek Otomatis': { en: 'Auto-Scan Projects', ja: '案件自動スキャン' },
  'Terlambat': { en: 'Delayed', ja: '遅延' },
  'Tepat Waktu': { en: 'On Time', ja: '定時完了' },
  'Tindakan Korektif': { en: 'Corrective Action', ja: '是正措置' },

  // === STANDART PART HANDOVER ===
  'Serah Terima Standart Part Engineering → Produksi / Purchasing': {
    en: 'Standard Part Handover Engineering → Production / Purchasing',
    ja: '標準部品引渡し（技術部 → 製造・購買）',
  },
  'Tambah Serah Terima': { en: 'Add Handover', ja: '引渡し記録追加' },
  'Nama Part': { en: 'Part Name', ja: '部品名' },
  'Spesifikasi / Ukuran': { en: 'Specification / Size', ja: '仕様・サイズ' },
  'Diserahkan Oleh': { en: 'Handed Over By', ja: '引渡者' },
  'Diterima Oleh': { en: 'Received By', ja: '受領者' },
  'Tanggal Serah Terima': { en: 'Handover Date', ja: '引渡日' },
  'Lampiran': { en: 'Attachment', ja: '添付ファイル' },

  // === BARCODE CUSTOMER VIEW ===
  'Barcode & QR Portal Kastamer': { en: 'Customer Barcode & QR Portal', ja: '顧客別バーコード・QRポータル' },
  'Cari nama customer, kode SPK, atau project...': {
    en: 'Search customer name, SPK code, or project...',
    ja: '顧客名・SPK番号・案件名で検索...',
  },
  'Scan QR / Barcode': { en: 'Scan QR / Barcode', ja: 'QR・バーコード読取' },
  'Download QR Card': { en: 'Download QR Card', ja: 'QRカード保存' },
  'Cetak Label': { en: 'Print Label', ja: 'ラベル印刷' },

  // === KPI CDR VIEW ===
  'Ringkasan Eksekutif KPI': { en: 'KPI Executive Summary', ja: 'KPI経営サマリー' },
  'Input Data Aktual Bulanan': { en: 'Monthly Actual Input', ja: '月次実績入力' },
  'Analisa Kuartalan (Q1–Q4)': { en: 'Quarterly Analysis (Q1–Q4)', ja: '四半期分析 (Q1〜Q4)' },
  'Design Input & Feedback': { en: 'Design Input & Feedback', ja: '設計インプット・フィードバック' },
  'Review Cost Engineering': { en: 'Engineering Cost Review', ja: '設計コストレビュー' },
  'Review Error Drawing': { en: 'Drawing Error Review', ja: '図面エラーレビュー' },
  'Persetujuan Manager': { en: 'Manager Approvals', ja: 'マネージャー承認' },
  'Skor KPI Keseluruhan': { en: 'Overall KPI Score', ja: '総合KPIスコア' },
  'Target Tahunan': { en: 'Annual Target', ja: '年間目標' },
  'Bobot': { en: 'Weight', ja: 'ウェイト' },
  'Aktual': { en: 'Actual', ja: '実績' },
  'Pencapaian': { en: 'Achievement', ja: '達成率' },
  'Ajukan Perubahan': { en: 'Submit Change Request', ja: '変更承認申請' },
  'Menunggu Persetujuan': { en: 'Pending Approval', ja: '承認待ち' },

  // === AI INSIGHTS ===
  'AI Insight & Rekomendasi Strategis': {
    en: 'AI Insights & Strategic Recommendations',
    ja: 'AI分析インサイト・戦略提言',
  },
  'Ringkasan Eksekutif': { en: 'Executive Summary', ja: 'エグゼクティブサマリー' },
  'Temuan Kunci': { en: 'Key Findings', ja: '主要発見事項' },
  'Rekomendasi Strategis': { en: 'Strategic Recommendations', ja: '戦略的提言' },
  'Penilaian Risiko': { en: 'Risk Assessment', ja: 'リスク評価' },
  'Rencana Aksi (7–14 Hari)': { en: 'Action Plan (7–14 Days)', ja: '短期アクションプラン（7〜14日）' },
  'Generate Ulang Analisis': { en: 'Regenerate Analysis', ja: 'AI分析を再生成' },

  // === MODALS (DATA, UPLOAD, CAD, COLUMN, THEME, STAFF PIN, CHAT, CLOUD) ===
  'Tambah Proyek Engineering': { en: 'Add Engineering Project', ja: '新規設計案件を追加' },
  'Edit Proyek Engineering': { en: 'Edit Engineering Project', ja: '設計案件を編集' },
  'Simpan Data Proyek': { en: 'Save Project Data', ja: '案件データを保存' },
  'Upload File CAD / Drawing': { en: 'Upload CAD / Drawing File', ja: 'CAD・図面ファイルアップロード' },
  'Viewer 3D CAD (.STEP / .STL)': { en: '3D CAD Viewer (.STEP / .STL)', ja: '3D CAD ビューア (.STEP / .STL)' },
  'Pengelola Kolom Monitoring': { en: 'Monitoring Column Manager', ja: '監視テーブル列管理' },
  'Tambah Kolom Kustom': { en: 'Add Custom Column', ja: 'カスタム列を追加' },
  'Tema Warna & Tampilan': { en: 'Theme Colors & Appearance', ja: 'テーマカラー・外観設定' },
  'Manajemen Staff, PIN & Audit': { en: 'Staff, PIN & Audit Management', ja: 'スタッフ・PIN・監査管理' },
  'Chat Tim Engineering Online': { en: 'Engineering Team Live Chat', ja: '技術チーム オンラインチャット' },
  'Grup Online': { en: 'Online Group', ja: 'グループチャット' },
  'Pesan Pribadi': { en: 'Direct Message', ja: 'ダイレクトメッセージ' },
  'Tulis pesan untuk tim...': { en: 'Write a message to the team...', ja: 'チームへメッセージを入力...' },
  'Kirim': { en: 'Send', ja: '送信' },
  'Konfigurasi Google Firebase': { en: 'Google Firebase Configuration', ja: 'Google Firebase 設定' },
  'Panduan Deploy Vercel': { en: 'Vercel Deployment Guide', ja: 'Vercel デプロイガイド' },
  'Otentikasi Akses WebApp': { en: 'WebApp Access Authentication', ja: 'Webアプリ アクセス認証' },
  'Mode Offline — Cache IndexedDB': { en: 'Offline Mode — IndexedDB Cache', ja: 'オフラインモード — ローカルキャッシュ' },
  'Push Sekarang': { en: 'Push Now', ja: '今すぐ同期' },
  'Menunggu': { en: 'Queued', ja: '待機中' },
  'Sync': { en: 'Sync', ja: '同期' },
  'Checklist + Tanggal': { en: 'Checklist + Date', ja: 'チェック + 日付' },
  'Teks Singkat': { en: 'Short Text', ja: 'テキスト' },
  'Tanggal Saja': { en: 'Date Only', ja: '日付のみ' },
  Angka: { en: 'Number', ja: '数値' },
  'Terkunci Sistem': { en: 'System Locked', ja: 'システム固定' },
  'Kustom Manager': { en: 'Manager Custom', ja: 'カスタム列' },
  'Inti (Beku di Kiri)': { en: 'Core (Frozen Left)', ja: '基本列（左固定）' },
  'Tahapan Bawaan': { en: 'Default Stage', ja: '標準工程' },
  Inti: { en: 'Core', ja: '基本' },

  // === COMMON TOASTS & BANNERS ===
  'Klik di sini untuk buka & balas →': {
    en: 'Click here to open & reply →',
    ja: 'クリックして開く・返信 →',
  },
  'Otentikasi berhasil! Selamat datang di sistem Engineering.': {
    en: 'Authentication successful! Welcome to the Engineering system.',
    ja: '認証が完了しました。エンジニアリングシステムへようこそ。',
  },
  'Sinkronisasi Google Firebase Firestore aktif & termutakhir!': {
    en: 'Google Firebase Firestore sync is active & up to date!',
    ja: 'Google Firebase Firestore 同期は正常かつ最新です！',
  },
  'Tema warna utama aplikasi berhasil disimpan!': {
    en: 'Application primary theme saved successfully!',
    ja: 'アプリケーションのメインテーマを保存しました！',
  },
  'Tema warna dikembalikan ke pengaturan default.': {
    en: 'Theme color restored to default settings.',
    ja: 'テーマカラーを初期設定に戻しました。',
  },
  'Akses ke halaman SPK sedang dibatasi untuk role Anda.': {
    en: 'Access to the SPK page is restricted for your role.',
    ja: '現在のロールではSPKページへのアクセスが制限されています。',
  },
  'Riwayat pengajuan yang telah diproses berhasil dibersihkan.': {
    en: 'Processed approval request history cleared.',
    ja: '処理済みの承認履歴をクリアしました。',
  },
  'Batas toleransi USL SPC operasional berhasil disimpan.': {
    en: 'Operational SPC USL tolerance limits saved.',
    ja: '運用SPCの上限規格(USL)を保存しました。',
  },
  'Semua temuan kritis sudah tercatat di daftar RCA 8D.': {
    en: 'All critical findings are already logged in the RCA 8D list.',
    ja: 'すべての重要検知事項はすでにRCA 8D一覧に登録されています。',
  },
};

function applyDynamicPatterns(text: string, lang: 'en' | 'ja'): string | null {
  // Exact match after trimming
  const trimmed = text.trim();
  if (PHRASES[trimmed]?.[lang]) {
    return text.replace(trimmed, PHRASES[trimmed][lang]);
  }

  // Month names standalone
  if (MONTH_MAP[trimmed]?.[lang]) {
    return text.replace(trimmed, MONTH_MAP[trimmed][lang]);
  }

  // "Chat Masuk (N)"
  let m = /^Chat Masuk \((\d+)\)$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `Incoming Chat (${m[1]})` : `新着チャット (${m[1]})`;
  }

  // "Online (N)"
  m = /^Online \((\d+)\)$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `Online (${m[1]})` : `オンライン (${m[1]})`;
  }

  // "N Edit"
  m = /^(\d+) Edit$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `${m[1]} Editing` : `${m[1]}件編集中`;
  }

  // "Staff Online (N)"
  m = /^Staff Online \((\d+)\)$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `Staff Online (${m[1]})` : `オンラインスタッフ (${m[1]})`;
  }

  // "Bulan <Month>"
  m = /^Bulan\s+(.+)$/.exec(trimmed);
  if (m && MONTH_MAP[m[1]]?.[lang]) {
    const ml = MONTH_MAP[m[1]][lang];
    return lang === 'en' ? `Month: ${ml}` : `${ml}`;
  }

  // "Tahun <Year>"
  m = /^Tahun\s+(\d{4})$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `Year ${m[1]}` : `${m[1]}年`;
  }

  // "Kuartal Q1..Q4"
  m = /^Kuartal\s+(Q[1-4])$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `Quarter ${m[1]}` : `${m[1]}四半期`;
  }

  // "{n} hari" / "{n} hr"
  m = /^(-?\d+(?:[.,]\d+)?)\s+(hari|hr)$/i.exec(trimmed);
  if (m) {
    return lang === 'en' ? `${m[1]} days` : `${m[1]}日`;
  }

  // "{n} proyek"
  m = /^(\d+)\s+proyek$/i.exec(trimmed);
  if (m) {
    return lang === 'en' ? `${m[1]} projects` : `${m[1]}件`;
  }

  // "{n} sampel"
  m = /^(\d+)\s+sampel$/i.exec(trimmed);
  if (m) {
    return lang === 'en' ? `${m[1]} samples` : `${m[1]}サンプル`;
  }

  // "{n} Antrean"
  m = /^(\d+)\s+Antrean$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `${m[1]} Queued` : `待機 ${m[1]}件`;
  }

  // "Antrean Offline IndexedDB (N)"
  m = /^Antrean Offline IndexedDB \((\d+)\)$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `Offline Queue IndexedDB (${m[1]})` : `オフライン送信待ち (${m[1]})`;
  }

  // "{n} data offline siap dikirim"
  m = /^(\d+)\s+data offline siap dikirim$/.exec(trimmed);
  if (m) {
    return lang === 'en'
      ? `${m[1]} offline changes ready to sync`
      : `${m[1]}件のオフラインデータが送信準備完了`;
  }

  // "Menyinkronkan N data ke Firestore..."
  m = /^Menyinkronkan\s+(\d+)\s+data ke Firestore\.\.\.$/.exec(trimmed);
  if (m) {
    return lang === 'en'
      ? `Syncing ${m[1]} items to Firestore...`
      : `${m[1]}件のデータをFirestoreへ同期中...`;
  }

  // "N perubahan offline tersinkronisasi ke Firestore!"
  m = /^(\d+)\s+perubahan offline tersinkronisasi ke Firestore!$/.exec(trimmed);
  if (m) {
    return lang === 'en'
      ? `${m[1]} offline changes synced to Firestore!`
      : `${m[1]}件のオフライン変更をFirestoreに同期しました！`;
  }

  // "Scan 8D selesai: X laporan baru dibuat & Y diperbarui."
  m = /^Scan 8D selesai:\s*(\d+)\s+laporan baru dibuat &\s*(\d+)\s+diperbarui\.$/.exec(trimmed);
  if (m) {
    return lang === 'en'
      ? `8D Scan complete: ${m[1]} new reports created & ${m[2]} updated.`
      : `8Dスキャン完了：新規レポート${m[1]}件作成、${m[2]}件更新しました。`;
  }

  // "Pengajuan "..." telah disetujui & diterapkan!"
  m = /^Pengajuan "(.+)" telah disetujui & diterapkan!$/.exec(trimmed);
  if (m) {
    return lang === 'en'
      ? `Request "${m[1]}" approved & applied!`
      : `申請「${m[1]}」を承認・適用しました！`;
  }

  // "Pengajuan "..." ditolak."
  m = /^Pengajuan "(.+)" ditolak\.$/.exec(trimmed);
  if (m) {
    return lang === 'en' ? `Request "${m[1]}" rejected.` : `申請「${m[1]}」を却下しました。`;
  }

  return null;
}

export interface I18nContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  canSwitchLanguage: boolean;
  tx: (idText: string) => string;
  tr: (idText: string, enText: string, jaText: string) => string;
  formatMonth: (monthName: string) => string;
  formatStatus: (status: string) => string;
  formatRole: (role: string) => string;
  formatClock: (date: Date) => string;
}

const DEFAULT_CONTEXT: I18nContextValue = {
  lang: 'id',
  setLang: () => {},
  canSwitchLanguage: false,
  tx: (s) => s,
  tr: (idText) => idText,
  formatMonth: (m) => m,
  formatStatus: (s) => s,
  formatRole: (r) => r,
  formatClock: (d) => d.toLocaleString('id-ID'),
};

const I18nContext = createContext<I18nContextValue>(DEFAULT_CONTEXT);

interface I18nProviderProps {
  userRole: UserRole;
  children: React.ReactNode;
}

export const I18nProvider: React.FC<I18nProviderProps> = ({ userRole, children }) => {
  const canSwitchLanguage = userRole === 'Manager';

  const [managerLang, setManagerLang] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved === 'id' || saved === 'en' || saved === 'ja') return saved;
    } catch {
      // ignore storage errors
    }
    return 'id';
  });

  // Strict enforcement: ONLY Manager experiences language switching. All other roles always stay Indonesian.
  const lang: AppLanguage = canSwitchLanguage ? managerLang : 'id';

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = (next: AppLanguage) => {
    if (!canSwitchLanguage) return;
    setManagerLang(next);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const value = useMemo<I18nContextValue>(() => {
    const tx = (idText: string): string => {
      if (!idText || lang === 'id') return idText;
      const direct = PHRASES[idText]?.[lang];
      if (direct) return direct;
      const patterned = applyDynamicPatterns(idText, lang);
      if (patterned) return patterned;
      return idText;
    };

    const tr = (idText: string, enText: string, jaText: string): string => {
      if (lang === 'en') return enText;
      if (lang === 'ja') return jaText;
      return idText;
    };

    const formatMonth = (monthName: string): string => {
      if (!monthName || lang === 'id') return monthName;
      const key = monthName.trim();
      return MONTH_MAP[key]?.[lang] || monthName;
    };

    const formatStatus = (status: string): string => {
      if (!status || lang === 'id') return status;
      const key = status.trim();
      return STATUS_MAP[key]?.[lang] || tx(status);
    };

    const formatRole = (role: string): string => {
      if (!role || lang === 'id') return role;
      const key = role.trim();
      return ROLE_MAP[key]?.[lang] || role;
    };

    const formatClock = (now: Date): string => {
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');

      if (lang === 'en') {
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const months = [
          'January', 'February', 'March', 'April', 'May', 'June',
          'July', 'August', 'September', 'October', 'November', 'December',
        ];
        return `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()} • ${hh}:${mm}:${ss} WIB`;
      }

      if (lang === 'ja') {
        const days = ['日', '月', '火', '水', '木', '金', '土'];
        return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 (${days[now.getDay()]}) • ${hh}:${mm}:${ss} WIB`;
      }

      const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const months = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
      ];
      return `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()} • ${hh}:${mm}:${ss} WIB`;
    };

    return {
      lang,
      setLang,
      canSwitchLanguage,
      tx,
      tr,
      formatMonth,
      formatStatus,
      formatRole,
      formatClock,
    };
  }, [lang, canSwitchLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
