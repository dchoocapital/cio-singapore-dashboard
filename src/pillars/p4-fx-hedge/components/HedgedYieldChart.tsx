import { useMemo } from 'react';
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { FxTenor } from '../../../data/fxCurveDec2026';
import type { HedgedYieldRow } from '../model';

interface HedgedYieldChartProps {
  rows: HedgedYieldRow[];
  sg10yBenchmarkPct: number;
  activeTenor: FxTenor;
}

export function HedgedYieldChart({
  rows,
  sg10yBenchmarkPct,
  activeTenor,
}: HedgedYieldChartProps) {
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

        const xPos = x.getPixelForValue(sg10yBenchmarkPct);
        ctx.save();
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(xPos, chartArea.top);
        ctx.lineTo(xPos, chartArea.bottom);
        ctx.stroke();

        ctx.fillStyle = '#dc2626';
        ctx.font = '600 10px Inter, sans-serif';
        ctx.fillText(
          `SG 10Y ${sg10yBenchmarkPct.toFixed(2)}%`,
          xPos + 4,
          chartArea.top + 11
        );
        ctx.restore();
      },
    }),
    [sg10yBenchmarkPct]
  );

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
              return `${base} (${sign}${row.pickupVsSg10yBps} bps vs SG | FX B/E: -${row.fxBreakEvenDeprecPct.toFixed(2)}% p.a.)`;
            },
          },
        },
      },
      scales: {
        x: {
          min: 0,
          max: 11.5,
          ticks: {
            callback: (v) => `${v}%`,
            font: { family: 'Inter, sans-serif', size: 11 },
          },
          grid: { color: '#f1f5f9' },
        },
        y: {
          ticks: { font: { family: 'Inter, sans-serif', size: 11 } },
          grid: { display: false },
        },
      },
    }),
    [rows]
  );

  const auRow = rows.find((r) => r.assetId === 'fi-au');
  const igRow = rows.find((r) => r.assetId === 'cr-ig');
  const sdlRow = rows.find((r) => r.assetId === 'pc-sdl');

  return (
    <div className="flex flex-col justify-between h-full space-y-3">
      <div>
        <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
          Sub-Section 4D • Local Yield vs. Exact Multiplicative CIP ({activeTenor}) SGD-Hedged Yield (Benchmark: SG 10Y SGS {sg10yBenchmarkPct.toFixed(2)}%)
        </h3>
        <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
          AU 10Y ({auRow ? auRow.localYieldPct.toFixed(2) : '4.86'}% local) drops to{' '}
          <strong className={auRow && !auRow.beatsSg10y ? 'text-rose-700' : 'text-emerald-700'}>
            {auRow ? auRow.hedgedYieldPct.toFixed(2) : '1.54'}%
          </strong>{' '}
          after {activeTenor} AUD/SGD CIP hedging — while Senior Direct Lending &amp; US IG retain positive pickup over SG 10Y SGS.
        </p>
      </div>

      <div className="relative h-72">
        <Bar data={data} options={options} plugins={[sgBenchmarkLinePlugin]} />
      </div>

      {/* Compact FX Break-Even & Pickup Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 tabular-nums text-[11px]">
        {sdlRow && (
          <div className="px-3 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
            <div className="text-emerald-800 font-semibold">Top Hedged Carry • Sr. DL</div>
            <div className="font-bold text-emerald-950 text-xs mt-0.5">
              {sdlRow.hedgedYieldPct.toFixed(2)}% SGD ({sdlRow.pickupVsSg10yBps >= 0 ? '+' : ''}
              {sdlRow.pickupVsSg10yBps} bps)
            </div>
            <div className="text-[10px] text-emerald-700">
              FX B/E: USD drop &gt;{sdlRow.fxBreakEvenDeprecPct.toFixed(2)}% p.a.
            </div>
          </div>
        )}
        {igRow && (
          <div className="px-3 py-2 rounded-lg bg-blue-50/70 border border-blue-200/80">
            <div className="text-blue-800 font-semibold">Quality Pickup • US IG Credit</div>
            <div className="font-bold text-blue-950 text-xs mt-0.5">
              {igRow.hedgedYieldPct.toFixed(2)}% SGD ({igRow.pickupVsSg10yBps >= 0 ? '+' : ''}
              {igRow.pickupVsSg10yBps} bps)
            </div>
            <div className="text-[10px] text-blue-700">
              FX B/E: USD drop &gt;{igRow.fxBreakEvenDeprecPct.toFixed(2)}% p.a.
            </div>
          </div>
        )}
        {auRow && (
          <div className="px-3 py-2 rounded-lg bg-rose-50/70 border border-rose-200/80">
            <div className="text-rose-800 font-semibold">Deepest Drag • AU 10Y ACGB</div>
            <div className="font-bold text-rose-950 text-xs mt-0.5">
              {auRow.hedgedYieldPct.toFixed(2)}% SGD ({auRow.pickupVsSg10yBps >= 0 ? '+' : ''}
              {auRow.pickupVsSg10yBps} bps)
            </div>
            <div className="text-[10px] text-rose-700">
              FX B/E: AUD drop &gt;{auRow.fxBreakEvenDeprecPct.toFixed(2)}% p.a.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
