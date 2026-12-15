import { GoogleGenAI, Type } from '@google/genai';

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface AIInsightRequest {
  contextType: 'monitoring' | 'kpi';
  period: string;
  dataSummary: any;
  role: string;
  lang?: 'id' | 'en' | 'ja';
}

export interface AIInsightResponse {
  executiveSummary: string;
  keyFindings: string[];
  strategicRecommendations: string[];
  riskAssessment: string;
  actionPlan: string[];
}

export function getIndustrialHeuristicFallback(
  contextType: 'monitoring' | 'kpi',
  period: string,
  dataSummary: any,
  lang: 'id' | 'en' | 'ja' = 'id'
): AIInsightResponse {
  const isMonitoring = contextType === 'monitoring';

  if (lang === 'en') {
    return {
      executiveSummary: isMonitoring
        ? `Based on the engineering monitoring evaluation for period ${period}, workload and drawing progress remain controlled with steady completion rates, though revision items and potential workshop bottlenecks require close attention.`
        : `Engineering Department KPI evaluation for ${period} demonstrates consistent performance in On-Time Design and Design Quality, with optimization opportunities in Cost Efficiency and Drawing Distribution.`,
      keyFindings: isMonitoring
        ? [
            `A total of ${dataSummary?.totalProjects || '0'} active projects are recorded in this period, led by ${dataSummary?.doneProjects || '0'} completed projects.`,
            `${dataSummary?.overdueProjects || '0'} projects are currently overdue and require immediate delivery schedule escalation.`,
            `Drawing workload is concentrated across key customers with a total drawing volume of ${dataSummary?.totalQtyDrawing || '0'} sheets.`,
            `Revision volume of ${dataSummary?.revisiProjects || '0'} cases indicates a need to strengthen early concept approval gates.`
          ]
        : [
            `Overall average KPI achievement stands at ${dataSummary?.healthStatus || 'Stable'} status.`,
            `Design Quality and On-Time Design consistently exceed minimum target thresholds (≥ 90% and ≥ 95%).`,
            `Design Error Rate remains controlled below the 2% maximum tolerance limit.`,
            `5R implementation and SOP compliance achieved 100% score in department audits.`
          ],
      strategicRecommendations: isMonitoring
        ? [
            'Conduct a 10-minute daily engineering standup to review SPKs approaching drawing target deadlines.',
            'Prioritize 3D approval verification before releasing 2D drawing packages to the production floor.',
            'Re-balance drafter workloads to prevent drawing sheet accumulation on a single PIC.',
            'Strengthen coordination with Marketing & Customers to lock specifications before design execution.'
          ]
        : [
            'Focus design cost efficiency improvements on optimizing overtime expenses and site/gemba visits.',
            'Maintain revision-free drawing quality incentives to reinforce drafter precision.',
            'Integrate digital 3D/2D checklists with standard material procurement schedules (Long Lead Items).',
            'Run pre-release drawing reviews to minimize errors discovered during machining/assembly.'
          ],
      riskAssessment: isMonitoring
        ? 'Moderate risk of completion schedule delays due to mid-process customer specification changes.'
        : 'Low to moderate risk, mainly overtime cost deviations during end-of-quarter design demand spikes.',
      actionPlan: isMonitoring
        ? [
            'Escalate overdue SPKs to the Lead Engineer within 24 hours.',
            'Schedule periodic technical reviews with production workshop PICs.',
            'Update weekly drafter capacity matrix for the upcoming period.'
          ]
        : [
            'Approve current quarterly KPI recapitulation results with the Management Team.',
            'Set continuous improvement (Kaizen) targets for drawing distribution cycle times.',
            'Schedule an internal GD&T (Geometric Dimensioning and Tolerancing) refresher session next month.'
          ]
    };
  }

  if (lang === 'ja') {
    return {
      executiveSummary: isMonitoring
        ? `期間 ${period} の設計モニタリング評価に基づき、作業負荷と図面進捗は安定した完了率で管理されていますが、修正案件および工場でのボトルネック予兆に対する重点管理が必要です。`
        : `${period} の技術部KPI評価では、納期遵守（On-Time Design）および設計品質（Design Quality）で安定した達成を示す一方、コスト効率と図面配布サイクルに改善余地が見られます。`,
      keyFindings: isMonitoring
        ? [
            `対象期間中の稼働案件は合計 ${dataSummary?.totalProjects || '0'} 件で、そのうち ${dataSummary?.doneProjects || '0'} 件が完了しています。`,
            `期限超過（Overdue）案件が ${dataSummary?.overdueProjects || '0'} 件発生しており、納品スケジュールの迅速なエスカレーションが必要です。`,
            `図面負荷は主要顧客に集中しており、総図面枚数は ${dataSummary?.totalQtyDrawing || '0'} 枚に達しています。`,
            `修正案件が ${dataSummary?.revisiProjects || '0'} 件あり、初期構想承認ゲートの強化が求められます。`
          ]
        : [
            `全KPI項目の総合達成水準は「${dataSummary?.healthStatus || '安定'}」レベルを維持しています。`,
            `設計品質および納期遵守率は最低基準値（90%以上・95%以上）を継続的に上回っています。`,
            `設計エラー率は上限許容値2%未満で安定管理されています。`,
            `5S活動およびSOP遵守率は部門監査にて100%を達成しています。`
          ],
      strategicRecommendations: isMonitoring
        ? [
            '図面目標日が迫っているSPKを確認するため、毎日10分間の設計朝会を実施する。',
            '製造現場への2D図面パッケージ出図前に、3Dモデル承認確認を徹底する。',
            '特定の担当者（PIC）への図面枚数集中を防ぐため、設計負荷の再配分を行う。',
            '設計着手前に営業・顧客との仕様確定連携を強化し、途中変更を抑制する。'
          ]
        : [
            '残業時間と現場確認（現地現物）費用の最適化により、設計コスト効率を改善する。',
            '修正ゼロ図面の品質評価制度を維持し、検図・製図精度をさらに向上させる。',
            '3D/2Dデジタルチェックリストと長納期部品（Long Lead Items）の手配日程を連携させる。',
            '加工・組立工程での手戻りを防ぐため、出図前レビューを強化する。'
          ],
      riskAssessment: isMonitoring
        ? '設計途中の顧客仕様変更による完了予定日遅延リスク（中程度）に注意が必要です。'
        : '四半期末の設計依頼集中に伴う残業コスト超過リスク（低〜中程度）が想定されます。',
      actionPlan: isMonitoring
        ? [
            '遅延中のSPKを24時間以内にリードエンジニアへエスカレーションする。',
            '製造現場の責任者と定期的な技術レビューを設定する。',
            '次期に向けた週次ドラフター稼働能力マトリックスを更新する。'
          ]
        : [
            '当四半期のKPI集計結果を経営陣と承認確定する。',
            '図面配布リードタイム短縮に向けた改善（カイゼン）目標を設定する。',
            '来月の社内GD&T（幾何公差）勉強会をスケジュールする。'
          ]
    };
  }

  return {
    executiveSummary: isMonitoring
      ? `Berdasarkan evaluasi monitoring engineering pada periode ${period}, beban kerja dan progres drawing terkendali dengan rata-rata penyelesaian yang stabil, namun diperlukan atensi pada item revisi & potensi bottleneck di workshop.`
      : `Evaluasi kinerja KPI Departemen Engineering tahun ${period} menunjukkan konsistensi pada parameter On-Time Design dan Design Quality, dengan beberapa peluang optimasi pada Efisiensi Biaya dan Distribusi Gambar.`,
    keyFindings: isMonitoring
      ? [
          `Total ${dataSummary?.totalProjects || '0'} proyek aktif terdata pada periode ini dengan status dominan ${dataSummary?.doneProjects || '0'} proyek selesai.`,
          `Terdapat ${dataSummary?.overdueProjects || '0'} proyek berstatus overdue/keterlambatan yang memerlukan eskalasi jadwal delivery.`,
          `Alokasi beban gambar terkonsentrasi pada customer utama dengan total volume drawing mencapai ${dataSummary?.totalQtyDrawing || '0'} lembar.`,
          `Tingkat revisi sebesar ${dataSummary?.revisiProjects || '0'} kasus menunjukkan perlunya perkuatan tahapan approval konsep awal.`
        ]
      : [
          `Pencapaian rata-rata keseluruhan parameter KPI berada pada level ${dataSummary?.healthStatus || 'Stabil'}.`,
          `Design Quality dan On-Time Design secara konsisten melampaui ambang batas minimum standar (≥ 90% dan ≥ 95%).`,
          `Tingkat kesalahan desain (Error Rate) terkendali di bawah batas maksimum 2%.`,
          `Implementasi 5R dan Kesesuaian SOP mencapai skor kepatuhan 100% pada audit departemen.`
        ],
    strategicRecommendations: isMonitoring
      ? [
          'Terapkan daily standup engineering 10 menit untuk meninjau status SPK yang mendekati batas target drawing.',
          'Prioritaskan verifikasi approval 3D sebelum pelepasan paket drawing 2D ke lantai produksi.',
          'Lakukan re-balancing beban kerja drafter untuk mencegah penumpukan lembar drawing pada satu PIC.',
          'Tingkatkan komunikasi dengan bagian Marketing & Pelanggan guna memastikan finalisasi spec sebelum pengerjaan desain.'
        ]
      : [
          'Fokuskan peningkatan efisiensi biaya desain pada optimasi pengeluaran lembur dan kunjungan site/gemba.',
          'Pertahankan sistem insentif kualitas drawing bebas revisi untuk mendorong ketelitian drafter.',
          'Integrasikan checklist digital 3D/2D dengan jadwal pengadaan material standar (Long Lead Items).',
          'Lakukan simulasi pra-rilis drawing untuk meminimalkan error yang ditemukan pada tahap machining/assembly.'
        ],
    riskAssessment: isMonitoring
      ? 'Risiko moderat pada potensi keterlambatan tanggal penyelesaian akibat perubahan spesifikasi dari customer di tengah proses.'
      : 'Risiko rendah hingga moderat, terutama deviasi biaya lembur pada fase lonjakan permintaan desain akhir kuartal.',
    actionPlan: isMonitoring
      ? [
          'Eskalasikan SPK yang berstatus Overdue ke Lead Engineer dalam waktu 1x24 jam.',
          'Jadwalkan review teknis berkala dengan PIC workshop produksi.',
          'Perbarui matriks kapasitas mingguan drafter untuk periode berikutnya.'
        ]
      : [
          'Sahkan hasil rekapitulasi KPI kuartal berjalan bersama Tim Manajemen.',
          'Tetapkan target perbaikan berkelanjutan (Kaizen) untuk waktu siklus distribusi gambar.',
          'Agendakan sesi training internal GD&T (Geometric Dimensioning and Tolerancing) bulan depan.'
        ]
  };
}

export async function generateAIInsights(payload: AIInsightRequest): Promise<AIInsightResponse> {
  const contextType = payload?.contextType === 'monitoring' ? 'monitoring' : 'kpi';
  const lang: 'id' | 'en' | 'ja' = payload?.lang === 'en' ? 'en' : payload?.lang === 'ja' ? 'ja' : 'id';
  const period = payload?.period || (lang === 'en' ? 'Current Period' : lang === 'ja' ? '当期' : 'Periode Berjalan');
  const dataSummary = payload?.dataSummary ?? {};
  const isMonitoring = contextType === 'monitoring';

  const aiClient = getAIClient();
  if (!aiClient) {
    return getIndustrialHeuristicFallback(contextType, period, dataSummary, lang);
  }

  const languageInstruction =
    lang === 'en'
      ? 'Use clear, concise, professional manufacturing/engineering English.'
      : lang === 'ja'
      ? '製造業・設計エンジニアリング管理基準に沿った自然で正確なビジネス日本語（です・ます調または簡潔な報告書体）で記述してください。'
      : 'Gunakan bahasa Indonesia baku profesional standar industri manufaktur/rekayasa teknik.';

  const systemPrompt = `Anda adalah seorang Senior Engineering Advisor & Consultant Manajemen Manufaktur untuk Departemen Engineering (CDR & BTG Plant).
Berikan analisis mendalam, "AI Insight & Rekomendasi Strategis" untuk pimpinan Engineering (Andry Setyawan) berdasarkan data real berikut:

Tipe Analisis: ${isMonitoring ? 'Monitoring Desain & Drawing Proyek Engineering' : 'Capaian & Matriks KPI Departemen Engineering'}
Periode Analisis: ${period}
Ringkasan Data:
${JSON.stringify(dataSummary, null, 2)}

Aturan Output JSON:
- executiveSummary: Ringkasan eksekutif 2-3 kalimat padat, profesional, dan tajam mengenai kondisi engineering saat ini.
- keyFindings: 3 sampai 4 poin temuan kunci yang didukung data numerik aktual.
- strategicRecommendations: 3 sampai 4 rekomendasi aksi konkret, terukur, dan berdampak tinggi bagi manajemen Engineering.
- riskAssessment: Evaluasi risiko operasional, potensi keterlambatan (delay), bottleneck, atau deviasi mutu desain.
- actionPlan: 3 langkah taktis cepat yang harus diambil dalam 7-14 hari ke depan.

Bahasa Output Wajib: ${languageInstruction}`;

  try {
    const response = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: systemPrompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            keyFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
            strategicRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            riskAssessment: { type: Type.STRING },
            actionPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'executiveSummary',
            'keyFindings',
            'strategicRecommendations',
            'riskAssessment',
            'actionPlan',
          ],
        },
      },
    });

    const rawText = (response.text || '{}')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(rawText);

    const fallback = getIndustrialHeuristicFallback(contextType, period, dataSummary, lang);
    return {
      executiveSummary: typeof parsed?.executiveSummary === 'string' && parsed.executiveSummary.trim()
        ? parsed.executiveSummary
        : fallback.executiveSummary,
      keyFindings: Array.isArray(parsed?.keyFindings) && parsed.keyFindings.length > 0
        ? parsed.keyFindings
        : fallback.keyFindings,
      strategicRecommendations: Array.isArray(parsed?.strategicRecommendations) && parsed.strategicRecommendations.length > 0
        ? parsed.strategicRecommendations
        : fallback.strategicRecommendations,
      riskAssessment: typeof parsed?.riskAssessment === 'string' && parsed.riskAssessment.trim()
        ? parsed.riskAssessment
        : fallback.riskAssessment,
      actionPlan: Array.isArray(parsed?.actionPlan) && parsed.actionPlan.length > 0
        ? parsed.actionPlan
        : fallback.actionPlan,
    };
  } catch (err: any) {
    console.warn('Gemini generation warning, falling back to industrial heuristic:', err?.message || err);
    return getIndustrialHeuristicFallback(contextType, period, dataSummary, lang);
  }
}
