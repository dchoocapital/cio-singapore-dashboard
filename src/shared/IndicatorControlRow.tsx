import { useEffect, useState, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { formatShortAsOf } from '../data/baselineDec2026';

export interface IndicatorControlRowProps {
  testId?: string;
  /** Short category / region / channel tag pill on the left (e.g. "US", "Equity Vol", "Fwd P/E") */
  tag: string;
  name: string;
  /** Compact metadata after the name (e.g. "(35% wt • +dir)" or "(70% • -inv)") */
  metaLabel?: string;
  /** Optional extra badge before the Z-score pill (e.g. "+65 bps P4 Basis" or "Live P4 CIP: +128 bps") */
  extraBadge?: {
    text: string;
    toneClassName?: string;
  };
  /** Right-hand Z-score or status pill */
  zBadgeText: string;
  zBadgeToneClassName: string;
  isOverridden: boolean;
  showResetButton?: boolean;
  resetTitle?: string;
  onReset?: () => void;
  /** Editable slider + numeric input props (omit or set readOnly=true for synced/derived indicators) */
  readOnly?: boolean;
  readOnlySummary?: ReactNode;
  value?: number;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  unit?: string;
  onChange?: (nextValue: number) => void;
  /** Footer left historical context (e.g. "10Y Avg: 19.8x (σ 3.2)") */
  historyContext: ReactNode;
  /** Footer right provenance (e.g. "FactSet / Bloomberg • SPX_NTM_PE") */
  provenanceText: string;
}

export function IndicatorControlRow({
  testId,
  tag,
  name,
  metaLabel,
  extraBadge,
  zBadgeText,
  zBadgeToneClassName,
  isOverridden,
  showResetButton = true,
  resetTitle = `Reset to ${formatShortAsOf()} baseline`,
  onReset,
  readOnly = false,
  readOnlySummary,
  value = 0,
  min = 0,
  max = 100,
  step = 1,
  decimals = 2,
  unit = '',
  onChange,
  historyContext,
  provenanceText,
}: IndicatorControlRowProps) {
  const formattedExternal = Number.isFinite(value)
    ? String(Number(value.toFixed(decimals)))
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
      onChange?.(clamped);
      setDraftText(String(Number(clamped.toFixed(decimals))));
    } else {
      setDraftText(formattedExternal);
    }
  };

  return (
    <div
      data-testid={testId}
      className={`p-2.5 rounded-md border bg-white space-y-1.5 tabular-nums ${
        isOverridden
          ? 'border-red-300 ring-1 ring-red-100'
          : 'border-slate-200/80'
      }`}
    >
      {/* Top Row: Tag + Name + Weight/Polarity | Extra Badge + Z-Score + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
            {tag}
          </span>
          <span className="text-xs font-semibold text-slate-800">{name}</span>
          {metaLabel && (
            <span className="text-[10px] text-slate-400">{metaLabel}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {extraBadge && (
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                extraBadge.toneClassName ??
                'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              {extraBadge.text}
            </span>
          )}
          <span
            className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${zBadgeToneClassName}`}
          >
            {zBadgeText}
          </span>
          {!readOnly && isOverridden && showResetButton && onReset && (
            <button
              type="button"
              aria-label={`Reset ${name} to baseline`}
              onClick={onReset}
              className="p-0.5 rounded text-red-600 hover:bg-red-50 transition"
              title={resetTitle}
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Middle Row: Interactive Slider + Numeric Input OR Read-Only Live Sync Summary */}
      {readOnly ? (
        readOnlySummary ? (
          <div className="text-[11px] text-slate-600">{readOnlySummary}</div>
        ) : null
      ) : (
        <div className="flex items-center gap-2.5">
          <input
            type="range"
            aria-label={`${name} slider`}
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange?.(parseFloat(e.target.value))}
            className="flex-1 h-1.5 cursor-pointer"
          />
          <div className="flex items-center gap-1 shrink-0">
            <input
              type="text"
              inputMode="decimal"
              aria-label={`${name} numeric input`}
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
                // Allow intermediate typing states ('', '-', '.', '-.', '4.') without snapping back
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
                  onChange?.(parsed);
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
                  const rounded = Number(next.toFixed(decimals));
                  onChange?.(rounded);
                  setDraftText(String(rounded));
                }
              }}
              className="w-16 px-1.5 py-0.5 rounded border border-slate-200 text-right font-mono text-[11px] font-semibold text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:border-slate-400"
            />
            <span className="text-[10px] text-slate-500 w-8">{unit}</span>
          </div>
        </div>
      )}

      {/* Footer Row: Historical 10Y Context & Series Provenance */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
        <span>{historyContext}</span>
        <span className="font-mono text-[9.5px] text-slate-400">
          {provenanceText}
        </span>
      </div>
    </div>
  );
}
