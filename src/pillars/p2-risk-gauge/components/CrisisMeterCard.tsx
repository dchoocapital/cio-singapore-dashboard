import { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { IndicatorControlRow } from '../../../shared/IndicatorControlRow';
import { IndicatorImportDrawer } from '../../../shared/IndicatorImportDrawer';
import { useCioStore } from '../../../store/cioStore';
import {
  parseImportedRiskPayload,
  type CrisisModelOutput,
  type EvaluatedRiskEpisode,
  type StressTone,
} from '../model';

interface CrisisMeterCardProps {
  crisis: CrisisModelOutput;
  episodes: EvaluatedRiskEpisode[];
}

const CARD_BORDER: Record<StressTone, string> = {
  emerald: 'border-emerald-200',
  amber: 'border-amber-200',
  rose: 'border-rose-200',
};

const VALUE_COLOR: Record<StressTone, string> = {
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  rose: 'text-rose-700',
};

const SUB_COLOR: Record<StressTone, string> = {
  emerald: 'text-emerald-600',
  amber: 'text-amber-600',
  rose: 'text-rose-600',
};

const CARRY_PILL: Record<StressTone, string> = {
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
};

const SAMPLE_RISK_IMPORT = `{
  "vix": 28.5,
  "vix-term": 1.06,
  "move": 124,
  "us-hy-oas": 485,
  "spx-200d": -4.5,
  "aud-jpy-3m": -6.2
}`;

export function CrisisMeterCard({ crisis, episodes }: CrisisMeterCardProps) {
  const setRiskIndicator = useCioStore((s) => s.setRiskIndicator);
  const resetRiskIndicator = useCioStore((s) => s.resetRiskIndicator);
  const importRiskIndicators = useCioStore((s) => s.importRiskIndicators);
  const applyRiskEpisodePreset = useCioStore((s) => s.applyRiskEpisodePreset);

  const [expanded, setExpanded] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const handleApplyImport = () => {
    const res = parseImportedRiskPayload(importText);
    if (res.error) {
      setImportError(res.error);
      return;
    }
    importRiskIndicators(res.values);
    setImportError(null);
    setImportOpen(false);
    setImportText('');
  };

  const contagionTone =
    crisis.breachedCount >= 3 || crisis.score >= 66
      ? 'bg-rose-100 text-rose-800 border-rose-200'
      : crisis.breachedCount >= 1
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-slate-800">
            Sub-Section 2A • Systemic Crisis Stress (FSI)
          </span>
          <span
            data-testid="p2-contagion-badge"
            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${contagionTone}`}
          >
            {crisis.contagionLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span data-testid="crisis-score-val" className="font-bold text-slate-900">
            {crisis.score} / 100
          </span>
          <span className="text-[10px] font-mono text-slate-500">
            (z={crisis.compositeZ >= 0 ? '+' : ''}
            {crisis.compositeZ.toFixed(2)})
          </span>
        </div>
      </div>

      {/* Horizontal 0-100 Stress Meter with Historical Benchmark Markers */}
      <div className="space-y-1.5">
        <div className="h-2.5 w-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-600 relative">
          {episodes.map((ep) => (
            <button
              key={ep.id}
              type="button"
              onClick={() => applyRiskEpisodePreset(ep.id)}
              title={`Click to replay ${ep.label}: Stress ${ep.stressScore}/100, RORO ${ep.roroScore}/100`}
              className="w-2 h-2 rounded-full bg-white/90 border border-slate-700 absolute top-1/2 -translate-y-1/2 -translate-x-1/2 hover:scale-125 transition z-10"
              style={{ left: `clamp(4px, ${ep.stressScore}%, calc(100% - 4px))` }}
              aria-label={`Benchmark marker ${ep.label} (${ep.stressScore}/100)`}
            />
          ))}
          <div
            className="w-4 h-4 rounded-full bg-slate-900 border-2 border-white shadow absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-150 z-20"
            style={{ left: `clamp(8px, ${crisis.score}%, calc(100% - 8px))` }}
          />
        </div>
        <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
          <span>0–40 Low Stress</span>
          <span>41–65 Policy Watch</span>
          <span>66–100 Systemic Crisis</span>
        </div>
      </div>

      {/* 6 Pure Market-Stress Channel Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5 text-[11px] tabular-nums">
        {crisis.tripwires.map((tw) => (
          <div
            key={tw.id}
            data-testid={`tripwire-${tw.id}`}
            className={`p-2 rounded-lg bg-white border ${
              tw.isOverridden ? 'border-red-300 ring-1 ring-red-100' : CARD_BORDER[tw.tone]
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-500 font-medium truncate">{tw.label}</span>
              <span className="text-[9.5px] font-mono text-slate-400 shrink-0">
                z={tw.zScore >= 0 ? '+' : ''}
                {tw.zScore.toFixed(1)}
              </span>
            </div>
            <div className={`font-bold mt-0.5 ${VALUE_COLOR[tw.tone]}`}>
              {tw.valueText}
            </div>
            <div className={`text-[10px] ${SUB_COLOR[tw.tone]}`}>{tw.statusLabel}</div>
          </div>
        ))}
      </div>

      {/* Dedicated SGD Policy Carry Watch Pill (Disentangled from Systemic Plumbing) + Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 text-[10.5px]">
        <div
          data-testid="p2-sgd-carry-watch"
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border tabular-nums ${CARRY_PILL[crisis.sgdCarryWatch.tone]}`}
          title="Policy rate carry (SOFR−SORA from 04 FX Hedge) is tracked here separately so normal rate spreads don't trigger false Systemic Crisis alerts; negative Cross-Currency Basis feeds USD/SGD Funding Stress directly."
        >
          <Activity className="w-3 h-3 shrink-0" />
          <span className="font-medium">SGD Carry Watch (04):</span>
          <strong className="font-bold">{crisis.sgdCarryWatch.valueText}</strong>
          <span className="opacity-85">• {crisis.sgdCarryWatch.statusLabel}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="btn-p2-import-toggle"
            onClick={() => {
              setImportOpen((o) => !o);
              setImportError(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-medium transition"
          >
            <Upload className="w-3 h-3" />
            <span>Import</span>
          </button>

          <button
            type="button"
            data-testid="btn-expand-stress"
            onClick={() => setExpanded((e) => !e)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium transition ${
              expanded
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{expanded ? 'Hide 6 Inputs' : 'What-If (6)'}</span>
            {expanded ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
        </div>
      </div>

      {/* Inline JSON/CSV Data Import Drawer */}
      {importOpen && (
        <IndicatorImportDrawer
          testId="p2-import-panel"
          applyButtonTestId="btn-p2-apply-import"
          title="Import 02 Risk Snapshot (JSON or CSV)"
          scriptPath="scripts/refreshRiskData.ts"
          csvExample="vix,28.5"
          sampleLabel="Load Stress Shock Sample"
          sampleSnippet={SAMPLE_RISK_IMPORT}
          value={importText}
          error={importError}
          containerBgClassName="bg-white"
          onChange={setImportText}
          onLoadSample={() => {
            setImportText(SAMPLE_RISK_IMPORT);
            setImportError(null);
          }}
          onApply={handleApplyImport}
          onClose={() => setImportOpen(false)}
        />
      )}

      {/* Expandable 6-Channel What-If Stress Sliders */}
      {expanded && (
        <div className="space-y-2 pt-1 tabular-nums">
          {crisis.indicators.map((ind) => {
            const zBadge =
              ind.clampedZ >= 1.0
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : ind.clampedZ >= 0.35
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200';
            const basisCapped =
              ind.basisAddonBps !== undefined &&
              ind.basisAddonBps > 0 &&
              ind.baseValue + ind.basisAddonBps > ind.def.max;

            return (
              <IndicatorControlRow
                key={ind.def.id}
                testId={`p2-stress-ind-${ind.def.id}`}
                tag={ind.def.channel}
                name={ind.def.name}
                metaLabel={`(${Math.round(ind.def.weight * 100)}% • ${
                  ind.def.scale === 'log' ? 'log-z' : 'lin-z'
                })`}
                extraBadge={
                  ind.basisAddonBps
                    ? {
                        text: basisCapped
                          ? `+${ind.basisAddonBps} bps P4 Basis (eff. ${ind.formattedValue})`
                          : `+${ind.basisAddonBps} bps P4 Basis`,
                        toneClassName: 'bg-rose-50 text-rose-700 border-rose-200',
                      }
                    : undefined
                }
                zBadgeText={`z=${ind.clampedZ >= 0 ? '+' : ''}${ind.clampedZ.toFixed(2)}`}
                zBadgeToneClassName={zBadge}
                isOverridden={ind.isOverridden}
                showResetButton={ind.hasManualOverride}
                onReset={() => resetRiskIndicator(ind.def.id)}
                value={ind.baseValue}
                min={ind.def.min}
                max={ind.def.max}
                step={ind.def.step}
                decimals={ind.def.decimals}
                unit={ind.def.unit}
                onChange={(nextVal) => setRiskIndicator(ind.def.id, nextVal)}
                historyContext={
                  <>
                    20Y Avg:{' '}
                    <strong className="text-slate-700">{ind.formattedMean10Y}</strong> (σ{' '}
                    {ind.def.std10Y}
                    {ind.def.scale === 'log' ? ' ln' : ''})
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
}
