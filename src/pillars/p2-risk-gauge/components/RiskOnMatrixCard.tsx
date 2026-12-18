import { ShieldAlert, ShieldCheck } from 'lucide-react';
import type { RiskMatrixRow, StressBand, ValuationBucket } from '../model';

interface RiskOnMatrixCardProps {
  rows: RiskMatrixRow[];
  stressBand?: StressBand;
  isSystemicCrisis?: boolean;
}

const TREND_BADGE: Record<RiskMatrixRow['trendScore'], string> = {
  positive: 'bg-emerald-50 text-emerald-700',
  mixed: 'bg-amber-50 text-amber-700',
  negative: 'bg-rose-50 text-rose-700',
};

const VALUATION_BADGE: Record<ValuationBucket, string> = {
  Cheap: 'bg-emerald-50 text-emerald-700',
  Fair: 'bg-blue-50 text-blue-700',
  Rich: 'bg-amber-50 text-amber-700',
};

const SIGNAL_TEXT: Record<RiskMatrixRow['signalTone'], string> = {
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  blue: 'text-blue-700',
  slate: 'text-slate-700',
  rose: 'text-rose-700',
};

export function RiskOnMatrixCard({
  rows,
  stressBand,
  isSystemicCrisis = false,
}: RiskOnMatrixCardProps) {
  const activeStressBand: StressBand =
    stressBand ?? (isSystemicCrisis ? 'Systemic Crisis' : 'Low Stress');

  return (
    <div className="overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-800">
            Sub-Section 2C • Dynamic Sleeve Risk-On / Risk-Off Matrix
          </span>
          {activeStressBand === 'Systemic Crisis' && (
            <span
              data-testid="p2-crisis-gate-badge"
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200"
            >
              <ShieldAlert className="w-3 h-3" />
              <span>Crisis Gate Active</span>
            </span>
          )}
          {activeStressBand === 'Policy Watch' && (
            <span
              data-testid="p2-policy-watch-badge"
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200"
            >
              <ShieldCheck className="w-3 h-3" />
              <span>Policy Watch Tilt</span>
            </span>
          )}
        </div>
        <span className="text-[10px] text-slate-400">
          Asset Class × Stress Regime × Trend &amp; 10Y Val.
        </span>
      </div>
      <table className="w-full text-xs text-left border-collapse">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
            <th className="py-1.5 pr-2">Sleeve</th>
            <th className="py-1.5 px-2">Live Trend</th>
            <th className="py-1.5 px-2">Valuation vs. 10Y</th>
            <th className="py-1.5 pl-2 text-right">Matrix Signal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 tabular-nums">
          {rows.map((row) => (
            <tr key={row.id} data-testid={`matrix-row-${row.id}`}>
              <td className="py-2 pr-2 font-medium text-slate-900">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>{row.sleeve}</span>
                  <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200/70">
                    {row.assetClassLabel}
                  </span>
                </div>
              </td>
              <td className="py-2 px-2">
                <span
                  className={`px-2 py-0.5 rounded font-medium ${TREND_BADGE[row.trendScore]}`}
                >
                  {row.trendLabel}
                </span>
              </td>
              <td className="py-2 px-2">
                <span
                  className={`px-2 py-0.5 rounded font-medium ${VALUATION_BADGE[row.valuationBucket]}`}
                  title={`10Y Percentile: ${row.valuationPercentile}th (${row.valuationBucket})`}
                >
                  {row.valuationLabel}
                </span>
              </td>
              <td
                className={`py-2 pl-2 text-right font-semibold ${SIGNAL_TEXT[row.signalTone]}`}
              >
                <span className="cursor-help" title={row.rationale}>
                  {row.signal}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
