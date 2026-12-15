import React, { useState } from 'react';
import { UserRole } from '../types/engineering';
import { isReadOnlyRole } from '../utils/roleAccess';
import { useI18n } from '../utils/i18n';
import { 
  Sparkles, 
  RotateCw, 
  AlertTriangle, 
  CheckCircle2, 
  Lock, 
  Lightbulb, 
  ShieldAlert, 
  ListChecks, 
  Copy, 
  TrendingUp,
  Cpu,
  PenSquare,
  Save,
  X
} from 'lucide-react';

interface AIInsightData {
  executiveSummary: string;
  keyFindings: string[];
  strategicRecommendations: string[];
  riskAssessment: string;
  actionPlan: string[];
}

interface AIInsightsSectionProps {
  userRole: UserRole;
  contextType: 'monitoring' | 'kpi';
  period: string;
  dataSummary: Record<string, any>;
  hasPermission?: boolean;
}

export const AIInsightsSection: React.FC<AIInsightsSectionProps> = ({
  userRole,
  contextType,
  period,
  dataSummary,
  hasPermission = true
}) => {
  const { lang, tr } = useI18n();
  const [loading, setLoading] = useState<boolean>(false);
  const [insight, setInsight] = useState<AIInsightData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [lastGeneratedAt, setLastGeneratedAt] = useState<string | null>(null);
  const [isEditingInsight, setIsEditingInsight] = useState<boolean>(false);
  const [insightDraft, setInsightDraft] = useState<AIInsightData | null>(null);

  const isManager = userRole === 'Manager';
  const canAccessAI = isManager || (userRole === 'Supervisor' && contextType === 'kpi');
  const timeLocale = lang === 'en' ? 'en-US' : lang === 'ja' ? 'ja-JP' : 'id-ID';

  const fetchAIInsights = async () => {
    if (!canAccessAI) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/ai-insights', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contextType,
          period,
          dataSummary,
          role: userRole,
          lang,
        }),
      });

      const rawText = await response.text();
      let parsedBody: any = {};
      try {
        parsedBody = rawText ? JSON.parse(rawText) : {};
      } catch {
        parsedBody = {};
      }

      if (!response.ok) {
        throw new Error(parsedBody.error || tr(`Server error (${response.status})`, `Server error (${response.status})`, `サーバーエラー (${response.status})`));
      }

      const data: AIInsightData = parsedBody;
      setInsight(data);
      setIsEditingInsight(false);
      setInsightDraft(null);
      const now = new Date();
      setLastGeneratedAt(now.toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (err: any) {
      console.error('Failed to fetch AI insights:', err);
      setError(err.message || tr('Gagal menghasilkan AI insight.', 'Failed to generate AI insights.', 'AIインサイトの生成に失敗しました。'));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleEditInsight = () => {
    if (!insight) return;
    if (isEditingInsight) {
      setIsEditingInsight(false);
      setInsightDraft(null);
    } else {
      setInsightDraft({
        executiveSummary: insight.executiveSummary,
        keyFindings: [...insight.keyFindings],
        strategicRecommendations: [...insight.strategicRecommendations],
        riskAssessment: insight.riskAssessment,
        actionPlan: [...insight.actionPlan]
      });
      setIsEditingInsight(true);
    }
  };

  const handleSaveEditedInsight = () => {
    if (!insightDraft) return;
    setInsight({
      executiveSummary: insightDraft.executiveSummary.trim(),
      keyFindings: insightDraft.keyFindings.map((s) => s.trim()).filter(Boolean),
      strategicRecommendations: insightDraft.strategicRecommendations.map((s) => s.trim()).filter(Boolean),
      riskAssessment: insightDraft.riskAssessment.trim(),
      actionPlan: insightDraft.actionPlan.map((s) => s.trim()).filter(Boolean)
    });
    setIsEditingInsight(false);
    setInsightDraft(null);
    setLastGeneratedAt(
      new Date().toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    );
  };

  const handleCopyText = () => {
    if (!insight) return;
    const textToCopy = `=== ${tr('AI INSIGHT & REKOMENDASI ENGINEERING', 'ENGINEERING AI INSIGHTS & RECOMMENDATIONS', '技術AIインサイト・戦略提言')} (${contextType.toUpperCase()}) ===
${tr('Periode', 'Period', '期間')}: ${period}
${tr('Waktu Analisis', 'Analysis Time', '分析時刻')}: ${lastGeneratedAt || '-'}

[${tr('RINGKASAN EKSEKUTIF', 'EXECUTIVE SUMMARY', 'エグゼクティブサマリー')}]
${insight.executiveSummary}

[${tr('TEMUAN KUNCI', 'KEY FINDINGS', '主要発見事項')}]
${insight.keyFindings.map((f, i) => `${i + 1}. ${f}`).join('\n')}

[${tr('REKOMENDASI STRATEGIS MANAGER', 'MANAGER STRATEGIC RECOMMENDATIONS', 'マネージャー戦略提言')}]
${insight.strategicRecommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}

[${tr('EVALUASI RISIKO & HAMBATAN', 'RISK & BOTTLENECK ASSESSMENT', 'リスク・障害評価')}]
${insight.riskAssessment}

[${tr('ACTION PLAN (7-14 HARI)', 'ACTION PLAN (7-14 DAYS)', 'アクションプラン（7〜14日）')}]
${insight.actionPlan.map((a) => `[ ] ${a}`).join('\n')}
`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!hasPermission || isReadOnlyRole(userRole)) {
    return null;
  }

  // If user is not authorized, show compact locked notification
  if (!canAccessAI) {
    return (
      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center justify-between text-slate-500 shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-slate-200/80 text-slate-600 rounded-xl">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-700">
              {tr('AI Insight & Rekomendasi Manajerial (Terkunci)', 'Managerial AI Insights & Recommendations (Locked)', '経営AIインサイト・提言（ロック中）')}
            </p>
            <p className="text-[11px] text-slate-500">
              {tr(
                'Analisis cerdas, prediksi bottleneck & rekomendasi aksi strategis hanya dapat diakses oleh ',
                'Smart analytics, bottleneck prediction & strategic action recommendations are restricted to ',
                'スマート分析・ボトルネック予測・戦略提言は'
              )}
              <strong className="text-slate-700">Engineering Manager</strong>
              {contextType === 'kpi' ? tr(' atau Supervisor', ' or Supervisor', 'またはスーパーバイザーのみ利用可能です') : tr('', '', 'のみ利用可能です')}.
            </p>
          </div>
        </div>
        <span className="text-[10px] font-semibold bg-slate-200 text-slate-700 px-2.5 py-1 rounded-full">
          {contextType === 'kpi' ? tr('Manager / Supervisor', 'Manager / Supervisor', 'マネージャー / 監督') : tr('Khusus Manager', 'Manager Only', 'マネージャー専用')}
        </span>
      </div>
    );
  }

  return (
    <div
      className="theme-header-bg text-white rounded-2xl p-4 sm:p-5 shadow-xl border border-white/15 space-y-4 relative overflow-hidden"
    >
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-white/15">
        <div className="flex items-start space-x-3">
          <div className="p-2.5 theme-btn-primary rounded-xl shadow-lg shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-white tracking-wide">
                {tr('AI Insight & Rekomendasi Strategis Engineering', 'Engineering AI Insights & Strategic Recommendations', '技術部 AIインサイト・戦略提言')}
              </h3>
              <span className="bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center space-x-1">
                <Cpu className="w-3 h-3 text-cyan-300" />
                <span>Gemini 4 Flash</span>
              </span>
            </div>
            <p className="text-[11px] text-indigo-100/80 mt-0.5">
              {tr(
                `Analisis cerdas real-time terhadap performa ${contextType === 'monitoring' ? 'monitoring drawing' : 'capaian KPI'} pada periode `,
                `Real-time intelligent analysis of ${contextType === 'monitoring' ? 'drawing monitoring' : 'KPI achievement'} performance for `,
                `${contextType === 'monitoring' ? '図面モニタリング' : 'KPI達成状況'}のリアルタイムAI分析 — 対象期間: `
              )}
              <span className="text-amber-300 font-semibold">{period}</span>.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto sm:justify-end">
          {insight && (
            <>
              <button
                type="button"
                onClick={handleToggleEditInsight}
                className="min-h-[42px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 flex items-center justify-center space-x-1.5 transition cursor-pointer"
                title={tr('Edit ringkasan, temuan, dan rekomendasi', 'Edit summary, findings, and recommendations', 'サマリー・発見事項・提言を編集')}
              >
                {isEditingInsight ? <X className="w-3.5 h-3.5" /> : <PenSquare className="w-3.5 h-3.5" />}
                <span>{isEditingInsight ? tr('Batal Edit', 'Cancel Edit', '編集キャンセル') : tr('Edit Hasil', 'Edit Result', '結果を編集')}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                className="min-h-[42px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 flex items-center justify-center space-x-1.5 transition cursor-pointer"
                title={tr('Salin ringkasan ke clipboard', 'Copy summary to clipboard', 'レポートをクリップボードにコピー')}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? tr('Tersalin!', 'Copied!', 'コピー完了！') : tr('Salin Laporan', 'Copy Report', 'レポートをコピー')}</span>
              </button>
            </>
          )}

          <button
            onClick={fetchAIInsights}
            disabled={loading}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 sm:py-1.5 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:via-teal-400 hover:to-cyan-400 text-white shadow-md shadow-emerald-900/30 flex items-center justify-center space-x-1.5 transition disabled:opacity-60 cursor-pointer"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {loading
                ? tr('Menganalisis...', 'Analyzing...', '分析中...')
                : insight
                ? tr('Perbarui Analisis', 'Refresh Analysis', '分析を更新')
                : tr('Generate AI Insight', 'Generate AI Insight', 'AIインサイト生成')}
            </span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl text-xs text-rose-200 flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* If Insight is not generated yet */}
      {!insight && !loading && !error && (
        <div className="p-6 bg-slate-900/60 rounded-xl border border-indigo-900/40 text-center space-y-3">
          <div className="inline-flex p-3 rounded-full bg-indigo-950/70 text-indigo-400 border border-indigo-800/50 mb-1">
            <Lightbulb className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-white">
            {tr('Analisis Cerdas Manajerial Siap Digenerate', 'Managerial AI Analysis Ready to Generate', 'AI経営分析を生成する準備が整いました')}
          </h4>
          <p className="text-xs text-slate-300 max-w-xl mx-auto">
            {lang === 'en' ? (
              <>
                Click <strong className="text-emerald-400">&quot;Generate AI Insight&quot;</strong> above to receive an executive summary, key data findings, delay/bottleneck risk evaluation, and concrete action steps for the Engineering Manager in period {period}.
              </>
            ) : lang === 'ja' ? (
              <>
                上の <strong className="text-emerald-400">「AIインサイト生成」</strong> をクリックすると、期間 {period} におけるエグゼクティブサマリー、主要数値分析、遅延・ボトルネック評価、具体的なアクションプランが表示されます。
              </>
            ) : (
              <>
                Klik tombol <strong className="text-emerald-400">&quot;Generate AI Insight&quot;</strong> di atas untuk memperoleh ringkasan eksekutif, temuan data kunci, evaluasi risiko keterlambatan/bottleneck, dan langkah aksi konkret untuk Engineering Manager pada periode {period}.
              </>
            )}
          </p>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="p-6 bg-slate-900/60 rounded-xl border border-indigo-900/40 space-y-4 animate-pulse">
          <div className="h-4 bg-slate-800 rounded w-1/3"></div>
          <div className="h-3 bg-slate-800 rounded w-full"></div>
          <div className="h-3 bg-slate-800 rounded w-5/6"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3">
            <div className="h-20 bg-slate-800 rounded-lg"></div>
            <div className="h-20 bg-slate-800 rounded-lg"></div>
          </div>
        </div>
      )}

      {/* Insight Content */}
      {insight && !loading && isEditingInsight && insightDraft ? (
        <div className="space-y-4 text-xs">
          <div className="p-4 bg-slate-950/65 rounded-xl border border-cyan-400/35 space-y-2">
            <label className="block font-bold text-cyan-300 uppercase tracking-wider">
              {tr('Ringkasan Eksekutif', 'Executive Summary', 'エグゼクティブサマリー')}
            </label>
            <textarea
              rows={3}
              value={insightDraft.executiveSummary}
              onChange={(e) =>
                setInsightDraft({ ...insightDraft, executiveSummary: e.target.value })
              }
              className="w-full rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 bg-indigo-950/55 rounded-xl border border-indigo-400/30 space-y-2">
              <label className="block font-bold text-cyan-300">
                {tr('Temuan Kunci (1 poin per baris)', 'Key Findings (1 point per line)', '主要発見事項（1行1項目）')}
              </label>
              <textarea
                rows={4}
                value={insightDraft.keyFindings.join('\n')}
                onChange={(e) =>
                  setInsightDraft({
                    ...insightDraft,
                    keyFindings: e.target.value.split('\n')
                  })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
            </div>
            <div className="p-4 bg-emerald-950/50 rounded-xl border border-emerald-400/30 space-y-2">
              <label className="block font-bold text-emerald-300">
                {tr('Rekomendasi Strategis (1 poin per baris)', 'Strategic Recommendations (1 point per line)', '戦略的提言（1行1項目）')}
              </label>
              <textarea
                rows={4}
                value={insightDraft.strategicRecommendations.join('\n')}
                onChange={(e) =>
                  setInsightDraft({
                    ...insightDraft,
                    strategicRecommendations: e.target.value.split('\n')
                  })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 bg-amber-950/45 rounded-xl border border-amber-400/30 space-y-2">
              <label className="block font-bold text-amber-300">
                {tr('Evaluasi Risiko & Potensi Hambatan', 'Risk & Bottleneck Evaluation', 'リスク・障害評価')}
              </label>
              <textarea
                rows={4}
                value={insightDraft.riskAssessment}
                onChange={(e) =>
                  setInsightDraft({ ...insightDraft, riskAssessment: e.target.value })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div className="p-4 bg-fuchsia-950/45 rounded-xl border border-fuchsia-400/30 space-y-2">
              <label className="block font-bold text-fuchsia-300">
                {tr('Action Plan Cepat 7 - 14 Hari (1 poin per baris)', 'Quick Action Plan 7–14 Days (1 point per line)', '短期アクションプラン 7〜14日（1行1項目）')}
              </label>
              <textarea
                rows={4}
                value={insightDraft.actionPlan.join('\n')}
                onChange={(e) =>
                  setInsightDraft({
                    ...insightDraft,
                    actionPlan: e.target.value.split('\n')
                  })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/20 px-3 py-2 text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-fuchsia-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleToggleEditInsight}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-100 font-bold"
            >
              {tr('Batal', 'Cancel', 'キャンセル')}
            </button>
            <button
              type="button"
              onClick={handleSaveEditedInsight}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{tr('Simpan Perubahan Insight', 'Save Insight Changes', '編集内容を保存')}</span>
            </button>
          </div>
        </div>
      ) : insight && !loading && (
        <div className="space-y-4">
          {/* Executive Summary Card */}
          <div className="p-4 bg-slate-950/55 rounded-xl border border-cyan-400/30 shadow-inner">
            <div className="flex items-center space-x-2 mb-2">
              <h4 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                {tr('Ringkasan Eksekutif (Executive Summary)', 'Executive Summary', 'エグゼクティブサマリー')}
              </h4>
              {lastGeneratedAt && (
                <span className="text-[10px] text-slate-300 ml-auto font-mono tabular-nums">
                  {tr(`Diperbarui pukul ${lastGeneratedAt} WIB`, `Updated at ${lastGeneratedAt}`, `更新時刻 ${lastGeneratedAt}`)}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed font-sans">
              {insight.executiveSummary}
            </p>
          </div>

          {/* Grid: Key Findings & Strategic Recommendations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Key Findings */}
            <div className="p-4 bg-indigo-950/45 rounded-xl border border-indigo-400/25 space-y-2">
              <div className="flex items-center space-x-2 text-cyan-300 font-bold text-xs pb-1.5 border-b border-indigo-400/20">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                <span>{tr('Temuan Kunci Berbasis Data (Key Findings)', 'Data-Driven Key Findings', 'データに基づく主要発見事項')}</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-200">
                {insight.keyFindings.map((finding, idx) => (
                  <li key={idx} className="flex items-start space-x-2">
                    <span className="text-cyan-400 font-bold shrink-0">{idx + 1}.</span>
                    <span className="leading-relaxed">{finding}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Strategic Recommendations */}
            <div className="p-4 bg-emerald-950/40 rounded-xl border border-emerald-400/25 space-y-2">
              <div className="flex items-center space-x-2 text-emerald-300 font-bold text-xs pb-1.5 border-b border-emerald-400/20">
                <Lightbulb className="w-4 h-4 text-emerald-400" />
                <span>{tr('Rekomendasi Strategis Manager', 'Manager Strategic Recommendations', 'マネージャー戦略提言')}</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-200">
                {insight.strategicRecommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start space-x-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Grid: Risk Assessment & Action Plan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Risk Assessment */}
            <div className="p-4 bg-amber-950/35 rounded-xl border border-amber-400/25 space-y-2">
              <div className="flex items-center space-x-2 text-amber-300 font-bold text-xs pb-1.5 border-b border-amber-400/20">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>{tr('Evaluasi Risiko & Potensi Hambatan', 'Risk & Bottleneck Evaluation', 'リスク・障害評価')}</span>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {insight.riskAssessment}
              </p>
            </div>

            {/* Action Plan */}
            <div className="p-4 bg-fuchsia-950/35 rounded-xl border border-fuchsia-400/25 space-y-2">
              <div className="flex items-center space-x-2 text-fuchsia-300 font-bold text-xs pb-1.5 border-b border-fuchsia-400/20">
                <ListChecks className="w-4 h-4 text-fuchsia-400" />
                <span>{tr('Action Plan Cepat (Target 7 - 14 Hari)', 'Quick Action Plan (7–14 Days)', '短期アクションプラン（7〜14日）')}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {insight.actionPlan.map((act, idx) => (
                  <li key={idx} className="flex items-start space-x-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 mt-1.5 shrink-0"></span>
                    <span className="leading-relaxed">{act}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
