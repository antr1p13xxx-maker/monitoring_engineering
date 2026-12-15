import React from 'react';
import {
  Building2,
  CalendarClock,
  Leaf,
  Package,
  RefreshCw,
  Users,
  Wrench
} from 'lucide-react';
import { DelayBranchOverride, DelayFishboneCategory } from '../types/engineering';
import {
  AnalyzedDelayItem,
  FISHBONE_BRANCH_MAP,
  FishboneClassificationKey
} from '../utils/delayAnalysis';
import { useI18n } from '../utils/i18n';

interface FishboneDiagramProps {
  branchBuckets: Map<FishboneClassificationKey, AnalyzedDelayItem[]>;
  totalDelayed: number;
  selectedBranch: FishboneClassificationKey | 'ALL';
  onSelectBranch: (branch: FishboneClassificationKey | 'ALL') => void;
  onOpenPerSpk?: (spk: string) => void;
  problemLabel?: string;
  branchOverrides?: Partial<Record<DelayFishboneCategory, DelayBranchOverride>>;
}

interface BranchGeometry {
  key: DelayFishboneCategory;
  indonesianTitle: string;
  subLabel: string;
  position: 'top' | 'bottom';
  capsuleX: number;
  capsuleY: number;
  ribStartX: number;
  ribStartY: number;
  ribEndX: number;
  ribEndY: number;
  rowYs: number[];
}

const CAPSULE_W = 206;
const CAPSULE_H = 46;
const SPINE_Y = 280;

const BRANCH_GEOMETRIES: BranchGeometry[] = [
  // Top 3 branches (left-to-right with generous spacing)
  {
    key: 'Customer',
    indonesianTitle: 'Customer & Approval',
    subLabel: 'Eksternal / Klien',
    position: 'top',
    capsuleX: 130,
    capsuleY: 20,
    ribStartX: 304,
    ribStartY: 66,
    ribEndX: 398,
    ribEndY: SPINE_Y,
    rowYs: [112, 166, 220]
  },
  {
    key: 'Material',
    indonesianTitle: 'Material & Data Part',
    subLabel: 'Material / Part',
    position: 'top',
    capsuleX: 430,
    capsuleY: 20,
    ribStartX: 604,
    ribStartY: 66,
    ribEndX: 698,
    ribEndY: SPINE_Y,
    rowYs: [112, 166, 220]
  },
  {
    key: 'Method',
    indonesianTitle: 'Method & Revisi',
    subLabel: 'Metode / Proses',
    position: 'top',
    capsuleX: 730,
    capsuleY: 20,
    ribStartX: 904,
    ribStartY: 66,
    ribEndX: 998,
    ribEndY: SPINE_Y,
    rowYs: [112, 166, 220]
  },
  // Bottom 4 branches (Man, Tools, Schedule, Environment)
  {
    key: 'Man',
    indonesianTitle: 'Man & Beban PIC',
    subLabel: 'SDM / Engineer',
    position: 'bottom',
    capsuleX: 40,
    capsuleY: 494,
    ribStartX: 214,
    ribStartY: 494,
    ribEndX: 298,
    ribEndY: SPINE_Y,
    rowYs: [340, 394, 448]
  },
  {
    key: 'Tools',
    indonesianTitle: 'Tools & Teknis CAD',
    subLabel: 'Alat / Software',
    position: 'bottom',
    capsuleX: 305,
    capsuleY: 494,
    ribStartX: 479,
    ribStartY: 494,
    ribEndX: 563,
    ribEndY: SPINE_Y,
    rowYs: [340, 394, 448]
  },
  {
    key: 'Schedule',
    indonesianTitle: 'Schedule & Target',
    subLabel: 'Jadwal / Estimasi',
    position: 'bottom',
    capsuleX: 570,
    capsuleY: 494,
    ribStartX: 744,
    ribStartY: 494,
    ribEndX: 828,
    ribEndY: SPINE_Y,
    rowYs: [340, 394, 448]
  },
  {
    key: 'Environment',
    indonesianTitle: 'Environment & K3',
    subLabel: 'Lingkungan Kerja',
    position: 'bottom',
    capsuleX: 835,
    capsuleY: 494,
    ribStartX: 1009,
    ribStartY: 494,
    ribEndX: 1093,
    ribEndY: SPINE_Y,
    rowYs: [340, 394, 448]
  }
];

function renderBranchIcon(key: DelayFishboneCategory) {
  const cls = 'w-4 h-4 text-white shrink-0';
  switch (key) {
    case 'Customer':
      return <Building2 className={cls} />;
    case 'Material':
      return <Package className={cls} />;
    case 'Method':
      return <RefreshCw className={cls} />;
    case 'Man':
      return <Users className={cls} />;
    case 'Tools':
      return <Wrench className={cls} />;
    case 'Schedule':
      return <CalendarClock className={cls} />;
    case 'Environment':
      return <Leaf className={cls} />;
  }
}

function getBoneXAtY(geom: BranchGeometry, y: number): number {
  const t = (y - geom.ribStartY) / (geom.ribEndY - geom.ribStartY);
  return geom.ribStartX + t * (geom.ribEndX - geom.ribStartX);
}

export const FishboneDiagram: React.FC<FishboneDiagramProps> = ({
  branchBuckets,
  totalDelayed,
  selectedBranch,
  onSelectBranch,
  onOpenPerSpk,
  problemLabel,
  branchOverrides
}) => {
  const { tr } = useI18n();
  const hasActiveFilter = selectedBranch !== 'ALL' && selectedBranch !== 'Unclassified';
  const defaultProblemLabel = tr(
    'Keterlambatan Drawing / Design',
    'Drawing / Design Delay',
    '設計・図面の遅延'
  );
  const effectiveProblemLabel =
    problemLabel?.trim() && problemLabel.trim() !== 'Keterlambatan Drawing / Design'
      ? problemLabel.trim()
      : defaultProblemLabel;

  const branchTitleMap: Record<DelayFishboneCategory, { title: string; sub: string }> = {
    Customer: {
      title: tr('Customer & Approval', 'Customer & Approval', '顧客承認・仕様待ち'),
      sub: tr('Eksternal / Klien', 'External / Client', '顧客・外部要因')
    },
    Material: {
      title: tr('Material & Data Part', 'Material & Part Data', '材料・部品データ'),
      sub: tr('Material / Part', 'Material / Parts', '材料・部品')
    },
    Method: {
      title: tr('Method & Revisi', 'Method & Revision', '工法・設計修正'),
      sub: tr('Metode / Proses', 'Method / Process', '工程・手順')
    },
    Man: {
      title: tr('Man & Beban PIC', 'Man & PIC Workload', '要員・担当者負荷'),
      sub: tr('SDM / Engineer', 'Staff / Engineer', '人員・設計者')
    },
    Tools: {
      title: tr('Tools & Teknis CAD', 'Tools & CAD Technical', 'ツール・CAD設備'),
      sub: tr('Alat / Software', 'Tools / Software', '治具・ソフト')
    },
    Schedule: {
      title: tr('Schedule & Target', 'Schedule & Target', '日程・目標管理'),
      sub: tr('Jadwal / Estimasi', 'Schedule / Estimate', '日程・見積り')
    },
    Environment: {
      title: tr('Environment & K3', 'Environment & HSE', '作業環境・安全'),
      sub: tr('Lingkungan Kerja', 'Work Environment', '職場環境・K3')
    }
  };

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="min-w-[1060px] w-full">
        <svg
          viewBox="0 0 1380 560"
          className="w-full h-auto select-none"
          role="img"
          aria-label={tr(
            'Diagram Fishbone Ishikawa 6M + Environment Analisa Keterlambatan Drawing dan Design',
            'Ishikawa 6M + Environment Fishbone Diagram for Drawing & Design Delay Analysis',
            '設計・図面遅延分析 石川フィッシュボーン図（6M + 環境）'
          )}
        >
          {/* Left Fish Tail Fin */}
          <path
            d="M 18 214 Q 60 250 118 274 L 118 286 Q 60 310 18 346 Q 48 280 18 214 Z"
            fill="#1E3A8A"
          />

          {/* Main Horizontal Spine */}
          <line
            x1="112"
            y1={SPINE_Y}
            x2="1102"
            y2={SPINE_Y}
            stroke="#1E3A8A"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Arrowhead entering Fish Head */}
          <polygon points="1096,271 1116,280 1096,289" fill="#1E3A8A" />

          {/* Right Fish Head (Effect / Main Problem) */}
          <path
            d="M 1116 198 C 1201 198 1331 224 1362 280 C 1331 336 1201 362 1116 362 Q 1132 280 1116 198 Z"
            fill="#1E3A8A"
          />
          <foreignObject x="1132" y="210" width="212" height="140">
            <div className="w-full h-full flex flex-col items-center justify-center text-center px-3 text-white">
              <span className="text-[10px] font-semibold text-blue-200 tracking-wide">
                {tr('Masalah Utama', 'Main Problem', '主要課題')}
              </span>
              <span className="text-[15px] font-extrabold leading-tight mt-0.5 line-clamp-2">
                {effectiveProblemLabel}
              </span>
              <span className="mt-2 text-xs font-bold tabular-nums text-blue-100 border-t border-blue-400/35 pt-1 px-2">
                {totalDelayed} {tr('SPK Terdampak', 'Impacted SPKs', '件の遅延SPK')}
              </span>
            </div>
          </foreignObject>

          {/* 6 Diagonal Fishbone Branches */}
          {BRANCH_GEOMETRIES.map((geom) => {
            const meta = FISHBONE_BRANCH_MAP[geom.key];
            const items = branchBuckets.get(geom.key) || [];
            const isSelected = selectedBranch === geom.key;
            const isDimmed = hasActiveFilter && !isSelected;
            const totalDays = items.reduce((sum, i) => sum + i.delayDays, 0);
            const sharePct =
              totalDelayed > 0 ? Math.round((items.length / totalDelayed) * 100) : 0;

            const boneOpacity = isDimmed ? 0.35 : items.length === 0 && !isSelected ? 0.72 : 1;

            return (
              <g
                key={geom.key}
                opacity={boneOpacity}
                className="transition-opacity duration-150"
              >
                {/* Primary Colored Diagonal Bone */}
                <line
                  x1={geom.ribStartX}
                  y1={geom.ribStartY}
                  x2={geom.ribEndX}
                  y2={geom.ribEndY}
                  stroke={meta.barColor}
                  strokeWidth={isSelected ? 5 : 3.5}
                  strokeLinecap="round"
                />

                {/* Junction Node on Spine */}
                <circle
                  cx={geom.ribEndX}
                  cy={geom.ribEndY}
                  r={isSelected ? 6 : 4.5}
                  fill={meta.barColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />

                {/* Clickable Category Header Capsule */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${tr('Cabang', 'Branch', '要因')}: ${branchOverrides?.[geom.key]?.title?.trim() || branchTitleMap[geom.key].title}: ${items.length} SPK`}
                  onClick={() => onSelectBranch(isSelected ? 'ALL' : geom.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectBranch(isSelected ? 'ALL' : geom.key);
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  {isSelected && (
                    <rect
                      x={geom.capsuleX - 4}
                      y={geom.capsuleY - 4}
                      width={CAPSULE_W + 8}
                      height={CAPSULE_H + 8}
                      rx={14}
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth="2.5"
                    />
                  )}
                  <rect
                    x={geom.capsuleX}
                    y={geom.capsuleY}
                    width={CAPSULE_W}
                    height={CAPSULE_H}
                    rx={11}
                    fill={meta.barColor}
                  />
                  <foreignObject
                    x={geom.capsuleX}
                    y={geom.capsuleY}
                    width={CAPSULE_W}
                    height={CAPSULE_H}
                  >
                    <div className="w-full h-full px-3 flex items-center justify-between gap-2 text-white">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                          {renderBranchIcon(geom.key)}
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div className="text-[12px] font-extrabold truncate">
                            {branchOverrides?.[geom.key]?.title?.trim() || branchTitleMap[geom.key].title}
                          </div>
                          <div className="text-[10px] text-white/85 truncate tabular-nums">
                            {branchTitleMap[geom.key].sub} · {sharePct}%
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[13px] font-extrabold leading-none">
                          {items.length}
                        </div>
                        <div className="text-[9px] text-white/85 leading-tight">
                          {items.length > 0 ? `${totalDays} ${tr('hr', 'd', '日')}` : 'SPK'}
                        </div>
                      </div>
                    </div>
                  </foreignObject>
                </g>

                {/* Sub-Cause Horizontal Ribs & Bullet Details */}
                {items.length === 0 ? (
                  (() => {
                    const rowY = geom.rowYs[1];
                    const boneX = getBoneXAtY(geom, rowY);
                    const tickLeftX = boneX - 18;
                    const boxW = geom.position === 'bottom' ? 176 : 195;
                    const boxX = tickLeftX - boxW - 4;
                    return (
                      <g>
                        <line
                          x1={tickLeftX}
                          y1={rowY}
                          x2={boneX}
                          y2={rowY}
                          stroke={meta.barColor}
                          strokeWidth="1.75"
                          strokeDasharray="3 3"
                        />
                        <circle cx={boneX} cy={rowY} r="3" fill={meta.barColor} />
                        <foreignObject x={boxX} y={rowY - 14} width={boxW} height={28}>
                          <div className="w-full h-full flex items-center justify-end text-right pr-1">
                            <span className="text-[11px] italic text-slate-400 truncate">
                              {tr('Belum ada SPK terlambat', 'No delayed SPKs', '遅延SPKなし')}
                            </span>
                          </div>
                        </foreignObject>
                      </g>
                    );
                  })()
                ) : (
                  geom.rowYs.map((rowY, idx) => {
                    const entry = items[idx];
                    const isOverflowRow = idx === 2 && items.length > 3;
                    if (!entry && !isOverflowRow) return null;

                    const boneX = getBoneXAtY(geom, rowY);
                    const tickLeftX = boneX - 18;
                    const boxW = geom.position === 'bottom' ? 178 : 212;
                    const boxX = Math.max(8, tickLeftX - boxW - 4);
                    const actualBoxW = Math.max(120, tickLeftX - 4 - boxX);

                    return (
                      <g key={`${geom.key}-row-${idx}`}>
                        <line
                          x1={tickLeftX}
                          y1={rowY}
                          x2={boneX}
                          y2={rowY}
                          stroke={meta.barColor}
                          strokeWidth="1.75"
                        />
                        <circle cx={boneX} cy={rowY} r="3" fill={meta.barColor} />

                        <foreignObject
                          x={boxX}
                          y={rowY - 22}
                          width={actualBoxW}
                          height={44}
                        >
                          {isOverflowRow ? (
                            <button
                              type="button"
                              onClick={() => onSelectBranch(isSelected ? 'ALL' : geom.key)}
                              className="w-full h-full flex items-center justify-end text-right pr-1 text-[11px] font-bold text-slate-700 hover:text-slate-950"
                            >
                              <span className="truncate">
                                + {items.length - 2} {tr('SPK lainnya di cabang ini →', 'more SPKs in this branch →', '件の他のSPK →')}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPerSpk
                                  ? onOpenPerSpk(entry.project.SPK)
                                  : onSelectBranch(geom.key)
                              }
                              title={`${entry.project.SPK} (${entry.delayDays} ${tr('hari', 'days', '日')}): ${
                                entry.explanationText || entry.matchedReasonHint
                              }`}
                              className="w-full h-full flex flex-col justify-center items-end text-right pr-1 group cursor-pointer"
                            >
                              <span className="text-[11px] font-bold text-slate-900 group-hover:underline truncate max-w-full tabular-nums">
                                • {entry.project.SPK} ({entry.delayDays}{tr('h', 'd', '日')})
                              </span>
                              <span className="text-[10.5px] text-slate-600 truncate max-w-full leading-tight">
                                {entry.explanationText || entry.matchedReasonHint}
                              </span>
                            </button>
                          )}
                        </foreignObject>
                      </g>
                    );
                  })
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
