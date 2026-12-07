import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { STANCE_BADGE_CLASSES, STANCE_LABELS } from '../../../data/baselineDec2026';
import { useCioStore } from '../../../store/cioStore';
import { FACTOR_WEIGHTS, type HouseViewComputedRow } from '../model';

interface FactorScorecardDrawerProps {
  rows: HouseViewComputedRow[];
}

const FACTOR_META: Array<{
  key: keyof HouseViewComputedRow['factors'];
  label: string;
  weightLabel: string;
  note: string;
}> = [
  {
    key: 'macro',
    label: 'Macro & Regime (M)',
    weightLabel: '25%',
    note: 'Live-linked to Pillar 1 Growth & Pillar 2 Crisis Stress',
  },
  {
    key: 'fundamentals',
    label: 'Carry / Earnings (F)',
    weightLabel: '30%',
    note: 'Live-linked to Pillar 4 SGD-Hedged Pickup for foreign FI/Credit',
  },
  {
    key: 'valuation',
    label: 'Valuation vs. 10Y (V)',
    weightLabel: '25%',
    note: 'Relative cheapness vs. 10Y historical distribution',
  },
  {
    key: 'momentum',
    label: 'Trend & Momentum (T)',
    weightLabel: '20%',
    note: 'Live-linked to Pillar 2B Cross-Asset RORO Appetite',
  },
];

export function FactorScorecardDrawer({ rows }: FactorScorecardDrawerProps) {
  const selectedAssetId = useCioStore((s) => s.selectedAssetId);
  const setSelectedAssetId = useCioStore((s) => s.setSelectedAssetId);
  const resetAssetToModel = useCioStore((s) => s.resetAssetToModel);

  const activeRow =
    rows.find((r) => r.asset.id === selectedAssetId) ?? rows[0] ?? null;

  if (!activeRow) return null;

  return (
    <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-red-600" />
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Sub-Section 3B • Quantitative 4-Factor Scorecard ([-2, +2] → 5-Dot Baseline)
            </h3>
            <p className="text-[11px] text-slate-500">
              Formula: 0.25·M + 0.30·F + 0.25·V + 0.20·T | Cutoffs: &lt;-1.0 (0), [-1.0,-0.35) (1), [-0.35,0.35] (2), (0.35,1.0] (3), &gt;1.0 (4)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="scorecard-asset-select" className="text-[11px] text-slate-500">
            Inspect Asset:
          </label>
          <select
            id="scorecard-asset-select"
            value={activeRow.asset.id}
            onChange={(e) => setSelectedAssetId(e.target.value)}
            className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-medium text-slate-800"
          >
            {rows.map((r) => (
              <option key={r.asset.id} value={r.asset.id}>
                {r.asset.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* 4 Factor Bars */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
          {FACTOR_META.map((fm) => {
            const val = activeRow.factors[fm.key];
            const weight = FACTOR_WEIGHTS[fm.key];
            const contribution = val * weight;
            const pctFromCenter = (Math.abs(val) / 2) * 50;
            const isPos = val >= 0;

            return (
              <div
                key={fm.key}
                className="p-3 rounded-lg bg-white border border-slate-200 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{fm.label}</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    Wt {fm.weightLabel}
                  </span>
                </div>

                {/* Diverging bar around 0 on [-2, +2] */}
                <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-400 z-10" />
                  <div
                    className={`absolute top-0 bottom-0 rounded-full ${
                      isPos ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                    style={{
                      left: isPos ? '50%' : `${50 - pctFromCenter}%`,
                      width: `${pctFromCenter}%`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className={`font-bold ${
                      isPos ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {val >= 0 ? '+' : ''}
                    {val.toFixed(2)} / 2.00
                  </span>
                  <span className="text-slate-500">
                    Contrib: {contribution >= 0 ? '+' : ''}
                    {contribution.toFixed(3)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 leading-snug">{fm.note}</p>
              </div>
            );
          })}
        </div>

        {/* Model Baseline vs CIO Override Summary Card */}
        <div className="lg:col-span-4 p-4 rounded-xl bg-white border border-slate-200 flex flex-col justify-between space-y-3 tabular-nums">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                {activeRow.asset.name}
              </span>
              <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                {activeRow.asset.sleeve}
              </span>
            </div>

            <div className="flex items-baseline justify-between pt-1 border-t border-slate-100">
              <span className="text-xs text-slate-500">Composite Score</span>
              <span
                className={`text-xl font-bold ${
                  activeRow.compositeScore >= 0.35
                    ? 'text-emerald-700'
                    : activeRow.compositeScore < -0.35
                    ? 'text-rose-700'
                    : 'text-slate-800'
                }`}
              >
                {activeRow.compositeScore >= 0 ? '+' : ''}
                {activeRow.compositeScore.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Model Baseline</span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STANCE_BADGE_CLASSES[activeRow.modelStance]}`}
              >
                {STANCE_LABELS[activeRow.modelStance]} ({activeRow.modelStance}/4)
              </span>
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Active CIO Stance</span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STANCE_BADGE_CLASSES[activeRow.effectiveStance]}`}
              >
                {STANCE_LABELS[activeRow.effectiveStance]} ({activeRow.effectiveStance}/4)
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            {activeRow.isOverridden ? (
              <>
                <span className="text-[11px] font-semibold text-red-700">
                  Override Δ: {activeRow.overrideDelta > 0 ? '+' : ''}
                  {activeRow.overrideDelta} notch
                </span>
                <button
                  type="button"
                  onClick={() => resetAssetToModel(activeRow.asset.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset to Model</span>
                </button>
              </>
            ) : (
              <span className="text-[11px] text-emerald-700 font-medium">
                Aligned with Quantitative Model Baseline
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
