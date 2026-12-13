import { useEffect, useMemo, useState } from 'react';
import type { ChartData, ChartOptions } from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
  AlertTriangle,
  ArrowRightLeft,
  RotateCcw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Upload,
  Zap,
} from 'lucide-react';
import { BASELINE_ANCHORS, formatShortAsOf } from '../../../data/baselineDec2026';
import { FX_OIS_CURVE_DEC2026 } from '../../../data/fxCurveDec2026';
import { IndicatorImportDrawer } from '../../../shared/IndicatorImportDrawer';
import { useCioStore } from '../../../store/cioStore';
import {
  MAS_SORA_PASS_THROUGH,
  parseImportedOisPayload,
  QUICK_CURVE_SHOCK_PRESETS,
  type FxModelOutput,
  type QuickCurveShockPreset,
  type TenorExecutionSignal,
} from '../model';

interface CipTermCurveCardProps {
  fxState: FxModelOutput;
}

const EXEC_TONE: Record<TenorExecutionSignal['tone'], string> = {
  emerald: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  amber: 'bg-amber-50 border-amber-200 text-amber-900',
  slate: 'bg-slate-100 border-slate-200 text-slate-800',
};

const EXEC_PILL: Record<TenorExecutionSignal['tone'], string> = {
  emerald: 'bg-emerald-600 text-white',
  amber: 'bg-amber-600 text-white',
  slate: 'bg-slate-700 text-white',
};

const SHOCK_BTN_TONE: Record<QuickCurveShockPreset['tone'], string> = {
  emerald:
    'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
  amber: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
  rose: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100',
  blue: 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100',
};

const SAMPLE_OIS_IMPORT = `{
  "sofr-1m": 3.95,
  "sofr-3m": 3.88,
  "sofr-6m": 3.80,
  "sofr-1y": 3.70,
  "sora-1y": 1.55,
  "usd-basis-1y": -15
}`;

function fmtSignedPct(val: number): string {
  const safe = Math.abs(val) < 0.005 ? 0 : val;
  return `${safe >= 0 ? '+' : '-'}${Math.abs(safe).toFixed(2)}%`;
}

function fmtSignedPips(pips: number): string {
  return `${pips >= 0 ? '+' : ''}${pips} pips`;
}

interface DraftNumericInputProps {
  value: number;
  min: number;
  max: number;
  step: number;
  decimals: number;
  ariaLabel: string;
  testId: string;
  className: string;
  onCommit: (nextValue: number) => void;
}

/**
 * P3-1: Local draft-string numeric input allowing backspace to "", typing "-", or
 * intermediate decimals like "4." without snapping back mid-keystroke.
 */
function DraftNumericInput({
  value,
  min,
  max,
  step,
  decimals,
  ariaLabel,
  testId,
  className,
  onCommit,
}: DraftNumericInputProps) {
  const formattedExternal = Number.isFinite(value)
    ? String(decimals === 0 ? Math.round(value) : Number(value.toFixed(decimals)))
    : '';
  const [draftText, setDraftText] = useState<string>(formattedExternal);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraftText(formattedExternal);
    }
  }, [formattedExternal, isFocused]);

  const commitDraft = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setDraftText(formattedExternal);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      const normalized =
        decimals === 0 ? Math.round(clamped) : Number(clamped.toFixed(decimals));
      onCommit(normalized);
      setDraftText(String(normalized));
    } else {
      setDraftText(formattedExternal);
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      data-testid={testId}
      value={draftText}
      onFocus={() => setIsFocused(true)}
      onBlur={() => {
        setIsFocused(false);
        commitDraft();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraftText(raw);
        const trimmed = raw.trim();
        if (
          trimmed === '' ||
          trimmed === '-' ||
          trimmed === '.' ||
          trimmed === '-.' ||
          trimmed.endsWith('.')
        ) {
          return;
        }
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) {
          onCommit(decimals === 0 ? Math.round(parsed) : parsed);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commitDraft();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraftText(formattedExternal);
          setIsFocused(false);
          e.currentTarget.blur();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const delta = e.key === 'ArrowUp' ? step : -step;
          const baseVal = Number.isFinite(Number(draftText))
            ? Number(draftText)
            : value;
          const next = Math.min(max, Math.max(min, baseVal + delta));
          const normalized =
            decimals === 0 ? Math.round(next) : Number(next.toFixed(decimals));
          onCommit(normalized);
          setDraftText(String(normalized));
        }
      }}
      className={className}
    />
  );
}

export function CipTermCurveCard({ fxState }: CipTermCurveCardProps) {
  const showLinearBreakdown = useCioStore((s) => s.showLinearBreakdown);
  const setFxTenor = useCioStore((s) => s.setFxTenor);
  const setOisQuote = useCioStore((s) => s.setOisQuote);
  const resetOisQuote = useCioStore((s) => s.resetOisQuote);
  const importOisQuotes = useCioStore((s) => s.importOisQuotes);
  const applyQuickCurveShock = useCioStore((s) => s.applyQuickCurveShock);
  const applyParallelFxShift = useCioStore((s) => s.applyParallelFxShift);
  const activeQuickShockId = useCioStore((s) => s.activeQuickShockId);
  const masPassThroughEnabled = useCioStore((s) => s.masPassThroughEnabled);
  const toggleMasPassThrough = useCioStore((s) => s.toggleMasPassThrough);
  const tablePair = useCioStore((s) => s.selectedFxPair);
  const setTablePair = useCioStore((s) => s.setSelectedFxPair);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const {
    usdSgdCurve,
    audSgdCurve,
    activeTenor,
    usdExecution,
    audExecution,
    oisOverrideCount,
  } = fxState;
  const activeCurve = tablePair === 'USD/SGD' ? usdSgdCurve : audSgdCurve;
  const activeExec = tablePair === 'USD/SGD' ? usdExecution : audExecution;
  const curve1y = activeCurve.find((p) => p.tenor === '1Y') ?? activeCurve[activeCurve.length - 1];
  const base1yQuote =
    FX_OIS_CURVE_DEC2026.find((q) => q.tenor === '1Y') ??
    FX_OIS_CURVE_DEC2026[FX_OIS_CURVE_DEC2026.length - 1];
  const currentUsd1yDelta = Number(
    ((usdSgdCurve.find((p) => p.tenor === '1Y')?.foreignRatePct ?? base1yQuote.sofrOisPct) -
      base1yQuote.sofrOisPct).toFixed(2)
  );

  const handleApplyImport = () => {
    const res = parseImportedOisPayload(importText);
    if (res.error) {
      setImportError(res.error);
      return;
    }
    importOisQuotes(res.values);
    setImportError(null);
    setImportOpen(false);
    setImportText('');
  };

  const handleParallelSofrSlide = (deltaPct: number) => {
    applyParallelFxShift({
      sofrDeltaPct: deltaPct,
      ...(masPassThroughEnabled
        ? { soraDeltaPct: Number((deltaPct * MAS_SORA_PASS_THROUGH).toFixed(2)) }
        : {}),
    });
  };

  const chartData = useMemo<ChartData<'line'>>(() => {
    const labels = usdSgdCurve.map((p) => p.tenor);
    const pointRadii = usdSgdCurve.map((p) => (p.tenor === activeTenor ? 7 : 4));

    const datasets: ChartData<'line'>['datasets'] = [
      {
        label: 'USD/SGD Exact CIP (% p.a.)',
        data: usdSgdCurve.map((p) => Number(p.exactReturnPct.toFixed(3))),
        borderColor: '#d97706',
        backgroundColor: '#f59e0b',
        borderWidth: 2.5,
        tension: 0.25,
        pointRadius: pointRadii,
        pointHoverRadius: 8,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
      },
      {
        label: 'AUD/SGD Exact CIP (% p.a.)',
        data: audSgdCurve.map((p) => Number(p.exactReturnPct.toFixed(3))),
        borderColor: '#e11d48',
        backgroundColor: '#f43f5e',
        borderWidth: 2.5,
        tension: 0.25,
        pointRadius: pointRadii,
        pointHoverRadius: 8,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 1.5,
      },
    ];

    if (showLinearBreakdown) {
      datasets.push(
        {
          label: 'USD/SGD Linear Spread',
          data: usdSgdCurve.map((p) => Number(p.linearReturnPct.toFixed(3))),
          borderColor: '#fbbf24',
          borderDash: [5, 4],
          borderWidth: 1.5,
          tension: 0.25,
          pointRadius: 2.5,
        },
        {
          label: 'AUD/SGD Linear Spread',
          data: audSgdCurve.map((p) => Number(p.linearReturnPct.toFixed(3))),
          borderColor: '#fda4af',
          borderDash: [5, 4],
          borderWidth: 1.5,
          tension: 0.25,
          pointRadius: 2.5,
        }
      );
    }

    return { labels, datasets };
  }, [usdSgdCurve, audSgdCurve, activeTenor, showLinearBreakdown]);

  const chartOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            font: { family: 'Inter, sans-serif', size: 11 },
            usePointStyle: true,
            boxWidth: 8,
          },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const val = Number(ctx.parsed.y);
              return `${ctx.dataset.label}: ${fmtSignedPct(val)} p.a.`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { family: 'Inter, sans-serif', size: 11, weight: 'bold' },
          },
        },
        y: {
          grid: { color: '#f1f5f9' },
          ticks: {
            callback: (v) => `${Number(v).toFixed(1)}%`,
            font: { family: 'Inter, sans-serif', size: 11 },
          },
        },
      },
    }),
    []
  );

  return (
    <div
      data-testid="p4-cip-curve-card"
      className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wide">
              Sub-Section 4B • Exact (1M, 3M, 6M, 1Y) OIS Curve &amp; Forward Points
            </h3>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white text-slate-500 border border-slate-200 tabular-nums">
              As of {BASELINE_ANCHORS.asOf}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Single source of truth: edit any tenor&apos;s OIS or basis inline (or apply a quick curve shock below) to update 02A Funding Stress, 03 House View yields, and 4C/4D live.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[11px] tabular-nums">
          <span
            data-testid="exec-signal-usd"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${EXEC_PILL[usdExecution.tone]}`}
          >
            {usdExecution.lockIn1yVsRoll3mBps >= 0 ? (
              <TrendingUp className="w-3 h-3" />
            ) : (
              <TrendingDown className="w-3 h-3" />
            )}
            <span>
              USD: {usdExecution.recommendation} ({usdExecution.lockIn1yVsRoll3mBps >= 0 ? '+' : ''}
              {usdExecution.lockIn1yVsRoll3mBps} bps)
            </span>
          </span>
          <span
            data-testid="exec-signal-aud"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${EXEC_PILL[audExecution.tone]}`}
          >
            <span>
              AUD: {audExecution.recommendation} ({audExecution.lockIn1yVsRoll3mBps >= 0 ? '+' : ''}
              {audExecution.lockIn1yVsRoll3mBps} bps)
            </span>
          </span>
          <button
            type="button"
            data-testid="btn-toggle-ois-import"
            onClick={() => setImportOpen((o) => !o)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold transition"
          >
            <Upload className="w-3 h-3" />
            <span>Import OIS</span>
          </button>
        </div>
      </div>

      {/* Compact Quick Curve Shocks + Parallel SOFR Shift + MAS BBC SORA Pass-Through Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
        <div
          data-testid="p4-quick-shocks"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
            <Zap className="w-3 h-3 text-amber-600" />
            <span>Quick Curve Shocks:</span>
          </span>
          {QUICK_CURVE_SHOCK_PRESETS.map((preset) => {
            const isSelected = activeQuickShockId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`btn-quick-shock-${preset.id}`}
                title={`${preset.description} (Replaces curve shock; click again to clear)`}
                onClick={() => applyQuickCurveShock(preset.id)}
                className={`px-2 py-0.5 rounded-md border font-semibold transition ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : SHOCK_BTN_TONE[preset.tone]
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10.5px] text-slate-700"
            title={`Parallel shift across 1M–1Y SOFR OIS curve relative to ${formatShortAsOf()} market`}
          >
            <SlidersHorizontal className="w-3 h-3 text-slate-400" />
            <span className="font-medium">Parallel SOFR:</span>
            <input
              type="range"
              min={-2.5}
              max={3.0}
              step={0.25}
              value={Math.max(-2.5, Math.min(3.0, currentUsd1yDelta))}
              aria-label="Parallel SOFR OIS curve shift"
              data-testid="slider-parallel-sofr"
              onChange={(e) => handleParallelSofrSlide(parseFloat(e.target.value))}
              className="w-20 cursor-pointer"
            />
            <span className="font-semibold text-slate-900 w-12 text-right">
              {currentUsd1yDelta >= 0 ? '+' : ''}
              {Math.round(currentUsd1yDelta * 100)} bps
            </span>
          </label>

          <button
            type="button"
            data-testid="btn-mas-passthrough"
            onClick={toggleMasPassThrough}
            title="When enabled, manual SOFR OIS edits automatically shift SORA OIS by 0.55× to reflect historical MAS BBC FX-swap pass-through."
            className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold transition ${
              masPassThroughEnabled
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            MAS 0.55× SORA Pass-Through: {masPassThroughEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {fxState.hasMasSoraDivergenceWarning && (
        <div
          data-testid="p4-mas-divergence-warning"
          className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 leading-snug"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <strong>MAS BBC Consistency Caveat:</strong> Your SOFR vs. SORA curve edits diverge by{' '}
            <strong>{fxState.sofrSoraShiftDivergenceBps} bps</strong> on the active {activeTenor} tenor. Because MAS manages S$NEER rather than SORA directly, holding SORA fixed during a large SOFR shock implicitly assumes extra SGD appreciation; enable <strong>MAS 0.55× SORA Pass-Through</strong> for historical swap pass-through.
          </span>
        </div>
      )}

      {importOpen && (
        <IndicatorImportDrawer
          testId="p4-ois-import-drawer"
          applyButtonTestId="btn-apply-ois-import"
          title="Import Exact (1M, 3M, 6M, 1Y) OIS Curve Snapshot"
          scriptPath="Bloomberg / MAS / FRED OIS quotes"
          csvExample="sofr-1y,3.45"
          sampleLabel="Load sample Fed-cut OIS curve"
          sampleSnippet={SAMPLE_OIS_IMPORT}
          value={importText}
          error={importError}
          containerBgClassName="bg-white"
          onChange={(txt) => {
            setImportText(txt);
            setImportError(null);
          }}
          onLoadSample={() => {
            setImportText(SAMPLE_OIS_IMPORT);
            setImportError(null);
          }}
          onApply={handleApplyImport}
          onClose={() => setImportOpen(false)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Dual-Pair Multi-Tenor CIP Line Chart */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700">
              Term Structure: Exact CIP Hedge Return (% p.a.)
            </span>
            <span className="text-slate-400 tabular-nums">
              {oisOverrideCount > 0
                ? `${oisOverrideCount} direct OIS edit${oisOverrideCount > 1 ? 's' : ''}`
                : `${BASELINE_ANCHORS.asOf} Market OIS`}
            </span>
          </div>
          <div className="relative h-52">
            <Line data={chartData} options={chartOptions} />
          </div>
          <div
            className={`rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${EXEC_TONE[activeExec.tone]}`}
          >
            <div className="font-semibold flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
              <span>
                {activeExec.pair} Tenor Call: {activeExec.recommendation} (1Y vs 3M:{' '}
                {activeExec.lockIn1yVsRoll3mBps >= 0 ? '+' : ''}
                {activeExec.lockIn1yVsRoll3mBps} bps)
              </span>
            </div>
            <p className="opacity-90 mt-0.5">{activeExec.rationale}</p>
          </div>
        </div>

        {/* Right: Editable Direct OIS Rates, Forward Points & Break-Even Spot Matrix */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/80 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              Direct OIS Inputs, Forward Points &amp; Break-Even Spot
            </span>
            <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px]">
              {(['USD/SGD', 'AUD/SGD'] as const).map((pair) => (
                <button
                  key={pair}
                  type="button"
                  data-testid={`curve-pair-${pair === 'USD/SGD' ? 'usd' : 'aud'}`}
                  onClick={() => setTablePair(pair)}
                  className={`px-2.5 py-0.5 rounded-md font-semibold transition ${
                    tablePair === pair
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pair}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-nums text-[11px]">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-2 px-2.5">Tenor</th>
                  <th className="py-2 px-1.5 text-right">
                    {tablePair === 'USD/SGD' ? 'SOFR' : 'RBA'} OIS %
                  </th>
                  <th className="py-2 px-1.5 text-right">SORA OIS %</th>
                  <th className="py-2 px-1.5 text-right">Basis (bps)</th>
                  <th className="py-2 px-2 text-right">Fwd (Pips)</th>
                  <th className="py-2 px-2 text-right">Exact CIP</th>
                  <th className="py-2 px-2.5 text-right">B/E Spot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeCurve.map((pt) => {
                  const isActive = pt.tenor === activeTenor;
                  return (
                    <tr
                      key={pt.tenor}
                      data-testid={`curve-row-${pt.tenor}`}
                      className={`transition ${
                        isActive
                          ? 'bg-red-50/50 text-slate-900'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setFxTenor(pt.tenor)}
                          title={`Select ${pt.tenor} as active hedge tenor (${pt.shortNote})`}
                          className="inline-flex items-center gap-1.5 text-left"
                        >
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isActive
                                ? 'bg-red-600 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {pt.tenor}
                          </span>
                          <span className="text-[10px] text-slate-400 font-normal hidden xl:inline">
                            {pt.shortNote}
                          </span>
                        </button>
                      </td>

                      {/* Editable Foreign OIS (%) */}
                      <td className="py-2 px-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5 justify-end">
                          <DraftNumericInput
                            value={pt.rawForeignOisPct}
                            min={0}
                            max={12}
                            step={0.01}
                            decimals={2}
                            ariaLabel={`${pt.foreignInputKey} rate`}
                            testId={`input-ois-${pt.foreignInputKey}`}
                            onCommit={(v) => setOisQuote(pt.foreignInputKey, v)}
                            className={`w-14 text-right rounded border px-1 py-0.5 text-[11px] font-semibold focus:outline-none focus:ring-1 focus:ring-red-500 ${
                              pt.foreignOverridden
                                ? 'bg-red-50 border-red-300 text-red-900'
                                : 'bg-white border-slate-200 text-slate-800'
                            }`}
                          />
                          {pt.foreignOverridden && (
                            <button
                              type="button"
                              aria-label={`Reset ${pt.foreignInputKey}`}
                              onClick={() => resetOisQuote(pt.foreignInputKey)}
                              className="p-0.5 text-red-500 hover:text-red-700"
                              title={`Reset to ${formatShortAsOf()} quote`}
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Editable SORA OIS (%) */}
                      <td className="py-2 px-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5 justify-end">
                          <DraftNumericInput
                            value={pt.rawSoraOisPct}
                            min={0}
                            max={10}
                            step={0.01}
                            decimals={2}
                            ariaLabel={`${pt.soraInputKey} rate`}
                            testId={`input-ois-${pt.soraInputKey}`}
                            onCommit={(v) => setOisQuote(pt.soraInputKey, v)}
                            className={`w-14 text-right rounded border px-1 py-0.5 text-[11px] font-semibold focus:outline-none focus:ring-1 focus:ring-red-500 ${
                              pt.soraOverridden
                                ? 'bg-red-50 border-red-300 text-red-900'
                                : 'bg-white border-slate-200 text-slate-800'
                            }`}
                          />
                          {pt.soraOverridden && (
                            <button
                              type="button"
                              aria-label={`Reset ${pt.soraInputKey}`}
                              onClick={() => resetOisQuote(pt.soraInputKey)}
                              className="p-0.5 text-red-500 hover:text-red-700"
                              title={`Reset to ${formatShortAsOf()} quote`}
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Editable Term Cross-Currency Basis (bps) */}
                      <td className="py-2 px-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5 justify-end">
                          <DraftNumericInput
                            value={pt.rawBasisBps}
                            min={-150}
                            max={100}
                            step={1}
                            decimals={0}
                            ariaLabel={`${pt.basisInputKey} basis`}
                            testId={`input-ois-${pt.basisInputKey}`}
                            onCommit={(v) => setOisQuote(pt.basisInputKey, v)}
                            className={`w-16 text-right rounded border px-1 py-0.5 text-[11px] font-semibold focus:outline-none focus:ring-1 focus:ring-red-500 ${
                              pt.basisOverridden
                                ? 'bg-red-50 border-red-300 text-red-900'
                                : 'bg-white border-slate-200 text-slate-800'
                            }`}
                          />
                          {pt.basisOverridden && (
                            <button
                              type="button"
                              aria-label={`Reset ${pt.basisInputKey}`}
                              onClick={() => resetOisQuote(pt.basisInputKey)}
                              className="p-0.5 text-red-500 hover:text-red-700"
                              title={`Reset to ${formatShortAsOf()} basis`}
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Forward Outright + Points */}
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {pt.forwardOutright.toFixed(4)}
                        </div>
                        <div
                          className={`text-[10px] font-medium ${
                            pt.forwardPointsPips < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {fmtSignedPips(pt.forwardPointsPips)}
                        </div>
                      </td>

                      {/* Exact CIP + Compounding Diff */}
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        <div
                          className={`font-bold ${
                            tablePair === 'USD/SGD' ? 'text-amber-800' : 'text-rose-800'
                          }`}
                        >
                          {fmtSignedPct(pt.exactReturnPct)}
                        </div>
                        <div
                          className={`text-[10px] ${
                            pt.compoundingDiffBps >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          comp {pt.compoundingDiffBps >= 0 ? '+' : ''}
                          {pt.compoundingDiffBps} bps
                        </div>
                      </td>

                      {/* Break-Even Spot */}
                      <td className="py-2 px-2.5 text-right whitespace-nowrap font-mono text-[11px] text-slate-700">
                        {pt.breakEvenSpot.toFixed(4)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-3.5 py-2 bg-slate-50/70 border-t border-slate-200 text-[10.5px] text-slate-500 flex flex-wrap justify-between gap-2 tabular-nums">
            <span>
              Spot {tablePair}:{' '}
              <strong className="text-slate-700">
                {activeCurve[0].spot.toFixed(4)}
              </strong>{' '}
              • Effective 1Y OIS:{' '}
              {curve1y.foreignRatePct.toFixed(2)}% vs. SORA{' '}
              {curve1y.soraPct.toFixed(2)}%
            </span>
            <span>
              Hedging outperforms if spot drops below <strong>B/E Spot</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
