import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useCioStore } from '../../../store/cioStore';
import type { RoroModelOutput, RoroTone } from '../model';

interface RoroAppetiteCardProps {
  roro: RoroModelOutput;
}

const REGIME_TEXT: Record<RoroTone, string> = {
  rose: 'text-rose-700',
  amber: 'text-amber-700',
  slate: 'text-slate-700',
  emerald: 'text-emerald-700',
  blue: 'text-blue-700',
};

const BAR_BG: Record<RoroTone, string> = {
  rose: 'bg-rose-500',
  amber: 'bg-amber-500',
  slate: 'bg-slate-500',
  emerald: 'bg-emerald-500',
  blue: 'bg-blue-600',
};

const Z_BADGE: Record<RoroTone, string> = {
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
};

export function RoroAppetiteCard({ roro }: RoroAppetiteCardProps) {
  const setRiskIndicator = useCioStore((s) => s.setRiskIndicator);
  const resetRiskIndicator = useCioStore((s) => s.resetRiskIndicator);
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-slate-800">
            Sub-Section 2B • Cross-Asset Risk-On / Risk-Off (RORO)
          </span>
          <span
            data-testid="p2-roro-breadth"
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200"
          >
            {roro.breadth.summary}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            data-testid="roro-score-val"
            className={`font-bold ${REGIME_TEXT[roro.tone]}`}
          >
            {roro.score} / 100
          </span>
          <span className="text-[10px] font-mono text-slate-500">
            ({roro.regimeLabel})
          </span>
        </div>
      </div>

      {/* Bidirectional 0-100 RORO Meter (Risk-Off -> Neutral -> Constructive On -> Euphoria) */}
      <div className="space-y-1.5">
        <div className="h-2.5 w-full rounded-full bg-gradient-to-r from-rose-600 via-slate-300 via-50% to-emerald-500 relative overflow-visible">
          {/* Stretched euphoria cap shading at right tail (78-100) */}
          <div
            className="absolute top-0 bottom-0 right-0 rounded-r-full bg-blue-600/75"
            style={{ width: '22%' }}
          />
          {/* 50 Neutral center tick */}
          <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-700/60 -translate-x-1/2" />
          <div
            className="w-4 h-4 rounded-full bg-slate-900 border-2 border-white shadow absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-150 z-20"
            style={{ left: `${roro.score}%` }}
          />
        </div>
        <div className="flex justify-between text-[9.5px] text-slate-400 tabular-nums">
          <span>0–24 Deep Off</span>
          <span>25–42 Risk-Off</span>
          <span>43–57 Neutral</span>
          <span>58–77 Risk-On</span>
          <span>78+ Euphoria</span>
        </div>
      </div>

      {/* 4 Cross-Asset RORO Domain Sub-Score Bars */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
        {roro.domains.map((dom) => (
          <div
            key={dom.id}
            data-testid={`roro-domain-${dom.id}`}
            className={`p-2 rounded-lg bg-white border space-y-1 ${
              dom.hasOverrides ? 'border-red-300 ring-1 ring-red-100' : 'border-slate-200/80'
            }`}
          >
            <div className="flex items-center justify-between gap-1 text-[10.5px]">
              <span className="font-medium text-slate-600 truncate">{dom.label}</span>
              <span className={`font-bold shrink-0 ${REGIME_TEXT[dom.tone]}`}>
                {dom.score}
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${BAR_BG[dom.tone]}`}
                style={{ width: `${dom.score}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[9.5px] text-slate-400">
              <span>Wt {dom.weightPct}%</span>
              <span className="font-mono">
                z={dom.zScore >= 0 ? '+' : ''}
                {dom.zScore.toFixed(2)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Gold Safe-Haven Decoupling Monitor (GS RAI ex-Gold lens) + Expand Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 text-[10.5px]">
        <div
          data-testid="p2-gold-decoupling"
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border ${
            roro.goldDecoupling.active
              ? 'bg-amber-50 text-amber-900 border-amber-200'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
          title={roro.goldDecoupling.detail}
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span className="font-semibold">{roro.goldDecoupling.label}:</span>
          <span className="tabular-nums">Gold {roro.goldDecoupling.formattedValue} vs 200D</span>
        </div>

        <button
          type="button"
          data-testid="btn-expand-roro"
          onClick={() => setExpanded((e) => !e)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium transition ${
            expanded
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span>{expanded ? 'Hide 8+1 Signals' : 'What-If (8+1)'}</span>
          {expanded ? (
            <ChevronUp className="w-3 h-3" />
          ) : (
            <ChevronDown className="w-3 h-3" />
          )}
        </button>
      </div>

      {/* Expandable 8 RORO Signals + Gold Monitor Sliders */}
      {expanded && (
        <div className="space-y-2 pt-1 tabular-nums">
          {[...roro.indicators, roro.goldMonitor].map((ind) => {
            const isMonitor = ind.def.engine === 'monitor';
            const badgeStyle = isMonitor
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : Z_BADGE[ind.tone as RoroTone];

            return (
              <div
                key={ind.def.id}
                data-testid={`p2-roro-ind-${ind.def.id}`}
                className={`p-2.5 rounded-md border bg-white space-y-1.5 ${
                  ind.isOverridden
                    ? 'border-red-300 ring-1 ring-red-100'
                    : 'border-slate-200/80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                      {ind.def.channel}
                    </span>
                    <span className="text-xs font-semibold text-slate-800">
                      {ind.def.name}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {isMonitor
                        ? '(ex-RORO Monitor)'
                        : `(${Math.round(ind.def.weight * 100)}% • ${
                            ind.def.polarity === 1 ? '+On' : '−Off'
                          })`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${badgeStyle}`}
                    >
                      {isMonitor
                        ? ind.statusLabel
                        : `z=${ind.clampedZ >= 0 ? '+' : ''}${ind.clampedZ.toFixed(2)}`}
                    </span>
                    {ind.isOverridden && (
                      <button
                        type="button"
                        aria-label={`Reset ${ind.def.name} to baseline`}
                        onClick={() => resetRiskIndicator(ind.def.id)}
                        className="p-0.5 rounded text-red-600 hover:bg-red-50"
                        title="Reset to Dec 5 baseline"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    aria-label={`${ind.def.name} slider`}
                    min={ind.def.min}
                    max={ind.def.max}
                    step={ind.def.step}
                    value={ind.value}
                    onChange={(e) =>
                      setRiskIndicator(ind.def.id, parseFloat(e.target.value))
                    }
                    className="flex-1 h-1.5 cursor-pointer"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      aria-label={`${ind.def.name} numeric input`}
                      min={ind.def.min}
                      max={ind.def.max}
                      step={ind.def.step}
                      value={Number(ind.value.toFixed(ind.def.decimals))}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        if (Number.isFinite(parsed)) {
                          setRiskIndicator(ind.def.id, parsed);
                        }
                      }}
                      className="w-16 px-1.5 py-0.5 rounded border border-slate-200 text-right font-mono text-[11px] font-semibold text-slate-900 bg-slate-50 focus:bg-white"
                    />
                    <span className="text-[10px] text-slate-500 w-8">{ind.def.unit}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                  <span>
                    10Y Avg:{' '}
                    <strong className="text-slate-700">{ind.formattedMean10Y}</strong> (σ{' '}
                    {ind.def.std10Y})
                  </span>
                  <span className="font-mono text-[9.5px] text-slate-400">
                    {ind.def.source} • {ind.def.seriesCode}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
