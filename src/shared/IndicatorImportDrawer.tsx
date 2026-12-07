import { X } from 'lucide-react';

export interface IndicatorImportDrawerProps {
  testId: string;
  applyButtonTestId: string;
  title: string;
  scriptPath: string;
  csvExample: string;
  sampleLabel: string;
  sampleSnippet: string;
  value: string;
  error: string | null;
  containerBgClassName?: string;
  onChange: (nextText: string) => void;
  onLoadSample: () => void;
  onApply: () => void;
  onClose: () => void;
}

export function IndicatorImportDrawer({
  testId,
  applyButtonTestId,
  title,
  scriptPath,
  csvExample,
  sampleLabel,
  sampleSnippet,
  value,
  error,
  containerBgClassName = 'bg-slate-50',
  onChange,
  onLoadSample,
  onApply,
  onClose,
}: IndicatorImportDrawerProps) {
  return (
    <div
      data-testid={testId}
      className={`p-3 rounded-lg border border-slate-200 space-y-2 text-xs ${containerBgClassName}`}
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-800">{title}</span>
        <button
          type="button"
          aria-label={`Close ${title}`}
          onClick={onClose}
          className="p-0.5 text-slate-400 hover:text-slate-700"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="text-[11px] text-slate-500">
        Paste output from <code className="font-mono text-slate-700">{scriptPath}</code>{' '}
        or CSV lines (e.g. <code className="font-mono text-slate-700">{csvExample}</code>).
      </p>
      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={sampleSnippet}
        className="w-full rounded-md border border-slate-200 bg-white p-2 font-mono text-[11px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
      />
      {error && <p className="text-[11px] text-rose-700 font-medium">{error}</p>}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onLoadSample}
          className="text-[11px] text-slate-600 hover:text-slate-900 underline"
        >
          {sampleLabel}
        </button>
        <button
          type="button"
          data-testid={applyButtonTestId}
          onClick={onApply}
          className="px-3 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition"
        >
          Apply Snapshot
        </button>
      </div>
    </div>
  );
}
