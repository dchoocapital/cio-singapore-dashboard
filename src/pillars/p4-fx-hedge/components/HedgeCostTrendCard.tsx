import { useMemo } from 'react';
import type { ChartData, ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import { CalendarRange } from 'lucide-react';
import { BASELINE_ANCHORS } from '../../../data/baselineDec2026';
import { FX_TENORS, type FxTenor } from '../../../data/fxCurveDec2026';
import { useCioStore } from '../../../store/cioStore';
import type { FxModelOutput } from '../model';

interface HedgeCostTrendCardProps {
  fxState: FxModelOutput;
}

const TENOR_COLORS: Record<
  FxTenor,
  { border: string; bg: string; badge: string; ring: string }
> = {
  '1M': {
    border: '#64748b',
    bg: '#94a3b8',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    ring: 'border-slate-300',
  },
  '3M': {
    border: '#2563eb',
    bg: '#3b82f6',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    ring: 'border-blue-300',
  },
  '6M': {
    border: '#d97706',
    bg: '#f59e0b',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    ring: 'border-amber-300',
  },
  '1Y': {
    border: '#dc2626',
    bg: '#ef4444',
    badge: 'bg-red-50 text-red-700 border-red-200',
    ring: 'border-red-300',
  },
};

function fmtSignedPct(val: number): string {
  const safe = Math.abs(val) < 0.005 ? 0 : val;
  return `${safe >= 0 ? '+' : '-'}${Math.abs(safe).toFixed(2)}%`;
}

function fmtSignedBps(bps: number): string {
  return `${bps >= 0 ? '+' : ''}${bps} bps`;
}

export function HedgeCostTrendCard({ fxState }: HedgeCostTrendCardProps) {
  const setFxTenor = useCioStore((s) => s.setFxTenor);
  const trendPair = useCioStore((s) => s.selectedFxPair);
  const setTrendPair = useCioStore((s) => s.setSelectedFxPair);

  const { activeTenor, usdMonthlyTrend, audMonthlyTrend } = fxState;
  const activeTrend = trendPair === 'USD/SGD' ? usdMonthlyTrend : audMonthlyTrend;
  const foreignLabel = trendPair === 'USD/SGD' ? 'SOFR OIS' : 'RBA OIS';
  const firstMonthLabel = activeTrend.points[0]?.label ?? 'Jan 26';
  const lastMonthLabel =
    activeTrend.points[activeTrend.points.length - 1]?.label ?? 'Dec 26';
  const priorMonthLabel =
    activeTrend.points[Math.max(0, activeTrend.points.length - 2)]?.label ?? 'Nov 26';

  const chartData = useMemo<ChartData<'line'>>(() => {
    const labels = activeTrend.points.map((p) => p.label);
    const lastIdx = activeTrend.points.length - 1;

    const datasets: ChartData<'line'>['datasets'] = FX_TENORS.map((tenor) => {
      const isActive = tenor === activeTenor;
      const palette = TENOR_COLORS[tenor];
      return {
        label: `${tenor} ${trendPair}`,
        data: activeTrend.points.map((p) =>
          Number(p.ratesByTenor[tenor].exactReturnPct.toFixed(3))
        ),
        borderColor: palette.border,
        backgroundColor: palette.bg,
        borderWidth: isActive ? 3 : 1.75,
        borderDash: tenor === '1M' && !isActive ? [4, 3] : undefined,
        tension: 0.25,
        pointRadius: activeTrend.points.map((_, idx) =>
          idx === lastIdx ? (isActive ? 6 : 4.5) : isActive ? 3.5 : 2
        ),
        pointHoverRadius: 7,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
      };
    });

    return { labels, datasets };
  }, [activeTrend, activeTenor, trendPair]);

  const chartOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            font: { family: 'Inter, sans-serif', size: 11, weight: 'bold' },
            usePointStyle: true,
            boxWidth: 8,
            padding: 14,
          },
        },
        tooltip: {
          callbacks: {
            title: (items) => {
              const idx = items[0]?.dataIndex ?? 0;
              const pt = activeTrend.points[idx];
              if (!pt) return '';
              return pt.isLiveCurrentMonth
                ? `${pt.label} (Live Current Curve)`
                : pt.label;
            },
            label: (ctx) => {
              const tenor = FX_TENORS[ctx.datasetIndex];
              const pt = activeTrend.points[ctx.dataIndex];
              if (!pt || !tenor) {
                return `${ctx.dataset.label}: ${fmtSignedPct(Number(ctx.parsed.y))} p.a.`;
              }
              const r = pt.ratesByTenor[tenor];
              return `${tenor}: ${fmtSignedPct(r.exactReturnPct)} p.a. (${foreignLabel} ${r.foreignOisPct.toFixed(2)}% / SORA ${r.soraOisPct.toFixed(2)}% / ${r.basisBps >= 0 ? '+' : ''}${r.basisBps} bps)`;
            },
            afterBody: (items) => {
              const idx = items[0]?.dataIndex ?? 0;
              const pt = activeTrend.points[idx];
              return pt ? [`Driver: ${pt.policyNote}`] : [];
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { family: 'Inter, sans-serif', size: 11 },
          },
        },
        y: {
          grid: { color: '#f1f5f9' },
          ticks: {
            callback: (v) => `${Number(v).toFixed(2)}%`,
            font: { family: 'Inter, sans-serif', size: 11 },
          },
        },
      },
    }),
    [activeTrend, foreignLabel]
  );

  return (
    <div
      data-testid="p4-monthly-trend-card"
      className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <CalendarRange className="w-3.5 h-3.5 text-slate-600" />
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
                Sub-Section 4C • 12-Month Monthly Hedge Cost Trend ({firstMonthLabel} – {lastMonthLabel})
              </h3>
            </div>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white text-slate-500 border border-slate-200 tabular-nums">
              Snapshot As Of: {BASELINE_ANCHORS.asOf}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Each monthly observation is computed directly from that month&apos;s exact (1M, 3M, 6M, 1Y) {foreignLabel} vs. SORA OIS &amp; basis quotes. Click legend labels to isolate tenors; {lastMonthLabel} reflects live What-Ifs.
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px] shrink-0">
          {(['USD/SGD', 'AUD/SGD'] as const).map((pair) => (
            <button
              key={pair}
              type="button"
              data-testid={`trend-pair-${pair === 'USD/SGD' ? 'usd' : 'aud'}`}
              onClick={() => setTrendPair(pair)}
              className={`px-2.5 py-0.5 rounded-md font-semibold transition ${
                trendPair === pair
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {pair}
            </button>
          ))}
        </div>
      </div>

      {/* Multi-Tenor 12-Month Line Chart */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-3.5">
        <div className="relative h-64">
          <Line data={chartData} options={chartOptions} />
        </div>
      </div>

      {/* 4-Card Tenor 12M Trend Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        {FX_TENORS.map((tenor) => {
          const stats = activeTrend.statsByTenor[tenor];
          const isActive = tenor === activeTenor;
          const palette = TENOR_COLORS[tenor];
          return (
            <button
              key={tenor}
              type="button"
              data-testid={`trend-stat-${tenor}`}
              onClick={() => setFxTenor(tenor)}
              className={`text-left p-3 rounded-xl bg-white border transition ${
                isActive
                  ? `${palette.ring} ring-1 ring-red-200 shadow-sm`
                  : 'border-slate-200/80 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${palette.badge}`}
                >
                  {tenor} {trendPair}
                </span>
                <span
                  className={`text-[10.5px] font-semibold ${
                    stats.momChangeBps > 0
                      ? 'text-emerald-700'
                      : stats.momChangeBps < 0
                      ? 'text-rose-700'
                      : 'text-slate-500'
                  }`}
                  title={`Month-over-Month change vs ${priorMonthLabel} (+ bps = cheaper hedge)`}
                >
                  MoM {fmtSignedBps(stats.momChangeBps)}
                </span>
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-base font-bold text-slate-900">
                  {fmtSignedPct(stats.latestPct)}
                </span>
                <span className="text-[10.5px] text-slate-500">
                  12M Avg <strong className="text-slate-700">{fmtSignedPct(stats.avg12mPct)}</strong>
                </span>
              </div>

              <div className="mt-1 pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                <span title={`Lowest hedge return in ${stats.min12mLabel}`}>
                  Low: {fmtSignedPct(stats.min12mPct)} ({stats.min12mLabel})
                </span>
                <span title={`Highest hedge return in ${stats.max12mLabel}`}>
                  High: {fmtSignedPct(stats.max12mPct)} ({stats.max12mLabel})
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
