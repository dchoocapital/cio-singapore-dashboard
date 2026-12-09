import { useEffect, useMemo, useRef } from 'react';
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { Info } from 'lucide-react';
import type { FxTenor } from '../../../data/fxCurveDec2026';
import type { HedgedYieldRow } from '../model';

interface HedgedYieldChartProps {
  rows: HedgedYieldRow[];
  sg10yBenchmarkPct: number;
  activeTenor: FxTenor;
}

function fmtFxBreakEven(ccy: string, breakEvenDeprecPct: number): string {
  const safe = Math.abs(breakEvenDeprecPct) < 0.005 ? 0 : breakEvenDeprecPct;
  if (safe >= 0) {
    return `${ccy} drop >${safe.toFixed(2)}% p.a. (hedge pays off)`;
  }
  return `Positive carry (+${Math.abs(safe).toFixed(2)}%); beats unhedged unless ${ccy} rallies >${Math.abs(safe).toFixed(2)}%`;
}

function fmtFxBreakEvenTooltip(breakEvenDeprecPct: number): string {
  const safe = Math.abs(breakEvenDeprecPct) < 0.005 ? 0 : breakEvenDeprecPct;
  if (safe >= 0) {
    return `FX B/E: -${safe.toFixed(2)}% p.a.`;
  }
  return `FX Carry: +${Math.abs(safe).toFixed(2)}% p.a.`;
}

export function HedgedYieldChart({
  rows,
  sg10yBenchmarkPct,
  activeTenor,
}: HedgedYieldChartProps) {
  // Ref keeps the react-chartjs-2 mount-time plugin permanently live when SG 10Y SGS changes
  const benchmarkRef = useRef(sg10yBenchmarkPct);
  useEffect(() => {
    benchmarkRef.current = sg10yBenchmarkPct;
  }, [sg10yBenchmarkPct]);

  const sgBenchmarkLinePlugin = useMemo<Plugin<'bar'>>(
    () => ({
      id: 'sgBenchmarkLine',
      afterDatasetsDraw(chart) {
        const {
          ctx,
          chartArea,
          scales: { x },
        } = chart;
        if (!chartArea || !x) return;

        const bench = benchmarkRef.current;
        const xPos = x.getPixelForValue(bench);
        if (xPos < chartArea.left || xPos > chartArea.right) return;

        ctx.save();
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(xPos, chartArea.top);
        ctx.lineTo(xPos, chartArea.bottom);
        ctx.stroke();

        const label = `SG 10Y ${bench.toFixed(2)}%`;
        ctx.font = '600 10px Inter, sans-serif';
        const textWidth = ctx.measureText(label).width;
        const alignRight = xPos + 4 + textWidth > chartArea.right - 2;
        const textX = alignRight ? xPos - 4 : xPos + 4;
        const textY = chartArea.top + 11;

        ctx.textAlign = alignRight ? 'right' : 'left';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeText(label, textX, textY);
        ctx.fillStyle = '#dc2626';
        ctx.fillText(label, textX, textY);
        ctx.restore();
      },
    }),
    []
  );

  const { xMin, xMax } = useMemo(() => {
    const allVals = [
      ...rows.flatMap((r) => [r.localYieldPct, r.hedgedYieldPct]),
      sg10yBenchmarkPct,
      0,
    ].filter(Number.isFinite);
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    return {
      xMin: minVal < 0 ? Math.floor(minVal - 1) : 0,
      xMax: Math.max(11.5, Math.ceil(maxVal + 1)),
    };
  }, [rows, sg10yBenchmarkPct]);

  const data = useMemo<ChartData<'bar'>>(
    () => ({
      labels: rows.map((r) => r.label),
      datasets: [
        {
          label: 'Local Unhedged Yield (%)',
          data: rows.map((r) => Number(r.localYieldPct.toFixed(2))),
          backgroundColor: '#cbd5e1',
          borderRadius: 4,
        },
        {
          label: `SGD-Hedged Yield (${activeTenor} CIP, %)`,
          data: rows.map((r) => Number(r.hedgedYieldPct.toFixed(2))),
          backgroundColor: rows.map((r) => {
            if (r.assetId === 'fi-sg') return '#0f172a';
            if (!r.beatsSg10y) return '#e11d48';
            if (r.assetId === 'fi-us') return '#2563eb';
            if (r.assetId === 'cr-ig') return '#10b981';
            if (r.assetId === 'cr-hy') return '#059669';
            return '#047857';
          }),
          borderRadius: 4,
        },
      ],
    }),
    [rows, activeTenor]
  );

  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: {
            font: { family: 'Inter, sans-serif', size: 11 },
            usePointStyle: true,
          },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const row = rows[ctx.dataIndex];
              const base = `${ctx.dataset.label}: ${Number(ctx.parsed.x).toFixed(2)}%`;
              if (!row || ctx.datasetIndex === 0 || row.ccy === 'SGD') return base;
              const sign = row.pickupVsSg10yBps >= 0 ? '+' : '';
              return `${base} (${sign}${row.pickupVsSg10yBps} bps vs SG | ${fmtFxBreakEvenTooltip(
                row.fxBreakEvenDeprecPct
              )})`;
            },
          },
        },
      },
      scales: {
        x: {
          min: xMin,
          max: xMax,
          ticks: {
            callback: (v) => `${v}%`,
            font: { family: 'Inter, sans-serif', size: 11 },
          },
          grid: {
            color: (ctx) => (ctx.tick?.value === 0 ? '#64748b' : '#f1f5f9'),
            lineWidth: (ctx) => (ctx.tick?.value === 0 ? 1.5 : 1),
          },
        },
        y: {
          ticks: { font: { family: 'Inter, sans-serif', size: 11 } },
          grid: { display: false },
        },
      },
    }),
    [rows, xMin, xMax]
  );

  const foreignRows = useMemo(
    () => rows.filter((r) => r.ccy !== 'SGD'),
    [rows]
  );
  const topCarryRow = useMemo(() => {
    if (foreignRows.length === 0) return undefined;
    return foreignRows.reduce((best, cur) =>
      cur.hedgedYieldPct > best.hedgedYieldPct ? cur : best
    );
  }, [foreignRows]);
  const deepestDragRow = useMemo(() => {
    if (foreignRows.length === 0) return undefined;
    return foreignRows.reduce((worst, cur) =>
      cur.pickupVsSg10yBps < worst.pickupVsSg10yBps ? cur : worst
    );
  }, [foreignRows]);
  const igRow = rows.find((r) => r.assetId === 'cr-ig');
  const positivePickupCount = foreignRows.filter((r) => r.beatsSg10y).length;

  return (
    <div className="flex flex-col justify-between h-full space-y-3">
      <div>
        <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
          Sub-Section 4D • Local Yield vs. Exact Multiplicative CIP ({activeTenor}) SGD-Hedged Yield (Benchmark: SG 10Y SGS {sg10yBenchmarkPct.toFixed(2)}%)
        </h3>
        <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
          {positivePickupCount} of {foreignRows.length} foreign sleeves beat SG 10Y SGS ({sg10yBenchmarkPct.toFixed(2)}%) after {activeTenor} CIP hedging
          {topCarryRow && (
            <>
              {' '}— top hedged carry is{' '}
              <strong className={topCarryRow.beatsSg10y ? 'text-emerald-700' : 'text-rose-700'}>
                {topCarryRow.label} ({topCarryRow.hedgedYieldPct.toFixed(2)}%)
              </strong>
            </>
          )}
          {deepestDragRow && (
            <>
              , while weakest pickup is{' '}
              <strong className={deepestDragRow.beatsSg10y ? 'text-emerald-700' : 'text-rose-700'}>
                {deepestDragRow.label} ({deepestDragRow.hedgedYieldPct.toFixed(2)}%,{' '}
                {deepestDragRow.pickupVsSg10yBps >= 0 ? '+' : ''}
                {deepestDragRow.pickupVsSg10yBps} bps)
              </strong>
              .
            </>
          )}
        </p>
      </div>

      <div className="relative h-72">
        <Bar data={data} options={options} plugins={[sgBenchmarkLinePlugin]} />
      </div>

      {/* Dynamic FX Break-Even & Pickup Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 tabular-nums text-[11px]">
        {topCarryRow && (
          <div
            className={`px-3 py-2 rounded-lg border ${
              topCarryRow.beatsSg10y
                ? 'bg-emerald-50/70 border-emerald-200/80'
                : 'bg-rose-50/70 border-rose-200/80'
            }`}
          >
            <div
              className={`font-semibold ${
                topCarryRow.beatsSg10y ? 'text-emerald-800' : 'text-rose-800'
              }`}
            >
              Top Hedged Carry • {topCarryRow.label}
            </div>
            <div
              className={`font-bold text-xs mt-0.5 ${
                topCarryRow.beatsSg10y ? 'text-emerald-950' : 'text-rose-950'
              }`}
            >
              {topCarryRow.hedgedYieldPct.toFixed(2)}% SGD (
              {topCarryRow.pickupVsSg10yBps >= 0 ? '+' : ''}
              {topCarryRow.pickupVsSg10yBps} bps)
            </div>
            <div
              className={`text-[10px] ${
                topCarryRow.beatsSg10y ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {fmtFxBreakEven(topCarryRow.ccy, topCarryRow.fxBreakEvenDeprecPct)}
            </div>
          </div>
        )}
        {igRow && (
          <div
            className={`px-3 py-2 rounded-lg border ${
              igRow.beatsSg10y
                ? 'bg-blue-50/70 border-blue-200/80'
                : 'bg-rose-50/70 border-rose-200/80'
            }`}
          >
            <div
              className={`font-semibold ${
                igRow.beatsSg10y ? 'text-blue-800' : 'text-rose-800'
              }`}
            >
              {igRow.beatsSg10y ? 'Quality Pickup' : 'Negative Pickup'} • US IG Credit
            </div>
            <div
              className={`font-bold text-xs mt-0.5 ${
                igRow.beatsSg10y ? 'text-blue-950' : 'text-rose-950'
              }`}
            >
              {igRow.hedgedYieldPct.toFixed(2)}% SGD (
              {igRow.pickupVsSg10yBps >= 0 ? '+' : ''}
              {igRow.pickupVsSg10yBps} bps)
            </div>
            <div
              className={`text-[10px] ${
                igRow.beatsSg10y ? 'text-blue-700' : 'text-rose-700'
              }`}
            >
              {fmtFxBreakEven(igRow.ccy, igRow.fxBreakEvenDeprecPct)}
            </div>
          </div>
        )}
        {deepestDragRow && (
          <div
            className={`px-3 py-2 rounded-lg border ${
              deepestDragRow.beatsSg10y
                ? 'bg-slate-50 border-slate-200'
                : 'bg-rose-50/70 border-rose-200/80'
            }`}
          >
            <div
              className={`font-semibold ${
                deepestDragRow.beatsSg10y ? 'text-slate-700' : 'text-rose-800'
              }`}
            >
              Weakest Pickup • {deepestDragRow.label}
            </div>
            <div
              className={`font-bold text-xs mt-0.5 ${
                deepestDragRow.beatsSg10y ? 'text-slate-900' : 'text-rose-950'
              }`}
            >
              {deepestDragRow.hedgedYieldPct.toFixed(2)}% SGD (
              {deepestDragRow.pickupVsSg10yBps >= 0 ? '+' : ''}
              {deepestDragRow.pickupVsSg10yBps} bps)
            </div>
            <div
              className={`text-[10px] ${
                deepestDragRow.beatsSg10y ? 'text-slate-600' : 'text-rose-700'
              }`}
            >
              {fmtFxBreakEven(deepestDragRow.ccy, deepestDragRow.fxBreakEvenDeprecPct)}
            </div>
          </div>
        )}
      </div>

      {/* Institutional Tenor & Roll-Risk Disclosure */}
      <div
        data-testid="p4-roll-risk-disclosure"
        className="flex items-start gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[10.5px] text-slate-600 leading-snug"
      >
        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
        <span>
          <strong className="text-slate-700">Tenor &amp; Roll-Risk Disclosure:</strong>{' '}
          Hedging 10Y UST/ACGB or multi-year credit with rolling {activeTenor} FX forwards locks hedge carry only over the selected {activeTenor} horizon; full-maturity SGD returns remain exposed to future SOFR/RBA–SORA short-rate path and cross-currency basis roll risk versus term-matched SG 10Y SGS (true 10Y lock requires 10Y cross-currency swaps).
        </span>
      </div>
    </div>
  );
}
