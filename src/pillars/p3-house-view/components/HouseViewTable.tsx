import { Fragment, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  STANCE_BADGE_CLASSES,
  STANCE_LABELS,
  type StrategicStance,
} from '../../../data/baselineDec2026';
import { useCioStore } from '../../../store/cioStore';
import type { HouseViewComputedRow } from '../model';

interface HouseViewTableProps {
  rows: HouseViewComputedRow[];
}

function normalizeZero(val: number, eps = 0.005): number {
  return Math.abs(val) < eps ? 0 : val;
}

function formatSignedPct(val: number): string {
  const clean = normalizeZero(val);
  return `${clean >= 0 ? '+' : ''}${clean.toFixed(2)}%`;
}

function formatFxBreakEvenTooltip(
  ccy: string,
  activeTenor: string,
  fxBreakEvenDeprecPct: number
): string {
  const cleanBe = normalizeZero(fxBreakEvenDeprecPct);
  const beNote =
    cleanBe >= 0
      ? `FX B/E: ${ccy} must weaken >${cleanBe.toFixed(2)}% p.a. vs SGD for hedge to pay`
      : `Positive FX carry: +${Math.abs(cleanBe).toFixed(2)}% p.a. tailwind to SGD`;
  return `Exact multiplicative ${activeTenor} CIP hedge • ${beNote} • 10Y Roll-Risk Note: ${activeTenor} forward locks carry only over ${activeTenor}; hedging multi-year duration via rolling forwards carries short-rate & CCS basis roll risk.`;
}

function AutoGrowDriverTextarea({
  ariaLabel,
  value,
  onChange,
}: {
  ariaLabel: string;
  value: string;
  onChange: (nextValue: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const syncHeight = () => {
      el.style.height = 'auto';
      el.style.height = `${Math.max(el.scrollHeight, 44)}px`;
    };
    syncHeight();
    if (typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth;
        syncHeight();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={2}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full min-h-[44px] text-xs leading-snug text-slate-700 bg-transparent hover:bg-white focus:bg-white border border-transparent hover:border-slate-200 focus:border-blue-500 rounded-md px-2 py-1.5 focus:outline-none resize-y overflow-hidden"
    />
  );
}

export function HouseViewTable({ rows }: HouseViewTableProps) {
  const sleeveFilter = useCioStore((s) => s.sleeveFilter);
  const scenarios = useCioStore((s) => s.scenarios);
  const selectedAssetId = useCioStore((s) => s.selectedAssetId);
  const setSelectedAssetId = useCioStore((s) => s.setSelectedAssetId);
  const setAssetTactical = useCioStore((s) => s.setAssetTactical);
  const resetAssetToModel = useCioStore((s) => s.resetAssetToModel);
  const setAssetStrategic = useCioStore((s) => s.setAssetStrategic);
  const setAssetDriver = useCioStore((s) => s.setAssetDriver);

  const filtered =
    sleeveFilter === 'all'
      ? rows
      : rows.filter((r) => r.asset.sleeve === sleeveFilter);

  let lastSleeve: string | null = null;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
            <th className="py-3 px-3">Asset Class / Market</th>
            <th className="py-3 px-2.5 text-center">6–12M Tactical (UW → OW)</th>
            <th className="py-3 px-2 text-center">MoM</th>
            <th className="py-3 px-2.5">3–5Y Strat.</th>
            <th className="py-3 px-3">Key Metric / SGD-Hedged</th>
            <th
              className="py-3 px-2.5 text-right"
              title="Scenario-weighted 12M expected total return in SGD terms (100% SGD-hedged for FI & Private Credit)"
            >
              12M E[R] (SGD)
            </th>
            <th className="py-3 px-3 min-w-[300px] lg:min-w-[350px]">
              CIO Driver &amp; Risk Trigger (Editable)
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-xs">
          {filtered.map((row) => {
            const { asset } = row;
            const showGroupHeader = asset.sleeve !== lastSleeve;
            lastSleeve = asset.sleeve;
            const isSelected = selectedAssetId === asset.id;

            return (
              <Fragment key={asset.id}>
                {showGroupHeader && (
                  <tr className="bg-slate-100/80 border-y border-slate-200">
                    <td
                      colSpan={7}
                      className="py-1.5 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-600"
                    >
                      {asset.sleeve}
                    </td>
                  </tr>
                )}
                <tr
                  data-testid={`asset-row-${asset.id}`}
                  className={`transition ${
                    isSelected ? 'bg-red-50/30' : 'hover:bg-slate-50/80'
                  }`}
                >
                  {/* Asset Name + Factor Drawer Trigger */}
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      aria-expanded={isSelected}
                      aria-label={`Inspect 4-factor quantitative breakdown for ${asset.name}`}
                      onClick={() =>
                        setSelectedAssetId(isSelected ? null : asset.id)
                      }
                      className="text-left group flex items-start gap-1.5"
                      title="Inspect 4-factor quantitative breakdown"
                    >
                      <ChevronRight
                        className={`w-3.5 h-3.5 mt-0.5 text-slate-400 group-hover:text-red-600 transition-transform shrink-0 ${
                          isSelected ? 'rotate-90 text-red-600' : ''
                        }`}
                      />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900 group-hover:text-red-700 transition">
                            {asset.name}
                          </span>
                          {row.hasIndicatorOverrides && (
                            <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                              What-If ({row.indicatorOverrideCount})
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.dynamicSubLabel}
                        </div>
                      </div>
                    </button>
                  </td>

                  {/* 5-Dot Tactical Conviction + Model Baseline vs CIO Override */}
                  <td className="py-3 px-3">
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="flex items-center gap-1.5">
                        {[0, 1, 2, 3, 4].map((idx) => {
                          const active = idx === row.effectiveStance;
                          const isModelDot = idx === row.modelStance && row.isOverridden;
                          const dotBg = !active
                            ? isModelDot
                              ? 'bg-slate-300 ring-2 ring-slate-400/70'
                              : 'bg-slate-200 hover:bg-slate-300'
                            : idx === 0
                            ? 'bg-rose-600 ring-2 ring-rose-200'
                            : idx === 1
                            ? 'bg-orange-500 ring-2 ring-orange-200'
                            : idx === 2
                            ? 'bg-slate-700 ring-2 ring-slate-200'
                            : idx === 3
                            ? 'bg-blue-600 ring-2 ring-blue-200'
                            : 'bg-emerald-600 ring-2 ring-emerald-200';
                          return (
                            <button
                              key={idx}
                              type="button"
                              data-testid={`dot-${asset.id}-${idx}`}
                              aria-label={`Set ${asset.name} to ${STANCE_LABELS[idx]}`}
                              title={`${STANCE_LABELS[idx]}${
                                idx === row.modelStance ? ' (Model Baseline)' : ''
                              }`}
                              onClick={() => setAssetTactical(asset.id, idx)}
                              className={`dot-btn w-3.5 h-3.5 rounded-full ${dotBg}`}
                            />
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1 flex-wrap justify-center">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STANCE_BADGE_CLASSES[row.effectiveStance]}`}
                        >
                          {STANCE_LABELS[row.effectiveStance]}
                        </span>
                        {row.isOverridden ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                            <span>CIO Override</span>
                            <button
                              type="button"
                              aria-label={`Revert ${asset.name} to Model Baseline (${STANCE_LABELS[row.modelStance]})`}
                              title={`Revert to Model Baseline (${STANCE_LABELS[row.modelStance]})`}
                              onClick={() => resetAssetToModel(asset.id)}
                              className="hover:text-red-900"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ) : row.isPinned ? (
                          <span
                            data-testid={`pinned-badge-${asset.id}`}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                          >
                            <span>Pinned</span>
                            <button
                              type="button"
                              aria-label={`Unpin ${asset.name} manual stance override`}
                              title="Unpin manual override so stance tracks quantitative model"
                              onClick={() => resetAssetToModel(asset.id)}
                              className="inline-flex items-center gap-0.5 underline hover:text-amber-950"
                            >
                              <span>Unpin</span>
                              <RotateCcw className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-medium">
                            Model (
                            {normalizeZero(row.compositeScore) >= 0 ? '+' : ''}
                            {normalizeZero(row.compositeScore).toFixed(2)})
                          </span>
                        )}
                      </div>
                      {row.isOverridden && (
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          Model Baseline: <strong>{STANCE_LABELS[row.modelStance]}</strong>
                        </div>
                      )}
                      {row.isPinned && !row.isOverridden && (
                        <div className="text-[10px] text-amber-700 tabular-nums">
                          Pinned (matches model)
                        </div>
                      )}
                    </div>
                  </td>

                  {/* MoM Delta */}
                  <td className="py-3 px-2 text-center text-sm">
                    {row.mom === 'up' ? (
                      <span className="text-emerald-600 font-bold" title="Upgraded">
                        ▲
                      </span>
                    ) : row.mom === 'down' ? (
                      <span className="text-rose-600 font-bold" title="Downgraded">
                        ▼
                      </span>
                    ) : (
                      <span className="text-slate-300 font-bold" title="Unchanged">
                        —
                      </span>
                    )}
                  </td>

                  {/* 3-5Y Strategic */}
                  <td className="py-3 px-3">
                    <select
                      aria-label={`Strategic stance for ${asset.name}`}
                      value={row.strategic}
                      onChange={(e) =>
                        setAssetStrategic(asset.id, e.target.value as StrategicStance)
                      }
                      className="text-xs px-2 py-1 rounded-md border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none focus:border-slate-400"
                    >
                      <option value="UW">UW</option>
                      <option value="Neutral">Neutral</option>
                      <option value="OW">OW</option>
                    </select>
                  </td>

                  {/* Key Metric / Live SGD-Hedged Yield */}
                  <td className="py-3 px-3 whitespace-nowrap">
                    {row.hedgedYield !== null && row.effectiveLocalYield !== null ? (
                      <div className="tabular-nums space-y-0.5">
                        <div className="font-semibold text-slate-900">
                          {row.effectiveLocalYield.toFixed(2)}%{' '}
                          <span className="text-slate-400 font-normal">{asset.ccy}</span>
                          {row.dynamicMetricSubnote && (
                            <span className="text-[10px] font-medium text-slate-500 ml-1.5">
                              • {row.dynamicMetricSubnote}
                            </span>
                          )}
                        </div>
                        <div
                          data-testid={`hedged-yield-${asset.id}`}
                          title={
                            asset.ccy !== 'SGD'
                              ? formatFxBreakEvenTooltip(
                                  asset.ccy,
                                  row.hedgedYield.activeTenor,
                                  row.hedgedYield.fxBreakEvenDeprecPct
                                )
                              : 'SGD base benchmark (zero FX drag)'
                          }
                          className={`text-[11px] font-semibold ${
                            row.hedgedYield.beatsSg10y
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {normalizeZero(row.hedgedYield.hedgedYieldPct).toFixed(2)}% SGD-h{' '}
                          {asset.ccy !== 'SGD'
                            ? `(${row.hedgedYield.activeTenor} • ${
                                row.hedgedYield.pickupVsSg10yBps >= 0 ? '+' : ''
                              }${row.hedgedYield.pickupVsSg10yBps} bps vs SG)`
                            : '(Base)'}
                        </div>
                      </div>
                    ) : (
                      <div className="tabular-nums space-y-0.5">
                        <div className="text-[11px] font-semibold text-slate-800">
                          {row.dynamicMetricLabel}
                        </div>
                        {row.dynamicMetricSubnote && (
                          <div className="text-[10.5px] text-slate-500">
                            {row.dynamicMetricSubnote}
                          </div>
                        )}
                      </div>
                    )}
                  </td>

                  {/* 12M Scenario-Weighted Expected Return */}
                  <td
                    className="py-3 px-3 text-right whitespace-nowrap tabular-nums"
                    title={
                      row.scenarioMetric
                        ? `${row.scenarioMetric.currencyBasis}${
                            Math.abs(row.scenarioMetric.fxAdjustmentPct) >= 0.005
                              ? ` • Live FX Adj: ${formatSignedPct(
                                  row.scenarioMetric.fxAdjustmentPct
                                )}`
                              : ''
                          }`
                        : undefined
                    }
                  >
                    {row.scenarioMetric && (
                      <div className="flex flex-col items-end gap-0.5">
                        <span
                          data-testid={`expected-return-${asset.id}`}
                          className={`font-bold ${
                            normalizeZero(row.scenarioMetric.expectedReturnPct) >= 0
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {formatSignedPct(row.scenarioMetric.expectedReturnPct)}
                        </span>
                        {row.scenarioMetric.signFlipped ? (
                          <span
                            data-testid={`sign-flip-${asset.id}`}
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200"
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                            <span>Sign Flip</span>
                          </span>
                        ) : Math.abs(row.scenarioMetric.deltaVsBaselinePct) >= 0.005 ? (
                          <span className="text-[10px] text-slate-500">
                            {formatSignedPct(row.scenarioMetric.deltaVsBaselinePct)} vs base
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            {scenarios.base}/{scenarios.upside}/{scenarios.downside}
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  {/* Editable CIO Driver */}
                  <td className="py-2.5 px-3 align-top">
                    <div className="flex items-start gap-1.5">
                      <AutoGrowDriverTextarea
                        ariaLabel={`CIO Driver for ${asset.name}`}
                        value={row.driver}
                        onChange={(nextVal) => setAssetDriver(asset.id, nextVal)}
                      />
                      <button
                        type="button"
                        aria-expanded={isSelected}
                        aria-label={`Toggle 4-factor scorecard for ${asset.name}`}
                        onClick={() =>
                          setSelectedAssetId(isSelected ? null : asset.id)
                        }
                        title="Open 4-factor scorecard"
                        className={`p-1 mt-1 rounded border transition shrink-0 ${
                          isSelected
                            ? 'bg-red-50 border-red-200 text-red-600'
                            : 'border-transparent text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
