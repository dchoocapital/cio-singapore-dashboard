import { useMemo } from 'react';
import type { ChartData, ChartOptions, Plugin } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { BASELINE_ANCHORS } from '../../../data/baselineDec2026';
import type { HedgedYieldRow } from '../model';

interface HedgedYieldChartProps {
  rows: HedgedYieldRow[];
}

const sgBenchmarkLinePlugin: Plugin<'bar'> = {
  id: 'sgBenchmarkLine',
  afterDatasetsDraw(chart) {
    const {
      ctx,
      chartArea,
      scales: { x },
    } = chart;
    if (!chartArea || !x) return;

    const xPos = x.getPixelForValue(BASELINE_ANCHORS.sg10y);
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
    ctx.fillText(`SG 10Y ${BASELINE_ANCHORS.sg10y.toFixed(2)}%`, xPos + 4, chartArea.top + 11);
    ctx.restore();
  },
};

export function HedgedYieldChart({ rows }: HedgedYieldChartProps) {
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
          label: 'SGD-Hedged Yield (%)',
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
    [rows]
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
            label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.x).toFixed(2)}%`,
          },
        },
      },
      scales: {
        x: {
          min: 0,
          max: 10.5,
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
    []
  );

  const auRow = rows.find((r) => r.assetId === 'fi-au');

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="mb-3">
        <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
          Sub-Section 4C • Local Yield vs. Exact CIP SGD-Hedged Yield (Benchmark: SG 10Y SGS 2.23%)
        </h3>
        <p className="text-[11px] text-slate-500 tabular-nums">
          AU 10Y ({auRow ? auRow.localYieldPct.toFixed(2) : '4.86'}% local) drops to{' '}
          <strong className={auRow && !auRow.beatsSg10y ? 'text-rose-700' : 'text-emerald-700'}>
            {auRow ? auRow.hedgedYieldPct.toFixed(2) : '1.60'}%
          </strong>{' '}
          after AUD/SGD CIP hedging — while Senior Direct Lending &amp; US IG retain positive pickup over SG 10Y SGS.
        </p>
      </div>
      <div className="relative h-72">
        <Bar data={data} options={options} plugins={[sgBenchmarkLinePlugin]} />
      </div>
    </div>
  );
}
