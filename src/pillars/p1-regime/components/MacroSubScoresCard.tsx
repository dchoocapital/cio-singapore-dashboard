import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { formatShortAsOf } from '../../../data/baselineDec2026';
import type { RegimeSubScoreId } from '../../../data/regimeIndicatorsDec2026';
import { IndicatorControlRow } from '../../../shared/IndicatorControlRow';
import { IndicatorImportDrawer } from '../../../shared/IndicatorImportDrawer';
import { useCioStore } from '../../../store/cioStore';
import {
  parseImportedIndicatorPayload,
  type RegimeModelOutput,
  type RegimeSubScore,
} from '../model';

interface MacroSubScoresCardProps {
  regime: RegimeModelOutput;
}

const SCORE_TEXT_TONE: Record<RegimeSubScore['tone'], string> = {
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  rose: 'text-rose-700',
};

const BAR_BG_TONE: Record<RegimeSubScore['tone'], string> = {
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
};

const SIGNAL_TONE: Record<RegimeModelOutput['bottomUpSignal']['tone'], string> = {
  emerald: 'bg-emerald-50/70 border-emerald-200/80 text-emerald-900',
  amber: 'bg-amber-50/70 border-amber-200/80 text-amber-900',
  rose: 'bg-rose-50/70 border-rose-200/80 text-rose-900',
  slate: 'bg-slate-50 border-slate-200 text-slate-800',
};

const SAMPLE_IMPORT_SNIPPET = `{
  "global-pmi": 52.5,
  "us-pmi": 52.8,
  "us-core-pce": 2.3,
  "us-infl-impulse": -0.6,
  "sg-core-cpi": 1.6
}`;

export function MacroSubScoresCard({ regime }: MacroSubScoresCardProps) {
  const setRegimeIndicator = useCioStore((s) => s.setRegimeIndicator);
  const resetRegimeIndicator = useCioStore((s) => s.resetRegimeIndicator);
  const importRegimeIndicators = useCioStore((s) => s.importRegimeIndicators);
  const resetRegime = useCioStore((s) => s.resetRegime);

  const [expandedCards, setExpandedCards] = useState<Record<RegimeSubScoreId, boolean>>({
    growth: false,
    inflationPolicy: false,
    microEarnings: false,
    liquidityRealRates: false,
  });
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const allExpanded = Object.values(expandedCards).every(Boolean);

  const toggleAllExpanded = () => {
    const next = !allExpanded;
    setExpandedCards({
      growth: next,
      inflationPolicy: next,
      microEarnings: next,
      liquidityRealRates: next,
    });
  };

  const toggleCard = (id: RegimeSubScoreId) => {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleApplyImport = () => {
    const result = parseImportedIndicatorPayload(importText);
    if (result.error) {
      setImportError(result.error);
      return;
    }
    importRegimeIndicators(result.values);
    setImportError(null);
    setImportOpen(false);
    setImportText('');
  };

  return (
    <div className="space-y-3">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700">
            Sub-Section 1B • Z-Score Diffusion (16 Actual Indicators)
          </span>
          {regime.hasOverrides && (
            <span
              data-testid="p1-override-badge"
              className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-semibold"
            >
              What-If ({regime.overrideCount})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            data-testid="btn-toggle-all-indicators"
            onClick={toggleAllExpanded}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition ${
              allExpanded
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{allExpanded ? 'Hide Indicators' : 'Inspect 16 Indicators'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-open-import-indicators"
            onClick={() => {
              setImportOpen((o) => !o);
              setImportError(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-medium transition"
          >
            <Upload className="w-3 h-3" />
            <span>Import</span>
          </button>

          {regime.hasOverrides && (
            <button
              type="button"
              data-testid="btn-reset-regime"
              onClick={resetRegime}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-semibold transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline JSON/CSV Data Import Drawer */}
      {importOpen && (
        <IndicatorImportDrawer
          testId="p1-import-panel"
          applyButtonTestId="btn-apply-import"
          title="Import Macro Snapshot (JSON or CSV)"
          scriptPath="scripts/refreshMacroData.ts"
          csvExample="global-pmi,52.5"
          sampleLabel="Load Disinflation Sample"
          sampleSnippet={SAMPLE_IMPORT_SNIPPET}
          value={importText}
          error={importError}
          containerBgClassName="bg-slate-50"
          onChange={setImportText}
          onLoadSample={() => {
            setImportText(SAMPLE_IMPORT_SNIPPET);
            setImportError(null);
          }}
          onApply={handleApplyImport}
          onClose={() => setImportOpen(false)}
        />
      )}

      {/* 4 Sub-Score Diffusion Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
        {regime.subScores.map((sub) => {
          const isOpen = expandedCards[sub.id];
          return (
            <div
              key={sub.id}
              data-testid={`p1-subscore-${sub.id}`}
              className={`p-3 rounded-lg border transition space-y-2 ${
                sub.hasOverrides
                  ? 'bg-red-50/30 border-red-200'
                  : 'bg-slate-50 border-slate-100'
              } ${isOpen ? 'sm:col-span-2' : ''}`}
            >
              {/* Compact Sub-Score Summary Header */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-slate-800 truncate">
                      {sub.label}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      z={sub.zScore >= 0 ? '+' : ''}
                      {sub.zScore.toFixed(2)}
                    </span>
                  </div>
                  <span className={`font-bold shrink-0 ${SCORE_TEXT_TONE[sub.tone]}`}>
                    {sub.score} / 100
                  </span>
                </div>

                <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${BAR_BG_TONE[sub.tone]}`}
                    style={{ width: `${sub.score}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500">
                  <span className="truncate">{sub.subtitle}</span>
                  <span className="shrink-0 font-medium text-slate-600">
                    3Y: {sub.threeYearAgoScore} → {sub.score}{' '}
                    <span
                      className={
                        sub.threeYearDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }
                    >
                      ({sub.threeYearDelta >= 0 ? '+' : ''}
                      {sub.threeYearDelta})
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  data-testid={`btn-expand-${sub.id}`}
                  onClick={() => toggleCard(sub.id)}
                  className="w-full flex items-center justify-between pt-1 border-t border-slate-200/70 text-[10.5px] font-medium text-slate-600 hover:text-slate-900 transition"
                >
                  <span>
                    {sub.indicators.length} underlying indicators
                    {sub.hasOverrides ? ' • What-If active' : ''}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* Expandable Actual-Indicator Factor Table & What-If Sliders */}
              {isOpen && (
                <div className="pt-1 space-y-2">
                  {sub.indicators.map((ind) => {
                    const zTone =
                      ind.clampedZ >= 0.35
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : ind.clampedZ <= -0.35
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200';

                    return (
                      <IndicatorControlRow
                        key={ind.def.id}
                        testId={`p1-ind-${ind.def.id}`}
                        tag={ind.def.region}
                        name={ind.def.name}
                        metaLabel={`(${Math.round(ind.def.weight * 100)}% wt • ${
                          ind.def.polarity === 1 ? '+dir' : '−inv'
                        }${ind.def.scale === 'log' ? ' • log' : ''}${
                          ind.guardReason ? ' • guarded' : ''
                        })`}
                        zBadgeText={`z=${ind.clampedZ >= 0 ? '+' : ''}${ind.clampedZ.toFixed(2)}`}
                        zBadgeToneClassName={zTone}
                        isOverridden={ind.isOverridden}
                        resetTitle={`Reset indicator to ${formatShortAsOf()} baseline`}
                        onReset={() => resetRegimeIndicator(ind.def.id)}
                        value={ind.value}
                        min={ind.def.min}
                        max={ind.def.max}
                        step={ind.def.step}
                        decimals={ind.def.decimals}
                        unit={ind.def.unit}
                        onChange={(nextVal) => setRegimeIndicator(ind.def.id, nextVal)}
                        historyContext={
                          <>
                            3Y Ago:{' '}
                            <strong className="text-slate-700">
                              {ind.formattedThreeYearAgo}
                            </strong>{' '}
                            • Anchor:{' '}
                            <strong className="text-slate-700">
                              {ind.formattedMean10Y}
                            </strong>{' '}
                            ({ind.def.anchorBasis}, σ {ind.def.std10Y})
                          </>
                        }
                        provenanceText={`${ind.def.source} • ${ind.def.seriesCode}`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom-Up Micro vs. Liquidity Confirmation Banner */}
      <div
        className={`rounded-lg border px-3 py-2 text-[11px] leading-snug ${SIGNAL_TONE[regime.bottomUpSignal.tone]}`}
      >
        <span className="font-semibold">Micro / Liquidity Overlay:</span>{' '}
        <span className="font-medium">{regime.bottomUpSignal.label}</span> —{' '}
        <span className="opacity-90">{regime.bottomUpSignal.detail}</span>
      </div>
    </div>
  );
}
