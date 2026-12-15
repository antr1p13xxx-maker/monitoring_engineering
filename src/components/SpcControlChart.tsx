import React, { useMemo, useState } from 'react';
import { PChartResult, SpcEvaluatedPoint, SpcStatisticsResult } from '../utils/spcAndEightD';
import { useI18n } from '../utils/i18n';

interface VariableSpcChartProps {
  mode: 'variable';
  stats: SpcStatisticsResult;
  unit: string;
  lsl?: number;
  usl?: number;
  nominal?: number;
  title?: string;
}

interface AttributePChartProps {
  mode: 'pchart';
  pChart: PChartResult;
  title?: string;
}

export type SpcControlChartProps = VariableSpcChartProps | AttributePChartProps;

export const SpcControlChart: React.FC<SpcControlChartProps> = (props) => {
  const { tx, tr } = useI18n();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (props.mode === 'pchart') {
    const { pChart, title } = props;
    if (pChart.points.length === 0) {
      return (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
          {tx('Belum ada data bulanan yang cukup untuk memetakan p-Chart proporsi error & keterlambatan.')}
        </div>
      );
    }

    const width = 820;
    const height = 250;
    const padL = 54;
    const padR = 24;
    const padT = 22;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxPct = Math.max(
      10,
      ...pChart.points.map((pt) => Math.max(pt.pValue, pt.ucl) * 100)
    );
    const yMax = Math.min(100, Math.ceil(maxPct * 1.15));
    const yScale = (pct: number) => padT + plotH - (Math.min(yMax, Math.max(0, pct)) / yMax) * plotH;
    const xScale = (i: number) =>
      pChart.points.length === 1
        ? padL + plotW / 2
        : padL + (i / (pChart.points.length - 1)) * plotW;

    const pLinePoints = pChart.points
      .map((pt, i) => `${xScale(i).toFixed(1)},${yScale(pt.pValue * 100).toFixed(1)}`)
      .join(' ');
    const uclPath = pChart.points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(pt.ucl * 100).toFixed(1)}`)
      .join(' ');
    const lclPath = pChart.points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(pt.lcl * 100).toFixed(1)}`)
      .join(' ');

    const activePt =
      hoveredIdx !== null && pChart.points[hoveredIdx]
        ? pChart.points[hoveredIdx]
        : pChart.points[pChart.points.length - 1];

    return (
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-slate-900">
              {title || tr('p-Chart — Proporsi SPK Terdampak Delay / Error / Revisi per Bulan', 'p-Chart — Monthly Delay / Error / Revision Rate', 'p管理図 — 月次遅延・エラー・修正発生率')}
            </h4>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              p-bar (CL) = {(pChart.pBar * 100).toFixed(1)}% · {tr('Batas UCL/LCL dinamis mengikuti jumlah SPK bulanan', 'Dynamic UCL/LCL limits based on monthly SPK volume', '月別SPK数に応じた動的UCL/LCL管理限界')}
            </p>
          </div>
          {activePt && (
            <div className="text-[11px] font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <span className="font-bold text-slate-900">{activePt.label}:</span>{' '}
              {(activePt.pValue * 100).toFixed(1)}% ({activePt.defects}/{activePt.sampleSize} SPK) · UCL {(activePt.ucl * 100).toFixed(1)}%
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[540px] h-auto select-none"
            role="img"
            aria-label="p-Chart Proporsi Defect Bulanan"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const val = Math.round(t * yMax);
              const y = yScale(val);
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth={1} />
                  <text x={padL - 8} y={y + 3} textAnchor="end" fontSize={10} fill="#64748b" fontFamily="monospace">
                    {val}%
                  </text>
                </g>
              );
            })}

            {/* CL line */}
            <line
              x1={padL}
              y1={yScale(pChart.pBar * 100)}
              x2={width - padR}
              y2={yScale(pChart.pBar * 100)}
              stroke="#0f766e"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
            {/* Dynamic UCL & LCL */}
            <path d={uclPath} fill="none" stroke="#dc2626" strokeWidth={1.4} strokeDasharray="5 3" />
            <path d={lclPath} fill="none" stroke="#dc2626" strokeWidth={1.2} strokeDasharray="5 3" />

            {/* Data series */}
            <polyline fill="none" stroke="#0f172a" strokeWidth={2} points={pLinePoints} />

            {pChart.points.map((pt, i) => {
              const cx = xScale(i);
              const cy = yScale(pt.pValue * 100);
              return (
                <g
                  key={pt.label}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onClick={() => setHoveredIdx(i)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={hoveredIdx === i ? 6 : 4.5}
                    fill={pt.isOutOfControl ? '#dc2626' : '#0f172a'}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                  <text
                    x={cx}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize={10}
                    fill="#475569"
                    fontFamily="monospace"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  }

  // Variable SPC Chart (I-MR or Xbar-R)
  const { stats, unit, lsl, usl, nominal, title } = props;

  const domainPrimary = useMemo(() => {
    const vals: number[] = [];
    stats.points.forEach((p) => vals.push(p.primaryValue));
    if (stats.uclPrimary !== null) vals.push(stats.uclPrimary);
    if (stats.lclPrimary !== null) vals.push(stats.lclPrimary);
    if (typeof lsl === 'number' && Number.isFinite(lsl)) vals.push(lsl);
    if (typeof usl === 'number' && Number.isFinite(usl)) vals.push(usl);
    if (typeof nominal === 'number' && Number.isFinite(nominal)) vals.push(nominal);
    if (vals.length === 0) return { min: 0, max: 10 };
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = rawMax - rawMin || 1;
    return {
      min: rawMin - span * 0.12,
      max: rawMax + span * 0.12
    };
  }, [stats, lsl, usl, nominal]);

  const domainSecondary = useMemo(() => {
    const vals: number[] = [0];
    stats.points.forEach((p) => {
      if (p.secondaryValue !== null) vals.push(p.secondaryValue);
    });
    if (stats.uclSecondary !== null) vals.push(stats.uclSecondary);
    const maxV = Math.max(...vals, 1);
    return { min: 0, max: maxV * 1.18 };
  }, [stats]);

  if (stats.points.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
        {tx('Belum ada titik sampel untuk ditampilkan pada Control Chart. Tambahkan pengukuran baru di panel di bawah.')}
      </div>
    );
  }

  const width = 840;
  const height1 = 230;
  const height2 = 145;
  const padL = 60;
  const padR = 76;
  const padT = 18;
  const padB1 = 26;
  const padB2 = 28;
  const plotW = width - padL - padR;
  const plotH1 = height1 - padT - padB1;
  const plotH2 = height2 - padT - padB2;

  const y1 = (val: number) => {
    const ratio = (val - domainPrimary.min) / (domainPrimary.max - domainPrimary.min || 1);
    return padT + plotH1 - ratio * plotH1;
  };
  const y2 = (val: number) => {
    const ratio = (val - domainSecondary.min) / (domainSecondary.max - domainSecondary.min || 1);
    return padT + plotH2 - ratio * plotH2;
  };
  const xPos = (i: number) =>
    stats.points.length === 1
      ? padL + plotW / 2
      : padL + (i / (stats.points.length - 1)) * plotW;

  const primaryPolyline = stats.points
    .map((p, i) => `${xPos(i).toFixed(1)},${y1(p.primaryValue).toFixed(1)}`)
    .join(' ');

  const secPts = stats.points.filter((p) => p.secondaryValue !== null);
  const secondaryPolyline = secPts
    .map((p) => `${xPos(p.index).toFixed(1)},${y2(p.secondaryValue as number).toFixed(1)}`)
    .join(' ');

  const hoveredPoint: SpcEvaluatedPoint =
    hoveredIdx !== null && stats.points[hoveredIdx]
      ? stats.points[hoveredIdx]
      : stats.points[stats.points.length - 1];

  const primaryLabel = stats.chartType === 'I-MR' ? 'Individual (X)' : 'Subgroup Mean (X-bar)';
  const secondaryLabel = stats.chartType === 'I-MR' ? 'Moving Range (MR)' : 'Subgroup Range (R)';

  const labelStep = Math.max(1, Math.ceil(stats.points.length / 14));

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      {/* Chart Header & Selected Point Readout */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-slate-900">
            {title || `Control Chart ${stats.chartType} (${primaryLabel} & ${secondaryLabel})`}
          </h4>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            <span>UCL: {stats.uclPrimary} {unit}</span>
            <span className="text-emerald-700 font-semibold">CL: {stats.clPrimary} {unit}</span>
            <span>LCL: {stats.lclPrimary} {unit}</span>
            {typeof usl === 'number' && <span className="text-indigo-700">USL: {usl} {unit}</span>}
            {typeof lsl === 'number' && <span className="text-indigo-700">LSL: {lsl} {unit}</span>}
          </div>
        </div>

        <div className="text-[11px] font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-700">
          <span className="font-bold text-slate-900">{hoveredPoint.label}</span>
          <span> · {tr('Nilai:', 'Value:', '値:')} </span>
          <span className={hoveredPoint.isAlert ? 'text-rose-700 font-bold' : 'text-slate-900 font-semibold'}>
            {hoveredPoint.primaryValue} {unit}
          </span>
          {hoveredPoint.secondaryValue !== null && (
            <span> · {stats.chartType === 'I-MR' ? 'MR' : 'R'}: {hoveredPoint.secondaryValue}</span>
          )}
          {hoveredPoint.isAlert && (
            <span className="text-rose-700 font-semibold">
              {' '}· {[...hoveredPoint.outOfControlReasons, ...hoveredPoint.outOfSpecReasons].join(', ')}
            </span>
          )}
        </div>
      </div>

      {/* Primary Chart (X / X-bar) */}
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height1}`}
          className="w-full min-w-[560px] h-auto select-none"
          role="img"
          aria-label={primaryLabel}
        >
          {/* Horizontal grid */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = domainPrimary.min + t * (domainPrimary.max - domainPrimary.min);
            const y = y1(val);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth={1} />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize={9.5} fill="#64748b" fontFamily="monospace">
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* USL / LSL */}
          {typeof usl === 'number' && Number.isFinite(usl) && (
            <g>
              <line x1={padL} y1={y1(usl)} x2={width - padR} y2={y1(usl)} stroke="#4f46e5" strokeWidth={1.2} strokeDasharray="2 3" />
              <text x={width - padR + 5} y={y1(usl) + 3} fontSize={9.5} fill="#4f46e5" fontFamily="monospace" fontWeight="bold">
                USL {usl}
              </text>
            </g>
          )}
          {typeof lsl === 'number' && Number.isFinite(lsl) && (
            <g>
              <line x1={padL} y1={y1(lsl)} x2={width - padR} y2={y1(lsl)} stroke="#4f46e5" strokeWidth={1.2} strokeDasharray="2 3" />
              <text x={width - padR + 5} y={y1(lsl) + 3} fontSize={9.5} fill="#4f46e5" fontFamily="monospace" fontWeight="bold">
                LSL {lsl}
              </text>
            </g>
          )}

          {/* UCL / CL / LCL */}
          {stats.uclPrimary !== null && (
            <g>
              <line x1={padL} y1={y1(stats.uclPrimary)} x2={width - padR} y2={y1(stats.uclPrimary)} stroke="#dc2626" strokeWidth={1.3} strokeDasharray="5 3" />
              <text x={width - padR + 5} y={y1(stats.uclPrimary) + 3} fontSize={9.5} fill="#dc2626" fontFamily="monospace">
                UCL {stats.uclPrimary}
              </text>
            </g>
          )}
          {stats.clPrimary !== null && (
            <g>
              <line x1={padL} y1={y1(stats.clPrimary)} x2={width - padR} y2={y1(stats.clPrimary)} stroke="#059669" strokeWidth={1.5} />
              <text x={width - padR + 5} y={y1(stats.clPrimary) + 3} fontSize={9.5} fill="#059669" fontFamily="monospace" fontWeight="bold">
                CL {stats.clPrimary}
              </text>
            </g>
          )}
          {stats.lclPrimary !== null && (
            <g>
              <line x1={padL} y1={y1(stats.lclPrimary)} x2={width - padR} y2={y1(stats.lclPrimary)} stroke="#dc2626" strokeWidth={1.3} strokeDasharray="5 3" />
              <text x={width - padR + 5} y={y1(stats.lclPrimary) + 3} fontSize={9.5} fill="#dc2626" fontFamily="monospace">
                LCL {stats.lclPrimary}
              </text>
            </g>
          )}

          {/* Line & Points */}
          <polyline fill="none" stroke="#0f172a" strokeWidth={1.8} points={primaryPolyline} />
          {stats.points.map((p, i) => {
            const cx = xPos(i);
            const cy = y1(p.primaryValue);
            const isSel = hoveredIdx === i;
            return (
              <g
                key={p.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onClick={() => setHoveredIdx(i)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 6 : p.isAlert ? 5 : 3.8}
                  fill={p.isAlert ? '#dc2626' : '#0f172a'}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                {i % labelStep === 0 && (
                  <text
                    x={cx}
                    y={height1 - 6}
                    textAnchor="middle"
                    fontSize={9.5}
                    fill="#64748b"
                    fontFamily="monospace"
                  >
                    {p.label.length > 10 ? p.label.slice(-8) : p.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Secondary Chart (MR / R) */}
      <div className="pt-2 border-t border-slate-100 overflow-x-auto">
        <div className="text-[11px] font-semibold text-slate-600 mb-1">
          {secondaryLabel} · CL = {stats.clSecondary} · UCL = {stats.uclSecondary}
        </div>
        <svg
          viewBox={`0 0 ${width} ${height2}`}
          className="w-full min-w-[560px] h-auto select-none"
          role="img"
          aria-label={secondaryLabel}
        >
          {[0, 0.5, 1].map((t) => {
            const val = domainSecondary.min + t * (domainSecondary.max - domainSecondary.min);
            const y = y2(val);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#f1f5f9" strokeWidth={1} />
                <text x={padL - 8} y={y + 3} textAnchor="end" fontSize={9.5} fill="#64748b" fontFamily="monospace">
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {stats.uclSecondary !== null && (
            <g>
              <line x1={padL} y1={y2(stats.uclSecondary)} x2={width - padR} y2={y2(stats.uclSecondary)} stroke="#dc2626" strokeWidth={1.2} strokeDasharray="5 3" />
              <text x={width - padR + 5} y={y2(stats.uclSecondary) + 3} fontSize={9.5} fill="#dc2626" fontFamily="monospace">
                UCL {stats.uclSecondary}
              </text>
            </g>
          )}
          {stats.clSecondary !== null && (
            <g>
              <line x1={padL} y1={y2(stats.clSecondary)} x2={width - padR} y2={y2(stats.clSecondary)} stroke="#059669" strokeWidth={1.3} />
              <text x={width - padR + 5} y={y2(stats.clSecondary) + 3} fontSize={9.5} fill="#059669" fontFamily="monospace">
                CL {stats.clSecondary}
              </text>
            </g>
          )}

          {secondaryPolyline && (
            <polyline fill="none" stroke="#475569" strokeWidth={1.6} points={secondaryPolyline} />
          )}

          {secPts.map((p) => {
            const val = p.secondaryValue as number;
            const cx = xPos(p.index);
            const cy = y2(val);
            const overUcl = stats.uclSecondary !== null && val > stats.uclSecondary + 1e-9;
            return (
              <circle
                key={`${p.id}_sec`}
                cx={cx}
                cy={cy}
                r={hoveredIdx === p.index ? 5.5 : overUcl ? 4.5 : 3.2}
                fill={overUcl ? '#dc2626' : '#475569'}
                stroke="#ffffff"
                strokeWidth={1.2}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(p.index)}
                onClick={() => setHoveredIdx(p.index)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};
