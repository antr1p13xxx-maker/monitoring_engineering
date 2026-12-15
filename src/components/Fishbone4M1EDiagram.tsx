import React from 'react';
import {
  ClipboardList,
  Cpu,
  Leaf,
  Package,
  Users
} from 'lucide-react';
import { Analysis4M1ECase, FourM1ECategory } from '../types/engineering';
import { FOUR_M_ONE_E_MAP } from '../utils/analysis4m1e';
import { useI18n } from '../utils/i18n';

interface Fishbone4M1EDiagramProps {
  cases: Analysis4M1ECase[];
  selectedBranch: FourM1ECategory | 'ALL';
  onSelectBranch: (branch: FourM1ECategory | 'ALL') => void;
  onEditCase?: (item: Analysis4M1ECase) => void;
  problemHeadLabel?: string;
}

interface BranchGeometry4M1E {
  key: FourM1ECategory;
  shortTitle: string;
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

const CAPSULE_W = 210;
const CAPSULE_H = 48;
const SPINE_Y = 270;

const GEOMETRIES_4M1E: BranchGeometry4M1E[] = [
  // Top 3: Man, Machine, Material
  {
    key: 'Man',
    shortTitle: 'Man (SDM / PIC)',
    subLabel: 'Tenaga Kerja & K3',
    position: 'top',
    capsuleX: 110,
    capsuleY: 18,
    ribStartX: 288,
    ribStartY: 66,
    ribEndX: 382,
    ribEndY: SPINE_Y,
    rowYs: [110, 162, 214]
  },
  {
    key: 'Machine',
    shortTitle: 'Machine (Mesin / Alat)',
    subLabel: 'Mesin, Peralatan & CAD',
    position: 'top',
    capsuleX: 400,
    capsuleY: 18,
    ribStartX: 578,
    ribStartY: 66,
    ribEndX: 672,
    ribEndY: SPINE_Y,
    rowYs: [110, 162, 214]
  },
  {
    key: 'Material',
    shortTitle: 'Material (Bahan / Part)',
    subLabel: 'Bahan Baku & Data',
    position: 'top',
    capsuleX: 690,
    capsuleY: 18,
    ribStartX: 868,
    ribStartY: 66,
    ribEndX: 962,
    ribEndY: SPINE_Y,
    rowYs: [110, 162, 214]
  },
  // Bottom 2: Method, Environment
  {
    key: 'Method',
    shortTitle: 'Method (Metode / SOP)',
    subLabel: 'Prosedur & Proses Kerja',
    position: 'bottom',
    capsuleX: 215,
    capsuleY: 474,
    ribStartX: 393,
    ribStartY: 474,
    ribEndX: 487,
    ribEndY: SPINE_Y,
    rowYs: [326, 378, 430]
  },
  {
    key: 'Environment',
    shortTitle: 'Environment (Lingkungan)',
    subLabel: 'Area Kerja, 5R & K3',
    position: 'bottom',
    capsuleX: 555,
    capsuleY: 474,
    ribStartX: 733,
    ribStartY: 474,
    ribEndX: 827,
    ribEndY: SPINE_Y,
    rowYs: [326, 378, 430]
  }
];

function render4M1EIcon(key: FourM1ECategory) {
  const cls = 'w-4 h-4 text-white shrink-0';
  switch (key) {
    case 'Man':
      return <Users className={cls} />;
    case 'Machine':
      return <Cpu className={cls} />;
    case 'Material':
      return <Package className={cls} />;
    case 'Method':
      return <ClipboardList className={cls} />;
    case 'Environment':
      return <Leaf className={cls} />;
  }
}

function getBoneX(geom: BranchGeometry4M1E, y: number): number {
  const t = (y - geom.ribStartY) / (geom.ribEndY - geom.ribStartY);
  return geom.ribStartX + t * (geom.ribEndX - geom.ribStartX);
}

export const Fishbone4M1EDiagram: React.FC<Fishbone4M1EDiagramProps> = ({
  cases,
  selectedBranch,
  onSelectBranch,
  onEditCase,
  problemHeadLabel
}) => {
  const { tr } = useI18n();
  const hasFilter = selectedBranch !== 'ALL';
  const defaultHeadTitle = tr(
    'Masalah Proses Kerja, Produksi & K3',
    'Work Process, Production & HSE Issues',
    '作業工程・製造・安全衛生の課題'
  );
  const headTitle =
    problemHeadLabel?.trim() && problemHeadLabel.trim() !== 'Masalah Proses Kerja, Produksi & K3'
      ? problemHeadLabel.trim()
      : defaultHeadTitle;

  const branchLabels: Record<FourM1ECategory, { title: string; sub: string }> = {
    Man: {
      title: tr('Man (SDM / PIC)', 'Man (Staff / Skill)', 'Man（人員・スキル）'),
      sub: tr('Tenaga Kerja & K3', 'Workforce & Safety', '作業者・安全意識')
    },
    Machine: {
      title: tr('Machine (Mesin / Alat)', 'Machine (Equipment / CAD)', 'Machine（設備・CAD）'),
      sub: tr('Mesin, Peralatan & CAD', 'Machines, Tools & CAD', '機械・治具・ソフト')
    },
    Material: {
      title: tr('Material (Bahan / Part)', 'Material (Parts / Data)', 'Material（材料・部品）'),
      sub: tr('Bahan Baku & Data', 'Raw Material & Data', '素材・入力データ')
    },
    Method: {
      title: tr('Method (Metode / SOP)', 'Method (SOP / Flow)', 'Method（工法・手順）'),
      sub: tr('Prosedur & Proses Kerja', 'Procedures & Workflow', '標準手順・作業フロー')
    },
    Environment: {
      title: tr('Environment (Lingkungan)', 'Environment (5S / HSE)', 'Environment（作業環境）'),
      sub: tr('Area Kerja, 5R & K3', 'Workspace, 5S & HSE', '職場環境・5S・安全')
    }
  };

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="min-w-[980px] w-full">
        <svg
          viewBox="0 0 1240 540"
          className="w-full h-auto select-none"
          role="img"
          aria-label={tr(
            'Diagram Fishbone 4M + 1E Analisa Proses Kerja, Produksi dan K3',
            '4M + 1E Fishbone Diagram for Work Process, Production and HSE Analysis',
            '4M + 1E 特性要因図（作業工程・製造・安全衛生分析）'
          )}
        >
          {/* Tail Fin */}
          <path
            d="M 18 206 Q 60 242 118 264 L 118 276 Q 60 298 18 334 Q 48 270 18 206 Z"
            fill="#0F172A"
          />

          {/* Horizontal Spine */}
          <line
            x1="112"
            y1={SPINE_Y}
            x2="964"
            y2={SPINE_Y}
            stroke="#0F172A"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <polygon points="958,261 978,270 958,279" fill="#0F172A" />

          {/* Fish Head (Masalah Utama 4M + 1E) */}
          <path
            d="M 978 188 C 1065 188 1190 214 1222 270 C 1190 326 1065 352 978 352 Q 994 270 978 188 Z"
            fill="#0F172A"
          />
          <foreignObject x="994" y="200" width="212" height="140">
            <div className="w-full h-full flex flex-col items-center justify-center text-center px-3 text-white">
              <span className="text-[10px] font-semibold text-amber-300 tracking-wide">
                {tr('Analisa 4M + 1E', '4M + 1E Analysis', '4M + 1E 要因分析')}
              </span>
              <span className="text-[14px] font-extrabold leading-tight mt-0.5 line-clamp-2">
                {headTitle}
              </span>
              <span className="mt-2 text-xs font-bold tabular-nums text-slate-200 border-t border-white/25 pt-1 px-2">
                {cases.length} {tr('Kasus Tercatat', 'Recorded Cases', '件の記録済み案件')}
              </span>
            </div>
          </foreignObject>

          {/* 5 Branches (Man, Machine, Material, Method, Environment) */}
          {GEOMETRIES_4M1E.map((geom) => {
            const meta = FOUR_M_ONE_E_MAP[geom.key];
            const relatedCases = cases.filter(
              (c) =>
                c.primaryFactor === geom.key ||
                (c.secondaryFactors || []).includes(geom.key) ||
                (c.causesByBranch?.[geom.key]?.length || 0) > 0
            );
            const primaryCount = cases.filter((c) => c.primaryFactor === geom.key).length;
            const isSelected = selectedBranch === geom.key;
            const isDimmed = hasFilter && !isSelected;

            // Collect up to 3 sub-cause rows with case reference
            const subRows: Array<{ label: string; sub: string; item: Analysis4M1ECase }> = [];
            relatedCases.forEach((item) => {
              const points = item.causesByBranch?.[geom.key] || [];
              if (points.length > 0) {
                subRows.push({
                  label: `${item.code}: ${points[0]}`,
                  sub: item.title,
                  item
                });
              } else {
                subRows.push({
                  label: `${item.code}: ${item.title}`,
                  sub: item.domain,
                  item
                });
              }
            });

            return (
              <g
                key={geom.key}
                opacity={isDimmed ? 0.35 : relatedCases.length === 0 && !isSelected ? 0.72 : 1}
                className="transition-opacity duration-150"
              >
                <line
                  x1={geom.ribStartX}
                  y1={geom.ribStartY}
                  x2={geom.ribEndX}
                  y2={geom.ribEndY}
                  stroke={meta.barColor}
                  strokeWidth={isSelected ? 5 : 3.5}
                  strokeLinecap="round"
                />
                <circle
                  cx={geom.ribEndX}
                  cy={geom.ribEndY}
                  r={isSelected ? 6 : 4.5}
                  fill={meta.barColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />

                {/* Clickable Capsule Header */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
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
                          {render4M1EIcon(geom.key)}
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div className="text-[12px] font-extrabold truncate">
                            {branchLabels[geom.key].title}
                          </div>
                          <div className="text-[10px] text-white/85 truncate">
                            {branchLabels[geom.key].sub}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[13px] font-extrabold leading-none">
                          {relatedCases.length}
                        </div>
                        <div className="text-[9px] text-white/85 leading-tight">
                          {primaryCount > 0
                            ? `${primaryCount} ${tr('utama', 'primary', '主因')}`
                            : tr('kasus', 'cases', '件')}
                        </div>
                      </div>
                    </div>
                  </foreignObject>
                </g>

                {/* Sub-causes along the rib */}
                {subRows.length === 0 ? (
                  (() => {
                    const rowY = geom.rowYs[1];
                    const boneX = getBoneX(geom, rowY);
                    const tickLeftX = boneX - 18;
                    const boxW = 190;
                    const boxX = Math.max(8, tickLeftX - boxW - 4);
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
                              {tr('Belum ada temuan', 'No findings yet', '検知事項なし')}
                            </span>
                          </div>
                        </foreignObject>
                      </g>
                    );
                  })()
                ) : (
                  geom.rowYs.map((rowY, idx) => {
                    const row = subRows[idx];
                    const isOverflow = idx === 2 && subRows.length > 3;
                    if (!row && !isOverflow) return null;

                    const boneX = getBoneX(geom, rowY);
                    const tickLeftX = boneX - 18;
                    const boxW = 212;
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
                          {isOverflow ? (
                            <button
                              type="button"
                              onClick={() => onSelectBranch(isSelected ? 'ALL' : geom.key)}
                              className="w-full h-full flex items-center justify-end text-right pr-1 text-[11px] font-bold text-slate-700 hover:text-slate-950"
                            >
                              <span className="truncate">
                                + {subRows.length - 2} {tr('temuan lainnya →', 'more findings →', '件の他の要因 →')}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onEditCase ? onEditCase(row.item) : onSelectBranch(geom.key)
                              }
                              title={`${row.label} — ${row.sub}`}
                              className="w-full h-full flex flex-col justify-center items-end text-right pr-1 group cursor-pointer"
                            >
                              <span className="text-[11px] font-bold text-slate-900 group-hover:underline truncate max-w-full">
                                • {row.label}
                              </span>
                              <span className="text-[10.5px] text-slate-600 truncate max-w-full leading-tight">
                                {row.sub}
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
