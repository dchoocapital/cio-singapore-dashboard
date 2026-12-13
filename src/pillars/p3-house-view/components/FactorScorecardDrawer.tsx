import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { STANCE_BADGE_CLASSES, STANCE_LABELS } from '../../../data/baselineDec2026';
import { IndicatorControlRow } from '../../../shared/IndicatorControlRow';
import { IndicatorImportDrawer } from '../../../shared/IndicatorImportDrawer';
import { useCioStore } from '../../../store/cioStore';
import {
  parseImportedHouseViewPayload,
  type HouseViewComputedRow,
} from '../model';

interface FactorScorecardDrawerProps {
  rows: HouseViewComputedRow[];
}

type FactorKey = keyof HouseViewComputedRow['factors'];

const FACTOR_META: Array<{
  key: FactorKey;
  label: string;
  weightLabel: string;
  note: string;
}> = [
  {
    key: 'macro',
    label: 'Macro & Regime (M)',
    weightLabel: '25%',
    note: 'Live-synced to 01 Macro (Growth, Inflation/Policy, Liquidity) & 02A Systemic Stress',
  },
  {
    key: 'fundamentals',
    label: 'Carry / Earnings (F)',
    weightLabel: '30%',
    note: 'Bottom-up EPS/dividend carry or live 04 FX Hedge SGD-hedged pickup vs. SG 10Y SGS',
  },
  {
    key: 'valuation',
    label: 'Valuation vs. 10Y (V)',
    weightLabel: '25%',
    note: 'Observable multiples, real yields, credit OAS & illiquidity spread vs. 10Y distribution',
  },
  {
    key: 'momentum',
    label: 'Trend & Momentum (T)',
    weightLabel: '20%',
    note: 'Asset-specific price/yield/spread momentum + live 02B Cross-Asset RORO overlay',
  },
];

const SAMPLE_P3_IMPORT = `{
  "us-fwd-pe": 16.2,
  "ig-oas": 135,
  "hy-oas": 460,
  "pc-icr": 1.45
}`;

function getZBadgeTone(z: number): string {
  if (z >= 0.35) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (z <= -0.35) return 'bg-rose-50 text-rose-700 border-rose-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export function FactorScorecardDrawer({ rows }: FactorScorecardDrawerProps) {
  const sleeveFilter = useCioStore((s) => s.sleeveFilter);
  const selectedAssetId = useCioStore((s) => s.selectedAssetId);
  const setSelectedAssetId = useCioStore((s) => s.setSelectedAssetId);
  const resetAssetToModel = useCioStore((s) => s.resetAssetToModel);
  const setHouseViewIndicator = useCioStore((s) => s.setHouseViewIndicator);
  const resetHouseViewIndicator = useCioStore((s) => s.resetHouseViewIndicator);
  const importHouseViewIndicators = useCioStore((s) => s.importHouseViewIndicators);
  const resetHouseViewIndicators = useCioStore((s) => s.resetHouseViewIndicators);

  const [expandedFactors, setExpandedFactors] = useState<Record<FactorKey, boolean>>({
    macro: false,
    fundamentals: false,
    valuation: false,
    momentum: false,
  });
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const visibleRows =
    sleeveFilter === 'all'
      ? rows
      : rows.filter((r) => r.asset.sleeve === sleeveFilter);

  const activeRow =
    visibleRows.find((r) => r.asset.id === selectedAssetId) ??
    visibleRows[0] ??
    rows[0] ??
    null;

  if (!activeRow) return null;

  const allExpanded = Object.values(expandedFactors).every(Boolean);

  const toggleAllExpanded = () => {
    const next = !allExpanded;
    setExpandedFactors({
      macro: next,
      fundamentals: next,
      valuation: next,
      momentum: next,
    });
  };

  const toggleFactor = (key: FactorKey) => {
    setExpandedFactors((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApplyImport = () => {
    const result = parseImportedHouseViewPayload(importText);
    if (result.error) {
      setImportError(result.error);
      return;
    }
    importHouseViewIndicators(result.values);
    setImportError(null);
    setImportOpen(false);
    setImportText('');
  };

  const totalSignalCount =
    (activeRow.factorBreakdowns.macro.macroDrivers?.length ?? 0) +
    activeRow.factorBreakdowns.fundamentals.indicators.length +
    activeRow.factorBreakdowns.valuation.indicators.length +
    activeRow.factorBreakdowns.momentum.indicators.length +
    (activeRow.factorBreakdowns.momentum.roroOverlay ? 1 : 0);

  const mW = activeRow.factorBreakdowns.macro.weight;
  const fW = activeRow.factorBreakdowns.fundamentals.weight;
  const vW = activeRow.factorBreakdowns.valuation.weight;
  const tW = activeRow.factorBreakdowns.momentum.weight;

  return (
    <div className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
      {/* Header & Unified Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-red-600 shrink-0" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs font-semibold text-slate-900">
                Sub-Section 3B • Quantitative 4-Factor Scorecard &amp; Underlying Indicators
              </h3>
              {activeRow.weightRegime === 'crisis-value-trap' && (
                <span
                  data-testid="p3-crisis-weight-badge"
                  className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold"
                >
                  Crisis Value-Trap Weights (35/30/10/25)
                </span>
              )}
              {activeRow.weightRegime === 'crisis-flight-to-quality' && (
                <span
                  data-testid="p3-ftq-weight-badge"
                  className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-semibold"
                >
                  Flight-to-Quality Weights (35/20/20/25)
                </span>
              )}
              {activeRow.hasIndicatorOverrides && (
                <span
                  data-testid="p3-asset-whatif-badge"
                  className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-semibold tabular-nums"
                >
                  What-If ({activeRow.indicatorOverrideCount})
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Formula: {mW.toFixed(2)}·M + {fW.toFixed(2)}·F + {vW.toFixed(2)}·V + {tW.toFixed(2)}·T | Z-scores clamped to [-2, +2] | Cutoffs: &lt;-1.0 (0), [-1.0,-0.35) (1), [-0.35,0.35] (2), (0.35,1.0] (3), &gt;1.0 (4)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <label
            htmlFor="scorecard-asset-select"
            className="text-[11px] text-slate-500"
          >
            Inspect Asset:
          </label>
          <select
            id="scorecard-asset-select"
            value={activeRow.asset.id}
            onChange={(e) => setSelectedAssetId(e.target.value)}
            className="text-xs px-2.5 py-1 rounded-md border border-slate-200 bg-white font-medium text-slate-800"
          >
            {visibleRows.map((r) => (
              <option key={r.asset.id} value={r.asset.id}>
                {r.asset.name}
                {r.hasIndicatorOverrides ? ' (What-If)' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="btn-p3-toggle-all-indicators"
            aria-expanded={allExpanded}
            onClick={toggleAllExpanded}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition ${
              allExpanded
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>
              {allExpanded
                ? 'Hide Signals'
                : `Inspect All ${totalSignalCount} Signals`}
            </span>
          </button>

          <button
            type="button"
            data-testid="btn-p3-open-import"
            onClick={() => {
              setImportOpen((o) => !o);
              setImportError(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-medium transition"
          >
            <Upload className="w-3 h-3" />
            <span>Import</span>
          </button>

          {activeRow.hasIndicatorOverrides && (
            <button
              type="button"
              data-testid="btn-p3-reset-asset-indicators"
              onClick={() => resetHouseViewIndicators(activeRow.asset.id)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-semibold transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline JSON/CSV Data Import Drawer (Consistent with P1B & P2A) */}
      {importOpen && (
        <IndicatorImportDrawer
          testId="p3-import-panel"
          applyButtonTestId="btn-p3-apply-import"
          title="Import 03 House View Asset Indicators (JSON or CSV)"
          scriptPath="scripts/refreshHouseViewData.ts"
          csvExample="us-fwd-pe,16.2"
          sampleLabel="Load Credit & Equity Stress Sample"
          sampleSnippet={SAMPLE_P3_IMPORT}
          value={importText}
          error={importError}
          containerBgClassName="bg-white"
          onChange={setImportText}
          onLoadSample={() => {
            setImportText(SAMPLE_P3_IMPORT);
            setImportError(null);
          }}
          onApply={handleApplyImport}
          onClose={() => setImportOpen(false)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 4 Expandable Factor Cards (matching Pillar 1B grid geometry) */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
          {FACTOR_META.map((fm) => {
            const breakdown = activeRow.factorBreakdowns[fm.key];
            const val = breakdown.score;
            const weight = breakdown.weight;
            const contribution = val * weight;
            const weightPctLabel = `${Math.round(weight * 100)}%`;
            const pctFromCenter = (Math.abs(val) / 2) * 50;
            const isPos = val >= 0;
            const isOpen = expandedFactors[fm.key];

            const detailCountLabel =
              fm.key === 'macro'
                ? `${breakdown.macroDrivers?.length ?? 0} synced P1/P2A drivers`
                : fm.key === 'momentum'
                ? `${breakdown.indicators.length} trend input + P2B RORO`
                : `${breakdown.indicators.length} underlying indicator${
                    breakdown.indicators.length > 1 ? 's' : ''
                  }`;

            return (
              <div
                key={fm.key}
                data-testid={`p3-factor-card-${fm.key}`}
                className={`p-3 rounded-lg border transition space-y-2 ${
                  breakdown.hasOverrides
                    ? 'bg-red-50/30 border-red-200'
                    : 'bg-white border-slate-200'
                } ${isOpen ? 'sm:col-span-2' : ''}`}
              >
                {/* Compact Factor Summary */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-800">{fm.label}</span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                      Wt {weightPctLabel}
                    </span>
                  </div>

                  {/* Diverging bar around 0 on [-2, +2] */}
                  <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-400 z-10" />
                    <div
                      className={`absolute top-0 bottom-0 rounded-full transition-all duration-150 ${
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

                  <button
                    type="button"
                    data-testid={`btn-p3-expand-${fm.key}`}
                    onClick={() => toggleFactor(fm.key)}
                    className="w-full flex items-center justify-between pt-1.5 border-t border-slate-200/70 text-[10.5px] font-medium text-slate-600 hover:text-slate-900 transition"
                  >
                    <span>
                      {detailCountLabel}
                      {breakdown.hasOverrides ? ' • Live shift active' : ''}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Expanded Underlying Indicators (100% consistent IndicatorControlRow) */}
                {isOpen && (
                  <div className="pt-1 space-y-2">
                    {/* Macro M: Live upstream P1 & P2A attribution rows */}
                    {fm.key === 'macro' &&
                      breakdown.macroDrivers?.map((drv) => {
                        const deltaScore = drv.currentScore - drv.baselineScore;
                        return (
                          <IndicatorControlRow
                            key={drv.id}
                            testId={`p3-macro-drv-${drv.id}`}
                            tag={drv.channel}
                            name={drv.label}
                            metaLabel={`(β ${drv.beta >= 0 ? '+' : ''}${drv.beta.toFixed(
                              2
                            )})`}
                            extraBadge={{
                              text: `Synced ${
                                drv.sourcePillar === 'Pillar 1' ? '01 Macro' : '02A Risk'
                              }`,
                              toneClassName:
                                'bg-slate-100 text-slate-600 border-slate-200',
                            }}
                            zBadgeText={`M ${drv.contribution >= 0 ? '+' : ''}${drv.contribution.toFixed(
                              2
                            )}`}
                            zBadgeToneClassName={getZBadgeTone(drv.contribution * 2)}
                            isOverridden={drv.isShifted}
                            readOnly
                            readOnlySummary={
                              <span>
                                Live Score:{' '}
                                <strong className="text-slate-900">
                                  {drv.currentScore}/100
                                </strong>{' '}
                                (vs. {drv.baselineScore} neutral
                                {deltaScore !== 0
                                  ? `, ${deltaScore > 0 ? '+' : ''}${deltaScore} pts`
                                  : ''}
                                )
                              </span>
                            }
                            historyContext={
                              <span>
                                Pure neutral-centered attribution from{' '}
                                <strong className="text-slate-700">
                                  {drv.sourcePillar === 'Pillar 1'
                                    ? '01 Macro'
                                    : '02A Risk'}
                                </strong>{' '}
                                (zero hardcoded macro offset)
                              </span>
                            }
                            provenanceText={`${
                              drv.sourcePillar === 'Pillar 1' ? '01 Macro' : '02A Risk'
                            } • Cross-Section Live Link`}
                          />
                        );
                      })}

                    {/* F / V / T: Observable & Derived Indicators */}
                    {breakdown.indicators.map((ind) => {
                      const def = ind.def;
                      const weightPct = Math.round(ind.weight * 100);
                      const scaleOrDir =
                        ind.scale === 'log'
                          ? 'log-z'
                          : ind.polarity === 1
                          ? '+dir'
                          : '−inv';
                      const isTransformed = def?.transform && def.transform !== 'raw';

                      return (
                        <IndicatorControlRow
                          key={ind.id}
                          testId={`p3-ind-${ind.id}`}
                          tag={ind.channel}
                          name={ind.name}
                          metaLabel={`(${weightPct}% wt • ${scaleOrDir})`}
                          extraBadge={
                            ind.liveBadgeText
                              ? {
                                  text: ind.liveBadgeText,
                                  toneClassName: ind.readOnly
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-200',
                                }
                              : undefined
                          }
                          zBadgeText={`z=${ind.clampedZ >= 0 ? '+' : ''}${ind.clampedZ.toFixed(
                            2
                          )}`}
                          zBadgeToneClassName={getZBadgeTone(ind.clampedZ)}
                          isOverridden={ind.isOverridden}
                          readOnly={ind.readOnly}
                          readOnlySummary={
                            ind.readOnly ? (
                              <span>
                                Live Computed Value:{' '}
                                <strong className="text-slate-900">
                                  {ind.formattedEvaluatedValue}
                                </strong>{' '}
                                (Baseline {formatBaseline(ind.baselineValue, ind.unit, ind.decimals, ind.signed)})
                              </span>
                            ) : undefined
                          }
                          value={ind.value}
                          min={def?.min}
                          max={def?.max}
                          step={def?.step}
                          decimals={ind.decimals}
                          unit={ind.unit}
                          onChange={(nextVal) =>
                            setHouseViewIndicator(ind.id, nextVal)
                          }
                          onReset={() => resetHouseViewIndicator(ind.id)}
                          historyContext={
                            <span>
                              {isTransformed && (
                                <>
                                  Eval:{' '}
                                  <strong className="text-slate-700">
                                    {ind.formattedEvaluatedValue}
                                  </strong>{' '}
                                  •{' '}
                                </>
                              )}
                              {ind.scale === 'log' ? '20Y Med:' : '10Y Avg:'}{' '}
                              <strong className="text-slate-700">
                                {ind.formattedMean10Y}
                              </strong>{' '}
                              (σ {ind.std10Y}
                              {ind.scale === 'log' ? ' ln' : ''})
                            </span>
                          }
                          provenanceText={`${ind.source} • ${ind.seriesCode}`}
                        />
                      );
                    })}

                    {/* Momentum T: Live Pillar 2B RORO Appetite overlay row */}
                    {fm.key === 'momentum' && breakdown.roroOverlay && (
                      <IndicatorControlRow
                        testId="p3-roro-overlay-row"
                        tag="02B RORO"
                        name="Cross-Asset Risk-On / Risk-Off Appetite Overlay"
                        metaLabel={`(sens ${
                          breakdown.roroOverlay.sensitivity >= 0 ? '+' : ''
                        }${breakdown.roroOverlay.sensitivity.toFixed(2)})`}
                        extraBadge={{
                          text: 'Synced 02B Risk',
                          toneClassName:
                            'bg-slate-100 text-slate-600 border-slate-200',
                        }}
                        zBadgeText={`ΔT ${
                          breakdown.roroOverlay.shift >= 0 ? '+' : ''
                        }${breakdown.roroOverlay.shift.toFixed(2)}`}
                        zBadgeToneClassName={getZBadgeTone(
                          breakdown.roroOverlay.shift * 2
                        )}
                        isOverridden={breakdown.roroOverlay.isShifted}
                        readOnly
                        readOnlySummary={
                          <span>
                            Live RORO Score:{' '}
                            <strong className="text-slate-900">
                              {breakdown.roroOverlay.roroScore}/100
                            </strong>{' '}
                            (vs. {breakdown.roroOverlay.baselineRoroScore} neutral)
                          </span>
                        }
                        historyContext={
                          <span>
                            Adjust 8 cross-asset signals in{' '}
                            <strong className="text-slate-700">02B Risk</strong> to
                            shift T_Momentum live
                          </span>
                        }
                        provenanceText="02B Risk • Cross-Section Live Link"
                      />
                    )}
                  </div>
                )}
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
                data-testid="p3-scorecard-composite"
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

            {activeRow.hedgedYield && activeRow.effectiveLocalYield !== null && (
              <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Live Local Yield</span>
                  <strong className="text-slate-800">
                    {activeRow.effectiveLocalYield.toFixed(2)}% {activeRow.asset.ccy}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-slate-500">
                  <span>SGD-Hedged Yield</span>
                  <strong
                    className={
                      activeRow.hedgedYield.beatsSg10y
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }
                  >
                    {activeRow.hedgedYield.hedgedYieldPct.toFixed(2)}% (
                    {activeRow.hedgedYield.pickupVsSg10yBps >= 0 ? '+' : ''}
                    {activeRow.hedgedYield.pickupVsSg10yBps} bps vs SG)
                  </strong>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            {activeRow.isOverridden ? (
              <>
                <span className="text-[11px] font-semibold text-red-700">
                  Override Δ: {activeRow.overrideDelta > 0 ? '+' : ''}
                  {activeRow.overrideDelta}{' '}
                  {Math.abs(activeRow.overrideDelta) === 1 ? 'notch' : 'notches'}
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
            ) : activeRow.isPinned ? (
              <>
                <span
                  data-testid="p3-scorecard-pinned-status"
                  className="text-[11px] font-semibold text-amber-800"
                >
                  Pinned (matches model)
                </span>
                <button
                  type="button"
                  onClick={() => resetAssetToModel(activeRow.asset.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Unpin</span>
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

function formatBaseline(
  value: number,
  unit: '%' | 'bps' | 'x' | 'idx',
  decimals: number,
  signed?: boolean
): string {
  const prefix = signed && value > 0 ? '+' : '';
  if (unit === 'bps') return `${prefix}${Math.round(value)} bps`;
  if (unit === '%') return `${prefix}${value.toFixed(decimals)}%`;
  if (unit === 'x') return `${prefix}${value.toFixed(decimals)}x`;
  return `${prefix}${value.toFixed(decimals)}`;
}
